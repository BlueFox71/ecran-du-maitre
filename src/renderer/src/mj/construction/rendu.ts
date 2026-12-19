/**
 * Le dessin d'une construction : ce que verront les joueurs.
 *
 * Une seule fonction, pour la construction comme pour le plan enregistré : l'aperçu
 * doit montrer exactement l'image qui partira. Les aides de la construction
 * (grille, sélection, poignées) se dessinent par-dessus, ailleurs.
 *
 * L'image reste neutre côté lumière : ce sont les lampes du lieu, vivantes en
 * séance, qui font l'ambiance. On ne dessine ici que des ombres de contact —
 * celles qui posent un meuble sur le sol et donnent du volume à un mur.
 */
import {
  cadreDeLaBreche,
  contourDeLObjet,
  morceauxPleins,
  placeOuverture,
  type BrecheExportee,
  type Construction,
  type MurBati,
  type OuvertureBatie,
  type PointCase
} from '@shared/construction'
import type { AssetConstruction } from '@shared/constructionAssets'
import { cotesDeLaPiece, pieceSous } from '@shared/constructionOutils'
import type { ImagesConstruction } from './images'

const FOND = '#0b1014'
const ABSENT = 'rgba(85, 85, 85, 0.6)'

function chemin(ctx: CanvasRenderingContext2D, pts: PointCase[], px: number): void {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * px, y * px) : ctx.moveTo(x * px, y * px)))
}

function image(images: ImagesConstruction, id: string): HTMLImageElement | null {
  const i = images.get(id)
  return i && i !== 'absent' ? i : null
}

/** Le motif d'une matière, à l'échelle : une tuile couvre `tuile` cases. */
function motifDe(
  ctx: CanvasRenderingContext2D,
  a: AssetConstruction,
  img: HTMLImageElement,
  px: number
): CanvasPattern {
  const motif = ctx.createPattern(img, 'repeat')!
  /* Toutes les matières partent de l'origine du terrain : deux damiers posés
     l'un sur l'autre tombent case sur case. */
  motif.setTransform(new DOMMatrix().scaleSelf(((a.tuile ?? 2) * px) / img.width))
  return motif
}

/**
 * Un trait d'aérosol : des touches rondes aux bords fondus, qui s'additionnent
 * là où le pinceau repasse. On les dessine dans un masque, puis la matière ne
 * se pose qu'à travers lui.
 */
function dessinerAerosol(
  ctx: CanvasRenderingContext2D,
  pts: PointCase[],
  rayon: number,
  remplissage: string | CanvasPattern,
  px: number
): void {
  const r = rayon * px
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x * px - r)
    y0 = Math.min(y0, y * px - r)
    x1 = Math.max(x1, x * px + r)
    y1 = Math.max(y1, y * px + r)
  }
  const w = Math.ceil(x1 - x0)
  const h = Math.ceil(y1 - y0)
  if (w <= 0 || h <= 0) return
  const masque = document.createElement('canvas')
  masque.width = w
  masque.height = h
  const m = masque.getContext('2d')!
  m.translate(-x0, -y0)
  for (const [x, y] of pts) {
    const g = m.createRadialGradient(x * px, y * px, 0, x * px, y * px, r)
    g.addColorStop(0, 'rgba(0, 0, 0, 0.55)')
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)')
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    m.fillStyle = g
    m.fillRect(x * px - r, y * px - r, 2 * r, 2 * r)
  }
  m.globalCompositeOperation = 'source-in'
  m.fillStyle = remplissage
  m.fillRect(x0, y0, w, h)
  ctx.drawImage(masque, x0, y0)
}

/** Un coup de gomme : des touches rondes aux bords fondus, qui trouent ce qui est dessous. */
function gommer(ctx: CanvasRenderingContext2D, pts: PointCase[], rayon: number, px: number): void {
  const r = rayon * px
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  for (const [x, y] of pts) {
    const g = ctx.createRadialGradient(x * px, y * px, 0, x * px, y * px, r)
    g.addColorStop(0, 'rgba(0, 0, 0, 0.95)')
    g.addColorStop(0.5, 'rgba(0, 0, 0, 0.7)')
    g.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = g
    ctx.fillRect(x * px - r, y * px - r, 2 * r, 2 * r)
  }
  ctx.restore()
}

/**
 * Le sol : la matière de base sur tout le terrain, puis les sols peints dans
 * un calque à part — la gomme le troue, et c'est la base qu'on voit au travers.
 */
