import { useEffect, useRef, useState } from 'react'
import EstadoSistema from './components/EstadoSistema.tsx'
import GraficaHumedad from './components/GraficaHumedad.tsx'
import MacetaMascota from './components/MacetaMascota.tsx'
import PanelAjustes from './components/PanelAjustes.tsx'
import PanelSensores from './components/PanelSensores.tsx'
import { usePlantiConfig } from './hooks/usePlantiConfig.ts'
import { usePlantieData } from './hooks/usePlantieData.ts'
import { modoDemo } from './services/demoService.ts'
import type { AnimoMascota } from './types/planta.ts'
import { temaPorLuz } from './utils/tema.ts'
import { duracion, haceCuanto } from './utils/tiempo.ts'

const FRASES: Record<AnimoMascota, string> = {
  feliz: 'Todo bien por aquí',
  sedienta: 'Tengo sed, ¿me das agua?',
  acalorada: 'Uf, hace demasiado calor',
  sueno: 'Está oscurito, tengo sueño',
  ahogada: '¡Glu glu! Me sobra agua',
  frio: 'Brrr, qué frío hace',
  refrescada: '¡Ahhh, qué rico!',
  alerta: 'Algo anda mal con mis sensores',
}

const NOMBRE_ANIMO: Record<AnimoMascota, string> = {
  feliz: 'Feliz',
  sedienta: 'Sedienta',
  acalorada: 'Acalorada',
  sueno: 'Con sueño',
  ahogada: 'Ahogada',
  frio: 'Con frío',
  refrescada: 'Refrescada',
  alerta: 'En alerta',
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

export default function App() {
  const { datos, configRemota, historial, sinConexion, ultimaLectura } = usePlantieData()
  const { config, mensaje, enviando, cambiarCampo, guardarAjustes, regarAhora } = usePlantiConfig(configRemota)

  // Reloj para los textos "hace X s"
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const regando = datos?.bombaActiva ?? false
  const animo: AnimoMascota = datos?.animo ?? 'feliz'

  // Desde cuándo está en el ánimo actual
  const desde = useRef<{ animo: AnimoMascota | null; t: number }>({ animo: null, t: Date.now() })
  if (datos && desde.current.animo !== animo) desde.current = { animo, t: Date.now() }
  const enEsteAnimo = ahora - desde.current.t

  const frase = sinConexion ? 'No encuentro mi maceta' : regando ? '¡Gracias por el agua!' : datos ? FRASES[animo] : 'Despertando…'

  const aviso = sinConexion
    ? { tipo: 'error', texto: 'Sin conexión con la maceta. Revisa que el ESP32 esté encendido y en la misma red.' }
    : animo === 'alerta' && datos
      ? { tipo: 'error', texto: 'El DHT11 no responde. Revisa su cable de datos en el GPIO4.' }
      : animo === 'sedienta' && datos
        ? { tipo: 'aviso', texto: `Planti tiene sed desde hace ${duracion(enEsteAnimo)}. Riégala un poco.` }
        : animo === 'acalorada' && datos
          ? { tipo: 'aviso', texto: 'Hace demasiado calor. Muévela a un lugar con sombra.' }
          : animo === 'ahogada' && datos
            ? { tipo: 'aviso', texto: 'La tierra tiene demasiada agua. Deja de regarla un tiempo para que no se pudran las raíces.' }
            : animo === 'frio' && datos
              ? { tipo: 'aviso', texto: 'Hace mucho frío para Planti. Llévala a un lugar más templado.' }
              : null

  // El ESP32 solo acepta riego manual en monitoreo y con el DHT11 respondiendo
  const puedeRegar =
    !sinConexion && datos !== null && !regando && datos.temperatura !== null &&
    (datos.estadoSistema === null || datos.estadoSistema === 'monitoreo')

  const cfg = config ?? configRemota

  return (
    <div className={`app ${sinConexion ? 'desconectada' : ''}`} style={temaPorLuz(datos?.luz ?? 80)}>
      <div className="cielo" aria-hidden="true">
        <span className="astro" />
        <span className="nube n1" />
        <span className="nube n2" />
      </div>

      <header className="encabezado">
        <div className="marca-grupo">
          <Marca />
          <div>
            <h1>Planti</h1>
            <p className="nota">Maceta inteligente{modoDemo ? ', modo demostración' : ''}</p>
          </div>
        </div>
        <p className={`conexion ${sinConexion ? 'caida' : datos ? 'viva' : ''}`}>
          <span className="luz-conexion" />
          {sinConexion ? 'Sin conexión' : ultimaLectura ? `En vivo, ${haceCuanto(ahora - ultimaLectura)}` : 'Conectando'}
        </p>
      </header>

      <main className="rejilla">
        <section className="heroe tarjeta" aria-label="Estado de ánimo">
          <div className="heroe-arriba">
            <span className={`chip animo-chip a-${regando ? 'regando' : animo}`}>{regando ? 'Recibiendo agua' : NOMBRE_ANIMO[animo]}</span>
            {datos && !sinConexion && <span className="nota">desde hace {duracion(enEsteAnimo)}</span>}
          </div>
          <p className="burbuja">{frase}</p>
          <MacetaMascota animo={animo} regando={regando} humedadSuelo={datos?.humedadSuelo ?? 50} />
        </section>

        <div className="columna">
          {aviso && <div className={`aviso ${aviso.tipo}`} role="alert">{aviso.texto}</div>}
          <PanelSensores datos={datos} config={cfg} historial={historial} />
          <GraficaHumedad puntos={historial} config={cfg} />
          <div className="par">
            <EstadoSistema estado={sinConexion ? null : datos?.estadoSistema ?? null} conectado={!sinConexion} />
          </div>
          <PanelAjustes config={config} onCambio={cambiarCampo} onGuardar={guardarAjustes} onRegar={regarAhora}
            puedeRegar={puedeRegar} enviando={enviando} mensaje={mensaje} />
        </div>
      </main>

      <footer className="pie">Planti, Sistemas Empotrados, ITSON</footer>
    </div>
  )
}
