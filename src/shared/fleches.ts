/**
 * La géométrie d'un pas aux flèches : huit directions, une longueur fixe, et
 * ce que les murs et les portes en font.
 *
 * Contrairement au joystick, une flèche ne glisse pas : on pousse droit, on
 * s'arrête au contact. Le glissement le long d'une cloison dérivait en
 * diagonale sans que le MJ l'ait demandé ; ici le pas fait exactement ce que
 * la flèche annonce, ou moins si un mur l'arrête.
 *
 * Tout se calcule en pixels de carte, comme `murs.ts`, et vit dans
 * `src/shared` pour la même raison : la Régie, l'éditeur de plan et le
 * téléphone doivent s'accorder sur ce qu'un pas peut faire.
 */
import { distanceAuSegment, pasContraint, seCroisent, type Barriere, type Pt } from '@shared/murs'

export type Direction = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SO' | 'O' | 'NO'

export const DIRECTIONS: readonly Direction[] = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']

const D = Math.SQRT1_2

/** Le vecteur unitaire de chaque direction, y vers le bas. */
export const VECTEUR: Record<Direction, Pt> = {
  N: { x: 0, y: -1 },
  NE: { x: D, y: -D },
  E: { x: 1, y: 0 },
  SE: { x: D, y: D },
  S: { x: 0, y: 1 },
  SO: { x: -D, y: D },
  O: { x: -1, y: 0 },
  NO: { x: -D, y: -D }
}

/** Le cap du pion, en degrés : 0 vers le haut, 90 vers la droite. */
export const CAP: Record<Direction, number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SO: -135,
  O: -90,
  NO: -45
}

/** Une porte, vue comme un segment en pixels de carte. */
export interface PortePx {
  a: Pt
  b: Pt
}

export interface Terrain {
  /** `null` : aucun mur (ou le pion les traverse). */
  murs: Barriere[] | null
  portes: PortePx[]
  cadre: { w: number; h: number }
  /** La longueur d'un pas, en pixels de carte. */
  longueur: number
  marge: number
  /** Le corps du pion : `max(w, h) * RAYON_PION`. */
  rayon: number
}

/**
 * Le pas tout droit, arrêté au contact : le même prédicat que `pasContraint`
 * (un croisement, ou s'enfoncer sous le rayon d'un mur), mais sans les
 * glissements — si le trajet est barré, on va aussi loin que possible droit
 * devant, ou l'on reste.
 */
export function pasDroit(
  murs: Barriere[],
  de: Pt,
  cible: Pt,
  cadre: { w: number; h: number },
  marge: number,
  rayon: number
): Pt {
  const dedans = (p: Pt): Pt => ({
    x: Math.min(cadre.w - marge, Math.max(marge, p.x)),
    y: Math.min(cadre.h - marge, Math.max(marge, p.y))
  })
  /*
   * Celui qui est déjà plus près qu'un rayon peut s'éloigner, ou longer : seul
   * s'enfoncer davantage est refusé.
   *
   * Le rayon se juge sur TOUT le trajet, pas seulement à son bout : le poste
   * rejoue le pas du téléphone point par point (`cheminContraint`), et un pas
   * qui frôle le bout d'un mur à moins d'un rayon passerait d'un seul tenant
   * mais buterait au rejeu — le pion du joueur et celui de la table ne
   * tomberaient plus au même endroit.
   */
  const passe = (a: Pt, b: Pt): boolean =>
    !murs.some((m) => {
      if (seCroisent(a, b, m.a, m.b)) return true
      if (rayon <= 0) return false
      const auPlusPres = Math.min(
        distanceAuSegment(a, m.a, m.b),
        distanceAuSegment(b, m.a, m.b),
        distanceAuSegment(m.a, a, b),
        distanceAuSegment(m.b, a, b)
      )
      return auPlusPres < rayon && auPlusPres < distanceAuSegment(a, m.a, m.b) - 1e-6
    })
  const vise = dedans(cible)
  if (passe(de, vise)) return vise
  const en = (t: number): Pt => dedans({ x: de.x + (vise.x - de.x) * t, y: de.y + (vise.y - de.y) * t })
  let ok = 0
  let ko = 1
  for (let i = 0; i < 12; i++) {
    const t = (ok + ko) / 2
    if (passe(de, en(t))) ok = t
    else ko = t
  }
  return ok > 0 ? en(ok) : de
}

