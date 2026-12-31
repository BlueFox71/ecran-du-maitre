/**
 * L'ombre peinte dans un canvas plutôt qu'en masques SVG.
 *
 * Même calcul que `Brouillard` (`useOmbre`), même règles — la lumière
 * commande, la mémoire dépend du lieu —, autre pinceau. Safari (et tout
 * navigateur d'iPad ou d'iPhone, qui en est un) repeint les masques SVG
 * imbriqués sur le processeur, toute la carte à chaque mise à jour : le pion
 * tombait à une dizaine d'images par seconde. Ici, chaque mise à jour est une
 * poignée de polygones peints dans une image de quelques centaines de pixels,
 * puis une passe qui la change en ombre ; le navigateur n'a plus qu'à poser
 * cette image, agrandie, sur la carte.
 *
 * Comment se lisent les masques du SVG, ici :
 * - « ce qu'on voit » est une image en gris, noire au départ, où chaque
 *   couche de regard se peint en `lighten` (la plus claire l'emporte), comme
 *   `MELANGE_LUMIERE` ;
 * - le masque des lampes (`-lum`) est une seconde image en gris, qu'on
 *   multiplie par la première ;
 * - l'ombre est le noir, opaque à 82 % sur ce qu'on a déjà vu (`.br-vu`),
 *   plein ailleurs (`.br-noir`), là où l'on ne voit pas.
 *
 * Sur le téléphone, le flou des bords n'y est pas : la définition réduite,
 * agrandie en douceur par le navigateur, suffit à les adoucir. La teinte des
 * lampes non plus — une nuance que Safari ne mélange pas comme Chrome ; les
 * portes, elles, sont déjà dessinées sous l'ombre par la page du portable.
 *
 * Sur l'écran des joueurs et le moniteur (`OmbreEcran`), tout y est : le même
 * dessin que le SVG, trois à quatre fois plus d'images par seconde quand un
 * pion marche.
 */
import { useEffect, useRef, useState } from 'react'
import type { CalqueBrouillard } from '@shared/types'
import type { Pt } from '@shared/murs'
import { Brouillard, TEINTE_LUEUR, aUneTeinte, portesADessiner, useOmbre, type Oeil } from './Brouillard'
import { FLOU_REGARD, PENOMBRE_BORD, REGARD_NET, gris, type Couche, type Dehors, type Lueur } from './Lueur'
import { passeOmbre, type Decor, type PasseOmbre } from './ombreGl'

/** La largeur de l'image de l'ombre, au plus, en pixels. */
const LARGEUR_MAX = 900
/** Et sur un grand écran, où les portes et les coins doivent rester nets. */
const LARGEUR_ECRAN = 1400
/** Ce qu'on a au bout des bras, même dans le noir (comme dans `Brouillard`). */
const A_PORTEE = 0.018
/** Le noir de ce qu'on a déjà vu (`.br-vu`), et de ce qu'on n'a jamais vu. */
const ALPHA_VU = 0.82

/** Le trait des portes (`.br-porte`). */
const COULEUR_PORTE = '#d9b878'

/** Les toiles de travail, gardées d'un pas à l'autre plutôt que refaites. */
const NOMS = ['vue', 'nette', 'loin', 'lum', 'dehors', 'jamais', 'teinte', 'portes'] as const
type NomToile = (typeof NOMS)[number]
/** Celles qui finissent floues : la moitié de la définition leur suffit, au quart du prix. */
const FLOUES: readonly NomToile[] = ['nette', 'loin', 'lum', 'dehors', 'teinte']

function toile(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function trace(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
}

/** Pixels de toile par pixel d'image, et le débord de l'ombre autour d'elle, en pixels de toile. */
interface Echelle {
  k: number
  mx: number
  my: number
}

const surLImage = (ctx: CanvasRenderingContext2D, e: Echelle): void => ctx.setTransform(e.k, 0, 0, e.k, e.mx, e.my)

/** Une toile gardée d'un pas à l'autre, rendue vide et transparente. */
function vide(ctx: CanvasRenderingContext2D, e: Echelle): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  surLImage(ctx, e)
}

/** Un fond noir, opaque, puis le repère de l'image. */
function noir(ctx: CanvasRenderingContext2D, e: Echelle): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  /* La toile a pu servir à la teinte, presque transparente : on repart plein. */
  ctx.globalAlpha = 1
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  surLImage(ctx, e)
}