function dessinerSols(
  ctx: CanvasRenderingContext2D,
  c: Construction,
  assets: Map<string, AssetConstruction>,
  images: ImagesConstruction,
  px: number
): void {
  const W = Math.round(c.largeur * px)
  const H = Math.round(c.hauteur * px)
  if (c.base) {
    const a = assets.get(c.base)
    const img = image(images, c.base)
    ctx.fillStyle = a && img ? motifDe(ctx, a, img, px) : ABSENT
    ctx.fillRect(0, 0, W, H)
  }
  if (!c.sols.length) return
  const calque = document.createElement('canvas')
  calque.width = W
  calque.height = H
  const k = calque.getContext('2d')!
  for (const s of c.sols) {
    if (s.gomme) {
      if (s.rayon) gommer(k, s.pts, s.rayon, px)
      continue
    }
    const a = assets.get(s.assetId)
    const img = image(images, s.assetId)
    const remplissage = a && img ? motifDe(k, a, img, px) : ABSENT
    if (s.rayon) {
      dessinerAerosol(k, s.pts, s.rayon, remplissage, px)
      continue
    }
    k.save()
    chemin(k, s.pts, px)
    k.closePath()
    k.fillStyle = remplissage
    k.fill()
    k.restore()
  }
  ctx.drawImage(calque, 0, 0)
}

/** Un morceau de mur, segment par segment : un rectangle tourné, prolongé d'une demi-épaisseur aux deux bouts. */
function pourChaqueSegment(
  morceau: PointCase[],
  m: MurBati,
  px: number,
  fn: (x: number, y: number, angle: number, longueur: number, ep: number) => void
): void {
  const ep = m.epaisseur * px
  for (let i = 0; i + 1 < morceau.length; i++) {
    const [ax, ay] = morceau[i]
    const [bx, by] = morceau[i + 1]
    const l = Math.hypot(bx - ax, by - ay) * px
    if (l <= 0) continue
    fn(ax * px, ay * px, Math.atan2(by - ay, bx - ax), l, ep)
  }
}

