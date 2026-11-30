import type { Lectura } from '../types/lectura.ts'
import { ESTADOS } from '../utils/estadisticas.ts'
import { fechaHora } from '../utils/fechas.ts'

const fmt = (v: number | null, d = 0) => (v === null ? '–' : v.toFixed(d))

export default function TablaLecturas({ lecturas }: { lecturas: Lectura[] }) {
  const ultimas = lecturas.slice(-50).reverse()
  return (
    <section className="tarjeta">
      <div className="cabecera">
        <h2>Últimas lecturas del periodo</h2>
        <p className="nota">{lecturas.length ? `Mostrando ${ultimas.length} de ${lecturas.length.toLocaleString('es-MX')}` : 'Sin lecturas'}</p>
      </div>
      <div className="scroll tabla-alta">
        <table className="stack">
          <thead>
            <tr>
              <th>Fecha y hora</th>
              <th className="num">Suelo</th>
              <th className="num">Temp.</th>
              <th className="num">Aire</th>
              <th className="num">Luz</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {ultimas.map((l) => {
              const e = ESTADOS.find((x) => x.id === l.estadoMascota)
              return (
                <tr key={l.id}>
                  <td data-l="Fecha">{fechaHora(new Date(l.fechaHora))}</td>
                  <td data-l="Suelo" className="num">{fmt(l.humedadSuelo)} %</td>
                  <td data-l="Temperatura" className="num">{fmt(l.temperatura, 1)} °C</td>
                  <td data-l="Aire" className="num">{fmt(l.humedadAire)} %</td>
                  <td data-l="Luz" className="num">{fmt(l.luz)} %</td>
                  <td data-l="Estado">
                    <span className="chip" style={{ background: e?.color ?? '#888' }}>{e?.nombre ?? l.estadoMascota}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