/**
 * Les couches d'un regard, en gris : leur force, ou — avec `fondu` — leur
 * force jusqu'à `REGARD_NET` de la portée puis le noir au bout.
 */
function couches(ctx: CanvasRenderingContext2D, liste: Couche[], fondu: { c: Pt; r: number } | null): void {
  ctx.globalCompositeOperation = 'lighten'
  for (const k of liste) {
    if (fondu) {
      const g = ctx.createRadialGradient(fondu.c.x, fondu.c.y, 0, fondu.c.x, fondu.c.y, Math.max(1, fondu.r))
      g.addColorStop(0, gris(k.force))
      g.addColorStop(REGARD_NET, gris(k.force))
      g.addColorStop(1, '#000')
      ctx.fillStyle = g
    } else ctx.fillStyle = gris(k.force)
    trace(ctx, k.pts)
    ctx.fill()
  }
}

/** Le masque des lampes, en gris : chaque lueur et la lumière du dehors, la plus claire l'emportant. */
function lumiere(ctx: CanvasRenderingContext2D, d: HTMLCanvasElement, e: Echelle, lueurs: Lueur[], dehors: Dehors | null, w: number, h: number): void {
  noir(ctx, e)
  ctx.globalCompositeOperation = 'lighten'
  for (const l of lueurs) {
    if (l.pts.length < 3) continue
    const g = ctx.createRadialGradient(l.c.x, l.c.y, 0, l.c.x, l.c.y, Math.max(1, l.r))
    g.addColorStop(0, gris(1))
    g.addColorStop(Math.min(1, Math.max(0, l.f)), gris(1))
    g.addColorStop(1, gris(PENOMBRE_BORD))
    ctx.fillStyle = g
    trace(ctx, l.pts)
    ctx.fill()
  }
  if (dehors) {
    /* Le dehors d'abord à part, comme son groupe SVG : tout éclairé, les
       pièces au noir, ce que l'astre y fait entrer rallumé — puis mêlé. */
    const dc = d.getContext('2d')!
    noir(dc, e)
    dc.fillStyle = gris(dehors.force)
    dc.fillRect(0, 0, w, h)
    dc.fillStyle = '#000'
    for (const p of dehors.pieces) {
      if (p.length < 3) continue
      trace(dc, p)
      dc.fill()
    }
    if (dehors.dedans.length > 2) {
      dc.fillStyle = gris(dehors.force)
      trace(dc, dehors.dedans)
      dc.fill()
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'lighten'
    ctx.drawImage(d, 0, 0)
    surLImage(ctx, e)
  }
}

export function BrouillardToile({
  calque,
  yeux,
  w,
  h,
  complet = false,
  onPerdu
}: {
  calque: CalqueBrouillard
  yeux: Oeil[]
  /** La taille naturelle de l'image : le repère de tout ce qu'on dessine. */
  w: number
  h: number
  /** Tout le dessin du SVG : flou des bords, teinte des lampes, portes, débord. */
  complet?: boolean
  /** La carte graphique ne peint pas, ou plus : à l'appelant de changer de pinceau. */
  onPerdu?: () => void
}): JSX.Element | null {
  const { murs, ouvertures, lumGarde, regardsY, couchesY, lueurs, dehors, sousLaLampe, connu, inconnu } = useOmbre(calque, yeux, w, h)
  const ref = useRef<HTMLCanvasElement>(null)
  /* La passe sur la carte graphique, prise au premier dessin ; `null` : pas
     de WebGL ici, on garde le calcul en JavaScript. */
  const passe = useRef<PasseOmbre | null | undefined>(undefined)
  const toiles = useRef<Record<NomToile, HTMLCanvasElement> | null>(null)
  const portesPeintes = useRef<{ toile: HTMLCanvasElement; murs: unknown; ouvertures: unknown } | null>(null)
  const perdu = useRef(onPerdu)
  perdu.current = onPerdu
  /* L'ombre déborde un peu de l'image, comme en SVG : arrêtée pile à son bord,
     elle laissait un liseré clair sur le côté. */
  const deb = complet ? Math.max(w, h) * 0.004 : 0

  /* Contexte perdu (pilote relancé, bureau à distance) : le canvas devient
     transparent et montrerait tout le plan aux joueurs. On le dit aussitôt. */
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const dire = (): void => perdu.current?.()
    c.addEventListener('webglcontextlost', dire)
    return () => {
      c.removeEventListener('webglcontextlost', dire)
      /* Après coup, et seulement si le canvas est bien parti de la page. */
      setTimeout(() => {
        if (!c.isConnected) passe.current?.rendre()
      }, 0)
    }
  }, [])

  useEffect(() => {
    const sortie = ref.current
    if (!sortie || w <= 0 || h <= 0) return
    const k = Math.min(1, (complet ? LARGEUR_ECRAN : LARGEUR_MAX) / w)
    const cw = Math.max(1, Math.round((w + 2 * deb) * k))
    const ch = Math.max(1, Math.round((h + 2 * deb) * k))
    const e: Echelle = { k, mx: deb * k, my: deb * k }
    /* Le repère des toiles floues : la moitié de l'autre, sauf au téléphone. */
    const q = complet ? 0.5 : 1
    const b: Echelle = { k: e.k * q, mx: e.mx * q, my: e.my * q }
    const flou = complet ? `blur(${Math.max(0.5, w * FLOU_REGARD) * b.k}px)` : 'none'
    if (sortie.width !== cw || sortie.height !== ch) {
      sortie.width = cw
      sortie.height = ch
    }

    if (passe.current === undefined) passe.current = passeOmbre(sortie)
    if (!passe.current && perdu.current) return perdu.current()
    if (!toiles.current || toiles.current.vue.width !== cw || toiles.current.vue.height !== ch)
      toiles.current = Object.fromEntries(NOMS.map((n) => [n, FLOUES.includes(n) ? toile(Math.ceil(cw * q), Math.ceil(ch * q)) : toile(cw, ch)])) as Record<NomToile, HTMLCanvasElement>
    const T = toiles.current
    /** Poser une toile entière sur une autre de même définition. */
    const poser = (sur: CanvasRenderingContext2D, quoi: HTMLCanvasElement, op: GlobalCompositeOperation, filtre = 'none'): void => {
      sur.setTransform(1, 0, 0, 1, 0, 0)
      sur.globalCompositeOperation = op
      sur.filter = filtre
      sur.drawImage(quoi, 0, 0)
      sur.filter = 'none'
    }

    /* 1. Ce qu'on voit, en gris. */
    const vue = T.vue
    /* Avec le flou, le regard se peint à part, puis se pose adouci. */
    const v = (complet ? T.nette : vue).getContext('2d')!
    const ev = complet ? b : e
    noir(v, ev)
    if (sousLaLampe) {
      /* Au loin, seulement ce que les lampes éclairent : les couches, puis
         multipliées par le masque des lampes. */
      const lc = T.loin.getContext('2d')!
      noir(lc, b)
      for (const c of couchesY) couches(lc, c.loin, null)
      lumiere(T.lum.getContext('2d')!, T.dehors, b, lueurs, dehors, w, h)
      poser(lc, T.lum, 'multiply', flou)
      poser(v, T.loin, 'lighten')
      surLImage(v, ev)
    } else {
      couchesY.forEach((c, i) => {
        if (!regardsY[i]?.portee) couches(v, c.loin, null)
      })
    }
    /* Jusqu'à la portée, on distingue sans lumière — de moins en moins. */
    couchesY.forEach((c, i) => {
      const r = regardsY[i]
      if (r?.portee) couches(v, c.proche, { c: r.c, r: r.portee * w })
    })
    const f = vue.getContext('2d')!
    if (complet) {
      /* Le flou se fait en petit ; l'agrandir ensuite ne se voit pas. */
      const lc = T.loin.getContext('2d')!
      noir(lc, b)
      poser(lc, T.nette, 'source-over', flou)
      noir(f, e)
      f.setTransform(1 / q, 0, 0, 1 / q, 0, 0)
      f.drawImage(T.loin, 0, 0)
      surLImage(f, e)
    }
    /* Ce qu'on a au bout des bras, lampe ou pas. */
    f.globalCompositeOperation = 'lighten'
    f.fillStyle = '#fff'
    for (const o of yeux) {
      f.beginPath()
      f.arc(o.x * w, o.y * h, w * A_PORTEE, 0, Math.PI * 2)
      f.fill()
    }

    /* 2. Ce qu'on n'a jamais vu, en blanc — si le lieu garde la mémoire. */
    let t: HTMLCanvasElement | null = null
    if (inconnu) {
      t = T.jamais
      const tc = t.getContext('2d')!
      noir(tc, e)
      tc.fillStyle = '#fff'
      tc.fill(new Path2D(inconnu))
    }

    /* 3. L'ombre : du noir là où l'on ne voit pas, plus ou moins opaque. */
    /* Sans mémoire, un seul noir ; avec, le sombre du déjà-vu et le noir plein de l'inconnu. */
    const fond = lumGarde && connu.size ? ALPHA_VU : 1
    if (passe.current) {
      /* Sur la carte graphique : rien ne revient au processeur. */
      let decor: Decor | null = null
      if (complet) {
        /* La couleur des lampes, et les portes : le shader ne les montre que
           là où l'on voit. */
        const tc = T.nette.getContext('2d')!
        vide(tc, b)
        if (sousLaLampe) {
          tc.globalCompositeOperation = TEINTE_LUEUR.mixBlendMode
          tc.globalAlpha = TEINTE_LUEUR.opacity
          for (const l of lueurs.filter(aUneTeinte)) {
            tc.fillStyle = l.teinte!
            trace(tc, l.pts)
            tc.fill()
          }
        }
        const te = T.teinte.getContext('2d')!
        vide(te, b)
        poser(te, T.nette, 'source-over', flou)
        /* Les portes ne bougent pas quand un pion marche : on ne les
           redessine que si elles changent. */
        const d = portesPeintes.current
        const portesNeuves = !d || d.toile !== T.portes || d.murs !== murs || d.ouvertures !== ouvertures
        if (portesNeuves) {
          portesPeintes.current = { toile: T.portes, murs, ouvertures }
          const pc = T.portes.getContext('2d')!
          vide(pc, e)
          pc.strokeStyle = COULEUR_PORTE
          pc.lineCap = 'round'
          pc.lineWidth = Math.max(2, w * 0.004)
          for (const p of portesADessiner(murs, ouvertures, w, h)) {
            /* Les mêmes traits que `.br-porte` et `.br-porte.ouverte`. */
            pc.globalAlpha = p.ouverte ? 0.4 : 0.9
            pc.setLineDash(p.ouverte ? [3, 7] : [])
            pc.beginPath()
            pc.moveTo(p.a.x, p.a.y)
            pc.lineTo(p.z.x, p.z.y)
            pc.stroke()
          }
        }
        decor = { teinte: T.teinte, portes: T.portes, portesNeuves }
      }
      if (!passe.current.dessiner(vue, t, fond, decor)) perdu.current?.()
      return
    }
    /* Sans WebGL : la même formule, pixel par pixel. */
    const jamais = t ? t.getContext('2d')!.getImageData(0, 0, cw, ch).data : null
    const vu = f.getImageData(0, 0, cw, ch).data
    const out = sortie.getContext('2d')!
    const img = out.createImageData(cw, ch)
    const px = img.data
    for (let p = 0; p < px.length; p += 4) {
      const cache = 1 - vu[p] / 255
      let a = fond * cache
      if (jamais) {
        const n = (jamais[p] / 255) * cache
        a = n + a * (1 - n)
      }
      px[p + 3] = Math.round(a * 255)
    }
    out.putImageData(img, 0, 0)
  }, [lumGarde, regardsY, couchesY, lueurs, dehors, sousLaLampe, connu, inconnu, yeux, w, h, complet, deb, murs, ouvertures])

  if (w <= 0 || h <= 0) return null
  return (
    <canvas
      ref={ref}
      className="brouillard brouillard-toile"
      style={
        deb
          ? {
              position: 'absolute',
              left: `${(-deb / w) * 100}%`,
              top: `${(-deb / h) * 100}%`,
              width: `${(1 + (2 * deb) / w) * 100}%`,
              height: `${(1 + (2 * deb) / h) * 100}%`
            }
          : undefined
      }
      aria-hidden="true"
    />
  )
}

/**
 * L'ombre de l'écran des joueurs et du moniteur : en canvas, et en SVG si la
 * carte graphique lâche — plus lente, mais jamais une carte à découvert.
 */
export function OmbreEcran(p: { calque: CalqueBrouillard; yeux: Oeil[]; w: number; h: number }): JSX.Element | null {
  const [enSvg, setEnSvg] = useState(false)
  if (enSvg) return <Brouillard {...p} />
  return <BrouillardToile {...p} complet onPerdu={() => setEnSvg(true)} />
}
