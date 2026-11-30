import type { Lectura } from '../types/lectura.ts'

// Con ?demo la página funciona sin la API, con un día de lecturas inventadas
export const modoDemo = new URLSearchParams(window.location.search).has('demo')

let semilla = 7
const azar = () => {
  semilla = (semilla * 16807) % 2147483647
  return semilla / 2147483647
}

function generar(): Lectura[] {
  const fin = Date.now()
  const inicio = fin - 26 * 3600 * 1000
  const paso = 60 * 1000
  const lista: Lectura[] = []
  let suelo = 62
  let id = 1
  for (let t = inicio; t <= fin; t += paso) {
    const hora = new Date(t).getHours() + new Date(t).getMinutes() / 60
    const dia = Math.max(0, Math.sin(((hora - 6) / 14) * Math.PI))
    const luz = Math.round(Math.min(100, dia * 92 + azar() * 4))
    const temperatura = 21 + dia * 13 + (azar() - 0.5)
    suelo -= 0.028 + dia * 0.02
    if (suelo < 22 && azar() < 0.01) suelo = 68
    const humedadAire = 55 - dia * 18 + (azar() - 0.5) * 3
    const s = Math.round(Math.max(0, suelo + (azar() - 0.5) * 2))
    const estado = temperatura > 33 ? 'acalorada' : temperatura < 12 ? 'frio' : s > 85 ? 'ahogada' : s < 30 ? 'sedienta' : luz < 20 ? 'sueno' : 'feliz'
    lista.push({
      id: id++,
      fechaHora: local(new Date(t)),
      humedadSuelo: s,
      temperatura: Math.round(temperatura * 10) / 10,
      humedadAire: Math.round(humedadAire),
      luz,
      bombaActiva: false,
      estadoMascota: estado,
    })
  }
  return lista
}

const DATOS = modoDemo ? generar() : []

function local(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export const ultimoDemo = () => DATOS[DATOS.length - 1]
export const historialDemo = (inicio: Date, fin: Date) =>
  DATOS.filter((l) => {
    const t = new Date(l.fechaHora).getTime()
    return t >= inicio.getTime() && t <= fin.getTime()
  })
