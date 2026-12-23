/**
 * La forme des dés, en vrais polyèdres.
 *
 * Chaque dé n'est décrit que par ses sommets ; ses faces s'en déduisent, puis
 * tout est tourné pour que la face tirée regarde le joueur, chiffre à
 * l'endroit. L'affichage (`D20.tsx`) n'a plus qu'à poser une face par
 * transformation CSS 3D — le principe du « 3d d20 die with pure CSS » de
 * Vicente Mundim (codepen.io/vicentemundim/pen/nXNvBw), sans ses angles
 * mesurés à la main.
 *
 * Repère : celui de CSS — x à droite, y vers le bas, z vers le spectateur.
 * Longueurs : en part de la taille du dé.
 */
type V3 = [number, number, number]

export interface FaceDe {
  /** Le chiffre qu'elle porte. */
  nombre: number
  /** La face tirée, tournée vers le spectateur. */
  tiree: boolean
  /** Son centre, d'où part la transformation. */
  centre: V3
  /** Ses axes : la droite, le bas et l'extérieur de la face. */
  x: V3
  y: V3
  z: V3
  /** Son rang sur le solide, et ses repères avant qu'on tourne le dé : une
      matière peinte là ne dépend pas du chiffre tiré. */
  rang: number
  brut: { centre: V3; x: V3; y: V3 }
  /** Son contour, dans son propre plan, autour du centre. */
  contour: [number, number][]
  /** La place du chiffre : le rayon du cercle inscrit. */
  rayon: number
  /** Sa lumière une fois posée, de −1 (dans l'ombre) à 1. */
  lumiere: number
  /**
   * Ses bords taillés, un pan par côté, chacun sa lumière. Le d4 et le d6
   * seulement : posés, ils ne montrent qu'une face, et sembleraient plats.
   */
  biseau: { contour: [number, number][]; lumiere: number }[]
}

const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const moins = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const fois = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const scal = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const vect = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
const unite = (a: V3): V3 => fois(a, 1 / Math.hypot(...a))
const milieu = (ps: V3[]): V3 => fois(ps.reduce(plus), 1 / ps.length)

const PHI = (1 + Math.sqrt(5)) / 2
const signes = [-1, 1]
/** (0, ±a, ±b) et ses permutations circulaires : les sommets du d12 et du d20. */
const circulaires = (a: number, b: number): V3[] =>
  signes.flatMap((s) =>
    signes.flatMap((t): V3[] => [
      [0, s * a, t * b],
      [s * a, t * b, 0],
      [t * b, 0, s * a]
    ])
  )
const CUBE: V3[] = signes.flatMap((a) => signes.flatMap((b) => signes.map((c): V3 => [a, b, c])))
/** La hauteur de la ceinture du d10 qui rend ses cerfs-volants bien plats. */
const H10 = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5))

interface Forme {
  sommets: V3[]
  /** Le rayon du dé, en part de sa taille. */
  rayon: number
}

const FORMES: Record<number, Forme> = {
  4: { sommets: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], rayon: 0.58 },
  6: { sommets: CUBE, rayon: 0.6 },
  8: { sommets: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], rayon: 0.56 },
  10: {
    sommets: [
      [0, 0, 1],
      [0, 0, -1],
      ...Array.from({ length: 10 }, (_, i): V3 => {
        const a = (i * Math.PI) / 5
        return [Math.cos(a), Math.sin(a), i % 2 ? H10 : -H10]
      })
    ],
    rayon: 0.56
  },
  12: { sommets: [...CUBE, ...circulaires(1 / PHI, PHI)], rayon: 0.52 },
  20: { sommets: circulaires(1, PHI), rayon: 0.54 }
}

/** Les faces d'un solide convexe : chaque plan de trois sommets qui laisse tous les autres du même côté. */
function facesDuSolide(s: V3[]): { sommets: V3[]; normale: V3 }[] {
  const faces: { sommets: V3[]; normale: V3 }[] = []
  for (let i = 0; i < s.length; i++)
    for (let j = i + 1; j < s.length; j++)
      for (let k = j + 1; k < s.length; k++) {
        let n = unite(vect(moins(s[j], s[i]), moins(s[k], s[i])))
        if (scal(n, s[i]) < 0) n = fois(n, -1)
        const d = scal(n, s[i])
        if (s.some((p) => scal(n, p) > d + 1e-6)) continue
        if (faces.some((f) => scal(f.normale, n) > 1 - 1e-6)) continue
        faces.push({ sommets: s.filter((p) => scal(n, p) > d - 1e-6), normale: n })
      }
  return faces
}

