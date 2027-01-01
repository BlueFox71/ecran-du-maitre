import { describe, expect, it } from 'vitest'
import { barrieres, cheminContraint, RAYON_PION, type Pt } from './murs'
import type { Mur, NatureMur, PointMur } from './types'

/* Une carte de 50 × 30 cases, vingt pixels la case : le corps du pion fait 0,2 case. */
const L = 50
const H = 30
const enPx = (p: PointMur): Pt => ({ x: p[0] * L * 20, y: p[1] * H * 20 })
const cadre = { w: L * 20, h: H * 20 }
const rayon = cadre.w * RAYON_PION
let id = 1
const meuble = (x: number, y: number, l: number, h: number, nature: NatureMur = 'obstacle-bas'): Mur =>
  ({
    id: id++,
    placeId: 1,
    nature,
    ouvert: false,
    pts: [
      [x - l / 2, y - h / 2],
      [x + l / 2, y - h / 2],
      [x + l / 2, y + h / 2],
      [x - l / 2, y + h / 2],
      [x - l / 2, y - h / 2]
    ].map(([a, b]) => [a / L, b / H] as PointMur)
  }) as Mur

/** Descend tout droit de `y = 5` à `y = 15`, à l'abscisse donnée ; où il arrive, en cases. */
const descendre = (murs: Mur[], x: number): number => {
  const chemin = Array.from({ length: 100 }, (_, i) => ({ x: x * 20, y: (5 + (i + 1) / 10) * 20 }))
  return cheminContraint(barrieres(murs, 'pas', enPx), { x: x * 20, y: 100 }, chemin, cadre, 2, rayon).y / 20
}

describe('le pas entre les meubles', () => {
  it('passe entre deux tables écartées d’un tiers de case, même sans viser le milieu', () => {
    const tables = [meuble(20, 10, 1.6, 1.4), meuble(21.93, 10, 1.6, 1.4)]
    for (const x of [20.85, 20.965, 21.08]) expect(descendre(tables, x)).toBeCloseTo(15, 3)
  })

  it('une table arrête toujours celui qui marche dessus', () => {
    expect(descendre([meuble(20, 10, 1.6, 1.4)], 20)).toBeLessThan(9.6)
  })

  it('une rangée de meubles accolés garde son contour, sans trou', () => {
    const comptoir = [0, 1, 2, 3].map((i) => meuble(18 + i * 1.65, 10, 1.6, 1.4))
    const bords = barrieres(comptoir, 'pas', enPx).flatMap((s) => [s.a.x / 20, s.b.x / 20])
    for (let i = 0; i < 4; i++)
      for (const bord of [17.2, 18.8]) expect(bords.some((x) => Math.abs(x - bord - i * 1.65) < 1e-6)).toBe(true)
  })

  it('un meuble haut ne laisse pas l’œil entrer dans son contour', () => {
    expect(descendre([meuble(20, 10, 1.6, 1.4, 'obstacle')], 20)).toBeLessThan(9.33)
  })

  it('la vue garde le contour dessiné', () => {
    const [s] = barrieres([meuble(20, 10, 1.6, 1.4, 'obstacle')], 'vue', enPx)
    expect(s.a.x).toBeCloseTo(19.2 * 20, 6)
  })
})
