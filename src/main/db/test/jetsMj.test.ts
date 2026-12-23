import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, ouvrirBaseEssai, seance } from './base'
import * as rolls from '../repos/rolls'

beforeEach(() => {
  ouvrirBaseEssai()
  activer(seance('S1'))
})
afterEach(() => fermerBaseEssai())

it('un jet MJ s’écrit au journal, marqué MJ, avec son dé et son bonus', () => {
  const r = rolls.rollMj({ faces: 8, characterId: null, label: 'Jet MJ', bonus: 2 }, 5)
  expect(r.mj).toBe(1)
  expect(r.formula).toBe('1d8')
  expect(r.result).toBe(7)
  expect(r.target).toBe(2)
  expect(r.detail).toBe('d8=5 +2')
  expect(r.level).toBe('neutre')
  expect(rolls.listRolls().map((x) => x.id)).toEqual([r.id])
})

it('le dé MJ reste dans ses bornes, et seul le d20 connaît critique et maladresse', () => {
  expect(rolls.rollMj({ faces: 20, characterId: null, label: 'x', bonus: 0 }, 20).level).toBe('critique')
  expect(rolls.rollMj({ faces: 20, characterId: null, label: 'x', bonus: 0 }, 1).level).toBe('maladresse')
  expect(rolls.rollMj({ faces: 6, characterId: null, label: 'x', bonus: 0 }, 6).level).toBe('neutre')
  for (let i = 0; i < 50; i++) {
    const r = rolls.rollMj({ faces: 4, characterId: null, label: 'x', bonus: 0 })
    expect(r.result).toBeGreaterThanOrEqual(1)
    expect(r.result).toBeLessThanOrEqual(4)
  }
})

it('les statistiques ignorent les jets MJ', () => {
  rolls.recordRoll({ characterId: null, label: 'FOR', system: 'd20-plus', target: 1, die: 12 })
  rolls.rollMj({ faces: 20, characterId: null, label: 'Jet MJ', bonus: 0 }, 20)
  expect(rolls.rollStats().total).toBe(1)
  expect(rolls.listRolls().find((x) => x.label === 'FOR')!.mj).toBe(0)
})

it('avec un PNJ : sa carac et ses bonus s’ajoutent, le « prochain jet » s’use', async () => {
  const { lancerMj } = await import('../../jetDuPerso')
  const chars = await import('../repos/characters')
  const { getDb, activeCampaignId, activeSessionId } = await import('../index')
  const st = chars.campaignSheet().spec.stats[0]
  const data = JSON.stringify({
    stats: { [st.key]: 14 },
    modifs: [{ id: 'm1', valeur: 3, raison: 'Béni', caracKey: st.key, duree: { genre: 'jets', reste: 1 } }]
  })
  const id = Number(
    getDb()
      .prepare(`INSERT INTO character (campaign_id, template_id, session_id, name, data, kind) VALUES (?, ?, ?, 'Rosalind', ?, 'pnj')`)
      .run(activeCampaignId(), chars.campaignSheet().id, activeSessionId(), data).lastInsertRowid
  )
  const avec = lancerMj(6, id, st.key, 4)
  expect(avec.roll.mj).toBe(1)
  expect(avec.roll.formula).toBe('1d6')
  expect(avec.roll.characterName).toBe('Rosalind')
  expect(avec.bonus).toBe(2 + 3)
  expect(avec.total).toBe(9)
  expect(avec.roll.detail).toContain('+3 Béni')
  /* Le « prochain jet » est passé : il ne reste plus. */
  expect(chars.getCharacter(id)!.data.modifs ?? []).toEqual([])

  const sans = lancerMj(12, null, null, 7)
  expect(sans).toMatchObject({ de: 7, bonus: 0, total: 7, faces: 12 })
  expect(sans.roll.label).toBe('Jet MJ')
})

it('réinitialiser la séance : jets des joueurs et jets MJ se vident chacun à part', async () => {
  const { reinitialiser } = await import('../../reinitialiser')
  const rien = {
    objets: false, jaugesPj: false, jaugesPnj: false, modifs: false, journalJauges: false,
    journalJets: false, jetsMj: false, tiragesTables: false, etatSm: false, surlignages: false,
    pionsPj: false, sons: false, mots: false, lieux: false, nomsPieces: false, portes: false, empreintes: false,
    pochette: false, coches: false, carnet: false
  }
  rolls.recordRoll({ characterId: null, label: 'FOR', system: 'd20-plus', target: 1, die: 12 })
  rolls.rollMj({ faces: 6, characterId: null, label: 'Jet MJ', bonus: 0 }, 3)

  reinitialiser({ ...rien, jetsMj: true } as any)
  expect(rolls.listRolls().map((r) => r.label)).toEqual(['FOR'])

  rolls.rollMj({ faces: 6, characterId: null, label: 'Jet MJ', bonus: 0 }, 3)
  reinitialiser({ ...rien, journalJets: true } as any)
  expect(rolls.listRolls().map((r) => r.label)).toEqual(['Jet MJ'])
})

it('un dé seul : ni carac ni bonus, et le « prochain jet » ne s’use pas', async () => {
  const { noterJet } = await import('../../jetDuPerso')
  const chars = await import('../repos/characters')
  const { getDb, activeCampaignId, activeSessionId } = await import('../index')
  const modifs = [{ id: 'm1', valeur: 3, raison: 'Béni', caracKey: null, duree: { genre: 'jets', reste: 1 } }]
  const id = Number(
    getDb()
      .prepare(`INSERT INTO character (campaign_id, template_id, session_id, name, data, kind) VALUES (?, ?, ?, 'Ada', ?, 'pj')`)
      .run(activeCampaignId(), chars.campaignSheet().id, activeSessionId(), JSON.stringify({ stats: {}, modifs })).lastInsertRowid
  )
  const fait = noterJet(chars.getCharacter(id)!, null, 14)!
  expect(fait).toMatchObject({ bonus: 0, total: 14, lignes: [], use: false, reussi: null })
  expect(fait.roll).toMatchObject({ label: 'Dé seul', formula: '1d20', target: 0, result: 14, detail: 'd20=14', mj: 0 })
  expect(chars.getCharacter(id)!.data.modifs).toHaveLength(1)
  /* Un autre dé : son nom et sa formule le disent, et un 1 n'y est pas une maladresse. */
  const d6 = noterJet(chars.getCharacter(id)!, null, 1, undefined, 6)!
  expect(d6.roll).toMatchObject({ label: 'Dé seul · d6', formula: '1d6', result: 1, detail: 'd6=1', level: 'neutre' })
  const st = chars.campaignSheet().spec.stats[0]
  const d100 = noterJet(chars.getCharacter(id)!, st.key, 87, undefined, 100)!
  expect(d100.roll).toMatchObject({ formula: '1d100', result: 87 + d100.bonus, target: d100.bonus, level: 'neutre' })
  expect(d100.bonus).toBe(3)
  /* Une compétence reste au d20, quoi qu'on demande. */
  expect(noterJet(chars.getCharacter(id)!, st.key, 12, { nom: 'Tarot', seuil: 10 }, 6)!.roll.formula).toBe('1d20')
  /* Une carac inconnue reste refusée : seul `null` veut dire « aucune ». */
  expect(noterJet(chars.getCharacter(id)!, 'nexistepas', 14)).toBeNull()
})
