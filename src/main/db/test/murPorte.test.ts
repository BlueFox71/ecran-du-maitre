import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, lieu, ouvrirBaseEssai, seance } from './base'
import { brechesDuLieu, poserBreches, setConstruction, synchroniserCalque } from '../repos/construction'
import { getOuverture, listOuvertures, updateOuverture } from '../repos/ouvertures'
import { constructionVide, deriverCalque, type Construction } from '@shared/construction'

let placeId: number

beforeEach(() => {
  ouvrirBaseEssai()
  const s = seance('S1')
  activer(s)
  placeId = lieu('La maison', s)
})
afterEach(() => fermerBaseEssai())

const maison = (murPorte: boolean): Construction => ({
  ...constructionVide(),
  murs: [{ id: 'm', assetId: 'pierre', pts: [[0, 5], [10, 5]], epaisseur: 0.4 }],
  ouvertures: [
    { id: 'mp', murId: 'm', nature: 'porte', assetId: murPorte ? '' : 'porte', d: 0.5, largeur: 2, ...(murPorte ? { murPorte: true } : {}) }
  ]
})

function synchro(c: Construction): void {
  setConstruction(placeId, c)
  synchroniserCalque(placeId, deriverCalque(c))
}

it('un mur à abattre arrive au calque marqué, fermé', () => {
  synchro(maison(true))
  expect(listOuvertures(placeId)).toEqual([
    expect.objectContaining({ nature: 'porte', murPorte: true, ouverte: false, breche: null })
  ])
})

it('sa brèche se pose, se relit en adresse et se retire', () => {
  synchro(maison(true))
  poserBreches(placeId, new Map([['mp', { rel: '.ecran-du-maitre/Plans construits/Brèches/x.png', x: 0.1, y: 0.2, w: 0.3, h: 0.1 }]]))
  const [o] = listOuvertures(placeId)
  expect(o.breche).toEqual({ url: expect.stringMatching(/^jdr:\/\/media\//), x: 0.1, y: 0.2, w: 0.3, h: 0.1 })
  expect(brechesDuLieu(placeId)).toEqual(['.ecran-du-maitre/Plans construits/Brèches/x.png'])
  poserBreches(placeId, new Map())
  expect(listOuvertures(placeId)[0].breche).toBeNull()
})

it('abattu en séance, il le reste quand on réenregistre ; redevenu porte, il perd sa brèche', () => {
  synchro(maison(true))
  const [o] = listOuvertures(placeId)
  updateOuverture(o.id, { ouverte: true })
  synchro(maison(true))
  expect(getOuverture(o.id)).toEqual(expect.objectContaining({ ouverte: true, murPorte: true }))
  poserBreches(placeId, new Map([['mp', { rel: 'a.png', x: 0, y: 0, w: 1, h: 1 }]]))
  synchro(maison(false))
  poserBreches(placeId, new Map([['mp', { rel: 'a.png', x: 0, y: 0, w: 1, h: 1 }]]))
  const apres = getOuverture(o.id)!
  expect(apres.murPorte).toBeUndefined()
  expect(apres.breche).toBeUndefined()
  expect(brechesDuLieu(placeId)).toEqual([])
})
