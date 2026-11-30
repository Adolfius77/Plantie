import { useEffect, useRef, useState } from 'react'
import type { Config, PuntoHistorial } from '../types/planta.ts'

type Serie = 'suelo' | 'temperatura' | 'luz'

const SERIES: Record<Serie, { nombre: string; unidad: string; color: string; min: number; max: number }> = {
  suelo: { nombre: 'Suelo', unidad: '%', color: 'var(--c-agua)', min: 0, max: 100 },
  temperatura: { nombre: 'Temperatura', unidad: '°C', color: 'var(--c-calor)', min: 0, max: 50 },
  luz: { nombre: 'Luz', unidad: '%', color: 'var(--c-sol)', min: 0, max: 100 },
}

interface Props {
  puntos: PuntoHistorial[]
  config: Config | null
}

// Curva suave que pasa por todos los puntos
function curva(p: [number, number][]): string {
  if (p.length < 2) return ''
  let d = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i]
    const b = p[i]
    const c = p[i + 1]
    const e = p[i + 2] ?? c
    const c1x = b[0] + (c[0] - a[0]) / 6
    const c1y = b[1] + (c[1] - a[1]) / 6
    const c2x = c[0] - (e[0] - b[0]) / 6
    const c2y = c[1] - (e[1] - b[1]) / 6
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`
  }
  return d
}

export default function GraficaHumedad({ puntos, config }: Props) {
  const [serie, setSerie] = useState<Serie>('suelo')
  const caja = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(600)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const ro = new ResizeObserver(() => setAncho(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const s = SERIES[serie]
  const H = 190
  const m = { izq: 34, der: 54, arr: 14, aba: 24 }
  const w = Math.max(200, ancho)
  const validos = puntos.filter((p) => p[serie] !== null)
  const x = (i: number) => m.izq + (i / Math.max(1, validos.length - 1)) * (w - m.izq - m.der)
  const y = (v: number) => m.arr + (1 - (Math.min(s.max, Math.max(s.min, v)) - s.min) / (s.max - s.min)) * (H - m.arr - m.aba)
  const coords = validos.map((p, i) => [x(i), y(p[serie] as number)] as [number, number])
  const linea = curva(coords)
  const area = coords.length > 1 ? `${linea} L${coords[coords.length - 1][0]} ${H - m.aba} L${coords[0][0]} ${H - m.aba} Z` : ''
  const umbral = serie === 'suelo' ? config?.umbralHumedad : serie === 'luz' ? config?.umbralLuz : config?.tempAlta
  const ultimo = validos.length ? (validos[validos.length - 1][serie] as number) : null
  const marcas = [s.min, (s.min + s.max) / 2, s.max]
  const minutos = validos.length > 1 ? Math.max(1, Math.round((validos[validos.length - 1].t - validos[0].t) / 60000)) : 0

  return (
    <section className="tarjeta" aria-label="Historial reciente">
      <div className="tarjeta-cabecera">
        <div>
          <h2>Historial reciente</h2>
          <p className="nota">{minutos ? `Últimos ${minutos} min de esta sesión` : 'Reuniendo lecturas'}</p>
        </div>
        <div className="segmentos" role="tablist" aria-label="Serie">
          {(Object.keys(SERIES) as Serie[]).map((k) => (
            <button key={k} role="tab" aria-selected={serie === k} className={serie === k ? 'activo' : ''} onClick={() => setSerie(k)}>
              {SERIES[k].nombre}
            </button>
          ))}
        </div>
      </div>
      <div className="grafica" ref={caja}>
        <svg width={w} height={H} role="img" aria-label={`Gráfica de ${s.nombre}`}>
          <defs>
            <linearGradient id="relleno" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity="0.35" />
              <stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {marcas.map((v) => (
            <g key={v}>
              <line x1={m.izq} x2={w - m.der} y1={y(v)} y2={y(v)} stroke="var(--linea)" />
              <text x={m.izq - 8} y={y(v) + 4} textAnchor="end" className="eje">{v}</text>
            </g>
          ))}
          {umbral !== undefined && (
            <g>
              <line x1={m.izq} x2={w - m.der} y1={y(umbral)} y2={y(umbral)} stroke="var(--texto)" strokeOpacity="0.55" strokeDasharray="5 5" />
              <text x={m.izq + 6} y={y(umbral) - 6} className="eje">Umbral {Math.round(umbral)} {s.unidad}</text>
            </g>
          )}
          {area && <path d={area} fill="url(#relleno)" />}
          {linea && <path d={linea} fill="none" stroke={s.color} strokeWidth="3" strokeLinecap="round" />}
          {coords.length > 0 && ultimo !== null && (
            <g>
              <circle cx={coords[coords.length - 1][0]} cy={coords[coords.length - 1][1]} r="9" fill={s.color} opacity="0.2" />
              <circle cx={coords[coords.length - 1][0]} cy={coords[coords.length - 1][1]} r="5" fill={s.color} stroke="var(--tarjeta-solida)" strokeWidth="2" />
              <text x={coords[coords.length - 1][0] + 10} y={coords[coords.length - 1][1] + 5} className="eje fuerte">
                {serie === 'temperatura' ? ultimo.toFixed(1) : Math.round(ultimo)} {s.unidad}
              </text>
            </g>
          )}
        </svg>
      </div>
    </section>
  )
}
