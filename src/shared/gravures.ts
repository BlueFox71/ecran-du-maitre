/**
 * Les gravures d'une face de dé, tracées à partir de son contour : elles
 * tombent juste sur un triangle, un carré, un cerf-volant ou un pentagone.
 *
 * Tout tient en quelques tracés par face, jamais un élément par rune ou par
 * étoile : un d20 qui roule a vingt faces à peindre.
 */
import type { Gravure } from './decorDes'

type P2 = [number, number]

export interface TraceGravure {
  /** Des lignes, chacune à son épaisseur. */
  traits: { d: string; l: number }[]
  /** Ce qui se remplit : étoiles, points, épines. */
  plein: string
}

const n2 = (n: number): string => n.toFixed(2)
const pt = (p: P2): string => `${n2(p[0])} ${n2(p[1])}`
const entre = (a: number, b: number, t: number): number => a + (b - a) * t
/** Le point à la distance `d` de `a`, vers `b`. */
const vers = (a: P2, b: P2, d: number): P2 => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  return [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l]
}
const rond = (x: number, y: number, r: number): string =>
  `M${n2(x + r)} ${n2(y)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(-2 * r)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(2 * r)} 0Z`

/** Une étoile à huit branches, une longue et une courte. */
function etoile(p: P2, r: number): string {
  let d = ''
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    const k = i % 2 ? r * 0.24 : i % 4 ? r * 0.58 : r
    d += `${i ? 'L' : 'M'}${n2(p[0] + Math.sin(a) * k)} ${n2(p[1] - Math.cos(a) * k)}`
  }
  return `${d}Z`
}

/** Les deux directions qui partent d'un coin, la seconde ramenée près de la première. */
function ouverture(v: P2, a: P2, b: P2): [number, number] {
  const A = Math.atan2(a[1] - v[1], a[0] - v[0])
  let B = Math.atan2(b[1] - v[1], b[0] - v[0])
  while (B < A - Math.PI) B += 2 * Math.PI
  while (B > A + Math.PI) B -= 2 * Math.PI
  return [A, B]
}

/** Dix runes, en lignes brisées, sur dix unités de haut. */
const RUNES: P2[][][] = [
  [[[0, -5], [0, 5]], [[0, -4], [3, -1]], [[0, -1], [3, 2]]],
  [[[-2, 5], [-2, -5], [2, -2], [2, 5]]],
  [[[-2, 5], [-2, -5]], [[-2, -3], [2, 0], [-2, 3]]],
  [[[0, -5], [0, 5]], [[-3, -1], [3, 1]]],
  [[[-2, -5], [-2, 5]], [[2, -5], [2, 5]], [[-2, -2], [2, 2]]],
  [[[0, -5], [0, 5]], [[-3, -5], [0, -1], [3, -5]]],
  [[[2, -5], [-2, 0], [2, 5]]],
  [[[-2, 5], [-2, -5], [2, -3], [-2, 0], [2, 5]]],
  [[[0, -5], [3, 0], [0, 5], [-3, 0], [0, -5]]],
  [[[-2, -5], [2, 5]], [[2, -5], [-2, 5]]]
]

/** La taille du chiffre, en part de la face : une gravure lui prend de la place. */
export const TAILLE_CHIFFRE: Record<Gravure, number> = {
  aucune: 1,
  filet: 0.8,
  celeste: 0.8,
  runes: 0.74,
  ronces: 0.8,
  deco: 0.8
}

