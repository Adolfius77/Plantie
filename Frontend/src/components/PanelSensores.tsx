import type { Config, Datos, PuntoHistorial } from '../types/planta.ts'
import Medidor from './Medidor.tsx'

interface Props {
  datos: Datos | null
  config: Config | null
  historial: PuntoHistorial[]
}

// Diferencia entre el promedio de las últimas lecturas y las de un poco antes
function tendencia(historial: PuntoHistorial[], campo: 'suelo' | 'temperatura' | 'luz'): number | null {
  const vals = historial.slice(-16).map((p) => p[campo]).filter((v): v is number => v !== null)
  if (vals.length < 8) return null
  const prom = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length
  return prom(vals.slice(-4)) - prom(vals.slice(0, 4))
}

export default function PanelSensores({ datos, config, historial }: Props) {
  const suelo = datos ? Math.round(datos.humedadSuelo) : null
  const temp = datos?.temperatura ?? null
  const luz = datos ? Math.round(datos.luz) : null
  const aire = datos?.humedadAire ?? null
  const dhtCaido = datos !== null && temp === null

  return (
    <section className="tarjeta medidores" aria-label="Lecturas de los sensores">
      <Medidor etiqueta="Humedad del suelo" valor={suelo} unidad="%" min={0} max={100} umbral={config?.umbralHumedad}
        color="var(--c-agua)" alerta={suelo !== null && config !== null && (suelo < config.umbralHumedad || suelo > config.umbralAhogo)}
        nota={config ? `Ideal entre ${config.umbralHumedad} y ${config.umbralAhogo} %` : 'Sonda en la tierra'} tendencia={tendencia(historial, 'suelo')} />
      <Medidor etiqueta="Temperatura" valor={temp} unidad="°C" min={0} max={50} decimales={1} umbral={config?.tempAlta}
        color="var(--c-calor)" alerta={dhtCaido || (temp !== null && config !== null && (temp > config.tempAlta || temp < config.tempBaja))}
        nota={dhtCaido ? 'DHT11 sin lectura' : config ? `Ideal entre ${Math.round(config.tempBaja)} y ${Math.round(config.tempAlta)} °C` : 'Del ambiente'}
        tendencia={tendencia(historial, 'temperatura')} />
      <Medidor etiqueta="Luz" valor={luz} unidad="%" min={0} max={100} umbral={config?.umbralLuz}
        color="var(--c-sol)" alerta={luz !== null && config !== null && luz < config.umbralLuz}
        nota={config ? `Sueño bajo ${config.umbralLuz} %` : 'Sensor de luz'} tendencia={tendencia(historial, 'luz')} />
      <Medidor etiqueta="Humedad del aire" valor={aire === null ? null : Math.round(aire)} unidad="%" min={0} max={100}
        color="var(--c-aire)" alerta={dhtCaido} nota={dhtCaido ? 'DHT11 sin lectura' : 'Del ambiente'} />
    </section>
  )
}
