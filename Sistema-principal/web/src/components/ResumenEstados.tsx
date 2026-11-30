import type { Lectura } from '../types/lectura.ts'
import { ESTADOS, tiempoPorEstado } from '../utils/estadisticas.ts'
import { duracion } from '../utils/fechas.ts'

export default function ResumenEstados({ lecturas }: { lecturas: Lectura[] }) {
  const tiempos = tiempoPorEstado(lecturas)
  const total = tiempos.reduce((s, t) => s + t.ms, 0)
  const feliz = total ? Math.round(((tiempos.find((t) => t.id === 'feliz')?.ms ?? 0) / total) * 100) : 0

  return (
    <section className="tarjeta estados">
      <div className="cabecera">
        <h2>Cómo se sintió Planti</h2>
        <p className="nota">{total ? `Feliz el ${feliz} % del tiempo registrado` : 'Sin tiempo registrado en este periodo'}</p>
      </div>
      <div className="barra-estados" aria-hidden="true">
        {tiempos.filter((t) => t.ms > 0).map((t) => {
          const e = ESTADOS.find((x) => x.id === t.id)!
          return <span key={t.id} style={{ flexGrow: t.ms, background: e.color }} />
        })}
      </div>
      <ul className="leyenda">
        {tiempos.map((t) => {
          const e = ESTADOS.find((x) => x.id === t.id)!
          const pct = total ? Math.round((t.ms / total) * 100) : 0
          return (
            <li key={t.id} className={t.ms ? '' : 'apagado'}>
              <span className="punto" style={{ background: e.color }} />
              <span className="nombre">{e.nombre}</span>
              <span className="dur">{t.ms ? duracion(t.ms) : 'nada'}</span>
              <b>{pct} %</b>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
