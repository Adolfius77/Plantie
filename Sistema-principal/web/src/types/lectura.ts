// Mismos campos que LecturaSensor en Sistema_principal.py
export interface Lectura {
  id: number
  fechaHora: string
  humedadSuelo: number
  temperatura: number | null
  humedadAire: number | null
  luz: number
  bombaActiva: boolean
  estadoMascota: string
}

export type Campo = 'humedadSuelo' | 'temperatura' | 'luz' | 'humedadAire'

export interface Rango {
  id: string
  nombre: string
  inicio: Date
  fin: Date
}
