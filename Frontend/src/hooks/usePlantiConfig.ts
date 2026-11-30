import { useEffect, useState } from 'react'
import { guardarConfig, solicitarRiego } from '../services/plantieService.ts'
import type { Config } from '../types/planta.ts'
import { DURACION_MENSAJE_MS } from '../utils/constantes.ts'

// Copia editable de los parámetros y acciones del usuario.
// Toma los valores del ESP32 la primera vez que llegan.
export function usePlantiConfig(configRemota: Config | null) {
  const [config, setConfig] = useState<Config | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (configRemota && config === null) setConfig(configRemota)
  }, [configRemota, config])

  useEffect(() => {
    if (!mensaje) return
    const id = setTimeout(() => setMensaje(''), DURACION_MENSAJE_MS)
    return () => clearTimeout(id)
  }, [mensaje])

  const cambiarCampo = <K extends keyof Config>(clave: K, valor: Config[K]) =>
    setConfig((actual) => (actual ? { ...actual, [clave]: valor } : actual))

  const guardarAjustes = async () => {
    if (!config) return
    setEnviando(true)
    const r = await guardarConfig(config)
    setEnviando(false)
    setMensaje(r.mensaje)
  }

  const regarAhora = async () => {
    setEnviando(true)
    const r = await solicitarRiego()
    setEnviando(false)
    setMensaje(r.mensaje)
  }

  return { config, mensaje, enviando, cambiarCampo, guardarAjustes, regarAhora }
}
