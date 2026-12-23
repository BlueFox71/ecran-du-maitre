/**
 * La construction d'un lieu bâti, et le calque qu'elle impose.
 *
 * Comme les murs, rien d'ici ne rejoint l'état de diffusion : c'est l'image
 * enregistrée qui montre la maison aux joueurs, jamais ces lignes.
 */
import { getDb } from '../index'
import { listMurs } from './murs'
import { brecheEnBase, listOuvertures, type BrecheEnBase } from './ouvertures'
import { constructionVide, lireConstruction, type CalqueDerive, type Construction } from '@shared/construction'
import { planDeSynchro } from '@shared/synchro'
import type { PointMur } from '@shared/types'

export function getConstruction(placeId: number): Construction | null {
  const r = getDb().prepare(`SELECT data FROM construction WHERE place_id = ?`).get(placeId) as
    | { data: string }
    | undefined
  return r ? lireConstruction(r.data) : null
}

/**
 * La largeur d'un terrain bâti, en mètres — sans relire toute la
 * construction : on n'en veut que deux nombres. `null` : le lieu n'est pas bâti.
 * Mêmes replis que `lireConstruction` pour une valeur abîmée.
 */
export function largeurConstruiteM(placeId: number): number | null {
  const r = getDb()
    .prepare(
      `SELECT json_extract(data, '$.largeur') AS largeur, json_extract(data, '$.metresParCase') AS mpc
         FROM construction WHERE place_id = ? AND json_valid(data)`
    )
    .get(placeId) as { largeur: unknown; mpc: unknown } | undefined
  if (!r) return null
  const base = constructionVide()
  const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  const largeur = fini(r.largeur) && r.largeur >= 1 ? r.largeur : base.largeur
  const mpc = fini(r.mpc) && r.mpc > 0 ? r.mpc : base.metresParCase
  return largeur * mpc
}

/** Les meubles d'un lieu bâti : leur image, et leur centre en fractions du plan. */
export function meublesConstruits(placeId: number): { id: string; assetId: string; x: number; y: number }[] {
  const c = getConstruction(placeId)
  if (!c) return []
  return c.objets.map((o) => ({ id: o.id, assetId: o.assetId, x: o.x / c.largeur, y: o.y / c.hauteur }))
}

export function setConstruction(placeId: number, c: Construction): void {
  getDb()
    .prepare(
      `INSERT INTO construction (place_id, data, maj) VALUES (?, ?, datetime('now'))
       ON CONFLICT(place_id) DO UPDATE SET data = excluded.data, maj = excluded.maj`
    )
    .run(placeId, JSON.stringify(c))
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v))
const enJson = (pts: PointMur[]): string =>
  JSON.stringify(pts.map(([x, y]) => [Number(clamp(x).toFixed(5)), Number(clamp(y).toFixed(5))]))

/**
 * Le calque du lieu rejoint ce que la construction dérive.
 *
 * Tout se fait d'un bloc : un calque à moitié écrit laisserait un pion
 * traverser un mur pas encore reposé. Une ouverture modifiée ne change que
 * son mur, sa nature, sa place et sa largeur — jamais `ouverte`,
 * `verrouillee` ni son nom, qui sont l'état de la partie.
 */
export function synchroniserCalque(placeId: number, derive: CalqueDerive): void {
  const db = getDb()
  db.transaction(() => {
    const plan = planDeSynchro(derive, listMurs(placeId), listOuvertures(placeId))

    for (const id of plan.ouvertures.retirer) db.prepare(`DELETE FROM ouverture WHERE id = ?`).run(id)
    for (const id of plan.murs.retirer) db.prepare(`DELETE FROM mur WHERE id = ?`).run(id)

    for (const { id, d } of plan.murs.modifier)
      db.prepare(`UPDATE mur SET nature = ?, pts = ? WHERE id = ?`).run(d.nature, enJson(d.pts), id)

    let ord =
      ((db.prepare(`SELECT MAX(ord) AS m FROM mur WHERE place_id = ?`).get(placeId) as any)?.m ?? -1) + 1
    for (const d of plan.murs.ajouter)
      db.prepare(
        `INSERT INTO mur (place_id, nature, pts, ord, construction_id) VALUES (?, ?, ?, ?, ?)`
      ).run(placeId, d.nature, enJson(d.pts), ord++, d.constructionId)

    /* Les murs sont posés : on retrouve chacun par son id de construction. */
    const murDe = new Map<string, number>()
    for (const r of db
      .prepare(`SELECT id, construction_id AS a FROM mur WHERE place_id = ? AND construction_id IS NOT NULL`)
      .all(placeId) as { id: number; a: string }[])
      murDe.set(r.a, r.id)

    for (const { id, d } of plan.ouvertures.modifier) {
      const murId = murDe.get(d.murConstructionId)
      if (murId == null) continue
      db.prepare(`UPDATE ouverture SET mur_id = ?, nature = ?, d = ?, largeur = ?, mur_porte = ? WHERE id = ?`).run(
        murId,
        d.nature,
        clamp(d.d),
        d.largeur,
        d.murPorte ? 1 : 0,
        id
      )
    }
    for (const d of plan.ouvertures.ajouter) {
      const murId = murDe.get(d.murConstructionId)
      if (murId == null) continue
      db.prepare(
        `INSERT INTO ouverture (mur_id, nature, d, largeur, ouverte, verrouillee, construction_id, mur_porte)
         VALUES (?, ?, ?, ?, 0, 0, ?, ?)`
      ).run(murId, d.nature, clamp(d.d), d.largeur, d.constructionId, d.murPorte ? 1 : 0)
    }
  })()
}

/** Les images de brèche que les murs à abattre d'un lieu portent en ce moment (chemins relatifs). */
export function brechesDuLieu(placeId: number): string[] {
  const out: string[] = []
  for (const r of getDb()
    .prepare(
      `SELECT o.breche FROM ouverture o JOIN mur m ON m.id = o.mur_id
        WHERE m.place_id = ? AND o.breche IS NOT NULL`
    )
    .all(placeId) as { breche: string }[]) {
    const b = brecheEnBase(r.breche)
    if (b) out.push(b.rel)
  }
  return out
}

/**
 * Chaque mur à abattre du lieu reçoit sa brèche, retrouvée par son id de
 * construction ; celui qui n'en a pas (ou plus) n'en garde aucune.
 */
export function poserBreches(placeId: number, breches: Map<string, BrecheEnBase>): void {
  const db = getDb()
  const lignes = db
    .prepare(
      `SELECT o.id, o.construction_id AS c, o.mur_porte AS mp FROM ouverture o JOIN mur m ON m.id = o.mur_id
        WHERE m.place_id = ? AND (o.mur_porte = 1 OR o.breche IS NOT NULL)`
    )
    .all(placeId) as { id: number; c: string | null; mp: number }[]
  for (const l of lignes) {
    const b = l.mp && l.c ? breches.get(l.c) : undefined
    db.prepare(`UPDATE ouverture SET breche = ? WHERE id = ?`).run(b ? JSON.stringify(b) : null, l.id)
  }
}
