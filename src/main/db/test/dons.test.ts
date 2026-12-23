import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { activer, fermerBaseEssai, lieu, objet, ouvrirBaseEssai, pj, placer, pnj, seance } from './base'

const ecran = vi.hoisted(() => ({ placeId: null as number | null }))
vi.mock('../../display', () => ({
  ratioEcran: () => 1,
  getState: () => ({ placeId: ecran.placeId }),
  versMj: vi.fn(),
  chasseABouge: vi.fn(),
  ecouterPions: vi.fn()
}))
vi.mock('../../mobile', () => ({ repereDuPlan: () => ({ w: 1000, h: 1000 }), broadcast: vi.fn() }))

import * as chasse from '../../chasse'
import * as dons from '../../dons'
import { getDb } from '../index'
import * as objets from '../repos/objets'
import * as reglages from '../repos/reglages'
import { addPion } from '../repos/pions'
import { addMur } from '../repos/murs'

let s: number
let salle: number
let ana: number
let bob: number
let pionBob: number

/* Sans échelle, le plan fait 30 m de large : 0,1 = 3 m. */
beforeEach(() => {
  ouvrirBaseEssai()
  s = seance('S1')
  activer(s)
  salle = lieu('Salle', s)
  ecran.placeId = salle
  ana = pj('Ana')
  bob = pj('Bob')
  addPion({ placeId: salle, characterId: ana, x: 0.5, y: 0.5 })
  pionBob = addPion({ placeId: salle, characterId: bob, x: 0.56, y: 0.5 })!.id
})
afterEach(() => {
  dons.oublier()
  chasse.oublier()
  fermerBaseEssai()
})

const chez = (nom: string, perso: number, emplacement: string | null = null): number => {
  const p = placer(objet(s, nom), s, { port: 'pj', characterId: perso, etat: 'porte' })
  if (emplacement) getDb().prepare(`UPDATE objet_placement SET emplacement = ? WHERE id = ?`).run(emplacement, p)
  return p
}
const bouger = (x: number): void => void getDb().prepare(`UPDATE pion SET x = ? WHERE id = ?`).run(x, pionBob)
const affaires = (perso: number): [string, number, string | null][] =>
  objets.objetsDe(perso).map((o) => [o.nom, o.qte, o.emplacement])

it('les voisins : à moins de 3 m, sans mur, joueurs et pions visibles seulement', () => {
  addPion({ placeId: salle, characterId: pnj('Gardien', s), x: 0.5, y: 0.52 })
  expect(chasse.voisinsDe(ana)).toEqual([bob])
  expect(chasse.voisinsDe(bob)).toEqual([ana])
  bouger(0.61)
  expect(chasse.voisinsDe(ana)).toEqual([])
  bouger(0.56)
  addMur({ placeId: salle, nature: 'mur', pts: [[0.53, 0], [0.53, 1]] })
  chasse.plansChanges()
  expect(chasse.voisinsDe(ana)).toEqual([])
  expect(chasse.voisinsDe(pj('Sans pion'))).toEqual([])
})

it('rien ne bouge avant le oui ; ensuite l’objet est dans les poches de l’autre', () => {
  const lampe = chez('Lampe', ana, 'main-d')
  expect(dons.proposer(ana, bob, lampe)).toBeNull()
  expect(affaires(ana)).toEqual([['Lampe', 1, 'main-d']])
  const [d] = dons.enCours()
  /* Seul celui à qui on tend peut répondre. */
  expect(dons.repondre(d.id, ana, true)).toHaveProperty('erreur')
  expect(dons.repondre(d.id, bob, true)).toMatchObject({ nom: 'Lampe' })
  expect(affaires(ana)).toEqual([])
  expect(affaires(bob)).toEqual([['Lampe', 1, null]])
  expect(dons.enCours()).toEqual([])
  expect(dons.issueDe(ana)).toMatchObject({ oui: true, a: bob, nom: 'Lampe' })
  /* Deux touchers : le second ne donne rien de plus. */
  expect(dons.repondre(d.id, bob, true)).toHaveProperty('erreur')
})

