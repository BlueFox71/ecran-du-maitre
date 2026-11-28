import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, fichier, ouvrirBaseEssai, seance } from './base'
import * as annexes from '../repos/annexes'
import * as timeline from '../repos/timeline'

beforeEach(() => {
  ouvrirBaseEssai()
})
afterEach(() => fermerBaseEssai())

const titres = (): string[] => annexes.listAnnexes().map((i) => i.title)

it('une séance neuve n’a pas les annexes de la précédente', () => {
  const s1 = seance('S1')
  activer(s1)
  annexes.addAnnexe(fichier('Règles maison'))
  expect(titres()).toEqual(['Règles maison'])

  timeline.createSession('S2')
  expect(titres()).toEqual([])

  timeline.setActiveSession(s1)
  expect(titres()).toEqual(['Règles maison'])
})

it('retirer ou ranger une annexe ne touche pas l’autre séance', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  const a = fichier('A')
  const b = fichier('B')
  activer(s1)
  annexes.addAnnexe(a)
  annexes.addAnnexe(b)
  activer(s2)
  annexes.addAnnexe(a)
  annexes.addAnnexe(b)
  annexes.removeAnnexe(a)
  activer(s1)
  annexes.reorderAnnexes([b, a])
  expect(titres()).toEqual(['B', 'A'])
  activer(s2)
  expect(titres()).toEqual(['B'])
})

it('dupliquer une séance recopie ses annexes', () => {
  const s1 = seance('S1')
  activer(s1)
  annexes.addAnnexe(fichier('A'))
  annexes.addAnnexe(fichier('B'))
  timeline.dupliquerSeance(s1, 'Copie', null, new Map())
  expect(titres()).toEqual(['A', 'B'])
})
