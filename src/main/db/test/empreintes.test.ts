import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, lieu, objet, ouvrirBaseEssai, pj, placer, seance } from './base'
import { getDb } from '../index'
import { porteursDeLumiere } from '../repos/lumieres'
import * as empreintes from '../repos/empreintes'
import { changerEtage, copierLieu, recalerApresRognage } from '../repos/places'
import { TEINTE_UV } from '@shared/empreintes'

let s: number

beforeEach(() => {
  ouvrirBaseEssai()
  s = seance('S1')
  activer(s)
})
afterEach(() => fermerBaseEssai())

/** Une lampe de cette teinte, tenue allumée en main par un nouveau personnage. */
function lampeEnMain(teinte: string): number {
  const perso = pj('Ana')
  const o = objet(s, 'Lampe')
  getDb()
    .prepare(`UPDATE objet SET effets = ? WHERE id = ?`)
    .run(JSON.stringify([{ id: 'e1', tete: 'Éclaire', detail: '5 m 30°', teinte }]), o)
  const pl = placer(o, s, { port: 'pj', characterId: perso, etat: 'porte' })
  getDb().prepare(`UPDATE objet_placement SET emplacement = 'main-d' WHERE id = ?`).run(pl)
  return perso
}

it('une lampe en teinte UV est une lampe UV', () => {
  const perso = lampeEnMain(TEINTE_UV)
  expect(porteursDeLumiere(30)).toEqual([expect.objectContaining({ characterId: perso, uv: true, ouverture: 30 })])
})

it('une lampe simplement bleue ne l’est pas', () => {
  lampeEnMain('#8fb8ff')
  expect(porteursDeLumiere(30)).toEqual([expect.objectContaining({ uv: false })])
})

/* ---------------- le dépôt ---------------- */

it('pose, déplace et retire une empreinte, toujours dans le plan', () => {
  const rdc = lieu('Rez-de-chaussée', s)
  const e = empreintes.addEmpreinte({
    placeId: rdc,
    x: 1.4,
    y: 0.2,
    imageItemId: null
  })
  expect(e).toMatchObject({
    placeId: rdc,
    x: 1,
    y: 0.2,
    etat: 'cache',
    photo: null
  })
  expect(empreintes.updateEmpreinte(e.id, { x: 0.3, y: -2 })).toMatchObject({
    x: 0.3,
    y: 0
  })
  expect(empreintes.listEmpreintes(rdc)).toHaveLength(1)
  empreintes.removeEmpreinte(e.id)
  expect(empreintes.listEmpreintes(rdc)).toEqual([])
})

it('pivote une empreinte sans la déplacer, et sa copie garde l’orientation', () => {
  const rdc = lieu('Rez-de-chaussée', s)
  const e = empreintes.addEmpreinte({ placeId: rdc, x: 0.2, y: 0.7, imageItemId: null })
  expect(e.rotation).toBe(0)
  expect(empreintes.updateEmpreinte(e.id, { rotation: -15 })).toMatchObject({ x: 0.2, y: 0.7, rotation: 345 })
  expect(empreintes.updateEmpreinte(e.id, { rotation: 375 })).toMatchObject({ rotation: 15 })
  expect(empreintes.updateEmpreinte(e.id, { x: 0.4 })).toMatchObject({ x: 0.4, rotation: 15 })
  const jumeaux = copierLieu(rdc, seance('S2'))
  expect(empreintes.listEmpreintes(jumeaux.get(rdc)!)).toEqual([expect.objectContaining({ rotation: 15 })])
})

it('retourne une empreinte en miroir, sans toucher à son angle, et sa copie le reste', () => {
  const rdc = lieu('Rez-de-chaussée', s)
  const e = empreintes.addEmpreinte({ placeId: rdc, x: 0.2, y: 0.7, imageItemId: null })
  expect(e.miroir).toBe(false)
  empreintes.updateEmpreinte(e.id, { rotation: 30 })
  expect(empreintes.updateEmpreinte(e.id, { miroir: true })).toMatchObject({ rotation: 30, miroir: true })
  expect(empreintes.updateEmpreinte(e.id, { x: 0.4 })).toMatchObject({ miroir: true })
  const jumeaux = copierLieu(rdc, seance('S2'))
  expect(empreintes.listEmpreintes(jumeaux.get(rdc)!)).toEqual([expect.objectContaining({ rotation: 30, miroir: true })])
  expect(empreintes.updateEmpreinte(e.id, { miroir: false })).toMatchObject({ rotation: 30, miroir: false })
})

it('les photos se numérotent dans la séance, une fois par empreinte', () => {
  const a = empreintes.addEmpreinte({
    placeId: lieu('Cuisine', s),
    x: 0.5,
    y: 0.5,
    imageItemId: null
  })
  const b = empreintes.addEmpreinte({
    placeId: lieu('Cave', s),
    x: 0.5,
    y: 0.5,
    imageItemId: null
  })
  expect(empreintes.numeroterPhoto(a.id)).toBe(1)
  expect(empreintes.numeroterPhoto(b.id)).toBe(2)
  expect(empreintes.numeroterPhoto(a.id)).toBe(1)
  const s2 = seance('S2')
  const c = empreintes.addEmpreinte({
    placeId: lieu('Grenier', s2),
    x: 0.5,
    y: 0.5,
    imageItemId: null
  })
  expect(empreintes.numeroterPhoto(c.id)).toBe(1)
})

it('copiée dans une autre séance, une empreinte est de nouveau à trouver', () => {
  const rdc = lieu('Rez-de-chaussée', s)
  const e = empreintes.addEmpreinte({
    placeId: rdc,
    x: 0.2,
    y: 0.7,
    imageItemId: null
  })
  empreintes.juger(e.id, 'net')
  empreintes.numeroterPhoto(e.id)
  const jumeaux = copierLieu(rdc, seance('S2'))
  expect(empreintes.listEmpreintes(jumeaux.get(rdc)!)).toEqual([
    expect.objectContaining({ x: 0.2, y: 0.7, etat: 'cache', photo: null })
  ])
})

it('les empreintes suivent le plan quand le terrain s’agrandit', () => {
  const rdc = lieu('Rez-de-chaussée', s)
  const e = empreintes.addEmpreinte({
    placeId: rdc,
    x: 0.5,
    y: 0.5,
    imageItemId: null
  })
  recalerApresRognage(rdc, 1, 1, { x: 0, y: 0, w: 2, h: 1 })
  expect(empreintes.getEmpreinte(e.id)).toMatchObject({ x: 0.25, y: 0.5 })
})

it('un niveau devenu bâtiment garde ses empreintes sur son rez-de-chaussée, et inversement', () => {
  const manoir = lieu('Manoir', s)
  getDb().prepare(`UPDATE place SET tier = 'niveau' WHERE id = ?`).run(manoir)
  const e = empreintes.addEmpreinte({ placeId: manoir, x: 0.3, y: 0.3, imageItemId: null })
  changerEtage(manoir, 'lieu')
  const rdc = empreintes.getEmpreinte(e.id)?.placeId
  expect(rdc).toBeDefined()
  expect(rdc).not.toBe(manoir)
  changerEtage(manoir, 'niveau')
  expect(empreintes.getEmpreinte(e.id)?.placeId).toBe(manoir)
})
