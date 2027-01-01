import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { activer, fermerBaseEssai, lieu, objet, ouvrirBaseEssai, pj, seance } from './base'

/* L'écran et les téléphones : ce que la fouille et le moteur de distance lisent. */
const ecran = vi.hoisted(() => ({ placeId: null as number | null, frozen: false, slide: { type: 'place' } }))
vi.mock('../../display', () => ({
  ratioEcran: () => 1,
  getState: () => ecran,
  versMj: vi.fn(),
  chasseABouge: vi.fn(),
  ecouterPions: vi.fn()
}))
vi.mock('../../mobile', () => ({ repereDuPlan: () => ({ w: 1000, h: 1000 }), broadcast: vi.fn() }))

import * as chasse from '../../chasse'
import * as fouille from '../../fouille'
import { reinitialiser } from '../../reinitialiser'
import * as objets from '../repos/objets'
import { setConstruction } from '../repos/construction'
import { dupliquerSeance } from '../repos/timeline'
import { addPion, movePion } from '../repos/pions'

let s: number
let salle: number
let comptoir: number
let alexis: number
let pion: number

beforeEach(() => {
  ouvrirBaseEssai()
  s = seance('S1')
  activer(s)
  salle = lieu('Salle', s)
  Object.assign(ecran, { placeId: salle, frozen: false, slide: { type: 'place' } })
  /* Dix cases d'un mètre ; le comptoir au centre, de 3 à 7 m en largeur, de 4 à 6 en hauteur. */
  setConstruction(salle, {
    v: 1, largeur: 10, hauteur: 10, casePx: 100, metresParCase: 1,
    sols: [], murs: [], ouvertures: [], zones: [],
    objets: [{ id: 'comptoir', assetId: 'x', x: 5, y: 5, l: 4, h: 2, angle: 0, bloquePas: true, bloqueVue: false }]
  } as never)
  chasse.plansChanges()
  comptoir = objets.addInventaire('Comptoir').id
  objets.updateInventaire(comptoir, { meubleId: 'comptoir', aFouiller: true })
  alexis = pj('Alexis')
  pion = addPion({ placeId: salle, characterId: alexis, x: 0.5, y: 0.7 }).id
})
afterEach(() => {
  fouille.oublier()
  chasse.oublier()
  fermerBaseEssai()
})
const inv = (): ReturnType<typeof objets.listInventaires>[number] => objets.listInventaires().find((i) => i.id === comptoir)!

it('devant le meuble, on propose de le fouiller ; plus loin, non', () => {
  expect(fouille.pour(alexis)).toEqual([{ id: comptoir, nom: 'Comptoir', etat: 'possible' }])
  movePion(pion, 0.5, 0.8)
  expect(fouille.pour(alexis)).toEqual([])
  expect(fouille.demander(alexis, comptoir)).toBeNull()
  movePion(pion, 0.5, 0.95)
  expect(fouille.demander(alexis, comptoir)).toMatch(/plus devant/)
})

it('rien à fouiller sur un écran figé, noir, ou quand le pion est sur un autre plan', () => {
  ecran.frozen = true
  expect(fouille.pour(alexis)).toEqual([])
  Object.assign(ecran, { frozen: false, slide: { type: 'black' } })
  expect(fouille.pour(alexis)).toEqual([])
  Object.assign(ecran, { slide: { type: 'place' }, placeId: lieu('Cave', s) })
  expect(fouille.pour(alexis)).toEqual([])
})

it('le MJ voit la demande et le contenu ; oui ouvre le meuble, une fois pour toutes', () => {
  objets.remplir(comptoir, [objet(s, 'Clé')])
  fouille.demander(alexis, comptoir)
  expect(fouille.pour(alexis)[0].etat).toBe('attente')
  expect(fouille.enAttente()).toEqual([
    expect.objectContaining({ characterId: alexis, nom: 'Alexis', meuble: 'Comptoir', contenu: ['Clé'] })
  ])
  expect(fouille.repondre(alexis, comptoir, true)).toBe('Comptoir')
  expect(inv()).toMatchObject({ ouvert: true, aFouiller: true })
  expect(fouille.enAttente()).toEqual([])
  expect(fouille.pour(alexis)).toEqual([])
})

it('un meuble vide se fouille aussi', () => {
  fouille.demander(alexis, comptoir)
  expect(fouille.enAttente()[0].contenu).toEqual([])
  fouille.repondre(alexis, comptoir, true)
  expect(inv().ouvert).toBe(true)
})

it('un refus tient tant qu’il reste devant ; revenu, il peut redemander', () => {
  fouille.demander(alexis, comptoir)
  fouille.repondre(alexis, comptoir, false)
  fouille.demander(alexis, comptoir)
  fouille.revoir()
  expect(fouille.pour(alexis)[0].etat).toBe('refusee')
  expect(fouille.enAttente()).toEqual([])
  expect(inv().ouvert).toBe(false)
  movePion(pion, 0.5, 0.95)
  fouille.revoir()
  movePion(pion, 0.5, 0.7)
  expect(fouille.pour(alexis)[0].etat).toBe('possible')
})

it('la demande tombe si le pion s’éloigne, ou si le MJ ouvre le meuble lui-même', () => {
  fouille.demander(alexis, comptoir)
  movePion(pion, 0.5, 0.95)
  fouille.revoir()
  expect(fouille.enAttente()).toEqual([])
  movePion(pion, 0.5, 0.7)
  fouille.demander(alexis, comptoir)
  objets.updateInventaire(comptoir, { aFouiller: true, ouvert: true })
  fouille.revoir()
  expect(fouille.enAttente()).toEqual([])
})

it('le montrer autrement ne le laisse plus à fouiller', () => {
  expect(objets.updateInventaire(comptoir, { ouvert: true })).toMatchObject({ ouvert: true, aFouiller: false })
  expect(objets.updateInventaire(comptoir, { aFouiller: true })).toMatchObject({ ouvert: false, aFouiller: true })
  expect(objets.updateInventaire(comptoir, { enPochette: true })).toMatchObject({ enPochette: true, aFouiller: false })
  expect(objets.updateInventaire(comptoir, { nom: 'Bar' })).toMatchObject({ aFouiller: false })
})

it('réinitialiser la séance referme ce qu’on a fouillé, pas le camion', () => {
  objets.updateInventaire(comptoir, { aFouiller: true, ouvert: true })
  const camion = objets.addInventaire('Camion').id
  objets.updateInventaire(camion, { ouvert: true })
  reinitialiser({ objets: true } as never)
  expect(inv()).toMatchObject({ ouvert: false, aFouiller: true })
  expect(objets.listInventaires().find((i) => i.id === camion)!.ouvert).toBe(true)
})

it('une séance dupliquée a de nouveau ses meubles à fouiller', () => {
  objets.updateInventaire(comptoir, { aFouiller: true, ouvert: true })
  const copie = dupliquerSeance(s, 'Copie', null, new Map())
  activer(copie.id)
  expect(objets.listInventaires()).toEqual([
    expect.objectContaining({ nom: 'Comptoir', meubleId: 'comptoir', ouvert: false, aFouiller: true })
  ])
})
