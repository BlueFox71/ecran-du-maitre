/**
 * Les points de départ et les passages d'un plan (voir `@shared/passages`).
 * Un plan n'a qu'un départ : en poser un autre déplace le premier.
 */
import { getDb } from '../index'
import { RAYON_MAX, RAYON_MIN, RAYON_PASSAGE, type NaturePoint, type PointPassage } from '@shared/passages'

const borne = (v: unknown, min: number, max: number, defaut: number): number => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : defaut
}

function versPoint(r: any): PointPassage {
  return {
    id: r.id,
    placeId: r.place_id,
    nature: r.nature,
    x: r.x,
    y: r.y,
    rayon: r.rayon,
    versPlaceId: r.vers_place_id ?? null,
    question: r.question ?? ''
  }
}

export function listPoints(placeId: number | null): PointPassage[] {
  if (placeId == null) return []
  return (getDb().prepare(`SELECT * FROM passage WHERE place_id = ? ORDER BY id`).all(placeId) as any[]).map(versPoint)
}

export function getPoint(id: number): PointPassage | null {
  const r = getDb().prepare(`SELECT * FROM passage WHERE id = ?`).get(id)
  return r ? versPoint(r) : null
}

export function addPoint(input: { placeId: number; nature: NaturePoint; x: number; y: number }): PointPassage | null {
  const db = getDb()
  if (!db.prepare(`SELECT id FROM place WHERE id = ?`).get(input.placeId)) return null
  const nature: NaturePoint = input.nature === 'depart' ? 'depart' : 'passage'
  const x = borne(input.x, 0, 1, 0.5)
  const y = borne(input.y, 0, 1, 0.5)
  const id = db.transaction((): number => {
    if (nature === 'depart') {
      const deja = db.prepare(`SELECT id FROM passage WHERE place_id = ? AND nature = 'depart'`).get(input.placeId) as
        | { id: number }
        | undefined
      if (deja) {
        db.prepare(`UPDATE passage SET x = ?, y = ? WHERE id = ?`).run(x, y, deja.id)
        return deja.id
      }
    }
    return Number(
      db
        .prepare(`INSERT INTO passage (place_id, nature, x, y, rayon) VALUES (?, ?, ?, ?, ?)`)
        .run(input.placeId, nature, x, y, RAYON_PASSAGE).lastInsertRowid
    )
  })()
  return getPoint(id)
}

export function updatePoint(
  id: number,
  patch: Partial<Pick<PointPassage, 'x' | 'y' | 'rayon' | 'versPlaceId' | 'question'>>
): PointPassage | null {
  const av = getPoint(id)
  if (!av) return null
  const vers = patch.versPlaceId === undefined ? av.versPlaceId : patch.versPlaceId
  getDb()
    .prepare(`UPDATE passage SET x = @x, y = @y, rayon = @rayon, vers_place_id = @vers, question = @question WHERE id = @id`)
    .run({
      id,
      x: patch.x === undefined ? av.x : borne(patch.x, 0, 1, av.x),
      y: patch.y === undefined ? av.y : borne(patch.y, 0, 1, av.y),
      rayon: patch.rayon === undefined ? av.rayon : borne(patch.rayon, RAYON_MIN, RAYON_MAX, av.rayon),
      /* Un passage ne mène pas à son propre plan. */
      vers: av.nature === 'passage' && vers != null && vers !== av.placeId ? vers : null,
      question: patch.question === undefined ? av.question : String(patch.question).slice(0, 120)
    })
  return getPoint(id)
}

export function removePoint(id: number): void {
  getDb().prepare(`DELETE FROM passage WHERE id = ?`).run(id)
}
