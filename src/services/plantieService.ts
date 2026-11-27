import type { Config, Datos } from '../types/planta.ts';
import { modoDemo, configDemo, datosDemo } from './demoService.ts';

async function pedirJson<T>(ruta: string): Promise<T> {
  const respuesta = await fetch(ruta)
  if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`)
  return respuesta.json()
}

export const obtenerDatos = (): Promise<Datos> =>
  modoDemo ? Promise.resolve(datosDemo()) : pedirJson<Datos>('/api/datos')

export const obtenerConfig = (): Promise<Config> =>
  modoDemo ? Promise.resolve(configDemo()) : pedirJson<Config>('/api/config')

export async function guardarConfig(config: Config): Promise<boolean> {
  if (modoDemo) return true
  const cuerpo = new URLSearchParams({
    umbral_humedad: String(config.umbral_humedad),
    tiempo_riego: String(config.tiempo_riego),
    umbral_luz: String(config.umbral_luz),
    temp_alta: String(config.temp_alta),
    modo_auto: config.modo_automatico ? '1' : '0',
  })
  const respuesta = await fetch('/api/config', { method: 'POST', body: cuerpo })
  return respuesta.ok
}

export async function solicitarRiego(): Promise<boolean> {
  if (modoDemo) return true
  const respuesta = await fetch('/api/riego', { method: 'POST' })
  return respuesta.ok
}
