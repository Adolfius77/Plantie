import { useEffect, useMemo, useState } from 'react'
import GraficaTiempo, { SERIES } from './components/GraficaTiempo.tsx'
import ResumenEstados from './components/ResumenEstados.tsx'
import TablaLecturas from './components/TablaLecturas.tsx'
import { useHistorial, useUltima } from './hooks/useHistorial.ts'
import { modoDemo } from './services/demo.ts'
import type { Campo, Rango } from './types/lectura.ts'
import { ESTADOS, resumir } from './utils/estadisticas.ts'
import { diaCorto, fechaHora, haceCuanto, hora, paraInput, rangosRapidos } from './utils/fechas.ts'

function calcularRango(id: string): Rango {
  const fin = new Date()
  const r = rangosRapidos().find((x) => x.id === id) ?? rangosRapidos()[3]
  const inicio = r.ms === 'hoy' ? new Date(fin.getFullYear(), fin.getMonth(), fin.getDate()) : new Date(fin.getTime() - r.ms)
  return { id: r.id, nombre: r.nombre, inicio, fin }
}

function Marca() {
  return (
    <svg viewBox="0 0 40 40" className="marca" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="#2c8088" />
      <path d="M20 31 V18" stroke="#eaf7ee" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 21 C14 21 10 17 10 11 C16 11 20 15 20 21Z" fill="#9be07b" />
      <path d="M20 18 C26 18 30 14 30 8 C24 8 20 12 20 18Z" fill="#6cc986" />
    </svg>
  )
}

const f = (v: number | null, d = 0) => (v === null ? '–' : v.toFixed(d))

