import { useEffect, useMemo, useRef, useState } from 'react'
import type { Campo, Lectura } from '../types/lectura.ts'
import { diaCorto, fechaHora, hora } from '../utils/fechas.ts'

export const SERIES: Record<Campo, { nombre: string; corto: string; unidad: string; color: string; min: number; max: number; dec: number }> = {
  humedadSuelo: { nombre: 'Humedad del suelo', corto: 'Suelo', unidad: '%', color: '#2f9be0', min: 0, max: 100, dec: 0 },
  temperatura: { nombre: 'Temperatura', corto: 'Temperatura', unidad: '°C', color: '#ef7a4a', min: 0, max: 50, dec: 1 },
  luz: { nombre: 'Luz', corto: 'Luz', unidad: '%', color: '#e3a417', min: 0, max: 100, dec: 0 },
  humedadAire: { nombre: 'Humedad del aire', corto: 'Aire', unidad: '%', color: '#2fa58c', min: 0, max: 100, dec: 0 },
}

interface Punto { t: number; v: number }

// Promedia en cubetas de tiempo para no dibujar miles de puntos
function reducir(lecturas: Lectura[], campo: Campo, cubetas: number): Punto[][] {
  if (!lecturas.length) return []
  const t0 = new Date(lecturas[0].fechaHora).getTime()
  const t1 = new Date(lecturas[lecturas.length - 1].fechaHora).getTime()
  const ancho = Math.max(1, (t1 - t0) / cubetas)
  const sumas = new Map<number, { s: number; n: number; t: number }>()
  for (const l of lecturas) {
    const v = l[campo]
    if (v === null || !Number.isFinite(v)) continue
    const t = new Date(l.fechaHora).getTime()
    const k = Math.floor((t - t0) / ancho)
    const c = sumas.get(k) ?? { s: 0, n: 0, t: 0 }
    c.s += v
    c.n += 1
    c.t += t
    sumas.set(k, c)
  }
  const pts = [...sumas.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => ({ t: c.t / c.n, v: c.s / c.n }))
  // Corta la línea donde no hubo lecturas (ESP32 apagado)
  const hueco = Math.max(5 * 60e3, ancho * 3)
  const tramos: Punto[][] = []
  let actual: Punto[] = []
  for (const p of pts) {
    if (actual.length && p.t - actual[actual.length - 1].t > hueco) {
      tramos.push(actual)
      actual = []
    }
    actual.push(p)
  }
  if (actual.length) tramos.push(actual)
  return tramos
}

interface Props {
  lecturas: Lectura[]
  campo: Campo
  inicio: Date
  fin: Date
}

export default function GraficaTiempo({ lecturas, campo, inicio, fin }: Props) {
  const caja = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(700)
  const [cursor, setCursor] = useState<number | null>(null)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const s = SERIES[campo]
  const H = w > 640 ? 380 : 280
  const m = { izq: 40, der: 18, arr: 16, aba: 30 }
  const tramos = useMemo(() => reducir(lecturas, campo, Math.min(360, Math.max(40, Math.round(w / 3)))), [lecturas, campo, w])
  const t0 = inicio.getTime()
  const t1 = Math.max(fin.getTime(), t0 + 1)
  const x = (t: number) => m.izq + ((t - t0) / (t1 - t0)) * (w - m.izq - m.der)
  const y = (v: number) => m.arr + (1 - (Math.min(s.max, Math.max(s.min, v)) - s.min) / (s.max - s.min)) * (H - m.arr - m.aba)
  const largo = t1 - t0 > 36 * 3600e3
  const nTicks = w < 520 ? 4 : 6
  const ticks: number[] = Array.from({ length: nTicks }, (_v: unknown, i: number) => t0 + ((t1 - t0) * i) / (nTicks - 1))
  const todos = tramos.flat()

  const linea = (p: Punto[]) => p.map((q, i) => `${i ? 'L' : 'M'}${x(q.t).toFixed(1)} ${y(q.v).toFixed(1)}`).join(' ')
  const area = (p: Punto[]) => `${linea(p)} L${x(p[p.length - 1].t).toFixed(1)} ${H - m.aba} L${x(p[0].t).toFixed(1)} ${H - m.aba} Z`

  let cerca: Punto | null = null
  if (cursor !== null && todos.length) {
    cerca = todos.reduce((a, b) => (Math.abs(x(b.t) - cursor) < Math.abs(x(a.t) - cursor) ? b : a))
  }

  return (
    <div className="grafica" ref={caja} onMouseLeave={() => setCursor(null)}
      onMouseMove={(e) => setCursor(e.clientX - e.currentTarget.getBoundingClientRect().left)}>
      {!todos.length ? (
        <div className="vacio">No hay lecturas de {s.nombre.toLowerCase()} en este periodo</div>
      ) : (
        <svg width={w} height={H} role="img" aria-label={`${s.nombre} en el periodo`}>
          <defs>
            <linearGradient id={`g-${campo}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity="0.32" />
              <stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => {
            const v = s.min + (s.max - s.min) * f
            return (
              <g key={f}>
                <line x1={m.izq} x2={w - m.der} y1={y(v)} y2={y(v)} stroke="var(--linea)" />
                <text x={m.izq - 8} y={y(v) + 4} textAnchor="end" className="eje">{v}</text>
              </g>
            )
          })}
          {ticks.map((t, i) => (
            <text key={t} x={x(t)} y={H - 8} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} className="eje">
              {largo ? diaCorto(new Date(t)) : hora(new Date(t))}
            </text>
          ))}
          {tramos.map((p, i) => (p.length > 1 ? <path key={`a${i}`} d={area(p)} fill={`url(#g-${campo})`} /> : null))}
          {tramos.map((p, i) => (p.length > 1 ? <path key={`l${i}`} d={linea(p)} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" /> :
            <circle key={`l${i}`} cx={x(p[0].t)} cy={y(p[0].v)} r="2.5" fill={s.color} />))}
          {cerca && (
            <g>
              <line x1={x(cerca.t)} x2={x(cerca.t)} y1={m.arr} y2={H - m.aba} stroke="var(--texto)" strokeOpacity="0.25" />
              <circle cx={x(cerca.t)} cy={y(cerca.v)} r="6" fill={s.color} stroke="var(--solido)" strokeWidth="2.5" />
            </g>
          )}
        </svg>
      )}
      {cerca && (
        <div className="globo" style={{ left: Math.min(Math.max(x(cerca.t), 70), w - 70), top: Math.max(0, y(cerca.v) - 62) }}>
          <b>{cerca.v.toFixed(s.dec)} {s.unidad}</b>
          <span>{fechaHora(new Date(cerca.t))}</span>
        </div>
      )}
    </div>
  )
}
