import { useState, useEffect } from "react"
import { obtenerConfig } from "../services/plantieService"
import type { Config } from "../types/planta"
export function usePlantiConfig() {
    const[config, setConfig] = useState<Config | null>(null)
    const[mensaje, setMensaje] = useState("")

    useEffect(() => {
        obtenerConfig().then((config) => {
            setConfig(config)
        }).catch((error) => {
            console.error(error)
            setMensaje("Error al obtener la configuración")
        })
    }, [])

    return { config, mensaje }
}
