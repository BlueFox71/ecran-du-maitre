import { afterEach, beforeEach, expect, it } from 'vitest'
import { fermerBaseEssai, lieu, ouvrirBaseEssai, pj, seance } from './base'
import * as pions from '../repos/pions'
import { lireDemarche, parcouru } from '@shared/bruitages'

beforeEach(() => {
  ouvrirBaseEssai()
})
afterEach(() => fermerBaseEssai())

it('un pion marche d’un pas normal tant qu’on ne lui a rien dit', () => {
  const ici = lieu('Hall', seance('S1'))
  const p = pions.addPion({ placeId: ici, label: 'Rôdeur', x: 0.5, y: 0.5 })
  expect(p.pas).toBe('normal')
})

it('la démarche d’un personnage va sur sa fiche : elle le suit de lieu en lieu', () => {
  const s = seance('S1')
  const hall = lieu('Hall', s)
  const cave = lieu('Cave', s)
  const perso = pj('Madeleine')
  const a = pions.addPion({ placeId: hall, characterId: perso, x: 0.2, y: 0.2 })
  expect(pions.setPas(a.id, 'talons')?.pas).toBe('talons')
  /* Posé dans la cave, il y déménage : un pion neuf, la même démarche. */
  const b = pions.addPion({ placeId: cave, characterId: perso, x: 0.4, y: 0.4 })
  expect(b.id).not.toBe(a.id)
  expect(b.pas).toBe('talons')
})

it('celle d’un pion sans fiche reste sur lui', () => {
  const ici = lieu('Hall', seance('S1'))
  const a = pions.addPion({ placeId: ici, label: 'Cheval', x: 0.2, y: 0.2 })
  const b = pions.addPion({ placeId: ici, label: 'Chat', x: 0.4, y: 0.4 })
  pions.setPas(a.id, 'sabots')
  expect(pions.getPion(a.id)?.pas).toBe('sabots')
  expect(pions.getPion(b.id)?.pas).toBe('normal')
})

it('une démarche inconnue redevient normale', () => {
  expect(lireDemarche('claquettes')).toBe('normal')
  expect(lireDemarche(null)).toBe('normal')
  expect(lireDemarche('griffes')).toBe('griffes')
})

it('un pas vers le bas compte comme un pas de côté', () => {
  expect(parcouru({ x: 0, y: 0 }, { x: 0, y: 16 / 9 / 10 })).toBeCloseTo(0.1)
})