it('non : il le garde', () => {
  const lampe = chez('Lampe', ana)
  dons.proposer(ana, bob, lampe)
  dons.repondre(dons.enCours()[0].id, bob, false)
  expect(affaires(ana)).toEqual([['Lampe', 1, null]])
  expect(affaires(bob)).toEqual([])
  expect(dons.issueDe(ana)).toMatchObject({ oui: false })
})

it('d’une pile, un seul part', () => {
  const piles = chez('Piles', ana)
  getDb().prepare(`UPDATE objet_placement SET qte = 3 WHERE id = ?`).run(piles)
  dons.proposer(ana, bob, piles)
  dons.repondre(dons.enCours()[0].id, bob, true)
  expect(affaires(ana)).toEqual([['Piles', 2, null]])
  expect(affaires(bob)).toEqual([['Piles', 1, null]])
})

it('poches pleines : refusé d’avance, sans rien déplacer ; et au moment du oui', () => {
  reglages.poser('sac.capacite', '1')
  const lampe = chez('Lampe', ana)
  const corde = chez('Corde', bob)
  expect(dons.proposer(ana, bob, lampe)).toMatch(/Bob est plein/)
  expect(affaires(ana)).toEqual([['Lampe', 1, null]])
  expect(dons.enCours()).toEqual([])

  objets.jeter(corde)
  expect(dons.proposer(ana, bob, lampe)).toBeNull()
  chez('Corde', bob)
  const [d] = dons.enCours()
  expect(dons.repondre(d.id, bob, true)).toMatchObject({ erreur: expect.stringMatching(/plein/) })
  expect(affaires(ana)).toEqual([['Lampe', 1, null]])
  /* L'offre tient encore : il peut dire non. */
  expect(dons.repondre(d.id, bob, false)).toHaveProperty('don')
})

it('l’offre tombe si on s’éloigne, si l’objet part, ou si on se ravise', () => {
  const lampe = chez('Lampe', ana)
  dons.proposer(ana, bob, lampe)
  bouger(0.9)
  expect(dons.enCours()).toEqual([])
  expect(dons.proposer(ana, bob, lampe)).toMatch(/trop loin/)
  bouger(0.56)
  dons.proposer(ana, bob, lampe)
  dons.annuler(dons.enCours()[0].id, bob)
  expect(dons.enCours()).toHaveLength(1)
  dons.annuler(dons.enCours()[0].id, ana)
  expect(dons.enCours()).toEqual([])
  dons.proposer(ana, bob, lampe)
  objets.jeter(lampe)
  expect(dons.enCours()).toEqual([])
})

it('les objets laissés : découverts seulement, et sans trahir le nom d’une pièce', () => {
  const secrete = lieu('Crypte secrète', s)
  getDb().prepare(`UPDATE place SET tier = 'niveau' WHERE id = ?`).run(salle)
  getDb().prepare(`UPDATE place SET tier = 'lieu', parent_id = ?, nom_montre = 0 WHERE id = ?`).run(salle, secrete)
  placer(objet(s, 'Clé'), s, { port: 'lieu', placeId: secrete, etat: 'trouve' })
  placer(objet(s, 'Trésor'), s, { port: 'lieu', placeId: secrete, etat: 'cache' })
  placer(objet(s, 'Corde'), s, { port: 'lieu', placeId: salle, etat: 'trouve' })
  chez('Lampe', ana)
  const vus = (): [string, string][] => objets.objetsLaisses().map((o) => [o.nom, o.ou])
  expect(vus()).toEqual([['Clé', 'Salle'], ['Corde', 'Salle']])
  getDb().prepare(`UPDATE place SET nom_montre = 1 WHERE id = ?`).run(secrete)
  expect(vus()).toEqual([['Clé', 'Crypte secrète'], ['Corde', 'Salle']])
})

it('on ne donne que ses affaires', () => {
  expect(dons.proposer(ana, bob, chez('Corde', bob))).toMatch(/plus disponible/)
})
