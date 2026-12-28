/**
 * Les empreintes UV : des traces cachées dans le plan (mains, pieds nus,
 * griffures…) qu'on ne voit qu'au faisceau d'une lampe UV. Le MJ les pose,
 * décide de ce qu'on en voit, et peut en faire une photo pour la pochette.
 *
 * Logique pure, partagée entre le poste (qui détecte) et les écrans (qui
 * dessinent le faisceau sur le téléphone).
 */
import { barrieres, bords, champDeVision, dansPolygone, type Pt } from './murs'
import { dansForme } from './pieces'
import { TEINTE_UV, type CalqueBrouillard, type Mur, type Ouverture } from './types'

export { TEINTE_UV }

/** La taille d'une empreinte dessinée sur le plan, en mètres. */
export const TAILLE_EMPREINTE_M = 0.6

/**
 * Ce que les joueurs en savent : `cache`, rien (pas encore vue, ou le MJ a
 * dit « Ne pas montrer ») ; `flou` ou `net`, révélée — et jugée une fois.
 */
export type EtatEmpreinte = 'cache' | 'flou' | 'net'

export interface Empreinte {
  id: number
  /** Le plan qui la porte (le niveau, pas une pièce). */
  placeId: number
  /** En fractions du plan. */
  x: number
  y: number
  /** Son orientation, en degrés de 0 à 360, dans le sens des aiguilles d'une montre. */
  rotation: number
  /** Retournée, gauche et droite échangées : une main gauche devient une main droite. */
  miroir: boolean
  imageItemId: number | null
  etat: EtatEmpreinte
  /** Son numéro de photo dans la séance, une fois transposée à la pochette. */
  photo: number | null
}

/** Une empreinte révélée, telle que la table et les téléphones la dessinent. */
export interface EmpreinteVue {
  id: number
  /** En fractions du plan. */
  x: number
  y: number
  /** En degrés, sens horaire. */
  rotation: number
  miroir: boolean
  url: string
  flou: boolean
  /** Son côté, en part de la largeur du plan. */
  taille: number
}

/** L'orientation d'une empreinte dessinée en SVG, autour de son centre : retournée d'abord, pivotée ensuite. */
export function orientationSvg(e: { rotation: number; miroir: boolean }, cx: number, cy: number): string {
  return `translate(${cx} ${cy}) rotate(${e.rotation})${e.miroir ? ' scale(-1 1)' : ''} translate(${-cx} ${-cy})`
}

/**
 * Le style de l'image montrée hors du plan (vignettes, téléphone) : le miroir
 * suit — c'est la même main —, pas l'angle, pour qu'elle reste lisible.
 */
export function styleMiroir(miroir: boolean): { transform: string } | undefined {
  return miroir ? { transform: 'scaleX(-1)' } : undefined
}

/** Une lampe UV vient de trouver une empreinte cachée : le MJ décide. */
export interface AlerteEmpreinte {
  empreinteId: number
  characterId: number
  /** Le nom du personnage qui éclaire. */
  perso: string
  /** La pièce de l'empreinte, ou le nom du plan. */
  piece: string
  /** L'image, pour le MJ (jdr://media/…), ou `null`. */
  vignette: string | null
  /** L'empreinte est posée en miroir : son image se montre retournée. */
  miroir: boolean
}

/** Une empreinte telle que le MJ la voit dans le volet : son image, sa pièce, si elle attend. */
export interface EmpreinteMj extends Empreinte {
  url: string | null
  piece: string
  enAttente: boolean
  /** Sa photo est déjà dans la pochette. */
  transposee: boolean
  /** Son côté, en part de la largeur du plan (pour la dessiner au Paravent). */
  taille: number
}

/** Une empreinte de la séance, avec le plan qui la porte (page Outils de chasse). */
export interface EmpreinteDeSeance extends EmpreinteMj {
  plan: string
}

export interface FaisceauUv {
  characterId: number
  /** Le polygone éclairé, en pixels du plan. */
  pts: Pt[]
}

/**
 * Les faisceaux UV allumés, en pixels du plan : le même calcul que la lampe
 * portée dans l'ombre (`regardsDes`), murs compris. `yeux` en fractions du
 * plan, `cap` en degrés, 0 vers le haut.
 */
export function faisceauxUv(
  g: {
    murs: Mur[]
    ouvertures: Ouverture[]
    porteurs: CalqueBrouillard['porteurs']
  },
  yeux: { characterId: number; x: number; y: number; cap: number }[],
  w: number,
  h: number
): FaisceauUv[] {
  const uv = g.porteurs.filter((p) => p.uv)
  if (!uv.length || w <= 0 || h <= 0) return []
  const enPx = (p: [number, number]): Pt => ({ x: p[0] * w, y: p[1] * h })
  const murs = barrieres(g.murs, 'vue', enPx, g.ouvertures).concat(bords(w, h))
  const out: FaisceauUv[] = []
  for (const o of yeux)
    for (const p of uv.filter((q) => q.characterId === o.characterId)) {
      const pts = champDeVision(murs, { x: o.x * w, y: o.y * h }, o.cap, p.ouverture ?? 360, p.rayon * w)
      if (pts.length > 2) out.push({ characterId: o.characterId, pts })
    }
  return out
}

/** Pour chaque empreinte touchée par un faisceau, les personnages qui l'éclairent. */
export function eclairees(
  empreintes: { id: number; x: number; y: number }[],
  faisceaux: FaisceauUv[],
  w: number,
  h: number
): Map<number, number[]> {
  const out = new Map<number, number[]>()
  for (const e of empreintes) {
    const qui = faisceaux.filter((f) => dansPolygone(f.pts, e.x * w, e.y * h)).map((f) => f.characterId)
    if (qui.length) out.set(e.id, [...new Set(qui)])
  }
  return out
}

/** Le nom de la pièce dont le contour contient ce point (fractions du plan), sinon `null`. */
export function pieceDe(
  pt: [number, number],
  pieces: { nom: string; zone: [number, number][] | null }[]
): string | null {
  for (const p of pieces) if (p.zone && p.zone.length > 2 && dansForme(pt, p.zone)) return p.nom
  return null
}
