// Respuesta de GET /api/estado tal como la envía MainApp/Planti_ESP32.ino
export interface EstadoApi {
  humedadSuelo: number
  temperatura: number | null
  humedadAire: number | null
  luz: number
  bombaActiva: boolean
  estadoMascota: string
  estadoSistema?: string
  parametros: Config
}

export type AnimoMascota = 'feliz' | 'sedienta' | 'acalorada' | 'sueno' | 'ahogada' | 'frio' | 'refrescada' | 'alerta'

export type EstadoSistemaNombre = 'init' | 'monitoreo' | 'riego_auto' | 'riego_manual' | 'alerta'

// Lecturas ya normalizadas para la interfaz
export interface Datos {
  humedadSuelo: number
  temperatura: number | null
  humedadAire: number | null
  luz: number
  bombaActiva: boolean
  animo: AnimoMascota
  estadoSistema: EstadoSistemaNombre | null
}

// Parámetros configurables, con los mismos nombres que usa la API
export interface Config {
  umbralHumedad: number
  tiempoRiego: number
  umbralLuz: number
  tempAlta: number
  umbralAhogo: number
  tempBaja: number
  modoAuto: boolean
}

export interface PuntoHistorial {
  t: number
  suelo: number
  temperatura: number | null
  luz: number
  regando: boolean
}

export interface ResultadoAccion {
  ok: boolean
  mensaje: string
}
