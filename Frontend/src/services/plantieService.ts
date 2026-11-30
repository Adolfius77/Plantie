import type { AnimoMascota, Config, Datos, EstadoApi, EstadoSistemaNombre, ResultadoAccion } from '../types/planta.ts'
import { configDemo, datosDemo, modoDemo } from './demoService.ts'
import { enviarJson, pedirJson } from './api.ts'

const ANIMOS: AnimoMascota[] = ['feliz', 'sedienta', 'acalorada', 'sueno', 'ahogada', 'frio', 'refrescada', 'alerta']
const ESTADOS: EstadoSistemaNombre[] = ['init', 'monitoreo', 'riego_auto', 'riego_manual', 'alerta']

function normalizar(api: EstadoApi): Datos {
  const animo = ANIMOS.includes(api.estadoMascota as AnimoMascota) ? (api.estadoMascota as AnimoMascota) : 'alerta'
  const estado = ESTADOS.includes(api.estadoSistema as EstadoSistemaNombre)
    ? (api.estadoSistema as EstadoSistemaNombre)
    : null
  return {
    humedadSuelo: api.humedadSuelo,
    temperatura: api.temperatura,
    humedadAire: api.humedadAire,
    luz: api.luz,
    bombaActiva: api.bombaActiva,
    animo,
    estadoSistema: estado,
  }
}

export interface Estado {
  datos: Datos
  config: Config
}

// GET /api/estado trae lecturas y parámetros en una sola respuesta
export async function obtenerEstado(): Promise<Estado> {
  if (modoDemo) return { datos: datosDemo(), config: configDemo() }
  const api = await pedirJson<EstadoApi>('/api/estado')
  // Valores por defecto por si el ESP32 tiene un programa anterior sin estos campos
  return { datos: normalizar(api), config: { ...api.parametros, umbralAhogo: api.parametros.umbralAhogo ?? 85, tempBaja: api.parametros.tempBaja ?? 12 } }
}

export async function guardarConfig(config: Config): Promise<ResultadoAccion> {
  if (modoDemo) return { ok: true, mensaje: 'Ajustes guardados (demo)' }
  const r = await enviarJson('/api/parametros', config)
  return r.ok ? { ok: true, mensaje: 'Ajustes guardados' } : r
}

export async function solicitarRiego(): Promise<ResultadoAccion> {
  if (modoDemo) return { ok: true, mensaje: 'Riego solicitado (demo)' }
  const r = await enviarJson('/api/regar')
  return r.ok ? { ok: true, mensaje: 'Riego solicitado' } : r
}
