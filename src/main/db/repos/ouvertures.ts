/**
 * Les portes et les fenêtres — posées sur un mur, jamais tracées à part.
 *
 * Comme les murs dont elles dépendent, rien d'ici ne rejoint l'état de
 * diffusion : une ouverture sert à laisser passer un pas ou un regard, pas à
 * être montrée. Elle disparaît avec le mur qui la porte (ON DELETE CASCADE) —
 * une porte sans mur n'ouvre sur rien.
 */
import { getDb } from '../index'
import { OUVERTURE_NATURES, nomDePorte, type Breche, type NatureOuverture, type Ouverture } from '@shared/types'
import { mediaUrl } from '../../vault'
import * as reglages from './reglages'
import { lireCampagne } from '@shared/reglages'

const SELECT = `
  SELECT o.id, o.mur_id AS murId, o.nature, o.d, o.largeur, o.ouverte, o.verrouillee, o.nom,
         o.construction_id AS constructionId, o.mur_porte AS murPorte, o.breche
    FROM ouverture o`

const clamp = (v: number, min = 0, max = 1): number => Math.min(max, Math.max(min, v))

/** La plus petite ouverture qui veuille dire quelque chose, et la plus grande. */
const LARGEUR = { min: 0.01, max: 0.3 }

function toOuverture(r: any): Ouverture {
  return {
    id: r.id,
    murId: r.murId,
    nature: (r.nature in OUVERTURE_NATURES ? r.nature : 'porte') as NatureOuverture,
    d: clamp(r.d),
    largeur: clamp(r.largeur, LARGEUR.min, LARGEUR.max),
    ouverte: !!r.ouverte,
    verrouillee: !!r.verrouillee,
    nom: typeof r.nom === 'string' && r.nom.trim() ? r.nom : null,
    constructionId: r.constructionId ?? null,
    ...(r.murPorte ? { murPorte: true, breche: lireBreche(r.breche) } : {})
  }
}

/** La brèche telle qu'elle dort en base : l'image en chemin relatif, sa place en fractions. */
export interface BrecheEnBase {
  rel: string
  x: number
  y: number
  w: number
  h: number
}

export function brecheEnBase(brut: unknown): BrecheEnBase | null {
  let v: any
  try {
    v = typeof brut === 'string' ? JSON.parse(brut) : null
  } catch {
    return null
  }
  const fini = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  if (!v || typeof v.rel !== 'string' || !v.rel || ![v.x, v.y, v.w, v.h].every(fini) || v.w <= 0 || v.h <= 0)
    return null
  return { rel: v.rel, x: v.x, y: v.y, w: v.w, h: v.h }
}

function lireBreche(brut: unknown): Breche | null {
  const b = brecheEnBase(brut)
  const url = b && mediaUrl(b.rel)
  return b && url ? { url, x: b.x, y: b.y, w: b.w, h: b.h } : null
}

/** Un nom qu'on accepte d'écrire : celui d'une porte commence par « Porte ». */
const nomSur = (nature: NatureOuverture, v: string | null): string | null =>
  nature === 'porte' ? nomDePorte(v) : (v ?? '').trim().slice(0, 80) || null

/** Toutes les ouvertures des murs d'un lieu. */
export function listOuvertures(placeId: number | null): Ouverture[] {
  if (placeId == null) return []
  return (
    getDb()
      .prepare(
        `${SELECT} JOIN mur m ON m.id = o.mur_id WHERE m.place_id = ? ORDER BY o.mur_id, o.d, o.id`
      )
      .all(placeId) as any[]
  ).map(toOuverture)
}

export function getOuverture(id: number): Ouverture | null {
  const r = getDb().prepare(`${SELECT} WHERE o.id = ?`).get(id)
  return r ? toOuverture(r) : null
}

