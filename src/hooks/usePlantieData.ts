import {useState, useEffect} from 'react'
import type { Datos } from '../types/planta.ts';
import {obtenerDatos} from '../services/plantieService.ts';

export function usePlantieData(){
    const[datos, setDatos] = useState<Datos | null>(null)
    const[sinConexion, setSinConexion] = useState(false)

    useEffect(() => {
        const leer = () => {
            obtenerDatos()
                .then((data) => {
                    setDatos(data)
                    setSinConexion(false)
                })
                .catch((error) => {
                    console.error(error)
                    setSinConexion(true)
                })
        }
        leer()
        const interval = setInterval(leer, 5000)
        return () => clearInterval(interval)
    }, [])
    return {datos, sinConexion}
}