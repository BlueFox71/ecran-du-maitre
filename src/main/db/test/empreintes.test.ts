import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, objet, ouvrirBaseEssai, pj, placer, seance } from './base'
import { getDb } from '../index'
import { porteursDeLumiere } from '../repos/lumieres'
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
