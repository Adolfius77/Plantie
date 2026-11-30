import { useCallback, useEffect, useState } from 'react'
import { obtenerHistorial, obtenerUltima } from '../services/historialService.ts'
import type { Lectura, Rango } from '../types/lectura.ts'

// Última lectura, se revisa cada 10 s para saber si el recolector sigue guardando
export function useUltima() {
  const [ultima, setUltima] = useState<Lectura | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargada, setCargada] = useState(false)
  useEffect(() => {
    let activo = true
    const leer = () =>
      obtenerUltima()
        .then((l) => {
          if (!activo) return
          setUltima(l)
          setError(null)
          setCargada(true)
        })
        .catch((e: Error) => {
          if (!activo) return
          setError(e.message)
          setCargada(true)
        })
    leer()
    const id = setInterval(leer, 10000)
    return () => {
      activo = false
      clearInterval(id)
    }
  }, [])
  return { ultima, error, cargada }
}

// Lecturas del rango elegido. Si el rango termina "ahora", se refresca cada 30 s
export function useHistorial(rango: Rango, enVivo: boolean) {
  const [lecturas, setLecturas] = useState<Lectura[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(
    (silencioso = false) => {
      if (!silencioso) setCargando(true)
      const fin = enVivo ? new Date() : rango.fin
      return obtenerHistorial(rango.inicio, fin)
        .then((l) => {
          setLecturas(l)
          setError(null)
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setCargando(false))
    },
    [rango, enVivo],
  )

  useEffect(() => {
    cargar()
    if (!enVivo) return
    const id = setInterval(() => cargar(true), 30000)
    return () => clearInterval(id)
  }, [cargar, enVivo])

  return { lecturas, cargando, error, recargar: () => cargar() }
}
