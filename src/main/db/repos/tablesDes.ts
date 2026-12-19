import { activeCampaignId, getDb } from '../index'
import { copierLigne } from '../copie'
import {
  tirer as tirerSur,
  type ContenuDes,
  type CouleurEffet,
  type GroupeDes,
  type LigneTable,
  type ResultatTirage,
  type TableDes,
  type TirageDes,
  type TypeEffet
} from '@shared/tablesDes'

/**
 * Les tables de dés : les types d'effets de la campagne, et pour chaque
 * séance ses groupes, ses tables et ses derniers tirages.
 */

const TIRAGES_GARDES = 60

/* ---------------- les types d'effets ---------------- */

interface LigneType {
  id: number
  ord: number
  nom: string
  couleur: string
  prefixe: number
  explication: string
}

const enType = (r: LigneType): TypeEffet => ({
  id: r.id,
  ord: r.ord,
  nom: r.nom,
  couleur: r.couleur as CouleurEffet,
  prefixe: !!r.prefixe,
  explication: r.explication
})

export function listTypes(): TypeEffet[] {
  return (
    getDb()
      .prepare(`SELECT * FROM effet_type WHERE campaign_id = ? ORDER BY ord, id`)
      .all(activeCampaignId()) as LigneType[]
  ).map(enType)
}

