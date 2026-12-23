/** Où était le doigt, et quand (ms). */
export interface Point {
  x: number
  y: number
  t: number
}

/** L'élan se lit sur la fin du geste : c'est elle qui jette, pas le chemin d'avant. */
const FENETRE_MS = 100
/** En pixels par milliseconde : au-dessous, on repose le dé. */
const VITESSE_MIN = 0.35
/** Un doigt qui tremble en touchant l'écran va vite, mais pas loin. */
const CHEMIN_MIN = 18

/**
 * Un doigt qui quitte l'écran : a-t-il lancé, et vers où ? `null` : il a
 * seulement reposé. `dx`, `dy` : la direction, de longueur 1.
 */
export function lancerDuGeste(traces: Point[]): { dx: number; dy: number; vitesse: number } | null {
  const fin = traces[traces.length - 1]
  if (!fin) return null
  const debut = traces.find((p) => fin.t - p.t <= FENETRE_MS)!
  const x = fin.x - debut.x
  const y = fin.y - debut.y
  const chemin = Math.hypot(x, y)
  /* Au moins une image : deux relevés au même instant donneraient l'infini. */
  const vitesse = chemin / Math.max(16, fin.t - debut.t)
  if (chemin < CHEMIN_MIN || vitesse < VITESSE_MIN) return null
  return { dx: x / chemin, dy: y / chemin, vitesse }
}

/*
 * Le roulé, du doigt jusqu'au résultat. Tout se compte en pixels d'écran et en
 * millisecondes ; l'orientation est un quaternion [x, y, z, w], dans le repère
 * de la page (x à droite, y en bas, z vers l'œil).
 */
export type Quat = [number, number, number, number]
type Vec3 = readonly number[]

export const DROIT: Quat = [0, 0, 0, 1]

const unir = (q: Quat): Quat => {
  const n = Math.hypot(...q)
  return q.map((v) => v / n) as Quat
}
/** `a` après `b`. */
export const composer = (a: Quat, b: Quat): Quat =>
  unir([
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  ])
export const inverser = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]
/** L'angle, en radians, qui sépare `q` du dé droit. */
export const ecartDe = (q: Quat): number => 2 * Math.acos(Math.min(1, Math.abs(q[3])))
/** Une part `t` de la rotation `q`, par le plus court. */
export const partDe = (q: Quat, t: number): Quat => {
  const [x, y, z, w] = q[3] < 0 ? (q.map((v) => -v) as Quat) : q
  const s = Math.hypot(x, y, z)
  if (s < 1e-9) return DROIT
  const a = Math.atan2(s, w) * t
  const k = Math.sin(a) / s
  return [x * k, y * k, z * k, Math.cos(a)]
}
/** Rouler de `dx`, `dy` sur la table, autour de l'axe en travers du mouvement. */
export const rouler = (q: Quat, dx: number, dy: number, rayon: number): Quat => {
  const d = Math.hypot(dx, dy)
  if (!d) return q
  const a = d / rayon / 2
  const k = Math.sin(a) / d
  return composer([-dy * k, dx * k, 0, Math.cos(a)], q)
}
export const enCss = (q: Quat): string => {
  const a = 2 * Math.acos(Math.max(-1, Math.min(1, q[3])))
  const s = Math.hypot(q[0], q[1], q[2])
  return s < 1e-6 ? 'rotate3d(0, 0, 1, 0deg)' : `rotate3d(${q[0] / s}, ${q[1] / s}, ${q[2] / s}, ${a}rad)`
}

interface Repere {
  x: Vec3
  y: Vec3
  z: Vec3
}
/**
 * Le dé posé sur son 20 et le même posé sur son 14 sont un seul solide, tourné
 * autrement. Cette rotation-là, d'après une même face dans les deux poses :
 * composée à l'orientation du premier, elle montre le second sans que rien ne
 * bouge à l'écran.
 */
export function passage(avant: Repere, apres: Repere): Quat {
  const m = [0, 1, 2].map((i) =>
    [0, 1, 2].map((j) => avant.x[i] * apres.x[j] + avant.y[i] * apres.y[j] + avant.z[i] * apres.z[j])
  )
  /* Quatre façons de lire un quaternion dans une matrice : la mieux conditionnée. */
  const [a, b, c] = [m[0][0], m[1][1], m[2][2]]
  const q: Quat[] = [
    [m[2][1] - m[1][2], m[0][2] - m[2][0], m[1][0] - m[0][1], 1 + a + b + c],
    [1 + a - b - c, m[0][1] + m[1][0], m[0][2] + m[2][0], m[2][1] - m[1][2]],
    [m[0][1] + m[1][0], 1 - a + b - c, m[1][2] + m[2][1], m[0][2] - m[2][0]],
    [m[0][2] + m[2][0], m[1][2] + m[2][1], 1 - a - b + c, m[1][0] - m[0][1]]
  ]
  return unir(q.reduce((u, v) => (Math.hypot(...v) > Math.hypot(...u) ? v : u)))
}

