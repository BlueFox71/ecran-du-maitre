import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { activer, fermerBaseEssai, fichier, lieu, objet, ouvrirBaseEssai, pj, placer, seance } from './base'

/* L'écran et les téléphones : on n'en garde que ce que le moteur lit ou appelle. */
vi.mock('../../display', () => ({
  ratioEcran: () => 1,
  versMj: vi.fn(),
  calqueABouge: vi.fn(),
  ecouterPions: vi.fn(),
  ecouterCalque: vi.fn()
}))
vi.mock('../../mobile', () => ({
  repereDuPlan: () => ({ w: 1000, h: 1000 }),
  broadcast: vi.fn()
}))

import * as display from '../../display'
import * as moteur from '../../empreintes'
import { getDb } from '../index'
import * as empreintes from '../repos/empreintes'
import * as pochette from '../repos/pochette'
import { addPion } from '../repos/pions'
import { addMur } from '../repos/murs'
import { TEINTE_UV } from '@shared/empreintes'

let s: number
let salle: number
let ana: number

beforeEach(() => {
  ouvrirBaseEssai()
  s = seance('S1')
  activer(s)
  salle = lieu('Salle', s)
  ana = pj('Ana')
  vi.clearAllMocks()
})
afterEach(() => {
  moteur.oublier()
  fermerBaseEssai()
})

/** Ana tient une lampe UV allumée (10 % de la largeur ≈ 3 m sur 30 m, faisceau 30°), son pion au centre. */
function anaEclaire(cap: number): number {
  const o = objet(s, 'Lampe UV')
  getDb()
    .prepare(`UPDATE objet SET effets = ? WHERE id = ?`)
    .run(JSON.stringify([{ id: 'e', tete: 'Éclaire', detail: '30 % 30°', teinte: TEINTE_UV }]), o)
  const pl = placer(o, s, { port: 'pj', characterId: ana, etat: 'porte' })
  getDb().prepare(`UPDATE objet_placement SET emplacement = 'main-d' WHERE id = ?`).run(pl)
  const p = addPion({ placeId: salle, characterId: ana, x: 0.5, y: 0.5 })
  tourner(p.id, cap)
  return p.id
}
const tourner = (pion: number, cap: number): void =>
  void getDb().prepare(`UPDATE pion SET rotation = ? WHERE id = ?`).run(cap, pion)

/** Une image de la bibliothèque, avec son fichier. */
function image(nom = 'main'): number {
  const i = fichier(nom)
  getDb().prepare(`UPDATE item SET rel_path = ? WHERE id = ?`).run(`Empreintes/${nom}.png`, i)
  return i
}
const aDroite = (): number =>
  empreintes.addEmpreinte({
    placeId: salle,
    x: 0.6,
    y: 0.5,
    imageItemId: image()
  }).id

it('un faisceau UV qui touche une empreinte cachée prévient le MJ', () => {
  const e = aDroite()
  anaEclaire(90)
  moteur.recalculer()
  expect(moteur.attentes()).toEqual([
    expect.objectContaining({
      empreinteId: e,
      characterId: ana,
      perso: 'Ana',
      piece: 'Salle'
    })
  ])
  expect(display.versMj).toHaveBeenCalledWith('empreintes:attente', moteur.attentes())
})

it('le faisceau qui reste dessus ne fait qu’une alerte', () => {
  aDroite()
  anaEclaire(90)
  moteur.recalculer()
  moteur.recalculer()
  moteur.recalculer()
  expect(moteur.attentes()).toHaveLength(1)
  expect(display.versMj).toHaveBeenCalledTimes(1)
})

it('« Ne pas montrer » : on peut retenter en repassant la lampe', () => {
  const e = aDroite()
  const p = anaEclaire(90)
  moteur.recalculer()
  moteur.juger(e, 'cache')
  expect(moteur.attentes()).toEqual([])
  moteur.recalculer()
  expect(moteur.attentes()).toEqual([])
  tourner(p, 270)
  moteur.recalculer()
  tourner(p, 90)
  moteur.recalculer()
  expect(moteur.attentes()).toHaveLength(1)
})

it('révélée floue, elle se montre et ne réalerte plus', () => {
  const e = aDroite()
  const p = anaEclaire(90)
  moteur.recalculer()
  moteur.juger(e, 'flou')
  expect(display.calqueABouge).toHaveBeenCalled()
  expect(moteur.empreintesVues(salle)).toEqual([expect.objectContaining({ id: e, flou: true })])
  tourner(p, 270)
  moteur.recalculer()
  tourner(p, 90)
  moteur.recalculer()
  expect(moteur.attentes()).toEqual([])
})

it('un mur entre la lampe et l’empreinte : rien', () => {
  aDroite()
  addMur({
    placeId: salle,
    nature: 'mur',
    pts: [
      [0.55, 0.3],
      [0.55, 0.7]
    ]
  })
  anaEclaire(90)
  moteur.recalculer()
  expect(moteur.attentes()).toEqual([])
})

it('une empreinte retirée pendant l’attente n’est plus attendue', () => {
  const e = aDroite()
  anaEclaire(90)
  moteur.recalculer()
  empreintes.removeEmpreinte(e)
  moteur.apresEdition()
  expect(moteur.attentes()).toEqual([])
})

it('la pièce de l’empreinte est celle dont le contour la contient', () => {
  const cuisine = lieu('Cuisine', s)
  getDb()
    .prepare(`UPDATE place SET parent_id = ?, tier = 'lieu', zone_pts = ? WHERE id = ?`)
    .run(
      salle,
      JSON.stringify([
        [0.55, 0.4],
        [0.7, 0.4],
        [0.7, 0.6],
        [0.55, 0.6]
      ]),
      cuisine
    )
  aDroite()
  anaEclaire(90)
  moteur.recalculer()
  expect(moteur.attentes()[0].piece).toBe('Cuisine')
})

