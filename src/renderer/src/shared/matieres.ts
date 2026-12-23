/**
 * Les matières des dés : nuit étoilée, marbre, malachite…
 *
 * Le motif est un bruit à trois dimensions, lu là où chaque face se trouve sur
 * le solide : il traverse le dé et se raccorde d'une face à l'autre, comme
 * dans une vraie pierre.
 *
 * Trois choix le rendent léger :
 *  - la peinture est une couche transparente, à poser sur la couleur du joueur.
 *    Changer de couleur ne repeint rien ;
 *  - elle se peint dans le repère du solide, pas du dé tourné. Une planche par
 *    forme suffit, quel que soit le chiffre tiré ;
 *  - toutes les faces tiennent sur une seule image, partagée par tous les dés
 *    affichés. Celles dont plus aucun dé ne se sert finissent par partir.
 */
import { useEffect, useState } from 'react'
import { ENCRES, type DecorDe, type Matiere } from '@shared/decorDes'
import { corpsDuDe, facesDuDe, type FaceDe } from '@shared/polyedres'

/* ---------------- le bruit ---------------- */

const h3 = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483628)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const bruit = (x: number, y: number, z: number): number => {
  const X = Math.floor(x)
  const Y = Math.floor(y)
  const Z = Math.floor(z)
  let u = x - X
  let v = y - Y
  let w = z - Z
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  w = w * w * (3 - 2 * w)
  const a = h3(X, Y, Z)
  const b = h3(X, Y + 1, Z)
  const c = h3(X, Y, Z + 1)
  const d = h3(X, Y + 1, Z + 1)
  const p = a + (h3(X + 1, Y, Z) - a) * u
  const q = b + (h3(X + 1, Y + 1, Z) - b) * u
  const r = c + (h3(X + 1, Y, Z + 1) - c) * u
  const s = d + (h3(X + 1, Y + 1, Z + 1) - d) * u
  const e = p + (q - p) * v
  return e + (r + (s - r) * v - e) * w
}
const fbm = (x: number, y: number, z: number, n = 4): number => {
  let s = 0
  let a = 0.5
  let t = 0
  for (let i = 0; i < n; i++) {
    s += a * bruit(x, y, z)
    t += a
    a /= 2
    x = x * 2.03 + 7
    y = y * 2.03 + 3
    z = z * 2.03 + 5
  }
  return s / t
}

/* ---------------- la peinture ---------------- */

type Rvb = readonly [number, number, number]
const BLANC: Rvb = [255, 255, 255]
const NOIR: Rvb = [0, 0, 0]
const borne = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t)

/**
 * La couche en cours, prémultipliée. `vers(C, q, t)` la fait glisser de `t`
 * vers « la couleur du joueur, couverte de C à q ».
 */
let R = 0
let V = 0
let B = 0
let A = 0
const nue = (): void => {
  R = V = B = A = 0
}
const vers = (c: Rvb, q: number, t: number): void => {
  const k = q * t
  R = R * (1 - t) + c[0] * k
  V = V * (1 - t) + c[1] * k
  B = B * (1 - t) + c[2] * k
  A = A * (1 - t) + k
}

/** Peint un point : sa place sur le solide, l'encre du décor, et un hasard propre au pixel. */
type Peintre = (x: number, y: number, z: number, encre: Rvb, hasard: number) => void

const NUIT: Rvb = [6, 7, 18]
const VERT_NOIR: Rvb = [3, 14, 10]
const BRUN: Rvb = [12, 6, 2]
const MIEL: Rvb = [255, 236, 190]
const VIOLET: Rvb = [18, 4, 46]
const VIOLET_CLAIR: Rvb = [70, 20, 120]
const LAIT: Rvb = [250, 244, 255]
const GRIS: Rvb = [60, 62, 66]
const CHARBON: Rvb = [22, 22, 26]

