interface Props {
  etiqueta: string
  valor: number | null
  unidad: string
  min: number
  max: number
  decimales?: number
  umbral?: number
  color: string
  nota: string
  alerta?: boolean
  tendencia?: number | null
}

const R = 46
const ARCO = 270
const LARGO = 2 * Math.PI * R * (ARCO / 360)

function punto(angulo: number, r: number) {
  const a = ((angulo - 90) * Math.PI) / 180
  return [60 + r * Math.cos(a), 60 + r * Math.sin(a)]
}

export default function Medidor({ etiqueta, valor, unidad, min, max, decimales = 0, umbral, color, nota, alerta, tendencia }: Props) {
  const frac = valor === null ? 0 : Math.min(1, Math.max(0, (valor - min) / (max - min)))
  const inicio = -135
  const marca = umbral === undefined ? null : inicio + ARCO * Math.min(1, Math.max(0, (umbral - min) / (max - min)))
  const [x1, y1] = marca === null ? [0, 0] : punto(marca, R - 9)
  const [x2, y2] = marca === null ? [0, 0] : punto(marca, R + 9)
  const flecha = tendencia === null || tendencia === undefined || Math.abs(tendencia) < 0.5 ? '' : tendencia > 0 ? 'sube' : 'baja'

  return (
    <article className={`medidor ${alerta ? 'en-alerta' : ''}`}>
      <div className="medidor-arco">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={R} fill="none" stroke="var(--pista)" strokeWidth="10" strokeLinecap="round"
            strokeDasharray={`${LARGO} 999`} transform="rotate(135 60 60)" />
          <circle cx="60" cy="60" r={R} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
            strokeDasharray={`${Math.max(0.01, frac * LARGO)} 999`} transform="rotate(135 60 60)"
            style={{ transition: 'stroke-dasharray .9s cubic-bezier(.2,.8,.2,1)' }} />
          {marca !== null && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--texto)" strokeWidth="2.5" strokeLinecap="round" />}
        </svg>
        <div className="medidor-valor">
          <b>{valor === null ? '–' : valor.toFixed(decimales)}</b>
          <small>{unidad}</small>
        </div>
      </div>
      <div className="medidor-texto">
        <span className="etiqueta">{etiqueta}</span>
        <span className={`nota ${alerta ? 'alerta' : ''}`}>{nota}</span>
        {flecha && <span className={`tendencia ${flecha}`}>{flecha === 'sube' ? '↑ Subiendo' : '↓ Bajando'}</span>}
      </div>
    </article>
  )
}