export function addOuverture(input: {
  murId: number
  nature: NatureOuverture
  d: number
  largeur?: number
}): Ouverture | null {
  const mur = getDb().prepare(`SELECT id FROM mur WHERE id = ?`).get(input.murId)
  if (!mur) return null
  const info = getDb()
    .prepare(
      `INSERT INTO ouverture (mur_id, nature, d, largeur, ouverte, verrouillee)
       VALUES (@murId, @nature, @d, @largeur, 0, 0)`
    )
    .run({
      murId: input.murId,
      nature: input.nature in OUVERTURE_NATURES ? input.nature : 'porte',
      d: clamp(input.d),
      /* La largeur d'usine n'est plus une constante : c'est un réglage de la
         campagne, posé une fois pour toutes les cartes qui n'ont rien retenu. */
      largeur: clamp(
        input.largeur ?? lireCampagne(reglages.tous()).mursLargeur,
        LARGEUR.min,
        LARGEUR.max
      )
    })
  return getOuverture(Number(info.lastInsertRowid))
}

export function updateOuverture(
  id: number,
  patch: {
    nature?: NatureOuverture
    /** Passer sur un autre mur — du même lieu, et un vrai mur. */
    murId?: number
    d?: number
    largeur?: number
    ouverte?: boolean
    verrouillee?: boolean
    /** null ou vide : elle reprend le nom de sa nature. */
    nom?: string | null
  }
): Ouverture | null {
  const cur = getOuverture(id)
  if (!cur) return null
  let murId = cur.murId
  if (patch.murId !== undefined && patch.murId !== cur.murId) {
    const db = getDb()
    const vers = db.prepare(`SELECT place_id, nature FROM mur WHERE id = ?`).get(patch.murId) as
      | { place_id: number; nature: string }
      | undefined
    const ici = db.prepare(`SELECT place_id FROM mur WHERE id = ?`).get(cur.murId) as
      | { place_id: number }
      | undefined
    if (vers && ici && vers.place_id === ici.place_id && vers.nature === 'mur') murId = patch.murId
  }
  const verrouillee = patch.verrouillee !== undefined ? patch.verrouillee : cur.verrouillee
  /* Verrouiller, c'est refermer : une porte qu'on ferme à clé ne reste pas
     ouverte, et l'état enregistré ne doit pas dire le contraire. */
  const ouverte = verrouillee
    ? false
    : patch.ouverte !== undefined
      ? patch.ouverte
      : cur.ouverte
  const nature = patch.nature && patch.nature in OUVERTURE_NATURES ? patch.nature : cur.nature
  getDb()
    .prepare(
      `UPDATE ouverture SET mur_id = @murId, nature = @nature, d = @d, largeur = @largeur,
                            ouverte = @ouverte, verrouillee = @verrouillee, nom = @nom
        WHERE id = @id`
    )
    .run({
      id,
      murId,
      nature,
      nom: nomSur(nature, patch.nom !== undefined ? patch.nom : cur.nom),
      d: patch.d !== undefined ? clamp(patch.d) : cur.d,
      largeur:
        patch.largeur !== undefined
          ? clamp(patch.largeur, LARGEUR.min, LARGEUR.max)
          : cur.largeur,
      ouverte: ouverte ? 1 : 0,
      verrouillee: verrouillee ? 1 : 0
    })
  return getOuverture(id)
}

export function removeOuverture(id: number): void {
  getDb().prepare(`DELETE FROM ouverture WHERE id = ?`).run(id)
}

/**
 * Referme toutes les portes d'un lieu — celles qui sont verrouillées le sont
 * déjà. On s'en sert au début d'un essai : une maison s'essaie portes closes,
 * sinon le brouillard est levé avant d'avoir commencé.
 */
export function fermerLesPortes(placeId: number): number {
  const info = getDb()
    .prepare(
      `UPDATE ouverture SET ouverte = 0
        WHERE nature = 'porte' AND ouverte = 1
          AND mur_id IN (SELECT id FROM mur WHERE place_id = ?)`
    )
    .run(placeId)
  return info.changes
}