export function ecrireType(t: Omit<TypeEffet, 'id' | 'ord'> & { id?: number }): TypeEffet[] {
  const db = getDb()
  const c = activeCampaignId()
  if (t.id != null)
    db.prepare(
      `UPDATE effet_type SET nom = ?, couleur = ?, prefixe = ?, explication = ? WHERE id = ? AND campaign_id = ?`
    ).run(t.nom, t.couleur, t.prefixe ? 1 : 0, t.explication, t.id, c)
  else {
    const m = (db.prepare(`SELECT COALESCE(MAX(ord), -1) AS m FROM effet_type WHERE campaign_id = ?`).get(c) as {
      m: number
    }).m
    db.prepare(
      `INSERT INTO effet_type (campaign_id, ord, nom, couleur, prefixe, explication) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(c, m + 1, t.nom, t.couleur, t.prefixe ? 1 : 0, t.explication)
  }
  return listTypes()
}

/** Ses effets restent tels quels : ils s'afficheront « sans type ». */
export function effacerType(id: number): TypeEffet[] {
  getDb().prepare(`DELETE FROM effet_type WHERE id = ? AND campaign_id = ?`).run(id, activeCampaignId())
  return listTypes()
}

export function rangerTypes(ids: number[]): TypeEffet[] {
  const db = getDb()
  const c = activeCampaignId()
  const up = db.prepare(`UPDATE effet_type SET ord = ? WHERE id = ? AND campaign_id = ?`)
  db.transaction(() => ids.forEach((id, n) => up.run(n, id, c)))()
  return listTypes()
}

/** Combien d'effets, dans toutes les séances de la campagne, citent ce type. */
export function usagesType(id: number): number {
  const rows = getDb()
    .prepare(`SELECT lignes FROM de_table WHERE campaign_id = ?`)
    .all(activeCampaignId()) as { lignes: string }[]
  let n = 0
  for (const r of rows) for (const l of lire<LigneTable[]>(r.lignes, [])) n += l.effets.filter((e) => e.typeId === id).length
  return n
}

/* ---------------- groupes et tables ---------------- */

interface LigneGroupe {
  id: number
  session_id: number
  ord: number
  nom: string
}

interface LigneTableDb {
  id: number
  session_id: number
  groupe_id: number
  ord: number
  nom: string
  note: string
  faces: number
  lignes: string
  sortis: string
}

function lire<T>(json: string, defaut: T): T {
  try {
    return JSON.parse(json) as T
  } catch {
    return defaut
  }
}

const enGroupe = (r: LigneGroupe): GroupeDes => ({ id: r.id, sessionId: r.session_id, ord: r.ord, nom: r.nom })

const enTable = (r: LigneTableDb): TableDes => ({
  id: r.id,
  sessionId: r.session_id,
  groupeId: r.groupe_id,
  ord: r.ord,
  nom: r.nom,
  note: r.note,
  faces: r.faces,
  lignes: lire<LigneTable[]>(r.lignes, []),
  sortis: lire<number[]>(r.sortis, [])
})

export function contenu(sessionId: number): ContenuDes {
  const db = getDb()
  const c = activeCampaignId()
  const groupes = (
    db.prepare(`SELECT * FROM de_groupe WHERE campaign_id = ? AND session_id = ? ORDER BY ord, id`).all(c, sessionId) as LigneGroupe[]
  ).map(enGroupe)
  const rang = new Map(groupes.map((g, i) => [g.id, i]))
  const tables = (
    db.prepare(`SELECT * FROM de_table WHERE campaign_id = ? AND session_id = ? ORDER BY ord, id`).all(c, sessionId) as LigneTableDb[]
  )
    .map(enTable)
    .sort((a, b) => (rang.get(a.groupeId) ?? 0) - (rang.get(b.groupeId) ?? 0))
  return { groupes, tables }
}

const sessionDuGroupe = (groupeId: number): number | null =>
  (
    getDb().prepare(`SELECT session_id AS s FROM de_groupe WHERE id = ? AND campaign_id = ?`).get(groupeId, activeCampaignId()) as
      | { s: number }
      | undefined
  )?.s ?? null

const sessionDeLaTable = (id: number): number | null =>
  (
    getDb().prepare(`SELECT session_id AS s FROM de_table WHERE id = ? AND campaign_id = ?`).get(id, activeCampaignId()) as
      | { s: number }
      | undefined
  )?.s ?? null

const vide: ContenuDes = { groupes: [], tables: [] }

function nouveauGroupe(sessionId: number, nom: string): number {
  const db = getDb()
  const c = activeCampaignId()
  const m = (
    db.prepare(`SELECT COALESCE(MAX(ord), -1) AS m FROM de_groupe WHERE campaign_id = ? AND session_id = ?`).get(c, sessionId) as {
      m: number
    }
  ).m
  return Number(
    db.prepare(`INSERT INTO de_groupe (campaign_id, session_id, ord, nom) VALUES (?, ?, ?, ?)`).run(c, sessionId, m + 1, nom)
      .lastInsertRowid
  )
}

export function ecrireGroupe(g: { id?: number; sessionId: number; nom: string }): ContenuDes {
  if (g.id != null)
    getDb().prepare(`UPDATE de_groupe SET nom = ? WHERE id = ? AND campaign_id = ?`).run(g.nom, g.id, activeCampaignId())
  else nouveauGroupe(g.sessionId, g.nom)
  return contenu(g.sessionId)
}

export function effacerGroupe(id: number): ContenuDes {
  const s = sessionDuGroupe(id)
  if (s == null) return vide
  getDb().prepare(`DELETE FROM de_groupe WHERE id = ? AND campaign_id = ?`).run(id, activeCampaignId())
  return contenu(s)
}

export function rangerGroupes(sessionId: number, ids: number[]): ContenuDes {
  const db = getDb()
  const up = db.prepare(`UPDATE de_groupe SET ord = ? WHERE id = ? AND campaign_id = ? AND session_id = ?`)
  db.transaction(() => ids.forEach((id, n) => up.run(n, id, activeCampaignId(), sessionId)))()
  return contenu(sessionId)
}

const rangSuivantTable = (groupeId: number): number =>
  (getDb().prepare(`SELECT COALESCE(MAX(ord), -1) AS m FROM de_table WHERE groupe_id = ?`).get(groupeId) as { m: number }).m + 1

/**
 * Écrit ou crée une table. Sa séance est celle de son groupe ; changer de
 * groupe la met en fin du groupe cible.
 */
export function ecrireTable(
  t: Omit<TableDes, 'id' | 'ord' | 'sortis' | 'sessionId'> & { id?: number }
): ContenuDes {
  const db = getDb()
  const c = activeCampaignId()
  const s = sessionDuGroupe(t.groupeId)
  if (s == null) return vide
  const lignes = JSON.stringify(t.lignes)
  if (t.id != null) {
    const avant = db.prepare(`SELECT groupe_id AS g FROM de_table WHERE id = ? AND campaign_id = ?`).get(t.id, c) as
      | { g: number }
      | undefined
    if (!avant) return contenu(s)
    const ord = avant.g === t.groupeId ? null : rangSuivantTable(t.groupeId)
    db.prepare(
      `UPDATE de_table SET groupe_id = ?, session_id = ?, nom = ?, note = ?, faces = ?, lignes = ?, ord = COALESCE(?, ord)
        WHERE id = ? AND campaign_id = ?`
    ).run(t.groupeId, s, t.nom, t.note, t.faces, lignes, ord, t.id, c)
  } else
    db.prepare(
      `INSERT INTO de_table (campaign_id, session_id, groupe_id, ord, nom, note, faces, lignes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(c, s, t.groupeId, rangSuivantTable(t.groupeId), t.nom, t.note, t.faces, lignes)
  return contenu(s)
}

export function effacerTable(id: number): ContenuDes {
  const s = sessionDeLaTable(id)
  if (s == null) return vide
  getDb().prepare(`DELETE FROM de_table WHERE id = ? AND campaign_id = ?`).run(id, activeCampaignId())
  return contenu(s)
}

export function rangerTables(groupeId: number, ids: number[]): ContenuDes {
  const s = sessionDuGroupe(groupeId)
  if (s == null) return vide
  const db = getDb()
  const up = db.prepare(`UPDATE de_table SET ord = ? WHERE id = ? AND groupe_id = ?`)
  db.transaction(() => ids.forEach((id, n) => up.run(n, id, groupeId)))()
  return contenu(s)
}

/** Le groupe de ce nom dans la séance, créé au besoin. */
function groupeNomme(sessionId: number, nom: string): number {
  const deja = getDb()
    .prepare(`SELECT id FROM de_groupe WHERE campaign_id = ? AND session_id = ? AND nom = ? ORDER BY ord, id LIMIT 1`)
    .get(activeCampaignId(), sessionId, nom) as { id: number } | undefined
  return deja?.id ?? nouveauGroupe(sessionId, nom)
}

/** Une copie en fin du groupe du même nom de l'autre séance ; rien n'y est encore sorti. */
export function copierTable(id: number, versSessionId: number): void {
  const db = getDb()
  const r = db
    .prepare(
      `SELECT t.id, g.nom AS groupe FROM de_table t JOIN de_groupe g ON g.id = t.groupe_id WHERE t.id = ? AND t.campaign_id = ?`
    )
    .get(id, activeCampaignId()) as { id: number; groupe: string } | undefined
  if (!r) return
  db.transaction(() => {
    const g = groupeNomme(versSessionId, r.groupe)
    copierLigne('de_table', id, { session_id: versSessionId, groupe_id: g, ord: rangSuivantTable(g), sortis: '[]' })
  })()
}

/* ---------------- les tirages ---------------- */

interface LigneTirage {
  id: number
  session_id: number
  table_id: number | null
  table_nom: string
  n: number
  titre: string
  at: string
}

const enTirage = (r: LigneTirage): TirageDes => ({
  id: r.id,
  sessionId: r.session_id,
  tableId: r.table_id,
  tableNom: r.table_nom,
  n: r.n,
  titre: r.titre,
  at: r.at
})

export function tirages(sessionId: number): TirageDes[] {
  return (
    getDb().prepare(`SELECT * FROM de_tirage WHERE session_id = ? ORDER BY id DESC`).all(sessionId) as LigneTirage[]
  ).map(enTirage)
}

/** Un jet sur la table : noté dans l'historique de sa séance, rien ne part vers les joueurs. */
export function tirer(tableId: number, sansRepetition: boolean, rand: () => number = Math.random): ResultatTirage {
  const db = getDb()
  const r = db.prepare(`SELECT * FROM de_table WHERE id = ? AND campaign_id = ?`).get(tableId, activeCampaignId()) as
    | LigneTableDb
    | undefined
  if (!r) throw new Error('Table de dés introuvable')
  const table = enTable(r)
  const jet = tirerSur(table, sansRepetition, rand)
  const titre = jet.ligne?.titre ?? `Aucune ligne pour ${jet.n}`
  let tid = 0
  db.transaction(() => {
    if (sansRepetition) db.prepare(`UPDATE de_table SET sortis = ? WHERE id = ?`).run(JSON.stringify(jet.sortis), tableId)
    tid = Number(
      db
        .prepare(`INSERT INTO de_tirage (session_id, table_id, table_nom, n, titre, at) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(table.sessionId, tableId, table.nom, jet.n, titre, new Date().toISOString()).lastInsertRowid
    )
    db.prepare(
      `DELETE FROM de_tirage WHERE session_id = ? AND id NOT IN
         (SELECT id FROM de_tirage WHERE session_id = ? ORDER BY id DESC LIMIT ${TIRAGES_GARDES})`
    ).run(table.sessionId, table.sessionId)
  })()
  const tirage = enTirage(db.prepare(`SELECT * FROM de_tirage WHERE id = ?`).get(tid) as LigneTirage)
  return { n: jet.n, ligne: jet.ligne, tirage, table: { ...table, sortis: sansRepetition ? jet.sortis : table.sortis } }
}

/** Vide l'historique de la séance et remet à zéro ses « déjà sortis ». */
export function effacerTirages(sessionId: number): number {
  const db = getDb()
  let n = 0
  db.transaction(() => {
    n = db.prepare(`DELETE FROM de_tirage WHERE session_id = ?`).run(sessionId).changes
    db.prepare(`UPDATE de_table SET sortis = '[]' WHERE session_id = ? AND sortis <> '[]'`).run(sessionId)
  })()
  return n
}

/**
 * Pour la duplication d'une séance : ses groupes et ses tables, dans leur
 * ordre. La suite (la partie continue) garde aussi les « déjà sortis » et
 * l'historique ; sinon tout est à relancer.
 */
export function copierTablesSeance(srcId: number, dstId: number, suite: boolean): void {
  const db = getDb()
  const tables = new Map<number, number>()
  for (const g of db.prepare(`SELECT id FROM de_groupe WHERE session_id = ? ORDER BY ord, id`).all(srcId) as { id: number }[]) {
    const ng = copierLigne('de_groupe', g.id, { session_id: dstId })
    for (const t of db.prepare(`SELECT id FROM de_table WHERE groupe_id = ? ORDER BY ord, id`).all(g.id) as { id: number }[])
      tables.set(t.id, copierLigne('de_table', t.id, { session_id: dstId, groupe_id: ng, ...(suite ? {} : { sortis: '[]' }) }))
  }
  if (!suite) return
  for (const t of db.prepare(`SELECT id, table_id AS tid FROM de_tirage WHERE session_id = ? ORDER BY id`).all(srcId) as {
    id: number
    tid: number | null
  }[])
    copierLigne('de_tirage', t.id, { session_id: dstId, table_id: t.tid == null ? null : (tables.get(t.tid) ?? null) })
}
