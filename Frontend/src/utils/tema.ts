import type { CSSProperties } from 'react'

const mezclar = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const rgb = (c: number[]) => `rgb(${c.join(',')})`

// El cielo de la página sigue la luz que mide la maceta, de noche a día
export function temaPorLuz(luz: number): CSSProperties {
  const t = Math.min(1, Math.max(0, luz / 100))
  const k = t * t * (3 - 2 * t)
  const noche = k < 0.42
  return {
    '--cielo-a': rgb(mezclar([14, 26, 44], [168, 219, 233], k)),
    '--cielo-b': rgb(mezclar([22, 54, 60], [226, 244, 232], k)),
    '--cielo-c': rgb(mezclar([18, 40, 48], [244, 250, 240], k)),
    '--texto': noche ? '#eef4f0' : '#10302a',
    '--texto-suave': noche ? '#a9c2ba' : '#4a6a61',
    '--tarjeta': noche ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.66)',
    '--tarjeta-solida': noche ? '#18323a' : '#ffffff',
    '--borde-tarjeta': noche ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.9)',
    '--linea': noche ? 'rgba(255,255,255,0.12)' : 'rgba(16,48,42,0.10)',
    '--pista': noche ? 'rgba(255,255,255,0.10)' : 'rgba(16,48,42,0.08)',
    '--nube': noche ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.55)',
    '--astro': noche ? '#e9ecf7' : '#ffd66b',
    '--astro-halo': noche ? 'rgba(233,236,247,0.18)' : 'rgba(255,214,107,0.35)',
  } as CSSProperties
}

export const colorTierra = (humedad: number) =>
  rgb(mezclar([178, 142, 100], [82, 56, 40], Math.min(100, Math.max(0, humedad)) / 100))
