import type { Config } from '../types/planta.ts'

// Rangos típicos de referencia para plantas de interior
export interface Perfil {
  id: string
  nombre: string
  detalle: string
  valores: Pick<Config, 'umbralHumedad' | 'umbralLuz' | 'tempAlta' | 'umbralAhogo' | 'tempBaja'>
}

export const PERFILES: Perfil[] = [
  { id: 'cactus', nombre: 'Cactus', detalle: 'Poca agua, mucho sol', valores: { umbralHumedad: 12, umbralLuz: 45, tempAlta: 40, umbralAhogo: 60, tempBaja: 8 } },
  { id: 'suculenta', nombre: 'Suculenta', detalle: 'Riego espaciado', valores: { umbralHumedad: 20, umbralLuz: 35, tempAlta: 36, umbralAhogo: 70, tempBaja: 10 } },
  { id: 'albahaca', nombre: 'Albahaca', detalle: 'Tierra siempre húmeda', valores: { umbralHumedad: 45, umbralLuz: 30, tempAlta: 32, umbralAhogo: 88, tempBaja: 12 } },
  { id: 'helecho', nombre: 'Helecho', detalle: 'Húmedo y a la sombra', valores: { umbralHumedad: 55, umbralLuz: 12, tempAlta: 28, umbralAhogo: 92, tempBaja: 13 } },
]

export function perfilActual(c: Config | null): string | null {
  if (!c) return null
  const p = PERFILES.find(
    (p) => p.valores.umbralHumedad === c.umbralHumedad && p.valores.umbralLuz === c.umbralLuz && p.valores.tempAlta === Math.round(c.tempAlta) &&
      p.valores.umbralAhogo === c.umbralAhogo && p.valores.tempBaja === Math.round(c.tempBaja),
  )
  return p ? p.id : null
}
