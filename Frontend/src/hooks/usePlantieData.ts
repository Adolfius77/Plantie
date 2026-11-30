import { useEffect, useState } from 'react'
import { historialDemo } from '../services/demoService.ts'
import { obtenerEstado } from '../services/plantieService.ts'
import type { Config, Datos, PuntoHistorial } from '../types/planta.ts'
import { INTERVALO_LECTURA, MAX_PUNTOS_HISTORIAL } from '../utils/constantes.ts'

// Consulta /api/estado cada cierto tiempo, guarda las lecturas y un historial corto
export function usePlantieData(intervaloMs = INTERVALO_LECTURA) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [configRemota, setConfigRemota] = useState<Config | null>(null)
  const [historial, setHistorial] = useState<PuntoHistorial[]>(historialDemo)
  const [sinConexion, setSinConexion] = useState(false)
  const [ultimaLectura, setUltimaLectura] = useState<number | null>(null)

  useEffect(() => {
    let activo = true
    const leer = () =>
      obtenerEstado()
        .then(({ datos: lectura, config }) => {
          if (!activo) return
          const t = Date.now()
          setDatos(lectura)
          setConfigRemota(config)
          setSinConexion(false)
          setUltimaLectura(t)
          setHistorial((previo) =>
            [
              ...previo,
              { t, suelo: lectura.humedadSuelo, temperatura: lectura.temperatura, luz: lectura.luz, regando: lectura.bombaActiva },
            ].slice(-MAX_PUNTOS_HISTORIAL),
          )
        })
        .catch(() => {
          if (activo) setSinConexion(true)
        })

    leer()
    const id = setInterval(leer, intervaloMs)
    return () => {
      activo = false
      clearInterval(id)
    }
  }, [intervaloMs])

  return { datos, configRemota, historial, sinConexion, ultimaLectura }
}