/**
 * L'aimant des portes : un pas qui longe une porte s'arrête en face de son
 * milieu, pour qu'un pas de côté suffise à la franchir.
 *
 * On ne s'accroche pas à une porte trop loin (plus d'un pas et demi), ni à
 * celle devant laquelle on est déjà, ni à celle qu'on ne passe pas en face.
 */
export function aimantPortes(portes: PortePx[], de: Pt, cible: Pt, longueur: number): Pt {
  const sx = cible.x - de.x
  const sy = cible.y - de.y
  let meilleure = 1
  /* « Déjà en face » se juge à un dixième de pas près, pas au pixel : le pion
     qu'on vient d'arrêter devant une porte est rangé en fractions d'écran
     puis relu, et revient à un pixel de l'axe. Avec une tolérance d'un
     demi-pixel, l'aimant le retenait à ce pixel — moins qu'un pas possible,
     la flèche se grisait sans aucun mur. */
  const enFace = Math.max(0.5, 0.1 * longueur)
  for (const { a, b } of portes) {
    const long = Math.hypot(b.x - a.x, b.y - a.y)
    if (long < 1e-9) continue
    if (distanceAuSegment(de, a, b) > 1.5 * longueur) continue
    const mx = (a.x + b.x) / 2
    const my = (a.y + b.y) / 2
    const ux = (b.x - a.x) / long
    const uy = (b.y - a.y) / long
    const t0 = (de.x - mx) * ux + (de.y - my) * uy
    const t1 = (cible.x - mx) * ux + (cible.y - my) * uy
    if (Math.abs(t0) < enFace || Math.sign(t0) === Math.sign(t1)) continue
    const f = t0 / (t0 - t1)
    if (f > 0 && f < meilleure) meilleure = f
  }
  return { x: de.x + sx * meilleure, y: de.y + sy * meilleure }
}

/** Un pas dans une direction : où le pion se pose, et le cap qu'il prend. */
export function faireUnPas(t: Terrain, de: Pt, d: Direction): { pose: Pt; cap: number } {
  const v = VECTEUR[d]
  const cible = aimantPortes(t.portes, de, { x: de.x + v.x * t.longueur, y: de.y + v.y * t.longueur }, t.longueur)
  const pose = t.murs
    ? pasDroit(t.murs, de, cible, t.cadre, t.marge, t.rayon)
    : {
        x: Math.min(t.cadre.w - t.marge, Math.max(t.marge, cible.x)),
        y: Math.min(t.cadre.h - t.marge, Math.max(t.marge, cible.y))
      }
  return { pose, cap: CAP[d] }
}

/** La pleine allure du déplacement libre, en largeurs de pion par seconde. */
export const ALLURE_LIBRE = 2

/**
 * Un battement de déplacement libre : le pion avance dans le sens de la
 * poussée, d'autant plus vite qu'elle est franche, et regarde où il va.
 * Contrairement à une flèche, il longe le mur qu'il touche au lieu de s'y
 * arrêter : c'est le pas que le poste rejoue (`cheminContraint`).
 */
export function marcherLibrement(t: Terrain, de: Pt, pousse: Pt, dt: number): { pose: Pt; cap: number } {
  const force = Math.hypot(pousse.x, pousse.y)
  if (!force) return { pose: de, cap: 0 }
  const pas = (ALLURE_LIBRE * t.longueur * Math.min(1, force) * dt) / force
  return {
    pose: pasContraint(t.murs ?? [], de, { x: de.x + pousse.x * pas, y: de.y + pousse.y * pas }, t.cadre, t.marge, t.rayon),
    cap: (Math.atan2(pousse.x, -pousse.y) * 180) / Math.PI
  }
}

/** Quelles flèches font bouger le pion d'au moins un pixel d'où il est. */
export function voiesOuvertes(t: Terrain, de: Pt): Record<Direction, boolean> {
  const out = {} as Record<Direction, boolean>
  for (const d of DIRECTIONS) {
    const { pose } = faireUnPas(t, de, d)
    out[d] = Math.hypot(pose.x - de.x, pose.y - de.y) >= 1
  }
  return out
}
