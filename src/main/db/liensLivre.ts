import type Database from 'better-sqlite3'
import { COMPORTEMENTS_DEPART, LIENS_DEPART } from '@shared/carnetChasse'

/**
 * Les liens du livre (`LIENS_DEPART`), posés par nom dans chaque campagne —
 * mais seulement pour une entité qui n'a encore aucun indice : ce que le MJ a
 * coché lui-même ne se voit pas complété dans son dos. Partagé par les
 * listes de départ et la migration 103, d'où la base passée en paramètre et
 * l'absence de campagne active.
 */
export function lierDepuisLeLivre(db: Database.Database): void {
  const entites = db
    .prepare(
      `SELECT e.id, e.campaign_id AS cid, e.nom FROM carnet_element e
        WHERE e.genre = 'entite' AND NOT EXISTS (SELECT 1 FROM carnet_lien l WHERE l.entite_id = e.id)`
    )
    .all() as { id: number; cid: number; nom: string }[]
  const indice = db.prepare(`SELECT id FROM carnet_element WHERE campaign_id = ? AND genre = 'indice' AND nom = ?`)
  const ins = db.prepare(`INSERT OR IGNORE INTO carnet_lien (entite_id, indice_id) VALUES (?, ?)`)
  for (const e of entites) {
    for (const nom of LIENS_DEPART[e.nom] ?? []) {
      const i = indice.get(e.cid, nom) as { id: number } | undefined
      if (i) ins.run(e.id, i.id)
    }
  }
}

/**
 * Le comportement du livre (`COMPORTEMENTS_DEPART`), posé par nom — seulement
 * là où le MJ n'a encore rien écrit. Comme les liens, partagé par les listes
 * de départ et la migration 104.
 */
export function comportementsDepuisLeLivre(db: Database.Database): void {
  const maj = db.prepare(
    `UPDATE carnet_element SET comportement = ? WHERE genre = 'entite' AND nom = ? AND comportement IS NULL`
  )
  for (const [nom, texte] of Object.entries(COMPORTEMENTS_DEPART)) maj.run(texte, nom)
}
