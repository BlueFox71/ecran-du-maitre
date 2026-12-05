import { afterEach, beforeEach, expect, it } from 'vitest'
import { fermerBaseEssai, lieu, ouvrirBaseEssai, seance } from './base'
import { activeCampaignId, getDb } from '../index'
import { getPlace, setLumGardePartout } from '../repos/places'

beforeEach(() => {
  ouvrirBaseEssai()
})
afterEach(() => fermerBaseEssai())

/** Un lieu qui porte une carte : la mémoire du regard n'a de sens que là. */
function avecCarte(id: number): number {
  const item = Number(
    getDb()
      .prepare(`INSERT INTO item (campaign_id, kind, title) VALUES (?, 'image', 'Plan')`)
      .run(activeCampaignId()).lastInsertRowid
  )
  getDb().prepare(`UPDATE place SET map_item_id = ? WHERE id = ?`).run(item, id)
  return id
}

it('la case des paramètres vaut pour les cartes qui existent déjà', () => {
  const s = seance('S1')
  const rdc = avecCarte(lieu('Rez-de-chaussée', s))
  const etage = avecCarte(lieu('Étage', s))
  const sansCarte = lieu('Jardin', s)
  expect(getPlace(rdc)?.lumGarde).toBe(false)

  expect(setLumGardePartout(true)).toBe(2)
  expect(getPlace(rdc)?.lumGarde).toBe(true)
  expect(getPlace(etage)?.lumGarde).toBe(true)
  expect(getPlace(sansCarte)?.lumGarde).toBe(false)

  /* Déjà réglées : rien ne change, et on le dit. */
  expect(setLumGardePartout(true)).toBe(0)
  expect(setLumGardePartout(false)).toBe(2)
  expect(getPlace(etage)?.lumGarde).toBe(false)
})