/** Un dé en mouvement. `taille` : son côté à l'écran ; `haut` : sa hauteur, en part de ce côté. */
export interface Roulant {
  x: number
  y: number
  vx: number
  vy: number
  taille: number
  haut: number
  q: Quat
}
export interface Bords {
  gauche: number
  haut: number
  droite: number
  bas: number
}

/** Une image de roulé libre : il file, rebondit sur les bords, tourne d'autant. */
export function avancer(d: Roulant, bords: Bords, ms: number): Roulant {
  let { vx, vy } = d
  let x = d.x + vx * ms
  let y = d.y + vy * ms
  /* Le bord ne retient que ce qui va vers lui : lâché au-delà, le dé rentre. */
  if ((x < bords.gauche && vx < 0) || (x > bords.droite && vx > 0)) {
    vx = -vx
    x = d.x + vx * ms
  }
  if ((y < bords.haut && vy < 0) || (y > bords.bas && vy > 0)) {
    vy = -vy
    y = d.y + vy * ms
  }
  return { ...d, x, y, vx, vy, q: rouler(d.q, x - d.x, y - d.y, d.taille / 2) }
}

const PAS_MS = 12
/** Doux au départ comme à l'arrivée. */
const lisse = (u: number): number => u * u * (3 - 2 * u)

/** Les rebonds : fin, et hauteur en part du premier. */
const BONDS = [
  [0.36, 1],
  [0.6, 0.38],
  [0.75, 0.12]
]
const hauteur = (u: number): number => {
  let debut = 0
  for (const [fin, h] of BONDS) {
    if (u < fin) {
      const k = (u - debut) / (fin - debut)
      return 4 * h * k * (1 - k)
    }
    debut = fin
  }
  return 0
}

/**
 * Le trajet d'un dé lancé, jusqu'à l'arrêt : au point `but`, droit, à sa
 * grande taille. Le geste fait le chemin — sa direction, ses rebonds, ses
 * tours. Le résultat, lui, est déjà tiré : parmi des élans très voisins, on
 * prend celui qui finit de lui-même le plus près, et ce qui reste d'écart se
 * rattrape tout du long, noyé dans le roulé.
 */
export function tracer(
  depart: Roulant,
  bords: Bords,
  but: { x: number; y: number; taille: number },
  duree: number
): (ms: number) => Roulant {
  const n = Math.max(2, Math.round(duree / PAS_MS))
  const dt = duree / n
  const tailleA = (u: number): number => depart.taille + (but.taille - depart.taille) * lisse(u)
  const brut = (elan: number): Roulant[] => {
    let d: Roulant = { ...depart, vx: depart.vx * elan, vy: depart.vy * elan }
    const suite = [d]
    for (let i = 1; i <= n; i++) {
      const frein = (1 - (i - 0.5) / n) ** 2
      d = { ...avancer(d, bords, dt * frein), taille: tailleA(i / n) }
      suite.push(d)
    }
    return suite
  }
  /** Le chemin ramené au but ; l'orientation suit le chemin réellement montré. */
  const ramener = (suite: Roulant[]): Roulant[] => {
    const fin = suite[n]
    let q = depart.q
    return suite.map((d, i, tous) => {
      const k = lisse(i / n)
      const p = { ...d, x: d.x + (but.x - fin.x) * k, y: d.y + (but.y - fin.y) * k }
      if (i) {
        const a = tous[i - 1]
        const ka = lisse((i - 1) / n)
        q = rouler(q, p.x - a.x - (but.x - fin.x) * ka, p.y - a.y - (but.y - fin.y) * ka, d.taille / 2)
      }
      return { ...p, q }
    })
  }
  let mieux: Roulant[] = []
  let cout = Infinity
  for (let e = -8; e <= 8; e++) {
    const s = brut(1 + e * 0.022)
    const r = ramener(s)
    const c = Math.hypot(s[n].x - but.x, s[n].y - but.y) / but.taille + ecartDe(r[n].q)
    if (c < cout) [cout, mieux] = [c, r]
  }
  const reste = inverser(mieux[n].q)
  const bond = Math.min(1, 0.35 + Math.hypot(depart.vx, depart.vy) * 0.25)
  return (ms) => {
    const u = Math.max(0, Math.min(1, ms / duree))
    const i = Math.min(n - 1, Math.floor(u * n))
    const k = u * n - i
    const [a, b] = [mieux[i], mieux[i + 1]]
    const entre = composer(a.q, partDe(composer(inverser(a.q), b.q), k))
    return {
      ...b,
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      taille: tailleA(u),
      haut: depart.haut * (1 - u) + bond * hauteur(u),
      q: composer(partDe(reste, 1 - (1 - u) ** 3), entre)
    }
  }
}
