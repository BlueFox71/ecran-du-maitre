import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, ouvrirBaseEssai, pj, seance } from './base'
import * as chars from '../repos/characters'
import type { TemplateSpec } from '@shared/types'

beforeEach(() => {
  ouvrirBaseEssai()
})
afterEach(() => fermerBaseEssai())

const fiche = (...stats: string[]): TemplateSpec => ({
  rollSystem: 'd20-plus',
  gauges: [],
  stats: stats.map((k) => ({ key: k, label: k.toUpperCase() })),
  skills: [],
  skillLimit: null
})
const cles = (): string[] => chars.campaignSheet().spec.stats.map((s) => s.key)

it('changer la fiche vaut pour la séance ouverte et les suivantes, pas pour celles d’avant', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  const s3 = seance('S3')
  activer(s1)
  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('for', 'dex') })
  const ana = pj('Ana')
  chars.preparerSeance(s1)
  chars.setStat(ana, 'for', 14)

  activer(s2)
  chars.preparerSeance(s2)
  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('dex', 'vol') })

  /* La séance ouverte et la suivante ont la nouvelle liste. */
  expect(cles()).toEqual(['dex', 'vol'])
  activer(s3)
  expect(cles()).toEqual(['dex', 'vol'])

  /* La séance d'avant garde la sienne, et la valeur qui allait avec. */
  activer(s1)
  expect(cles()).toEqual(['for', 'dex'])
  expect(chars.getCharacter(ana)!.data.stats.for).toBe(14)
})

it('rouvrir une ancienne séance et y changer la fiche la remet aux suivantes', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  activer(s1)
  const depart = cles()
  activer(s2)
  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('for') })
  /* S1, d'avant, a gardé la fiche de départ. */
  activer(s1)
  expect(cles()).toEqual(depart)
  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('cha') })
  expect(cles()).toEqual(['cha'])
  activer(s2)
  expect(cles()).toEqual(['cha'])
})

it('renommer une caractéristique vaut pour toutes les séances, même celles d’avant', () => {
  const s1 = seance('S1')
  const s2 = seance('S2')
  activer(s1)
  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('for', 'dex') })
  activer(s2)
  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('for') })
  const renomme = fiche('for')
  renomme.stats[0] = { key: 'for', label: 'Force', code: 'FOR' }
  chars.saveCampaignSheet({ name: 'Fiche', spec: renomme })
  activer(s1)
  /* S1 garde sa liste (avec DEX), mais FOR s'appelle Force partout. */
  expect(chars.campaignSheet().spec.stats).toEqual([
    { key: 'for', label: 'Force', code: 'FOR' },
    { key: 'dex', label: 'DEX' }
  ])
})

it('une caractéristique archivée garde les valeurs des personnages, et revient avec elles', () => {
  const s1 = seance('S1')
  activer(s1)
  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('for', 'dex') })
  const ana = pj('Ana')
  chars.preparerSeance(s1)
  chars.setStat(ana, 'dex', 15)

  const archivee = fiche('for')
  archivee.statsArchivees = [{ key: 'dex', label: 'DEX' }]
  chars.saveCampaignSheet({ name: 'Fiche', spec: archivee })
  expect(cles()).toEqual(['for'])
  expect(chars.getCharacter(ana)!.data.stats.dex).toBe(15)

  chars.saveCampaignSheet({ name: 'Fiche', spec: fiche('for', 'dex') })
  expect(chars.getCharacter(ana)!.data.stats.dex).toBe(15)
})
