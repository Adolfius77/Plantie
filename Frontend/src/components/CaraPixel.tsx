import type { AnimoMascota } from '../types/planta.ts'

// Misma idea que la pantalla OLED del ESP32, una cara hecha de pixeles
type Sprite = string[]

const ABIERTO: Sprite = ['##', '##', '##', '##']
const FELIZ: Sprite = ['.##.', '#..#']
const LINEA: Sprite = ['####']
const SONRISA: Sprite = ['#......#', '.######.']
const TRISTE: Sprite = ['.######.', '#......#']
const PLANA: Sprite = ['####']
const BOCA_O: Sprite = ['.##.', '#..#', '.##.']
const GOTA: Sprite = ['.#.', '###', '###', '.#.']
const Z: Sprite = ['###', '..#', '.#.', '###']
const ADMIRACION: Sprite = ['#', '#', '#', '.', '#']
const SONRISA_GRANDE: Sprite = ['#........#', '.#......#.', '..######..']
const OJO_GRANDE: Sprite = ['.###.', '#...#', '#.#.#', '#...#', '.###.']
const ONDA: Sprite = ['.#...#..', '#.#.#.#.', '...#...#']
const BURBUJA: Sprite = ['.#.', '#.#', '.#.']
const DIENTES: Sprite = ['########', '#.#.#.#.', '########']
const COPO: Sprite = ['#.#', '.#.', '#.#']
const ESTRELLA: Sprite = ['.#.', '###', '.#.']

interface Pieza {
  x: number
  y: number
  s: Sprite
}

function piezas(animo: AnimoMascota, regando: boolean): Pieza[] {
  if (regando) {
    return [{ x: 4, y: 4, s: FELIZ }, { x: 16, y: 4, s: FELIZ }, { x: 8, y: 9, s: SONRISA }, { x: 20, y: 1, s: GOTA }]
  }
  switch (animo) {
    case 'feliz':
      return [{ x: 4, y: 4, s: FELIZ }, { x: 16, y: 4, s: FELIZ }, { x: 8, y: 9, s: SONRISA }]
    case 'sedienta':
      return [{ x: 5, y: 3, s: ABIERTO }, { x: 17, y: 3, s: ABIERTO }, { x: 8, y: 10, s: TRISTE }, { x: 21, y: 1, s: GOTA }]
    case 'acalorada':
      return [{ x: 4, y: 5, s: LINEA }, { x: 16, y: 5, s: LINEA }, { x: 10, y: 9, s: BOCA_O }, { x: 20, y: 1, s: GOTA }]
    case 'ahogada':
      return [{ x: 4, y: 2, s: OJO_GRANDE }, { x: 15, y: 2, s: OJO_GRANDE }, { x: 8, y: 10, s: ONDA }, { x: 21, y: 0, s: BURBUJA }]
    case 'frio':
      return [{ x: 4, y: 5, s: LINEA }, { x: 16, y: 5, s: LINEA }, { x: 8, y: 9, s: DIENTES }, { x: 20, y: 0, s: COPO }]
    case 'refrescada':
      return [{ x: 5, y: 3, s: ESTRELLA }, { x: 16, y: 3, s: ESTRELLA }, { x: 7, y: 8, s: SONRISA_GRANDE }, { x: 21, y: 1, s: GOTA }, { x: 0, y: 1, s: GOTA }]
    case 'alerta':
      return [{ x: 5, y: 3, s: ABIERTO }, { x: 17, y: 3, s: ABIERTO }, { x: 10, y: 10, s: PLANA }, { x: 21, y: 0, s: ADMIRACION }]
    case 'sueno':
      return [{ x: 4, y: 5, s: LINEA }, { x: 16, y: 5, s: LINEA }, { x: 10, y: 10, s: PLANA }, { x: 19, y: 0, s: Z }]
  }
}

const CELDA = 5

// Al parpadear, los ojos abiertos se cambian por una línea a media altura
function conParpadeo(lista: Pieza[]): Pieza[] {
  return lista.map((p) =>
    p.s === ABIERTO ? { x: p.x, y: p.y + 2, s: LINEA.map((f) => f.slice(0, 2)) } : p.s === FELIZ ? { x: p.x, y: p.y + 1, s: LINEA } : p,
  )
}

export default function CaraPixel({ animo, regando, parpadeo = false }: { animo: AnimoMascota; regando: boolean; parpadeo?: boolean }) {
  const lista = parpadeo ? conParpadeo(piezas(animo, regando)) : piezas(animo, regando)
  return (
    <g fill="#27361f">
      {lista.flatMap((p, n) =>
        p.s.flatMap((fila, j) =>
          [...fila].map((c, i) =>
            c === '#' ? (
              <rect key={`${n}-${j}-${i}`} x={(p.x + i) * CELDA} y={(p.y + j) * CELDA} width="4.2" height="4.2" rx="0.8" />
            ) : null,
          ),
        ),
      )}
    </g>
  )
}
