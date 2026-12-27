/**
 * Les fantômes du voile : qui est là, où, et à quel point on le voit.
 *
 * Tout se déduit de l'heure, sans tirage au hasard : l'écran des joueurs, le
 * moniteur et la scène du MJ montrent la même apparition au même instant.
 */

export interface Fantome {
  /** Le centre de la tête, en fractions de l'écran, `y` compté depuis le bas. */
  x: number
  y: number
  /** L'échelle de la silhouette, en part de la hauteur. */
  taille: number
  /** De 0, absent, à 1. */
  presence: number
  /** Ce qui distingue un drapé d'un autre. */
  graine: number
}

/** Le temps du voile, en secondes, repart de zéro au bout de ce délai : au-delà, le shader perd en finesse. */
export const TOUR_DU_VOILE = 7200

/** Le temps du voile à cette heure. */
export const tempsDuVoile = (ms: number): number => (ms / 1000) % TOUR_DU_VOILE

/** La lumière du fond : elle s'éteint un instant au passage du tour, qui sinon sauterait. */
export const eclatDuVoile = (t: number): number =>
  Math.max(0, Math.min(1, t / 3, (TOUR_DU_VOILE - t) / 3))

/* Des durées premières entre elles : le ballet ne se répète pas. */
const PASSAGES = [19, 29, 23]

const tire = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}
const doux = (a: number, b: number, v: number): number => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/** La part des passages où quelqu'un vient : une apparition toutes les cinquante secondes environ. */
const VENUES = 0.15

/* Les places : les deux bords, où l'on dépasse d'un plan posé devant, et le milieu. */
const PLACES = [0.13, 0.5, 0.87]

/** Les trois places du voile, à cet instant. */
export function fantomesA(t: number): Fantome[] {
  return PASSAGES.map((duree, i) => {
    const total = t / duree + i * 0.37
    const n = Math.floor(total)
    const phase = total - n
    const de = (k: number): number => tire(n * 7 + i * 101 + k)
    /* La plupart des passages restent vides : on guette. */
    const vient = de(0) < VENUES
    const sens = de(1) < 0.5 ? -1 : 1
    return {
      x: PLACES[i] + (de(2) - 0.5) * 0.14 + sens * (phase - 0.5) * 0.08,
      y: 0.52 + 0.16 * de(3) + phase * 0.05,
      taille: 0.26 + 0.24 * de(4),
      presence: vient ? doux(0, 0.35, phase) * (1 - doux(0.6, 1, phase)) * (0.45 + 0.5 * de(5)) : 0,
      graine: de(6) * 40
    }
  })
}