function dessinerMurs(
  ctx: CanvasRenderingContext2D,
  c: Construction,
  images: ImagesConstruction,
  px: number,
  abattus: ReadonlySet<string>
): void {
  const morceaux = c.murs.map((m) => ({ m, parts: morceauxPleins(m, c.ouvertures, abattus) }))

  /* L'ombre au pied des murs, d'abord, sous tous les murs à la fois — en
     deux passes, pour qu'elle se voie sur un sol sombre. */
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.9)'
  for (const passe of [1.8, 0.7])
  for (const { m, parts } of morceaux) {
    ctx.shadowBlur = m.epaisseur * px * passe
    for (const p of parts)
      pourChaqueSegment(p, m, px, (x, y, angle, l, ep) => {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(angle)
        ctx.fillStyle = '#000'
        ctx.fillRect(-ep / 2, -ep / 2, l + ep, ep)
        ctx.restore()
      })
  }
  ctx.restore()

  /* La maçonnerie : la texture tourne avec le segment, sa hauteur est l'épaisseur.
     Un mur à deux côtés pose chaque face sur sa moitié : le côté 1 à gauche du
     sens de tracé (y < 0), le côté 2 à droite. */
  type Face = { assetId: string; teinte?: string; y0: number; y1: number }
  /* Trois passes, pour que les murs se fondent à leurs jonctions (un T, un
     coin) : les surfaces, puis les arêtes sombres, puis le cœur de chaque mur
     repeint par-dessus — il efface les arêtes d'un autre mur qui le
     traversent, sans toucher aux siennes. */
  const peindre = (
    facesDe: (m: (typeof morceaux)[number]['m']) => Face[],
    garder: (m: (typeof morceaux)[number]['m']) => boolean = () => true
  ): void => {
    const remplir = (faces: Face[], ep: number, x0: number, x1: number, bande: number): void => {
      for (const f of faces) {
        const fy0 = Math.max(f.y0 * ep, -ep / 2 + bande)
        const fy1 = Math.min(f.y1 * ep, ep / 2 - bande)
        if (fy1 <= fy0) continue
        const img = image(images, f.assetId)
        if (img) {
          const motif = ctx.createPattern(img, 'repeat-x')!
          const e = ep / img.height
          motif.setTransform(new DOMMatrix().translateSelf(-ep / 2, -ep / 2).scaleSelf(e))
          ctx.fillStyle = motif
        } else ctx.fillStyle = '#2c2c30'
        ctx.fillRect(x0, fy0, x1 - x0, fy1 - fy0)
        /* La couleur, multipliée : le blanc la prend telle quelle, une pierre
           ou une brique la prend en gardant ses détails. */
        if (f.teinte) {
          ctx.globalCompositeOperation = 'multiply'
          ctx.fillStyle = f.teinte
          ctx.fillRect(x0, fy0, x1 - x0, fy1 - fy0)
          ctx.globalCompositeOperation = 'source-over'
        }
      }
    }
    for (const passe of ['fond', 'aretes', 'coeur'] as const)
      for (const { m, parts } of morceaux) {
        if (!garder(m)) continue
        const faces = facesDe(m)
        for (const p of parts)
          pourChaqueSegment(p, m, px, (x, y, angle, l, ep) => {
            const a = Math.max(1, ep * 0.08)
            ctx.save()
            ctx.translate(x, y)
            ctx.rotate(angle)
            if (passe === 'fond') remplir(faces, ep, -ep / 2, l + ep / 2, 0)
            else if (passe === 'aretes') {
              ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
              ctx.fillRect(-ep / 2, -ep / 2, l + ep, a)
              ctx.fillRect(-ep / 2, ep / 2 - a, l + ep, a)
            } else {
              remplir(faces, ep, -ep / 2 + a, l + ep / 2 - a, a)
              /* Le volume : un liseré clair au milieu. */
              ctx.fillStyle = 'rgba(255, 240, 210, 0.07)'
              ctx.fillRect(-ep / 2 + a, -ep * 0.075, l + ep - 2 * a, ep * 0.15)
            }
            ctx.restore()
          })
      }
  }
  peindre((m) =>
    m.cote2
      ? [
          { assetId: m.assetId, teinte: m.teinte, y0: -0.5, y1: 0 },
          { assetId: m.cote2.assetId, teinte: m.cote2.teinte, y0: 0, y1: 0.5 }
        ]
      : [{ assetId: m.assetId, teinte: m.teinte, y0: -0.5, y1: 0.5 }]
  )

  /* Les pièces habillées : on repeint tous les murs avec leur matière, mais
     seulement à l'intérieur du contour de la pièce — ce qui ne laisse que les
     moitiés de murs tournées vers elle, coins et seuils compris. */
  for (const h of c.habillages ?? []) {
    const piece = pieceSous(c, h.pt)
    if (!piece) continue
    ctx.save()
    chemin(ctx, piece, px)
    ctx.closePath()
    ctx.clip()
    /* Les murs qui bordent la pièce sur toute leur longueur ont déjà leur face
       réglée (deux côtés) : on ne les repeint pas, une retouche y resterait cachée. */
    const cotes = cotesDeLaPiece(c, piece)
    peindre(
      () => [{ assetId: h.assetId, teinte: h.teinte, y0: -0.5, y1: 0.5 }],
      (m) => !cotes.get(m.id)
    )
    ctx.restore()
  }
}

function dessinerOuvertures(
  ctx: CanvasRenderingContext2D,
  c: Construction,
  images: ImagesConstruction,
  px: number
): void {
  for (const o of c.ouvertures) {
    /* Un mur à abattre n'a pas de battant : debout, c'est un mur ; à terre, des gravats. */
    if (o.murPorte) continue
    const m = c.murs.find((x) => x.id === o.murId)
    if (!m) continue
    const { centre, angle, largeur } = placeOuverture(m, o)
    const l = largeur * px
    const img = image(images, o.assetId)
    /* Le battant garde ses proportions, sans dépasser l'épaisseur du mur. */
    const h = img ? Math.min(m.epaisseur * px * 1.15, (l * img.height) / img.width) : m.epaisseur * px * 0.4
    ctx.save()
    ctx.translate(centre[0] * px, centre[1] * px)
    ctx.rotate(angle + (o.retourne ? Math.PI : 0))
    if (o.miroir) ctx.scale(-1, 1)
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)'
    ctx.shadowBlur = h * 0.6
    if (img) ctx.drawImage(img, -l / 2, -h / 2, l, h)
    else {
      ctx.fillStyle = ABSENT
      ctx.fillRect(-l / 2, -h / 2, l, h)
    }
    ctx.restore()
  }
}