it('transposée à la pochette : un document pour toute la table, dans « Empreintes UV », une seule fois', () => {
  const e = aDroite()
  moteur.juger(e, 'net')
  const photo = image('photo-1')
  moteur.transposerItem(e, photo)
  moteur.transposerItem(e, photo)
  const onglets = pochette.listOnglets().filter((o) => o.name === 'Empreintes UV')
  expect(onglets).toHaveLength(1)
  const docs = getDb()
    .prepare(`SELECT player_id AS p, visible AS v, onglet_id AS o FROM pochette WHERE item_id = ?`)
    .all(photo)
  expect(docs).toEqual([{ p: null, v: 1, o: onglets[0].id }])
})

const montrees = (item: number): number =>
  (
    getDb().prepare(`SELECT COUNT(*) AS n FROM pochette WHERE item_id = ? AND visible = 1`).get(item) as { n: number }
  ).n

it('révélée de nouveau, sa photo revient dans la pochette : recachée ou retirée entre-temps', () => {
  const e = aDroite()
  const photo = image('photo-1')
  const transposee = (): boolean => moteur.deLaSeance().find((x) => x.id === e)!.transposee
  moteur.transposerItem(e, photo)
  expect(transposee()).toBe(true)

  getDb().prepare(`UPDATE pochette SET visible = 0 WHERE item_id = ?`).run(photo)
  expect(transposee()).toBe(false)
  moteur.transposerItem(e, photo)
  expect(montrees(photo)).toBe(1)

  getDb().prepare(`DELETE FROM pochette WHERE item_id = ?`).run(photo)
  expect(transposee()).toBe(false)
  moteur.transposerItem(e, photo)
  expect(montrees(photo)).toBe(1)
})

it('vue nette après floue, la nouvelle photo prend la place de l’ancienne', () => {
  const e = aDroite()
  const floue = image('photo-floue')
  const nette = image('photo-nette')
  moteur.transposerItem(e, floue)
  moteur.transposerItem(e, nette)
  expect([montrees(floue), montrees(nette)]).toEqual([0, 1])
})

it('le numéro et la pièce de la photo', () => {
  const e = aDroite()
  expect(moteur.numero(e)).toEqual({ photo: 1, piece: 'Salle' })
  expect(moteur.numero(e)).toEqual({ photo: 1, piece: 'Salle' })
})

/* ---------------- relecture finale ---------------- */

it('sans échelle, le faisceau du moteur porte aussi loin que celui dessiné au téléphone', () => {
  /* 5 m sur un plan sans échelle : la lampe du calque compte 60 m de large, soit ≈ 0,083. */
  const o = objet(s, 'Lampe UV')
  getDb()
    .prepare(`UPDATE objet SET effets = ? WHERE id = ?`)
    .run(JSON.stringify([{ id: 'e', tete: 'Éclaire', detail: '5 m 30°', teinte: TEINTE_UV }]), o)
  const pl = placer(o, s, { port: 'pj', characterId: ana, etat: 'porte' })
  getDb().prepare(`UPDATE objet_placement SET emplacement = 'main-d' WHERE id = ?`).run(pl)
  tourner(addPion({ placeId: salle, characterId: ana, x: 0.5, y: 0.5 }).id, 90)
  empreintes.addEmpreinte({ placeId: salle, x: 0.62, y: 0.5, imageItemId: image() })
  moteur.recalculer()
  expect(moteur.attentes()).toEqual([])
})

it('« Recacher » une empreinte encore éclairée ne la refait pas sonner tout de suite', () => {
  const e = aDroite()
  anaEclaire(90)
  moteur.recalculer()
  moteur.juger(e, 'net')
  moteur.recalculer()
  moteur.juger(e, 'cache')
  moteur.recalculer()
  expect(moteur.attentes()).toEqual([])
})

it('une empreinte d’un lieu commun à toutes les séances est détectée aussi', () => {
  getDb().prepare(`UPDATE place SET session_id = NULL WHERE id = ?`).run(salle)
  aDroite()
  anaEclaire(90)
  moteur.recalculer()
  expect(moteur.attentes()).toHaveLength(1)
})

it('juger une empreinte disparue retire son alerte', () => {
  const e = aDroite()
  anaEclaire(90)
  moteur.recalculer()
  getDb().prepare(`DELETE FROM empreinte WHERE id = ?`).run(e)
  moteur.juger(e, 'net')
  expect(moteur.attentes()).toEqual([])
})

it('une erreur du moteur n’empêche pas les pions de bouger', () => {
  moteur.brancher()
  const ecoute = vi.mocked(display.ecouterPions).mock.calls[0][0]
  getDb().exec(`DROP TABLE empreinte`)
  expect(() => ecoute(salle)).not.toThrow()
})

it('la page Outils de chasse voit les empreintes de la séance, plan par plan, et pas celles d’une autre', () => {
  const grenier = lieu('Grenier', s)
  const autre = lieu('Ailleurs', seance('S2'))
  empreintes.addEmpreinte({ placeId: salle, x: 0.2, y: 0.2, imageItemId: null })
  empreintes.addEmpreinte({ placeId: grenier, x: 0.5, y: 0.5, imageItemId: null })
  empreintes.addEmpreinte({ placeId: autre, x: 0.5, y: 0.5, imageItemId: null })
  const vues = moteur.deLaSeance()
  expect(vues.map((e) => e.placeId).sort()).toEqual([salle, grenier].sort())
  expect(vues.find((e) => e.placeId === grenier)!.plan).toBe('Grenier')
})
