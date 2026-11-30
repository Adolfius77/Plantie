import type { EstadoSistemaNombre } from '../types/planta.ts'

// Estados de la máquina de estados de MainApp/Planti_ESP32.ino
const PASOS: { claves: EstadoSistemaNombre[]; nombre: string }[] = [
  { claves: ['init'], nombre: 'Iniciando' },
  { claves: ['monitoreo'], nombre: 'Monitoreando' },
  { claves: ['riego_auto', 'riego_manual'], nombre: 'Regando' },
  { claves: ['alerta'], nombre: 'Alerta' },
]

const DETALLE: Record<EstadoSistemaNombre, string> = {
  init: 'Arrancando el sistema',
  monitoreo: 'Leyendo los sensores cada 2 segundos',
  riego_auto: 'Riego automático en curso',
  riego_manual: 'Riego manual en curso',
  alerta: 'El DHT11 no responde, revisa su conexión',
}

interface Props {
  estado: EstadoSistemaNombre | null
  conectado: boolean
}

export default function EstadoSistema({ estado, conectado }: Props) {
  return (
    <section className="tarjeta estado" aria-label="Estado del sistema">
      <div className="tarjeta-cabecera">
        <h2>Máquina de estados</h2>
        <p className="nota">{!conectado ? 'Sin conexión con la maceta' : estado ? DETALLE[estado] : 'Conectado a la maceta'}</p>
      </div>
      <ol className="pasos">
        {PASOS.map((p) => {
          const activo = estado !== null && p.claves.includes(estado)
          return (
            <li key={p.nombre} className={`${activo ? 'activo' : ''} ${p.nombre === 'Alerta' ? 'paso-alerta' : ''}`} aria-current={activo ? 'step' : undefined}>
              <span className="punto" />
              <span>{p.nombre}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
