import type { Config, Datos, PuntoHistorial } from '../types/planta.ts'

// Con ?demo=sedienta la página funciona sin el ESP32.
// Escenas feliz, sedienta, calor, sueno, regando, ahogada, frio, refrescada y alerta.
const escenaSolicitada = new URLSearchParams(window.location.search).get('demo')

export const modoDemo = escenaSolicitada !== null

const ESCENAS: Record<string, Datos> = {
  feliz: { humedadSuelo: 58, temperatura: 26.5, humedadAire: 48, luz: 85, bombaActiva: false, animo: 'feliz', estadoSistema: 'monitoreo' },
  sedienta: { humedadSuelo: 18, temperatura: 27, humedadAire: 44, luz: 80, bombaActiva: false, animo: 'sedienta', estadoSistema: 'monitoreo' },
  calor: { humedadSuelo: 52, temperatura: 38, humedadAire: 30, luz: 95, bombaActiva: false, animo: 'acalorada', estadoSistema: 'monitoreo' },
  sueno: { humedadSuelo: 55, temperatura: 22, humedadAire: 56, luz: 8, bombaActiva: false, animo: 'sueno', estadoSistema: 'monitoreo' },
  regando: { humedadSuelo: 26, temperatura: 27, humedadAire: 46, luz: 78, bombaActiva: true, animo: 'sedienta', estadoSistema: 'riego_auto' },
  ahogada: { humedadSuelo: 93, temperatura: 24, humedadAire: 62, luz: 70, bombaActiva: false, animo: 'ahogada', estadoSistema: 'monitoreo' },
  frio: { humedadSuelo: 50, temperatura: 9.5, humedadAire: 58, luz: 60, bombaActiva: false, animo: 'frio', estadoSistema: 'monitoreo' },
  refrescada: { humedadSuelo: 64, temperatura: 25, humedadAire: 50, luz: 82, bombaActiva: false, animo: 'refrescada', estadoSistema: 'monitoreo' },
  alerta: { humedadSuelo: 45, temperatura: null, humedadAire: null, luz: 70, bombaActiva: false, animo: 'alerta', estadoSistema: 'alerta' },
}

const CONFIG_DEMO: Config = { umbralHumedad: 30, tiempoRiego: 5, umbralLuz: 20, tempAlta: 35, umbralAhogo: 85, tempBaja: 12, modoAuto: true }

const ruido = () => (Math.random() - 0.5) * 2
const escena = () => ESCENAS[escenaSolicitada ?? ''] ?? ESCENAS.feliz

export function datosDemo(): Datos {
  const e = escena()
  return {
    ...e,
    humedadSuelo: Math.round(e.humedadSuelo + ruido()),
    temperatura: e.temperatura === null ? null : e.temperatura + ruido() / 2,
  }
}

export const configDemo = (): Config => ({ ...CONFIG_DEMO })

export function historialDemo(cantidad = 50): PuntoHistorial[] {
  if (!modoDemo) return []
  const e = escena()
  const ahora = Date.now()
  return Array.from({ length: cantidad }, (_, i) => {
    const avance = i / (cantidad - 1)
    const t = ahora - (cantidad - i) * 2000
    const temperatura = e.temperatura === null ? null : e.temperatura - 1.5 * (1 - avance) + ruido() / 3
    const luz = Math.max(0, Math.min(100, e.luz - 6 * (1 - avance) + ruido()))
    if (escenaSolicitada === 'regando') {
      const riego = i >= cantidad - 8
      const suelo = riego ? 22 + (i - (cantidad - 8)) * 0.6 : 44 - avance * 26
      return { t, suelo: suelo + ruido(), temperatura, luz, regando: riego }
    }
    const deriva = escenaSolicitada === 'sedienta' ? 26 : 3
    return { t, suelo: e.humedadSuelo + deriva * (1 - avance) + ruido(), temperatura, luz, regando: false }
  })
}
