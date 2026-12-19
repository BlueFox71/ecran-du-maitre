import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, ouvrirBaseEssai, pj, seance } from './base'
import * as rolls from '../repos/rolls'

let s1: number
beforeEach(() => {
  ouvrirBaseEssai()
  s1 = seance('S1')
  activer(s1)
})
afterEach(() => fermerBaseEssai())

const jet = (c: number, skillKey?: string): number =>
  rolls.recordRoll({ characterId: c, label: 'Tarot', system: 'd20-plus', target: 0, die: 10, skillKey }).id

it('les utilisations d’une compétence se comptent sur les jets de la séance ouverte', () => {
  const a = pj('Ada')
  const b = pj('Bob')
  jet(a, 'tarot')
  const r2 = jet(a, 'tarot')
  jet(a, 'autre')
  jet(a)
  jet(b, 'tarot')
  expect(rolls.usagesCompetence(a, 'tarot')).toBe(2)

  /* Un jet supprimé rend son utilisation ; restauré, il la reprend. */
  rolls.trashRoll(r2)
  expect(rolls.usagesCompetence(a, 'tarot')).toBe(1)
  rolls.restoreRoll(r2)
  expect(rolls.usagesCompetence(a, 'tarot')).toBe(2)

  /* Une autre séance repart de zéro. */
  activer(seance('S2'))
  expect(rolls.usagesCompetence(a, 'tarot')).toBe(0)
})

it('le journal dit quelle compétence chaque jet a utilisée', () => {
  const a = pj('Ada')
  jet(a, 'tarot')
  jet(a)
  expect(rolls.listRolls().map((r) => r.skillKey)).toEqual([null, 'tarot'])
})
