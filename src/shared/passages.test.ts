import { describe, expect, it } from 'vitest'
import {
  niveauDuNom,
  passageSous,
  pointDArrivee,
  questionDuPassage,
  rangerAutour,
  type PointPassage
} from './passages'

const pt = (p: Partial<PointPassage>): PointPassage => ({
  id: 1,
  placeId: 10,
  nature: 'passage',
  x: 0.5,
  y: 0.5,
  rayon: 0.04,
  versPlaceId: 20,
  question: '',
  ...p
})

describe('le niveau lu dans le nom', () => {
  it('reconnaît les niveaux courants', () => {
    expect(niveauDuNom('Sous-sol')).toBe(-1)
    expect(niveauDuNom('Rez-de-chaussée')).toBe(0)
    expect(niveauDuNom('1er étage')).toBe(1)
    expect(niveauDuNom('2e étage')).toBe(2)
    expect(niveauDuNom('Grenier')).toBe(99)
    expect(niveauDuNom('Lieu construit · niveau 2')).toBe(2)
    expect(niveauDuNom('Chapelle')).toBeNull()
  })
})

describe('la question du passage', () => {
  it('descend ou monte entre deux niveaux connus', () => {
    expect(questionDuPassage(pt({}), 'Rez-de-chaussée', 'Sous-sol')).toBe('Descendre ?')
    expect(questionDuPassage(pt({}), 'Sous-sol', 'Rez-de-chaussée')).toBe('Monter ?')
  })
  it('nomme la destination sinon', () => {
    expect(questionDuPassage(pt({}), 'Chapelle', 'Forge')).toBe('Aller à « Forge » ?')
  })
  it('garde celle que le MJ a écrite', () => {
    expect(questionDuPassage(pt({ question: 'Se glisser dans le trou ?' }), 'Sous-sol', 'Rez-de-chaussée')).toBe(
      'Se glisser dans le trou ?'
    )
  })
})

describe('le pion sur un passage', () => {
  it('le trouve dans son rond, en tenant compte des proportions du plan', () => {
    const p = pt({ x: 0.5, y: 0.5, rayon: 0.05 })
    expect(passageSous([p], { x: 0.53, y: 0.5 }, 1)?.id).toBe(1)
    /* Un plan deux fois plus haut que large : 0,03 de hauteur vaut 0,06 de largeur. */
    expect(passageSous([p], { x: 0.5, y: 0.53 }, 2)).toBeNull()
    expect(passageSous([p], { x: 0.5, y: 0.52 }, 2)?.id).toBe(1)
  })
  it('ignore le point de départ et un passage qui ne mène nulle part', () => {
    expect(passageSous([pt({ nature: 'depart' })], { x: 0.5, y: 0.5 }, 1)).toBeNull()
    expect(passageSous([pt({ versPlaceId: null })], { x: 0.5, y: 0.5 }, 1)).toBeNull()
  })
  it('prend le plus proche quand deux se chevauchent', () => {
    const a = pt({ id: 1, x: 0.5 })
    const b = pt({ id: 2, x: 0.54 })
    expect(passageSous([a, b], { x: 0.53, y: 0.5 }, 1)?.id).toBe(2)
  })
})

describe("le point d'arrivée", () => {
  it('arrive sur le passage qui ramène d’où l’on vient', () => {
    const retour = pt({ id: 5, placeId: 20, versPlaceId: 10, x: 0.2, y: 0.3 })
    const depart = pt({ id: 6, placeId: 20, nature: 'depart', versPlaceId: null, x: 0.8, y: 0.8 })
    expect(pointDArrivee([depart, retour], 10)).toEqual({ x: 0.2, y: 0.3, passageId: 5 })
  })
  it('arrive au point de départ sinon', () => {
    const depart = pt({ id: 6, placeId: 20, nature: 'depart', versPlaceId: null, x: 0.8, y: 0.8 })
    expect(pointDArrivee([depart], 10)).toEqual({ x: 0.8, y: 0.8, passageId: null })
  })
  it('ne sait pas où poser le pion sans l’un ni l’autre', () => {
    expect(pointDArrivee([pt({ placeId: 20, versPlaceId: 30 })], 10)).toBeNull()
  })
})

describe('le groupe au départ', () => {
  it('un seul pion se pose sur le point', () => {
    expect(rangerAutour({ x: 0.5, y: 0.5 }, 1, 0.03, 1)).toEqual([{ x: 0.5, y: 0.5 }])
  })
  it('plusieurs se rangent en cercle, sans s’empiler, dans la carte', () => {
    const l = rangerAutour({ x: 0.99, y: 0.5 }, 4, 0.03, 1)
    expect(l).toHaveLength(4)
    expect(new Set(l.map((p) => `${p.x.toFixed(3)}:${p.y.toFixed(3)}`)).size).toBe(4)
    for (const p of l) {
      expect(p.x).toBeLessThanOrEqual(1)
      expect(p.x).toBeGreaterThanOrEqual(0)
    }
  })
})
