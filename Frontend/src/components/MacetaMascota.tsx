import { useEffect, useState, type CSSProperties } from 'react'
import CaraPixel from './CaraPixel.tsx'
import type { AnimoMascota } from '../types/planta.ts'
import { colorTierra } from '../utils/tema.ts'

interface Props {
  animo: AnimoMascota
  regando: boolean
  humedadSuelo: number
}

// Cuanto se doblan las hojas según el ánimo. Negativo es hacia arriba
const DOBLEZ: Record<AnimoMascota, number> = { feliz: -38, sedienta: 38, acalorada: 22, sueno: 10, ahogada: 30, frio: 14, refrescada: -52, alerta: 0 }

function Hoja({ x, y, escala, lado, angulo, color, vena }: { x: number; y: number; escala: number; lado: 1 | -1; angulo: number; color: string; vena: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${lado * escala} ${escala})`}>
      <g className="hoja" style={{ transform: `rotate(${angulo}deg)` }}>
        <path d="M0 0 C20 -26 62 -26 80 0 C62 26 20 26 0 0Z" fill={color} />
        <path d="M0 0 C22 -12 58 -12 80 0 C58 -4 22 -4 0 0Z" fill="rgba(255,255,255,0.16)" />
        <path d="M6 0 Q40 -3 72 0" stroke={vena} strokeWidth="2" fill="none" strokeLinecap="round" />
      </g>
    </g>
  )
}

// Parpadea cada 3 a 6 segundos, salvo que la persona prefiera menos movimiento
function useParpadeo(activo: boolean) {
  const [cerrado, setCerrado] = useState(false)
  useEffect(() => {
    if (!activo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let t1 = 0
    let t2 = 0
    const ciclo = () => {
      t1 = window.setTimeout(() => {
        setCerrado(true)
        t2 = window.setTimeout(() => {
          setCerrado(false)
          ciclo()
        }, 140)
      }, 3000 + Math.random() * 3000)
    }
    ciclo()
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [activo])
  return cerrado
}

// Gotas de lluvia de la nube. Cada una cae hasta la superficie de la tierra
// (elipse de radio 92 x 11 centrada en 160, 200) y ahi salpica.
const GOTAS_LLUVIA = Array.from({ length: 20 }, (_, i) => {
  const x = 96 + i * 6.9 + ((i * 37) % 7) - 3
  const dx = (x - 160) / 92
  const suelo = 200 - 9 * Math.sqrt(Math.max(0, 1 - dx * dx))
  const t = 0.72 + ((i * 53) % 25) / 100
  return { x: Math.round(x), suelo: Math.round(suelo), caida: Math.round(suelo - 70), t, retraso: -(((i * 0.37) % 1) * t) }
})

export default function MacetaMascota({ animo, regando, humedadSuelo }: Props) {
  const doblez = regando ? -46 : DOBLEZ[animo]
  const cima = -90 + Math.max(0, doblez) * 0.4
  const parpadeo = useParpadeo(animo === 'sedienta' || animo === 'alerta' || animo === 'ahogada' || regando)
  const clase = ['maceta', `animo-${regando ? 'regando' : animo}`].join(' ')

  return (
    <svg viewBox="0 0 320 360" className={clase} role="img" aria-label={`Planti está ${regando ? 'recibiendo agua' : animo}`}>
      <defs>
        <linearGradient id="ceramica" x1="0" x2="1">
          <stop offset="0" stopColor="#4bb0b3" />
          <stop offset="0.5" stopColor="#2c8088" />
          <stop offset="1" stopColor="#1f5d66" />
        </linearGradient>
        <linearGradient id="borde" x1="0" x2="1">
          <stop offset="0" stopColor="#7fd0cf" />
          <stop offset="1" stopColor="#3f9ea4" />
        </linearGradient>
        <radialGradient id="aura" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="pantalla" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6e6b6" />
          <stop offset="1" stopColor="#b9cf94" />
        </linearGradient>
      </defs>

      <circle cx="160" cy="170" r="150" fill="url(#aura)" />
      <ellipse className="sombra" cx="160" cy="346" rx="108" ry="10" fill="rgba(10,30,25,0.22)" />

      <g className="cuerpo">
        <path d="M58 202 H262 L238 324 Q236 338 222 338 H98 Q84 338 82 324 Z" fill="url(#ceramica)" />
        <path d="M74 214 H96 L106 324 Q100 330 92 326 Z" fill="rgba(255,255,255,0.10)" />
        <ellipse cx="160" cy="202" rx="104" ry="17" fill="url(#borde)" />
        <ellipse cx="160" cy="200" rx="92" ry="11" fill={colorTierra(humedadSuelo)} style={{ transition: 'fill 1.2s' }} />

        <g className="follaje">
          <path d="M160 200 V112" stroke="#2f7d4a" strokeWidth="7" strokeLinecap="round" />
          <Hoja x={160} y={166} escala={1} lado={1} angulo={doblez} color="#4caf6a" vena="#2f8a4f" />
          <Hoja x={160} y={166} escala={1} lado={-1} angulo={doblez} color="#3d9d5c" vena="#2a7a46" />
          <Hoja x={160} y={134} escala={0.78} lado={1} angulo={doblez * 0.9} color="#5bbd78" vena="#379a58" />
          <Hoja x={160} y={134} escala={0.78} lado={-1} angulo={doblez * 0.9} color="#46a864" vena="#2f8a4f" />
          <Hoja x={160} y={114} escala={0.62} lado={1} angulo={cima} color="#6cc986" vena="#3ea862" />
        </g>

        <rect x="88" y="226" width="144" height="96" rx="16" fill="#163f46" />
        <rect x="96" y="234" width="128" height="80" rx="9" fill="url(#pantalla)" />
        <rect x="96" y="234" width="128" height="22" rx="9" fill="rgba(255,255,255,0.18)" />
        <g transform="translate(100 238)">
          <CaraPixel animo={animo} regando={regando} parpadeo={parpadeo} />
        </g>
      </g>

      {animo === 'sueno' && !regando && (
        <g className="zetas" fill="currentColor">
          <text x="236" y="104" fontSize="22" fontWeight="800">z</text>
          <text x="256" y="78" fontSize="17" fontWeight="800">z</text>
          <text x="272" y="56" fontSize="13" fontWeight="800">z</text>
        </g>
      )}

      {animo === 'ahogada' && !regando && (
        <g className="burbujas" fill="none" stroke="#7cc4f0" strokeWidth="2.5">
          <circle cx="60" cy="190" r="5" />
          <circle cx="250" cy="190" r="7" />
          <circle cx="232" cy="190" r="4" />
        </g>
      )}

      {animo === 'frio' && !regando && (
        <g className="copos" stroke="#bfe6f7" strokeWidth="2.5" strokeLinecap="round">
          {[[40, 0], [120, 1.2], [210, 0.6], [280, 1.8]].map(([x, d]) => (
            <g key={x} style={{ animationDelay: `${d}s` }}>
              <path d={`M${x - 6} 0 H${x + 6} M${x} -6 V6 M${x - 4} -4 L${x + 4} 4 M${x - 4} 4 L${x + 4} -4`} />
            </g>
          ))}
        </g>
      )}

      {animo === 'refrescada' && !regando && (
        <g className="destellos" fill="#ffffff">
          <path d="M64 120 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 l10 -4z" />
          <path d="M252 96 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3z" />
          <path d="M238 170 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2z" />
        </g>
      )}

      {animo === 'acalorada' && !regando && (
        <g className="sudor">
          <path d="M238 236 q6 10 0 14 q-6 -4 0 -14z" fill="#7cc4f0" />
        </g>
      )}

      {regando && (
        <g className="lluvia" aria-hidden="true">
          <g className="nube">
            <ellipse cx="160" cy="50" rx="80" ry="19" fill="#c3d9ea" />
            <circle cx="116" cy="42" r="24" fill="#dbe9f5" />
            <circle cx="150" cy="30" r="31" fill="#f6fbff" />
            <circle cx="192" cy="36" r="26" fill="#e2eef8" />
            <circle cx="218" cy="48" r="16" fill="#d2e4f2" />
            <ellipse cx="160" cy="60" rx="74" ry="9" fill="#a9c6de" />
            <ellipse cx="142" cy="20" rx="14" ry="6" fill="#ffffff" opacity="0.8" />
          </g>
          {GOTAS_LLUVIA.map((g, i) => (
            <path
              key={`g${i}`}
              className="gota-lluvia"
              d={`M${g.x} 62 q-3 8 0 10.5 q3 -2.5 0 -10.5z`}
              fill="#4aa8ea"
              style={{ '--d': `${g.caida}px`, animationDuration: `${g.t}s`, animationDelay: `${g.retraso}s` } as CSSProperties}
            />
          ))}
          {GOTAS_LLUVIA.map((g, i) => (
            <ellipse
              key={`s${i}`}
              className="salpica"
              cx={g.x}
              cy={g.suelo}
              rx="7"
              ry="2.4"
              fill="none"
              stroke="#8fd0ff"
              strokeWidth="1.6"
              style={{ animationDuration: `${g.t}s`, animationDelay: `${g.retraso}s` }}
            />
          ))}
        </g>
      )}
    </svg>
  )
}
