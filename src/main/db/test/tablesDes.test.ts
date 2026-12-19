import { afterEach, beforeEach, expect, it } from 'vitest'
import { activer, fermerBaseEssai, ouvrirBaseEssai, seance } from './base'
import { getDb } from '../index'
import * as td from '../repos/tablesDes'
import { dupliquerSeance } from '../repos/timeline'
import { reinitialiser } from '../../reinitialiser'
import type { LigneTable } from '@shared/tablesDes'

let s: number

beforeEach(() => {
  ouvrirBaseEssai()
  s = seance('S1')
  activer(s)
})
afterEach(() => fermerBaseEssai())

const lignes = (typeId: number | null = null): LigneTable[] => [
  { de: 1, a: 10, titre: 'Silence', description: 'Rien.', effets: [{ typeId, texte: 'Moyen −5' }] },
  { de: 11, a: 20, titre: 'Le cri', description: 'Fort.', effets: [] }
]

/** Un groupe et une table dans la séance ; rend l'id de la table. */
function table(sid = s, groupe = 'Colère', nom = 'Colère 1-2', typeId: number | null = null): number {
  const c = td.ecrireGroupe({ sessionId: sid, nom: groupe })
  const g = c.groupes.find((x) => x.nom === groupe)!
  const c2 = td.ecrireTable({ groupeId: g.id, nom, note: '', faces: 20, lignes: lignes(typeId) })
  return c2.tables.find((t) => t.nom === nom)!.id
}

const type = (nom: string): number =>
  td.ecrireType({ nom, couleur: 'rouge', prefixe: true, explication: '' }).find((t) => t.nom === nom)!.id

it('types : créer, ranger, effacer', () => {
  const a = type('Choc')
  const b = type('Prix')
  expect(td.rangerTypes([b, a]).map((t) => t.id)).toEqual([b, a])
  expect(td.effacerType(a).map((t) => t.id)).toEqual([b])
})

it('un type effacé laisse ses effets intacts', () => {
  const a = type('Choc')
  table(s, 'Colère', 'Colère 1-2', a)
  expect(td.usagesType(a)).toBe(1)
  td.effacerType(a)
  expect(td.contenu(s).tables[0].lignes[0].effets[0]).toEqual({ typeId: a, texte: 'Moyen −5' })
})

it('une table appartient à la séance de son groupe', () => {
  const s2 = seance('S2')
  table()
  expect(td.contenu(s).tables).toHaveLength(1)
  expect(td.contenu(s).tables[0].sessionId).toBe(s)
  expect(td.contenu(s2).tables).toHaveLength(0)
})

it('effacer un groupe emporte ses tables', () => {
  table()
  const g = td.contenu(s).groupes[0].id
  expect(td.effacerGroupe(g)).toEqual({ groupes: [], tables: [] })
})

it('copierTable va dans le groupe du même nom, créé au besoin', () => {
  const s2 = seance('S2')
  const t = table()
  td.tirer(t, true, () => 0)
  td.copierTable(t, s2)
  td.copierTable(t, s2)
  const c = td.contenu(s2)
  expect(c.groupes.map((g) => g.nom)).toEqual(['Colère'])
  expect(c.tables).toHaveLength(2)
  expect(c.tables[0].sortis).toEqual([])
  td.ecrireTable({ ...c.tables[0], nom: 'Changée' })
  expect(td.contenu(s).tables[0].nom).toBe('Colère 1-2')
})

it('tirer note l’historique et les sortis', () => {
  const t = table()
  const r = td.tirer(t, true, () => 0)
  expect(r.n).toBe(1)
  expect(r.ligne?.titre).toBe('Silence')
  expect(td.tirages(s)[0]).toMatchObject({ n: 1, tableNom: 'Colère 1-2', titre: 'Silence', tableId: t })
  expect(td.contenu(s).tables[0].sortis).toEqual([1])
})

it('l’historique garde 60 tirages', () => {
  const t = table()
  for (let i = 0; i < 65; i++) td.tirer(t, false)
  expect(td.tirages(s)).toHaveLength(60)
})

it('effacerTirages vide l’historique et les sortis', () => {
  const t = table()
  td.tirer(t, true, () => 0)
  td.tirer(t, true, () => 0.9)
  expect(td.effacerTirages(s)).toBe(2)
  expect(td.tirages(s)).toEqual([])
  expect(td.contenu(s).tables[0].sortis).toEqual([])
})

it('supprimer la séance emporte tout sauf les types', () => {
  const a = type('Choc')
  const t = table()
  td.tirer(t, false)
  getDb().prepare(`DELETE FROM game_session WHERE id = ?`).run(s)
  const n = (q: string): number => (getDb().prepare(q).get(s) as { n: number }).n
  expect(n(`SELECT COUNT(*) AS n FROM de_groupe WHERE session_id = ?`)).toBe(0)
  expect(n(`SELECT COUNT(*) AS n FROM de_table WHERE session_id = ?`)).toBe(0)
  expect(n(`SELECT COUNT(*) AS n FROM de_tirage WHERE session_id = ?`)).toBe(0)
  expect(td.listTypes().map((x) => x.id)).toEqual([a])
})

it('dupliquer copie les tables ; la suite garde les tirages', () => {
  const t = table()
  td.tirer(t, true, () => 0)
  const s2 = seance('S2')
  const s3 = seance('S3')
  td.copierTablesSeance(s, s2, false)
  td.copierTablesSeance(s, s3, true)
  const c2 = td.contenu(s2)
  expect(c2.tables).toHaveLength(1)
  expect(c2.tables[0].sortis).toEqual([])
  expect(td.tirages(s2)).toEqual([])
  const c3 = td.contenu(s3)
  expect(c3.tables[0].sortis).toEqual([1])
  expect(td.tirages(s3)).toEqual([expect.objectContaining({ n: 1, tableId: c3.tables[0].id })])
  expect(c3.tables[0].groupeId).toBe(c3.groupes[0].id)
})

it('dupliquerSeance emporte les tables de la séance', () => {
  table()
  const n = dupliquerSeance(s, 'Copie', null, new Map())
  expect(td.contenu(n.id).tables.map((t) => t.nom)).toEqual(['Colère 1-2'])
})

it('la réinitialisation vide les tirages et garde les tables', () => {
  const t = table()
  td.tirer(t, false)
  const tousFaux = {
    objets: false, jaugesPj: false, jaugesPnj: false, modifs: false, journalJauges: false, journalJets: false,
    etatSm: false, surlignages: false, pionsPj: false, sons: false, mots: false
  }
  const r = reinitialiser({ ...tousFaux, tiragesTables: true } as any)
  expect(r.tirages).toBe(1)
  expect(td.tirages(s)).toEqual([])
  expect(td.contenu(s).tables).toHaveLength(1)
})