export default function App() {
  const [rango, setRango] = useState<Rango>(() => calcularRango('24h'))
  const [personal, setPersonal] = useState({ inicio: paraInput(new Date(Date.now() - 3 * 3600e3)), fin: paraInput(new Date()) })
  const [campo, setCampo] = useState<Campo>('humedadSuelo')
  const enVivo = rango.id !== 'personal'
  const { ultima, error: errorUltima, cargada } = useUltima()
  const { lecturas, cargando, error } = useHistorial(rango, enVivo)

  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const res = useMemo(
    () => ({
      suelo: resumir(lecturas, 'humedadSuelo'),
      temp: resumir(lecturas, 'temperatura'),
      luz: resumir(lecturas, 'luz'),
      aire: resumir(lecturas, 'humedadAire'),
    }),
    [lecturas],
  )

  const tUltima = ultima ? new Date(ultima.fechaHora).getTime() : null
  const recolectorVivo = tUltima !== null && ahora - tUltima < 60e3
  const estadoUltima = ESTADOS.find((e) => e.id === ultima?.estadoMascota)
  const finGrafica = enVivo ? new Date(ahora) : rango.fin

  return (
    <div className="app">
      <header className="encabezado">
        <div className="marca-grupo">
          <Marca />
          <div>
            <h1>Historial de Planti</h1>
            <p className="nota">Lecturas guardadas en MySQL por el recolector{modoDemo ? ', datos de demostración' : ''}</p>
          </div>
        </div>
        <p className={`estado-conexion ${errorUltima ? 'caida' : recolectorVivo ? 'viva' : ''}`}>
          <span className="luz" />
          {errorUltima ? 'Sin base de datos' : !cargada ? 'Conectando' : tUltima === null ? 'Sin lecturas todavía' : recolectorVivo ? 'Recibiendo lecturas' : `Última lectura ${haceCuanto(ahora - tUltima)}`}
        </p>
      </header>

      {errorUltima && (
        <div className="aviso error">No se pudo consultar la base de datos ({errorUltima}). Revisa que MySQL esté encendido y que el archivo .env tenga los datos correctos.</div>
      )}

      <section className="ultima tarjeta">
        <div className="ultima-titulo">
          <span className="nota">Última lectura guardada</span>
          <b>{ultima ? fechaHora(new Date(ultima.fechaHora)) : '–'}</b>
          {estadoUltima && <span className="chip" style={{ background: estadoUltima.color }}>{estadoUltima.nombre}</span>}
        </div>
        <div className="ultima-valores">
          <div><span>Suelo</span><b>{f(ultima?.humedadSuelo ?? null)}<small> %</small></b></div>
          <div><span>Temperatura</span><b>{f(ultima?.temperatura ?? null, 1)}<small> °C</small></b></div>
          <div><span>Aire</span><b>{f(ultima?.humedadAire ?? null)}<small> %</small></b></div>
          <div><span>Luz</span><b>{f(ultima?.luz ?? null)}<small> %</small></b></div>
        </div>
      </section>

      <section className="filtros tarjeta" aria-label="Periodo">
        <div className="segmentos" role="radiogroup" aria-label="Periodo rápido">
          {rangosRapidos().map((r) => (
            <button key={r.id} role="radio" aria-checked={rango.id === r.id} className={rango.id === r.id ? 'activo' : ''}
              onClick={() => setRango(calcularRango(r.id))}>{r.nombre}</button>
          ))}
        </div>
        <form className="personal" onSubmit={(e) => {
          e.preventDefault()
          const inicio = new Date(personal.inicio)
          const fin = new Date(personal.fin)
          if (!(inicio < fin)) return
          setRango({ id: 'personal', nombre: 'Personalizado', inicio, fin })
        }}>
          <label>Desde<input id="desde" type="datetime-local" value={personal.inicio} onChange={(e) => setPersonal({ ...personal, inicio: e.target.value })} /></label>
          <label>Hasta<input id="hasta" type="datetime-local" value={personal.fin} onChange={(e) => setPersonal({ ...personal, fin: e.target.value })} /></label>
          <button type="submit" className={rango.id === 'personal' ? 'activo' : ''}>Consultar</button>
        </form>
      </section>

      {error && <div className="aviso error">No se pudo cargar el historial ({error}).</div>}

      <main className="rejilla">
        <section className="tarjeta grafica-tarjeta">
          <div className="cabecera">
            <div>
              <h2>{SERIES[campo].nombre}</h2>
              <p className="nota">
                {cargando ? 'Cargando lecturas' : `${lecturas.length.toLocaleString('es-MX')} lecturas, ${rango.inicio.getDate() === finGrafica.getDate() ? `de ${hora(rango.inicio)} a ${hora(finGrafica)}` : `del ${diaCorto(rango.inicio)} al ${diaCorto(finGrafica)}`}`}
              </p>
            </div>
            <div className="segmentos chicos" role="tablist" aria-label="Variable">
              {(Object.keys(SERIES) as Campo[]).map((k) => (
                <button key={k} role="tab" aria-selected={campo === k} className={campo === k ? 'activo' : ''} onClick={() => setCampo(k)}>
                  <span className="punto" style={{ background: SERIES[k].color }} />
                  {SERIES[k].corto}
                </button>
              ))}
            </div>
          </div>
          <GraficaTiempo lecturas={lecturas} campo={campo} inicio={rango.inicio} fin={finGrafica} />
        </section>

        <div className="kpis">
          <article className="tarjeta kpi">
            <span className="nota">Suelo promedio</span>
            <b style={{ color: SERIES.humedadSuelo.color }}>{f(res.suelo.promedio)}<small> %</small></b>
            <span className="rango">{f(res.suelo.minimo)} a {f(res.suelo.maximo)} %</span>
          </article>
          <article className="tarjeta kpi">
            <span className="nota">Temperatura promedio</span>
            <b style={{ color: SERIES.temperatura.color }}>{f(res.temp.promedio, 1)}<small> °C</small></b>
            <span className="rango">{f(res.temp.minimo, 1)} a {f(res.temp.maximo, 1)} °C</span>
          </article>
          <article className="tarjeta kpi">
            <span className="nota">Luz promedio</span>
            <b style={{ color: SERIES.luz.color }}>{f(res.luz.promedio)}<small> %</small></b>
            <span className="rango">{f(res.luz.minimo)} a {f(res.luz.maximo)} %</span>
          </article>
          <article className="tarjeta kpi">
            <span className="nota">Humedad del aire</span>
            <b style={{ color: SERIES.humedadAire.color }}>{f(res.aire.promedio)}<small> %</small></b>
            <span className="rango">{f(res.aire.minimo)} a {f(res.aire.maximo)} %</span>
          </article>
        </div>

        <ResumenEstados lecturas={lecturas} />
        <TablaLecturas lecturas={lecturas} />
      </main>

      <footer className="pie">Planti, subsistema de consulta. Sistemas Empotrados, ITSON</footer>
    </div>
  )
}