/** La gravure d'une face, dans le repère de son SVG (cent unités pour la taille du dé). */
export function graver(
  face: { contour: P2[]; rayon: number; nombre: number },
  gravure: Gravure
): TraceGravure | null {
  if (gravure === 'aucune') return null
  const C = face.contour.map((p): P2 => [p[0] * 100, p[1] * 100])
  const r = face.rayon * 100
  const N = C.length
  const K = (k: number): P2[] => C.map((p) => [p[0] * k, p[1] * k])
  const cadre = (k: number): string => `M${K(k).map(pt).join('L')}Z`
  const trait = (d: string, l: number): { d: string; l: number } => ({ d, l: +(r * l).toFixed(2) })
  /** Chaque coin, avec le précédent et le suivant. */
  const coins = (V: P2[], f: (v: P2, avant: P2, apres: P2, i: number) => void): void =>
    V.forEach((v, i) => f(v, V[(i + N - 1) % N], V[(i + 1) % N], i))

  if (gravure === 'filet') return { traits: [trait(cadre(0.86), 0.045), trait(cadre(0.76), 0.018)], plein: '' }

  if (gravure === 'celeste') {
    const c = r * 0.3
    /* Le cadre se creuse à chaque coin, autour de l'étoile. */
    const creuse = (k: number, c: number): string => {
      let d = ''
      coins(K(k), (v, a, b, i) => {
        d += `${i ? 'L' : 'M'}${pt(vers(v, a, c))}A${n2(c)} ${n2(c)} 0 0 0 ${pt(vers(v, b, c))}`
      })
      return `${d}Z`
    }
    let rayons = ''
    let plein = ''
    coins(K(0.83), (v, a, b) => {
      const [A, B] = ouverture(v, a, b)
      for (let j = 1; j < 10; j++) {
        const t = A + ((B - A) * j) / 10
        const l = r * (j % 2 ? 0.6 : 0.5)
        const [x, y] = [Math.cos(t), Math.sin(t)]
        rayons += `M${n2(v[0] + x * c * 1.25)} ${n2(v[1] + y * c * 1.25)}L${n2(v[0] + x * l)} ${n2(v[1] + y * l)}`
      }
      plein += etoile(v, r * 0.19)
    })
    coins(K(0.7), (v, _a, b) => {
      for (const t of [0.36, 0.43, 0.5, 0.57, 0.64]) {
        const p: P2 = [entre(v[0], b[0], t), entre(v[1], b[1], t)]
        plein += t === 0.5 ? etoile(p, r * 0.07) : rond(p[0], p[1], r * (t === 0.43 || t === 0.57 ? 0.028 : 0.018))
      }
    })
    return {
      traits: [trait(creuse(0.86, c), 0.028), trait(creuse(0.79, c * 1.08) + rayons, 0.019)],
      plein
    }
  }

  if (gravure === 'runes') {
    let runes = ''
    const e = r * 0.0165
    coins(K(0.81), (v, _a, b, i) => {
      const L = Math.hypot(b[0] - v[0], b[1] - v[1])
      const n = Math.max(3, Math.floor((L - r * 0.35) / (r * 0.2)))
      const [ux, uy] = [((b[0] - v[0]) / L) * e, ((b[1] - v[1]) / L) * e]
      for (let j = 0; j < n; j++) {
        const t = ((j + 0.5) / n) * 0.8 + 0.1
        const [x, y] = [entre(v[0], b[0], t), entre(v[1], b[1], t)]
        for (const ligne of RUNES[(face.nombre * 3 + i * 4 + j * 7) % 10])
          runes += `M${ligne.map(([p, q]) => pt([x + p * ux - q * uy, y + p * uy + q * ux])).join('L')}`
      }
    })
    return { traits: [trait(cadre(0.92) + cadre(0.7), 0.025), trait(runes, 0.025)], plein: '' }
  }

  if (gravure === 'ronces') {
    /* Deux tiges qui se croisent, des épines, et cinq baies à chaque coin. */
    const tiges = ['', '']
    let plein = ''
    coins(K(0.79), (v, _a, b, i) => {
      const L = Math.hypot(b[0] - v[0], b[1] - v[1])
      const [ux, uy] = [(b[0] - v[0]) / L, (b[1] - v[1]) / L]
      const n = Math.max(2, Math.round(L / (r * 0.5)))
      const amp = r * 0.075
      const q = (t: number, o: number): P2 => [v[0] + ux * L * t - uy * o, v[1] + uy * L * t + ux * o]
      ;[1, -1].forEach((s, w) => {
        for (let j = 0; j <= n * 8; j++) {
          const t = j / (n * 8)
          tiges[w] += (j ? 'L' : 'M') + pt(q(t, s * Math.sin(t * n * Math.PI) * amp))
        }
        for (let j = 0; j < n; j++) {
          const m = (j + 0.5) / n
          const o = s * amp
          const k = (0.055 * r) / L
          plein +=
            `M${pt(q(m - k, o * 0.96))}Q${pt(q(m, o + s * r * 0.03))} ${pt(q(m + k * 2.4 * s, o + s * r * 0.13))}` +
            `Q${pt(q(m + k * 1.2, o + s * r * 0.02))} ${pt(q(m + k, o * 0.96))}Z`
        }
      })
      const h = vers(v, [0, 0], -r * 0.02)
      for (let k = 0; k < 5; k++) {
        const a = (k * 2 * Math.PI) / 5 + i
        plein += rond(h[0] + Math.cos(a) * r * 0.06, h[1] + Math.sin(a) * r * 0.06, r * 0.052)
      }
    })
    return { traits: [trait(tiges[0], 0.036), trait(tiges[1], 0.024)], plein }
  }

  /* Art déco : trois arcs en éventail à chaque coin, un chevron à chaque bord. */
  let arcs = ''
  let branches = ''
  coins(K(0.9), (v, a, b) => {
    for (const k of [0.26, 0.4, 0.54])
      arcs += `M${pt(vers(v, a, r * k))}A${n2(r * k)} ${n2(r * k)} 0 0 0 ${pt(vers(v, b, r * k))}`
    const [A, B] = ouverture(v, a, b)
    for (let j = 1; j < 4; j++) {
      const t = A + ((B - A) * j) / 4
      const [x, y] = [Math.cos(t) * r, Math.sin(t) * r]
      branches += `M${n2(v[0] + x * 0.26)} ${n2(v[1] + y * 0.26)}L${n2(v[0] + x * 0.54)} ${n2(v[1] + y * 0.54)}`
    }
    const m: P2 = [(v[0] + b[0]) / 2, (v[1] + b[1]) / 2]
    arcs += `M${pt(vers(m, v, r * 0.2))}L${pt(vers(m, [0, 0], r * 0.17))}L${pt(vers(m, b, r * 0.2))}`
  })
  return { traits: [trait(cadre(0.9), 0.04), trait(arcs, 0.028), trait(branches, 0.018)], plein: '' }
}