/** Le chiffre de chaque face, comme sur un vrai dé : deux faces opposées font `n + 1`. */
function numeroter(normales: V3[]): number[] {
  const n = normales.length
  const nombres = Array<number>(n).fill(0)
  let petit = 1
  normales.forEach((a, i) => {
    if (nombres[i]) return
    const j = normales.findIndex((b) => scal(a, b) < -1 + 1e-6)
    if (j < 0) {
      nombres[i] = petit++
      return
    }
    /* Petits et grands alternent, pour ne pas les ranger chacun de leur côté. */
    const [p, g] = petit % 2 ? [i, j] : [j, i]
    nombres[p] = petit
    nombres[g] = n + 1 - petit
    petit++
  })
  return nombres
}

const solides = new Map<number, { faces: ReturnType<typeof facesDuSolide>; nombres: number[] }>()
function solide(cotes: number): { faces: ReturnType<typeof facesDuSolide>; nombres: number[] } {
  let s = solides.get(cotes)
  if (!s) {
    const faces = facesDuSolide(FORMES[cotes].sommets.map(auRayon(cotes)))
    s = { faces, nombres: numeroter(faces.map((f) => f.normale)) }
    solides.set(cotes, s)
  }
  return s
}
/** Ramène un solide à son rayon : son sommet le plus lointain y tombe pile. */
function auRayon(cotes: number): (p: V3) => V3 {
  const { sommets, rayon } = FORMES[cotes]
  const max = Math.max(...sommets.map((p) => Math.hypot(...p)))
  return (p) => fois(p, rayon / max)
}

/** Le corps que prend un dé : le sien, ou celui du d20. */
export const corpsDuDe = (faces: number): number => (FORMES[faces] ? faces : 20)

/** La largeur du biseau, en part du rayon de la face. */
const BISEAU = 0.16

/** D'en haut à gauche, un peu devant. */
const LUMIERE = unite([-0.45, -0.7, 0.55])

/**
 * Les faces d'un dé posé sur `valeur`. Un dé sans forme à lui — le d100, ou
 * celui d'une table de tirage à sept lignes — prend le corps du d20 : sa face
 * de devant porte la valeur, les autres un échantillon de ses chiffres.
 */
export function facesDuDe(faces: number, valeur: number): FaceDe[] {
  const cotes = corpsDuDe(faces)
  const s = solide(cotes)
  let nombres = s.nombres
  let devant = nombres.indexOf(valeur)
  if (cotes !== faces || devant < 0) {
    devant = 0
    nombres = s.faces.map((_, i) => (i ? ((valeur - 1 + i * 7) % Math.max(1, faces)) + 1 : valeur))
  }

  /* Le haut d'une face : son sommet, ou le milieu d'un côté sur le cube. */
  const axes = s.faces.map((f) => {
    const c = milieu(f.sommets)
    const loin = Math.max(...f.sommets.map((p) => Math.hypot(...moins(p, c))))
    const haut =
      cotes === 6
        ? moins(milieu(f.sommets.filter((p) => Math.hypot(...moins(p, f.sommets[0])) < loin * 1.5).slice(0, 2)), c)
        : moins(f.sommets.find((p) => Math.hypot(...moins(p, c)) > loin - 1e-6)!, c)
    const y = unite(fois(haut, -1))
    return { c, y, z: f.normale, x: vect(y, f.normale) }
  })

  /* La face tirée vient devant, bien de face et à l'endroit — quitte à ce
     qu'un d4 ou un d6 posé ne montre qu'elle. */
  const a = axes[devant]
  const tourner = (p: V3): V3 => [scal(p, a.x), scal(p, a.y), scal(p, a.z)]

  return s.faces.map((f, i) => {
    const { c, x, y, z } = axes[i]
    const contour = f.sommets
      .map((p): [number, number] => [scal(moins(p, c), x), scal(moins(p, c), y)])
      .sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0]))
    const rayon = Math.min(
      ...contour.map((p, k) => {
        const q = contour[(k + 1) % contour.length]
        return Math.abs(p[0] * q[1] - p[1] * q[0]) / Math.hypot(q[0] - p[0], q[1] - p[1])
      })
    )
    const normale = tourner(z)
    const [vx, vy] = [tourner(x), tourner(y)]
    const biseau =
      cotes > 6
        ? []
        : contour.map((p, k) => {
            const q = contour[(k + 1) % contour.length]
            const dedans = ([u, v]: [number, number]): [number, number] => [u * (1 - BISEAU), v * (1 - BISEAU)]
            /* Le pan penche à mi-chemin entre la face et le dehors du côté. */
            const dehors = unite(plus(fois(vx, p[0] + q[0]), fois(vy, p[1] + q[1])))
            return {
              contour: [p, q, dedans(q), dedans(p)],
              lumiere: scal(unite(plus(normale, dehors)), LUMIERE)
            }
          })
    return {
      nombre: nombres[i],
      tiree: i === devant,
      centre: tourner(c),
      x: vx,
      y: vy,
      z: normale,
      rang: i,
      brut: { centre: c, x, y },
      contour,
      rayon,
      lumiere: scal(normale, LUMIERE),
      biseau
    }
  })
}