const PEINTRES: Record<Exclude<Matiere, 'unie'>, Peintre> = {
  nuit: (x, y, z, _e, h) => {
    vers(NUIT, 0.86, 1)
    vers(NOIR, 0, borne((fbm(x * 3, y * 3, z * 3) - 0.5) * 1.5))
    if (h > 0.955) vers(BLANC, 0.6, 0.35 + ((h * 7919) % 1) * 0.65)
  },
  marbre: (x, y, z, encre) => {
    const n = fbm(x * 3, y * 3, z * 3)
    const v = Math.abs(fbm(x * 3.4 + 20 + n * 1.4, y * 3.4 + n, z * 3.4, 5) - 0.5)
    const w = Math.abs(fbm(x * 5 + 40, y * 5 + n * 2, z * 5) - 0.5)
    vers(BLANC, 0.42, 1)
    vers(NOIR, 0.12, borne((n - 0.32) * 2))
    vers(NOIR, 0.6, borne(borne(1 - v / 0.045) * 0.5 + borne(1 - w / 0.02) * 0.3))
    vers(encre, 1, borne(1.3 - v / 0.013))
    vers(encre, 1, borne(1.1 - w / 0.006) * 0.8)
  },
  malachite: (x, y, z) => {
    const n = fbm(x * 2 + 4, y * 2, z * 2, 3)
    const d = Math.hypot(x - 0.24, y + 0.3, z - 0.3) * 5 + n * 5 + fbm(x * 6, y * 6, z * 6, 2) * 0.5
    const s = 0.5 + 0.5 * Math.sin(d * 9)
    const f = 0.5 + 0.5 * Math.sin(d * 31)
    const g = 0.5 + 0.5 * Math.sin(d * 2.3)
    vers(VERT_NOIR, 0.84, 1)
    vers(BLANC, 0.2, borne(s ** 1.3 * 0.62 + f * 0.2 + g * 0.22 - 0.04))
  },
  tigre: (x, y, z) => {
    const u = x * 0.86 + y * 0.5
    const w = -x * 0.5 + y * 0.86
    const o = fbm(u * 2.2, w * 2.2, z * 2.2, 2)
    const n = fbm(u * 1.8, (w + o * 0.22) * 24, z * 24)
    const k = fbm(u * 1.2 + 9, (w + o * 0.3) * 7, z * 7, 2)
    const r = (0.5 + 0.5 * Math.sin(u * 8 + o * 5 + z * 2)) ** 2
    vers(BRUN, 0.86, 1)
    vers(MIEL, 0.4, borne((k - 0.38) * 1.14 + (n - 0.4) * 0.9 + r * 0.42))
  },
  amethyste: (x, y, z) => {
    const n = fbm(x * 2.6, y * 2.6, z * 2.6, 5)
    const q = fbm(x * 4 + 9 + n * 2, y * 4, z * 4, 5)
    const v = Math.abs(fbm(x * 5 + 3, y * 5 + n * 3, z * 5) - 0.5)
    vers(VIOLET, 0.72, 1)
    vers(VIOLET_CLAIR, 0.12, borne((n - 0.34) * 2.6))
    vers(LAIT, 1, borne((q - 0.53) * 5.5) * 0.8)
    vers(BLANC, 1, borne(1 - v / 0.014) * 0.45)
  },
  granit: (x, y, z) => {
    const n = fbm(x * 34, y * 34, z * 34, 2)
    if (n > 0.62) vers(BLANC, 0.55, 1)
    else if (n < 0.36) vers(CHARBON, 1, 1)
    else {
      vers(GRIS, 0.3, 1)
      vers(NOIR, 0.25, borne((fbm(x * 5, y * 5, z * 5, 2) - 0.3) * 2))
    }
    if (bruit(x * 52 + 5, y * 52, z * 52) > 0.84) vers(BLANC, 1, 0.5)
  }
}

