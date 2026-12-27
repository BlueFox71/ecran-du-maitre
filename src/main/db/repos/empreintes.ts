/**
 * Les empreintes UV d'un plan (voir `@shared/empreintes`) : où le MJ les a
 * cachées, ce que les joueurs en ont vu, et leur numéro de photo une fois
 * transposées dans la pochette.
 */
import { activeSessionId, getDb } from '../index'
import { echelleDe, planDe } from './echelle'
import { mediaUrl } from '../../vault'
import { LARGEUR_PLAN_DEFAUT_M } from '@shared/chasse'
import { TAILLE_EMPREINTE_M, type Empreinte, type EmpreinteVue, type EtatEmpreinte } from '@shared/empreintes'

const borne = (v: unknown, defaut: number): number => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : defaut
}

/** Un angle ramené entre 0 et 360 degrés. */
const tour = (v: unknown, defaut: number): number => {
  const n = Number(v)
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : defaut
}

const ETATS: EtatEmpreinte[] = ['cache', 'flou', 'net']

function versEmpreinte(r: any): Empreinte {
  return {
    id: r.id,
    placeId: r.place_id,
    x: r.x,
    y: r.y,
    rotation: r.rotation ?? 0,
    miroir: !!r.miroir,
    imageItemId: r.image_item_id ?? null,
    etat: ETATS.includes(r.etat) ? r.etat : 'cache',
    photo: r.photo ?? null
  }
}

export function listEmpreintes(placeId: number | null): Empreinte[] {
  if (placeId == null) return []
  return (getDb().prepare(`SELECT * FROM empreinte WHERE place_id = ? ORDER BY id`).all(placeId) as any[]).map(
    versEmpreinte
  )
}

export function getEmpreinte(id: number): Empreinte | null {
  const r = getDb().prepare(`SELECT * FROM empreinte WHERE id = ?`).get(id)
  return r ? versEmpreinte(r) : null
}

export function addEmpreinte(input: { placeId: number; x: number; y: number; imageItemId: number | null }): Empreinte {
  const id = Number(
    getDb()
      .prepare(`INSERT INTO empreinte (place_id, x, y, image_item_id) VALUES (?, ?, ?, ?)`)
      .run(input.placeId, borne(input.x, 0.5), borne(input.y, 0.5), input.imageItemId ?? null).lastInsertRowid
  )
  return getEmpreinte(id)!
}

export function updateEmpreinte(
  id: number,
  patch: { x?: number; y?: number; rotation?: number; miroir?: boolean; imageItemId?: number | null }
): Empreinte | null {
  const av = getEmpreinte(id)
  if (!av) return null
  getDb()
    .prepare(`UPDATE empreinte SET x = ?, y = ?, rotation = ?, miroir = ?, image_item_id = ? WHERE id = ?`)
    .run(
      patch.x === undefined ? av.x : borne(patch.x, av.x),
      patch.y === undefined ? av.y : borne(patch.y, av.y),
      patch.rotation === undefined ? av.rotation : tour(patch.rotation, av.rotation),
      (patch.miroir ?? av.miroir) ? 1 : 0,
      patch.imageItemId === undefined ? av.imageItemId : patch.imageItemId,
      id
    )
  return getEmpreinte(id)
}

export function removeEmpreinte(id: number): void {
  getDb().prepare(`DELETE FROM empreinte WHERE id = ?`).run(id)
}

/** Ce que le MJ décide qu'on en voit. */
export function juger(id: number, etat: EtatEmpreinte): Empreinte | null {
  if (!ETATS.includes(etat)) return getEmpreinte(id)
  getDb().prepare(`UPDATE empreinte SET etat = ? WHERE id = ?`).run(etat, id)
  return getEmpreinte(id)
}

/**
 * Son numéro de photo : le prochain de la séance (celle de son plan), ou
 * celui qu'elle a déjà — une empreinte ne se numérote qu'une fois.
 */
export function numeroterPhoto(id: number): number | null {
  const db = getDb()
  return db.transaction((): number | null => {
    const r = db
      .prepare(`SELECT e.photo, p.session_id AS sid FROM empreinte e JOIN place p ON p.id = e.place_id WHERE e.id = ?`)
      .get(id) as { photo: number | null; sid: number | null } | undefined
    if (!r) return null
    if (r.photo != null) return r.photo
    const m = db
      .prepare(
        `SELECT MAX(e.photo) AS m FROM empreinte e JOIN place p ON p.id = e.place_id
          WHERE p.session_id IS ?`
      )
      .get(r.sid) as { m: number | null }
    const n = (m.m ?? 0) + 1
    db.prepare(`UPDATE empreinte SET photo = ? WHERE id = ?`).run(n, id)
    return n
  })()
}

/** L'image déjà transposée dans la pochette, s'il y en a une. */
export function imageTransposee(id: number): number | null {
  const r = getDb().prepare(`SELECT pochette_item_id AS i FROM empreinte WHERE id = ?`).get(id) as
    { i: number | null } | undefined
  return r?.i ?? null
}

/**
 * Sa photo est-elle encore sous les yeux des joueurs ? La marque ne suffit
 * pas : le MJ a pu la retirer de la pochette, ou la réinitialisation de la
 * séance la recacher — et la révéler de nouveau ne la rendait jamais.
 */
export function photoMontree(id: number): boolean {
  const item = imageTransposee(id)
  if (item == null) return false
  return !!getDb()
    .prepare(`SELECT 1 FROM pochette WHERE item_id = ? AND session_id = ? AND visible = 1 LIMIT 1`)
    .get(item, activeSessionId())
}

export function marquerTransposee(id: number, itemId: number): void {
  getDb().prepare(`UPDATE empreinte SET pochette_item_id = ? WHERE id = ?`).run(itemId, id)
}

/** Les empreintes de la séance ouverte, tous plans confondus (pour le moteur). */
export function empreintesDeLaSeance(): Empreinte[] {
  return (
    getDb()
      .prepare(`SELECT e.* FROM empreinte e JOIN place p ON p.id = e.place_id WHERE (p.session_id IS ? OR p.session_id IS NULL) ORDER BY e.id`)
      .all(activeSessionId()) as any[]
  ).map(versEmpreinte)
}

/** L'image d'une empreinte, en jdr://media/…, ou `null`. */
export function imageDe(itemId: number | null): string | null {
  if (itemId == null) return null
  const r = getDb().prepare(`SELECT rel_path AS rel FROM item WHERE id = ?`).get(itemId) as
    { rel: string | null } | undefined
  return r?.rel ? mediaUrl(r.rel) : null
}

/** La largeur du plan en mètres, à défaut celle qu'on suppose. */
export const metresDe = (plan: number): number => echelleDe(plan).metres ?? LARGEUR_PLAN_DEFAUT_M

/** Les empreintes révélées d'un lieu (ou de son plan), pour le calque de la table et des téléphones. */
export function empreintesVues(placeId: number | null): EmpreinteVue[] {
  if (placeId == null) return []
  const plan = planDe(placeId)
  const taille = TAILLE_EMPREINTE_M / metresDe(plan)
  const out: EmpreinteVue[] = []
  for (const e of listEmpreintes(plan)) {
    if (e.etat === 'cache') continue
    const url = imageDe(e.imageItemId)
    if (url)
      out.push({
        id: e.id,
        x: e.x,
        y: e.y,
        rotation: e.rotation,
        miroir: e.miroir,
        url,
        flou: e.etat === 'flou',
        taille
      })
  }
  return out
}