/** Un hasard qui redonne toujours les mêmes gravats au même mur. */
function hasard(graine: string): () => number {
  let h = 2166136261
  for (let i = 0; i < graine.length; i++) h = Math.imul(h ^ graine.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Une pierre : un polygone irrégulier autour de (x, y), de rayon r. */
function caillou(x: number, y: number, r: number, alea: () => number): [number, number][] {
  const n = 5 + Math.floor(alea() * 3)
  const a0 = alea() * Math.PI * 2
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2
    const k = r * (0.6 + alea() * 0.4)
    pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k * (0.7 + alea() * 0.3)])
  }
  return pts
}

function polygone(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.closePath()
}

/**
 * Un mur abattu : ses bords cassés, et ses gravats semés de part et d'autre
 * de la brèche, dans la matière du mur. Dessiné dans le repère du mur —
 * x le long de lui, y en travers.
 */
function dessinerGravats(
  ctx: CanvasRenderingContext2D,
  m: MurBati,
  o: OuvertureBatie,
  images: ImagesConstruction,
  px: number
): void {
  const { centre, angle, largeur } = placeOuverture(m, o)
  const l = largeur * px
  const ep = m.epaisseur * px
  const alea = hasard(o.id)
  const img = image(images, m.assetId)
  const matiere = (): string | CanvasPattern => {
    /* La matière du mur, à la taille de son épaisseur, comme le mur debout. */
    if (!img) return '#5a5650'
    const motif = ctx.createPattern(img, 'repeat')!
    motif.setTransform(new DOMMatrix().scaleSelf(ep / img.height))
    return motif
  }
  ctx.save()
  ctx.translate(centre[0] * px, centre[1] * px)
  ctx.rotate(angle)

  /* La poussière : un voile clair, sous tout le reste. */
  const poussiere = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(l, ep) * 0.75)
  poussiere.addColorStop(0, 'rgba(150, 140, 125, 0.35)')
  poussiere.addColorStop(1, 'rgba(150, 140, 125, 0)')
  ctx.fillStyle = poussiere
  ctx.save()
  ctx.scale(1, Math.min(1, (ep * 3) / Math.max(l, 1)))
  ctx.fillRect(-l, -l, 2 * l, 2 * l)
  ctx.restore()

  const pierres: { x: number; y: number; r: number }[] = []
  /* Les bords de la brèche : quelques blocs encore accrochés à chaque bout. */
  for (const bout of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const r = ep * (0.22 + alea() * 0.2)
      pierres.push({
        x: bout * (l / 2 - alea() * ep * 0.35),
        y: (alea() - 0.5) * ep * 0.8,
        r
      })
    }
  /* Les gravats : plus serrés sur la ligne du mur, éparpillés en s'en éloignant. */
  const n = Math.max(8, Math.round((l / Math.max(ep, 1)) * 7))
  for (let i = 0; i < n; i++) {
    const loin = alea() * alea()
    pierres.push({
      x: (alea() - 0.5) * l * 0.95,
      y: (alea() < 0.5 ? -1 : 1) * loin * ep * 2.2,
      r: ep * (0.08 + alea() * 0.22) * (1 - loin * 0.4)
    })
  }

  const formes = pierres.map((p) => ({ pts: caillou(p.x, p.y, p.r, alea), clair: alea() }))
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)'
  ctx.shadowBlur = ep * 0.25
  ctx.shadowOffsetY = ep * 0.06
  const remplissage = matiere()
  for (const f of formes) {
    polygone(ctx, f.pts)
    ctx.fillStyle = remplissage
    ctx.fill()
  }
  ctx.shadowColor = 'transparent'
  /* Le volume et la teinte, pierre par pierre. */
  for (const { pts, clair } of formes) {
    polygone(ctx, pts)
    if (m.teinte) {
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = m.teinte
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.fillStyle = clair > 0.5 ? `rgba(255, 245, 225, ${(clair - 0.5) * 0.25})` : `rgba(0, 0, 0, ${(0.5 - clair) * 0.5})`
    ctx.fill()
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)'
    ctx.lineWidth = Math.max(1, ep * 0.03)
    ctx.stroke()
  }
  ctx.restore()
}

function dessinerObjets(
  ctx: CanvasRenderingContext2D,
  c: Construction,
  images: ImagesConstruction,
  px: number
): void {
  for (const o of c.objets) {
    const img = image(images, o.assetId)
    ctx.save()
    if (!img) {
      chemin(ctx, contourDeLObjet(o), px)
      ctx.fillStyle = ABSENT
      ctx.fill()
      ctx.restore()
      continue
    }
    ctx.translate(o.x * px, o.y * px)
    ctx.rotate((o.angle * Math.PI) / 180)
    if (o.miroirX || o.miroirY) ctx.scale(o.miroirX ? -1 : 1, o.miroirY ? -1 : 1)
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)'
    ctx.shadowBlur = 0.15 * px
    ctx.shadowOffsetY = 0.05 * px
    ctx.drawImage(img, (-o.l / 2) * px, (-o.h / 2) * px, o.l * px, o.h * px)
    ctx.restore()
  }
}