/* L'encre, un peu assombrie : prise dans la pierre, pas posée dessus. */
const encreDuMarbre = (d: DecorDe): Rvb => {
  const h = ENCRES.find((e) => e.cle === d.encre)!.hex
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  return [r * 0.8 + 12, v * 0.8 + 7, b * 0.8 + 1]
}

/* ---------------- les planches ---------------- */

/** Le rectangle d'une face, un peu plus large qu'elle : son trait et la bavure du bord y tiennent. */
export function cadreDe(f: FaceDe): { x: number; y: number; l: number; h: number } {
  const xs = f.contour.map((p) => p[0])
  const ys = f.contour.map((p) => p[1])
  const x = Math.min(...xs) - 0.02
  const y = Math.min(...ys) - 0.02
  return { x, y, l: Math.max(...xs) - x + 0.02, h: Math.max(...ys) - y + 0.02 }
}

/** Où chaque face se trouve sur la planche. */
export interface Planche {
  url: string
  colonnes: number
  rangees: number
}

interface Entree {
  planche: Planche | null
  attente: Promise<void>
  /** Les dés affichés qui s'en servent : tant qu'il y en a, on la garde. */
  usages: number
}

/** Le téléphone et les petits aperçus ; l'écran de la table, vu en grand. */
export type Finesse = 'petite' | 'normale' | 'grande'
const PIXELS: Record<Finesse, number> = { petite: 112, normale: 192, grande: 256 }

/** Les planches gardées sans que personne ne s'en serve. */
const GARDEES = 6
const planches = new Map<string, Entree>()

const souffler = (): Promise<void> => new Promise((r) => setTimeout(r))

/** Peint la planche d'une forme, par tranches courtes : ni le dé qui tombe ni le doigt ne l'attendent. */
async function peindre(corps: number, d: DecorDe, pixels: number): Promise<Planche | null> {
  const faces = facesDuDe(corps, 1).sort((a, b) => a.rang - b.rang)
  const cadres = faces.map(cadreDe)
  const l = Math.ceil(Math.max(...cadres.map((c) => c.l)) * pixels)
  const h = Math.ceil(Math.max(...cadres.map((c) => c.h)) * pixels)
  const colonnes = Math.ceil(Math.sqrt(faces.length))
  const rangees = Math.ceil(faces.length / colonnes)
  const toile = document.createElement('canvas')
  toile.width = l * colonnes
  toile.height = h * rangees
  const g = toile.getContext('2d')
  if (!g) return null
  const peintre = PEINTRES[d.matiere as Exclude<Matiere, 'unie'>]
  const encre = encreDuMarbre(d)
  let debut = performance.now()
  for (const [i, f] of faces.entries()) {
    const c = cadres[i]
    const { centre, x, y } = f.brut
    const image = g.createImageData(l, h)
    const o = image.data
    /* Les côtés de la face : au-delà, à une bavure près, rien ne se verra — et
       un triangle laisse vide la moitié de son rectangle. */
    const cotes = f.contour.map((p, q) => {
      const s = f.contour[(q + 1) % f.contour.length]
      const n = Math.hypot(s[0] - p[0], s[1] - p[1])
      const [nx, ny] = [(s[1] - p[1]) / n, (p[0] - s[0]) / n]
      const loin = nx * p[0] + ny * p[1]
      return loin < 0 ? [-nx, -ny, 0.015 - loin] : [nx, ny, 0.015 + loin]
    })
    for (let j = 0, k = 0; j < h; j++) {
      const v = c.y + (c.h * (j + 0.5)) / h
      for (let a = 0; a < l; a++, k += 4) {
        const u = c.x + (c.l * (a + 0.5)) / l
        if (cotes.some((s) => s[0] * u + s[1] * v > s[2])) continue
        nue()
        /* +3 : loin de l'origine, où le bruit replie ses réseaux les uns sur les autres. */
        peintre(
          centre[0] + x[0] * u + y[0] * v + 3,
          centre[1] + x[1] * u + y[1] * v + 3,
          centre[2] + x[2] * u + y[2] * v + 3,
          encre,
          h3(a + i * 97, j, i + 1)
        )
        if (A <= 0) continue
        o[k] = R / A
        o[k + 1] = V / A
        o[k + 2] = B / A
        o[k + 3] = A * 255
      }
      if (performance.now() - debut > 6) {
        await souffler()
        debut = performance.now()
      }
    }
    g.putImageData(image, (i % colonnes) * l, Math.floor(i / colonnes) * h)
  }
  const blob = await new Promise<Blob | null>((r) => toile.toBlob(r))
  /* La toile rend sa mémoire tout de suite, sans attendre le ramasse-miettes. */
  toile.width = toile.height = 0
  return blob ? { url: URL.createObjectURL(blob), colonnes, rangees } : null
}

