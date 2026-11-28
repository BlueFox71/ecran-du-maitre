/**
 * Les points de départ et les passages d'un plan.
 *
 * Le **point de départ** est l'endroit où l'on pose les joueurs qui arrivent
 * sur ce plan : le MJ les y envoie depuis le Paravent, un à un ou tous
 * ensemble. Un seul par plan.
 *
 * Un **passage** mène à un autre plan : l'escalier caché du rez-de-chaussée
 * mène au sous-sol. Quand un joueur y amène son pion depuis son téléphone, on
 * lui demande « Descendre ? » ; s'il dit oui, son pion change de plan sur-le-
 * champ, et le MJ en est seulement prévenu.
 *
 * Tout se tient en fractions de la carte, comme les pions ; le rayon se
 * compte en part de sa largeur, comme celui des sons posés.
 */

export type NaturePoint = 'depart' | 'passage'

export interface PointPassage {
  id: number
  /** Le plan qui porte le point. */
  placeId: number
  nature: NaturePoint
  x: number
  y: number
  /** Le rond où le pion déclenche la question, en part de la largeur du plan. */
  rayon: number
  /** Le plan où il mène ; `null` pour un départ, ou un passage pas encore relié. */
  versPlaceId: number | null
  /** La question posée au joueur ; vide, elle se déduit des deux plans. */
  question: string
}

/** Le rond d'un passage qu'on vient de poser. */
export const RAYON_PASSAGE = 0.04
export const RAYON_MIN = 0.01
export const RAYON_MAX = 0.3

/**
 * Le niveau d'un plan, lu dans son nom : -1 au sous-sol, 0 au rez-de-chaussée,
 * n au n-ième étage. `null` quand le nom ne dit rien.
 */
export function niveauDuNom(nom: string): number | null {
  const t = nom
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
  if (/sous[- ]?sol|souterrain|cave\b|crypte/.test(t)) return -1
  if (/rez[- ]de[- ]chaussee|\brdc\b/.test(t)) return 0
  if (/grenier|combles/.test(t)) return 99
  const etage = /(\d+)\s*(?:er|re|e|eme|ème)?\s*etage/.exec(t) ?? /niveau\s*(\d+)/.exec(t)
  return etage ? Number(etage[1]) : null
}

/** Ce qu'on demande au joueur arrivé sur le passage. */
export function questionDuPassage(p: PointPassage, origine: string, destination: string): string {
  if (p.question.trim()) return p.question.trim()
  const a = niveauDuNom(origine)
  const b = niveauDuNom(destination)
  if (a !== null && b !== null && a !== b) return b < a ? 'Descendre ?' : 'Monter ?'
  return `Aller à « ${destination} » ?`
}

/**
 * Le passage sous le pion, s'il y en a un : le plus proche de ceux dont le
 * rond le contient. `hSurW` : la hauteur du plan sur sa largeur — le rayon se
 * compte en largeur, la hauteur doit donc être remise à l'échelle.
 */
export function passageSous(
  points: PointPassage[],
  pion: { x: number; y: number },
  hSurW: number
): PointPassage | null {
  let meilleur: { p: PointPassage; d: number } | null = null
  for (const p of points) {
    if (p.nature !== 'passage' || p.versPlaceId == null) continue
    const d = Math.hypot(pion.x - p.x, (pion.y - p.y) * hSurW)
    if (d <= p.rayon && (!meilleur || d < meilleur.d)) meilleur = { p, d }
  }
  return meilleur?.p ?? null
}

/**
 * Où arrive un pion sur le plan `points` (ceux du plan de destination) quand il
 * vient du plan `origine` : sur le passage qui y ramène, sinon au point de
 * départ. `null` : ni l'un ni l'autre, on ne sait pas où le poser.
 */
export function pointDArrivee(
  points: PointPassage[],
  origine: number
): { x: number; y: number; passageId: number | null } | null {
  const retour = points.find((p) => p.nature === 'passage' && p.versPlaceId === origine)
  if (retour) return { x: retour.x, y: retour.y, passageId: retour.id }
  const depart = points.find((p) => p.nature === 'depart')
  if (depart) return { x: depart.x, y: depart.y, passageId: null }
  return null
}

/**
 * Où poser `n` pions arrivés ensemble au point `centre` : un seul tombe
 * dessus, plusieurs se rangent en cercle autour, à `ecart` (en part de la
 * largeur) les uns des autres. Toujours dans la carte.
 */
export function rangerAutour(
  centre: { x: number; y: number },
  n: number,
  ecart: number,
  hSurW: number
): { x: number; y: number }[] {
  if (n <= 1) return n === 1 ? [{ x: centre.x, y: centre.y }] : []
  /* Assez large pour que deux voisins ne se touchent pas. */
  const r = Math.max(ecart, ecart / (2 * Math.sin(Math.PI / n)))
  const borne = (v: number): number => Math.max(0, Math.min(1, v))
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n
    return { x: borne(centre.x + r * Math.cos(a)), y: borne(centre.y + (r * Math.sin(a)) / hSurW) }
  })
}
