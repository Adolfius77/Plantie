import type { Config } from '../types/planta.ts'
import { PERFILES, perfilActual } from '../utils/perfiles.ts'

interface DeslizadorProps {
  etiqueta: string
  valor: number
  min: number
  max: number
  unidad: string
  color: string
  onCambio: (v: number) => void
}

function Deslizador({ etiqueta, valor, min, max, unidad, color, onCambio }: DeslizadorProps) {
  const pct = ((valor - min) / (max - min)) * 100
  return (
    <label className="ajuste">
      <span className="ajuste-cabecera">
        {etiqueta}
        <b>{valor} {unidad}</b>
      </span>
      <input type="range" min={min} max={max} value={valor} style={{ ['--pct' as string]: `${pct}%`, ['--color' as string]: color }}
        onChange={(e) => onCambio(Number(e.target.value))} />
    </label>
  )
}

interface Props {
  config: Config | null
  onCambio: <K extends keyof Config>(clave: K, valor: Config[K]) => void
  onGuardar: () => void
  onRegar: () => void
  puedeRegar: boolean
  enviando: boolean
  mensaje: string
}

// BOMBA PENDIENTE. Cuando la bomba esté conectada, agregar onRegar y puedeRegar a esta lista
// y descomentar el interruptor, la duración del riego y el botón de regar.
export default function PanelAjustes({ config, onCambio, onGuardar, enviando, mensaje }: Props) {
  const actual = perfilActual(config)
  return (
    <section className="tarjeta" aria-label="Ajustes">
      <div className="tarjeta-cabecera">
        <h2>Cuidados de Planti</h2>
        <p className="nota">Elige el tipo de planta o ajusta cada valor</p>
      </div>
      {config ? (
        <>
          <div className="perfiles" role="radiogroup" aria-label="Tipo de planta">
            {PERFILES.map((p) => (
              <button key={p.id} role="radio" aria-checked={actual === p.id} className={actual === p.id ? 'activo' : ''}
                onClick={() => {
                  onCambio('umbralHumedad', p.valores.umbralHumedad)
                  onCambio('umbralLuz', p.valores.umbralLuz)
                  onCambio('tempAlta', p.valores.tempAlta)
                  onCambio('umbralAhogo', p.valores.umbralAhogo)
                  onCambio('tempBaja', p.valores.tempBaja)
                }}>
                <b>{p.nombre}</b>
                <span>{p.detalle}</span>
              </button>
            ))}
          </div>
          {/* BOMBA PENDIENTE
          <label className="ajuste interruptor">
            <span>Riego automático</span>
            <input type="checkbox" role="switch" checked={config.modoAuto} onChange={(e) => onCambio('modoAuto', e.target.checked)} />
          </label>
          */}
          <Deslizador etiqueta="Sedienta cuando el suelo baje de" valor={config.umbralHumedad} min={0} max={100} unidad="%" color="var(--c-agua)" onCambio={(v) => onCambio('umbralHumedad', v)} />
          {/* BOMBA PENDIENTE
          <Deslizador etiqueta="Duración de cada riego" valor={config.tiempoRiego} min={1} max={60} unidad="s" color="var(--c-agua)" onCambio={(v) => onCambio('tiempoRiego', v)} />
          */}
          <Deslizador etiqueta="Con sueño cuando la luz baje de" valor={config.umbralLuz} min={0} max={100} unidad="%" color="var(--c-sol)" onCambio={(v) => onCambio('umbralLuz', v)} />
          <Deslizador etiqueta="Con demasiada agua desde" valor={config.umbralAhogo} min={40} max={100} unidad="%" color="var(--c-agua)" onCambio={(v) => onCambio('umbralAhogo', v)} />
          <Deslizador etiqueta="Acalorada desde" valor={Math.round(config.tempAlta)} min={10} max={60} unidad="°C" color="var(--c-calor)" onCambio={(v) => onCambio('tempAlta', v)} />
          <Deslizador etiqueta="Con frío por debajo de" valor={Math.round(config.tempBaja)} min={-5} max={25} unidad="°C" color="var(--c-frio)" onCambio={(v) => onCambio('tempBaja', v)} />
          <div className="botones">
            <button className="primario" onClick={onGuardar} disabled={enviando}>{enviando ? 'Guardando' : 'Guardar en la maceta'}</button>
            {/* BOMBA PENDIENTE
            <button className="secundario" onClick={onRegar} disabled={!puedeRegar || enviando}>
              {puedeRegar ? 'Regar ahora' : 'Planti no puede regar ahora'}
            </button>
            */}
          </div>
          <p className="mensaje" role="status">{mensaje}</p>
        </>
      ) : (
        <p className="nota">Cargando ajustes</p>
      )}
    </section>
  )
}