/**
 * Dessine la construction entière, à `pxParCase` pixels par case, depuis
 * l'origine du contexte. `abattus` : les murs à abattre qu'on dessine à terre
 * (les autres restent debout, comme un mur).
 */
export function dessinerConstruction(
  ctx: CanvasRenderingContext2D,
  c: Construction,
  assets: Map<string, AssetConstruction>,
  images: ImagesConstruction,
  pxParCase: number,
  abattus: ReadonlySet<string> = new Set()
): void {
  ctx.save()
  ctx.fillStyle = FOND
  ctx.fillRect(0, 0, c.largeur * pxParCase, c.hauteur * pxParCase)
  dessinerSols(ctx, c, assets, images, pxParCase)
  /* Un mur invisible découpe les pièces, il ne se peint pas — ni lui, ni ce qu'on y aurait percé. */
  const peints = c.murs.some((m) => m.invisible)
    ? { ...c, murs: c.murs.filter((m) => !m.invisible) }
    : c
  dessinerMurs(ctx, peints, images, pxParCase, abattus)
  for (const o of peints.ouvertures) {
    const m = abattus.has(o.id) ? peints.murs.find((x) => x.id === o.murId) : undefined
    if (m) dessinerGravats(ctx, m, o, images, pxParCase)
  }
  dessinerOuvertures(ctx, peints, images, pxParCase)
  dessinerObjets(ctx, c, images, pxParCase)
  ctx.restore()
}

/** La résolution du plan enregistré : fine, sans dépasser 8192 px de côté. */
export const pxExport = (c: Construction): number =>
  Math.min(128, Math.floor(8192 / Math.max(c.largeur, c.hauteur)))

/** Le plan tel qu'il partira : un PNG, sans aucune aide de la construction. */
export async function exporterPng(
  c: Construction,
  assets: Map<string, AssetConstruction>,
  images: ImagesConstruction
): Promise<Uint8Array> {
  const px = pxExport(c)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(c.largeur * px)
  canvas.height = Math.round(c.hauteur * px)
  dessinerConstruction(canvas.getContext('2d')!, c, assets, images, px)
  return enPng(canvas)
}

async function enPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('Le plan n’a pas pu être dessiné')
  return new Uint8Array(await blob.arrayBuffer())
}

/**
 * Les murs à abattre, à terre : pour chacun, le morceau de la carte où il se
 * trouve, redessiné avec lui seul abattu — à la même résolution que le plan,
 * au pixel près, pour que la pièce se pose sur la carte sans couture.
 */
export async function exporterBreches(
  c: Construction,
  assets: Map<string, AssetConstruction>,
  images: ImagesConstruction
): Promise<BrecheExportee[]> {
  const px = pxExport(c)
  const W = Math.round(c.largeur * px)
  const H = Math.round(c.hauteur * px)
  const out: BrecheExportee[] = []
  for (const o of c.ouvertures) {
    if (!o.murPorte) continue
    const m = c.murs.find((x) => x.id === o.murId)
    /* Sur un mur qu'on ne peint pas, il n'y a rien à montrer à terre. */
    if (!m || m.invisible || m.pts.length < 2) continue
    const b = cadreDeLaBreche(m, o)
    const x0 = Math.max(0, Math.floor(b.x0 * px))
    const y0 = Math.max(0, Math.floor(b.y0 * px))
    const x1 = Math.min(W, Math.ceil(b.x1 * px))
    const y1 = Math.min(H, Math.ceil(b.y1 * px))
    if (x1 - x0 < 2 || y1 - y0 < 2) continue
    const canvas = document.createElement('canvas')
    canvas.width = x1 - x0
    canvas.height = y1 - y0
    const ctx = canvas.getContext('2d')!
    ctx.translate(-x0, -y0)
    dessinerConstruction(ctx, c, assets, images, px, new Set([o.id]))
    out.push({ constructionId: o.id, png: await enPng(canvas), x: x0 / W, y: y0 / H, w: (x1 - x0) / W, h: (y1 - y0) / H })
  }
  return out
}