function entree(faces: number, d: DecorDe, finesse: Finesse): Entree {
  const corps = corpsDuDe(faces)
  const cle = [corps, d.matiere, d.matiere === 'marbre' ? d.encre : '', finesse].join()
  let e = planches.get(cle)
  if (e) {
    /* La dernière servie passe en queue : c'est la dernière à partir. */
    planches.delete(cle)
    planches.set(cle, e)
    return e
  }
  const neuve: Entree = { planche: null, usages: 0, attente: Promise.resolve() }
  neuve.attente = peindre(corps, d, PIXELS[finesse]).then((p) => {
    neuve.planche = p
    ranger()
  })
  e = neuve
  planches.set(cle, e)
  return e
}

/** Laisse partir les plus anciennes dont aucun dé ne se sert. */
function ranger(): void {
  const libres = [...planches].filter(([, e]) => e.usages === 0 && e.planche)
  for (const [cle, e] of libres.slice(0, Math.max(0, libres.length - GARDEES))) {
    planches.delete(cle)
    URL.revokeObjectURL(e.planche!.url)
  }
}

/** Peint d'avance la planche d'un dé que le joueur s'apprête à lancer. */
export function preparerMatiere(faces: number, d: DecorDe, finesse: Finesse = 'normale'): void {
  if (d.matiere !== 'unie') entree(faces, d, finesse)
}

/** La planche d'un dé affiché ; `null` tant qu'elle se peint, ou s'il est uni. */
export function useMatiere(faces: number, d: DecorDe, finesse: Finesse): Planche | null {
  const { matiere, encre } = d
  const [planche, setPlanche] = useState<Planche | null>(null)
  useEffect(() => {
    if (matiere === 'unie') return setPlanche(null)
    const e = entree(faces, { matiere, encre, gravure: 'aucune' }, finesse)
    e.usages++
    let la = true
    setPlanche(e.planche)
    if (!e.planche) void e.attente.then(() => la && setPlanche(e.planche))
    return () => {
      la = false
      e.usages--
      ranger()
    }
  }, [faces, matiere, encre, finesse])
  return planche
}

/** Un échantillon carré, pour choisir : la matière à plat, sans dé. */
export function peindreEchantillon(toile: HTMLCanvasElement, d: DecorDe): void {
  const g = toile.getContext('2d')
  if (!g || d.matiere === 'unie') return
  const n = toile.width
  const image = g.createImageData(n, n)
  const encre = encreDuMarbre(d)
  const peintre = PEINTRES[d.matiere]
  for (let j = 0, k = 0; j < n; j++)
    for (let a = 0; a < n; a++, k += 4) {
      nue()
      peintre(2.8 + (a / n) * 0.55, 2.75 + (j / n) * 0.55, 3.3, encre, h3(a, j, 1))
      if (A <= 0) continue
      image.data[k] = R / A
      image.data[k + 1] = V / A
      image.data[k + 2] = B / A
      image.data[k + 3] = A * 255
    }
  g.putImageData(image, 0, 0)
}
