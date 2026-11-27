export interface Datos {
    humedad_suelo: number
    temperatura: number
    humedad_aire: number
    luz: number
    bomba: "on" | "off"
    estado: string
    animo: String;
}

export interface Config{
    umbral_humedad: number
    tiempo_riego: number
    umbral_luz: number
    temp_alta: number
    modo_automatico: boolean
}

export interface PuntoHistorial{
    suelo: number
    regando: boolean
}