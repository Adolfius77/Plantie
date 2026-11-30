import type { Campo, Lectura } from '../types/lectura.ts'

export interface Resumen {
  promedio: number | null
  minimo: number | null
  maximo: number | null
}

export function resumir(lecturas: Lectura[], campo: Campo): Resumen {
  const v = lecturas.map((l) => l[campo]).filter((x): x is number => x !== null && Number.isFinite(x))
  if (!v.length) return { promedio: null, minimo: null, maximo: null }
  let s = 0
  let mn = Infinity
  let mx = -Infinity
  for (const x of v) {
    s += x
    if (x < mn) mn = x
    if (x > mx) mx = x
  }
  return { promedio: s / v.length, minimo: mn, maximo: mx }
}

export const ESTADOS = [
  { id: 'feliz', nombre: 'Feliz', color: '#5cbf74' },
  { id: 'sedienta', nombre: 'Sedienta', color: '#2f9be0' },
  { id: 'acalorada', nombre: 'Acalorada', color: '#ef7a4a' },
  { id: 'sueno', nombre: 'Con sueño', color: '#6f78d6' },
  { id: 'ahogada', nombre: 'Ahogada', color: '#2a6fd6' },
  { id: 'frio', nombre: 'Con frío', color: '#5bb4d8' },
  { id: 'refrescada', nombre: 'Refrescada', color: '#2fb7a3' },
  { id: 'alerta', nombre: 'En alerta', color: '#e2524a' },
]

// Tiempo en cada estado, sumando el tiempo hasta la siguiente lectura
// Los huecos de más de 5 minutos (ESP32 apagado) no se cuentan
export function tiempoPorEstado(lecturas: Lectura[]): { id: string; ms: number }[] {
  const tot: Record<string, number> = {}
  for (let i = 0; i < lecturas.length - 1; i++) {
    const a = new Date(lecturas[i].fechaHora).getTime()
    const b = new Date(lecturas[i + 1].fechaHora).getTime()
    const d = b - a
    if (d <= 0 || d > 5 * 60e3) continue
    const e = lecturas[i].estadoMascota
    tot[e] = (tot[e] ?? 0) + d
  }
  return ESTADOS.map((e) => ({ id: e.id, ms: tot[e.id] ?? 0 }))
}
