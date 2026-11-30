import type { Lectura } from '../types/lectura.ts'
import { historialDemo, modoDemo, ultimoDemo } from './demo.ts'
import { fechaLocalIso } from '../utils/fechas.ts'

async function pedir<T>(ruta: string): Promise<T> {
  const r = await fetch(ruta, { cache: 'no-store' })
  if (!r.ok) {
    let detalle = `Error ${r.status}`
    try {
      const cuerpo = await r.json()
      if (typeof cuerpo.detail === 'string') detalle = cuerpo.detail
    } catch {
      // la respuesta no era JSON
    }
    const e = new Error(detalle) as Error & { estado?: number }
    e.estado = r.status
    throw e
  }
  return r.json() as Promise<T>
}

// GET /api/bd/ultimo, devuelve null si todavía no hay lecturas
export async function obtenerUltima(): Promise<Lectura | null> {
  if (modoDemo) return ultimoDemo()
  try {
    return await pedir<Lectura>('/api/bd/ultimo')
  } catch (e) {
    if ((e as { estado?: number }).estado === 404) return null
    throw e
  }
}

// GET /api/bd/historial?inicio=...&fin=...
export async function obtenerHistorial(inicio: Date, fin: Date): Promise<Lectura[]> {
  if (modoDemo) return historialDemo(inicio, fin)
  const q = new URLSearchParams({ inicio: fechaLocalIso(inicio), fin: fechaLocalIso(fin) })
  return pedir<Lectura[]>(`/api/bd/historial?${q.toString()}`)
}
