import { describe, expect, it } from 'vitest'
import { eclairees, faisceauxUv, pieceDe, TEINTE_UV } from './empreintes'
import type { CalqueBrouillard, Mur } from './types'

type Porteur = CalqueBrouillard['porteurs'][number]
const lampe = (uv: boolean, characterId = 1): Porteur => ({
  characterId,
  rayon: 0.3,
  ouverture: 30,
  objet: 'Lampe',
  teinte: uv ? TEINTE_UV : '#ffffff',
  uv
})
/* Un œil au centre, tourné vers la droite (cap 90). */
const oeil = { characterId: 1, x: 0.5, y: 0.5, cap: 90 }
const vide = (porteurs: Porteur[], murs: Mur[] = []) => ({
  murs,
  ouvertures: [],
  porteurs
})

describe('faisceauxUv', () => {
  it('ne garde que les lampes UV portées par un œil présent', () => {
    expect(faisceauxUv(vide([lampe(false)]), [oeil], 1000, 1000)).toEqual([])
    expect(faisceauxUv(vide([lampe(true, 2)]), [oeil], 1000, 1000)).toEqual([])
    const f = faisceauxUv(vide([lampe(true)]), [oeil], 1000, 1000)
    expect(f).toHaveLength(1)
    expect(f[0].characterId).toBe(1)
    expect(f[0].pts.length).toBeGreaterThan(2)
  })
})

describe('eclairees', () => {
  const empreintes = [
    { id: 1, x: 0.6, y: 0.5 },
    { id: 2, x: 0.4, y: 0.5 },
    { id: 3, x: 0.95, y: 0.5 }
  ]
  it('dit qui éclaire quelle empreinte, dans le faisceau et à portée', () => {
    const f = faisceauxUv(vide([lampe(true)]), [oeil], 1000, 1000)
    const e = eclairees(empreintes, f, 1000, 1000)
    expect(e.get(1)).toEqual([1])
    expect(e.has(2)).toBe(false)
    expect(e.has(3)).toBe(false)
  })
  it('un mur entre la lampe et l’empreinte l’arrête', () => {
    const mur: Mur = {
      id: 1,
      placeId: 1,
      nature: 'mur',
      pts: [
        [0.55, 0.3],
        [0.55, 0.7]
      ],
      ouvert: false
    } as Mur
    const f = faisceauxUv(vide([lampe(true)], [mur]), [oeil], 1000, 1000)
    expect(eclairees(empreintes, f, 1000, 1000).has(1)).toBe(false)
  })
})

describe('pieceDe', () => {
  const pieces = [
    {
      nom: 'Cuisine',
      zone: [
        [0, 0],
        [0.5, 0],
        [0.5, 0.5],
        [0, 0.5]
      ] as [number, number][]
    },
    { nom: 'Sans contour', zone: null }
  ]
  it('trouve la pièce qui contient le point', () => {
    expect(pieceDe([0.2, 0.2], pieces)).toBe('Cuisine')
    expect(pieceDe([0.8, 0.8], pieces)).toBeNull()
  })
})
