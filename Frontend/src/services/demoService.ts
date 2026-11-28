import type {Config , Datos, PuntoHistorial} from '../types/planta.ts';

const escenaSolicitada = new URLSearchParams(window.location.search).get('demo')

export const modoDemo = escenaSolicitada === null;

const ESCENAS: Record<string, Datos> = {
  feliz: { humedad_suelo: 58, temperatura: 26.5, humedad_aire: 48, luz: 85, bomba: 'off', estado: 'MONITOREANDO', animo: 'Feliz' },
  sedienta: { humedad_suelo: 18, temperatura: 27, humedad_aire: 44, luz: 80, bomba: 'off', estado: 'MONITOREANDO', animo: 'Sedienta' },
  calor: { humedad_suelo: 52, temperatura: 38, humedad_aire: 30, luz: 95, bomba: 'off', estado: 'MONITOREANDO', animo: 'Acalorada' },
  sueno: { humedad_suelo: 55, temperatura: 22, humedad_aire: 56, luz: 8, bomba: 'off', estado: 'MONITOREANDO', animo: 'Con sueno' },
  regando: { humedad_suelo: 26, temperatura: 27, humedad_aire: 46, luz: 78, bomba: 'on', estado: 'REGANDO', animo: 'Sedienta' },
}
const CONFIG_DEMO: Config = { umbral_humedad: 30, tiempo_riego: 5, umbral_luz: 20, temp_alta: 35, modo_automatico: true }

const ruido = () => (Math.random() - 0.5) * 2
const escena = () => ESCENAS[escenaSolicitada ?? ''] ?? ESCENAS.feliz

export function datosDemo(): Datos {
    const e = escena()
    return {
        ...e,
        humedad_suelo: e.humedad_suelo + ruido(),
        temperatura: e.temperatura + ruido(),
        humedad_aire: e.humedad_aire + ruido(),
        luz: e.luz + ruido(),
    }
}

export const configDemo = (): Config => ({ ...CONFIG_DEMO })

export function historialDemo(cantidad = 50): PuntoHistorial[] {
  if (!modoDemo) return []
  const e = escena()
  return Array.from({ length: cantidad }, (_, i) => {
    const avance = i / (cantidad - 1)
    if (escenaSolicitada === 'regando') {
      const riego = i >= cantidad - 8
      const suelo = riego ? 22 + (i - (cantidad - 8)) * 0.6 : 44 - avance * 26
      return { suelo: suelo + ruido(), regando: riego }
    }
    const deriva = escenaSolicitada === 'sedienta' ? 26 : 3
    return { suelo: e.humedad_suelo + deriva * (1 - avance) + ruido(), regando: false }
  })
}


