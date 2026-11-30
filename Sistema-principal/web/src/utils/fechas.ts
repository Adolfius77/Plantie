const p = (n: number) => String(n).padStart(2, '0')

// MySQL guarda la hora local sin zona, así que se manda igual
export function fechaLocalIso(d: Date): string {
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export const paraInput = (d: Date) => fechaLocalIso(d).slice(0, 16)

export const hora = (d: Date) => `${p(d.getHours())}:${p(d.getMinutes())}`

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export const diaCorto = (d: Date) => `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`

export const fechaHora = (d: Date) => `${d.getDate()} ${MESES[d.getMonth()]}, ${hora(d)}`

export function haceCuanto(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 10) return 'justo ahora'
  if (s < 60) return `hace ${s} s`
  const m = Math.round(s / 60)
  if (m < 60) return `hace ${m} min`
  const h = Math.round(m / 60)
  if (h < 48) return `hace ${h} h`
  return `hace ${Math.round(h / 24)} días`
}

export function duracion(ms: number): string {
  const m = Math.round(ms / 60000)
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? `${h} h ${r} min` : `${h} h`
}

export function rangosRapidos(): { id: string; nombre: string; ms: number | 'hoy' }[] {
  return [
    { id: '1h', nombre: 'Última hora', ms: 3600e3 },
    { id: '6h', nombre: '6 horas', ms: 6 * 3600e3 },
    { id: 'hoy', nombre: 'Hoy', ms: 'hoy' },
    { id: '24h', nombre: '24 horas', ms: 24 * 3600e3 },
    { id: '7d', nombre: '7 días', ms: 7 * 24 * 3600e3 },
  ]
}
