/**
 * Le dé qu'on lance au doigt, ou à la souris chez le MJ : on l'attrape sur son
 * tapis, il roule sous la main, et un geste franc le jette. Reposé sans élan, il revient à sa place
 * et rien n'est tiré — un jet part au journal du MJ, il ne doit pas partir
 * d'un doigt qui voulait faire défiler la page.
 *
 * Du doigt au résultat, c'est un seul mouvement (`DeJete`) : le dé garde sa
 * place, son élan et ses tours. Le geste fait le chemin, pas le chiffre — le
 * poste du MJ le tire, comme au bouton.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  avancer,
  composer,
  DROIT,
  enCss,
  lancerDuGeste,
  passage,
  rouler,
  tracer,
  type Bords,
  type Point,
  type Quat,
  type Roulant
} from '@shared/lancer'
import { facesDuDe } from '@shared/polyedres'
import { CHUTE_MS, D20 } from './D20'
import './deAuDoigt.css'

const RETOUR_MS = 280
/** Un élan trop mou s'arrêterait en route, un trop vif ne se suivrait plus des yeux (px/ms). */
const ELAN = [0.6, 3.2]

/** Où le centre du dé peut aller : dans son cadre, ou tout l'écran à défaut. */
const bordsDe = (cadre: HTMLElement | null | undefined, taille: number): Bords => {
  const r = cadre?.getBoundingClientRect()
  /* Un cadre coupe ce qui dépasse ; le bord d'un téléphone, on veut bien l'effleurer. */
  const m = taille * (r ? 0.5 : 0.42)
  return {
    gauche: (r?.left ?? 0) + m,
    haut: (r?.top ?? 0) + m,
    droite: (r?.right ?? innerWidth) - m,
    bas: (r?.bottom ?? innerHeight) - m
  }
}
const borner = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))

/**
 * Au plus tant de temps par image. Si le téléphone cale un instant — le dé se
 * dessine en entier à la première —, le dé prend ce retard au lieu de sauter
 * d'un coup là où il aurait dû être.
 */
const PAS_MAX_MS = 24

const solideDe = (e: HTMLElement | null): HTMLElement | null => e?.querySelector('.d20-solide') ?? null

export function DeAuDoigt({
  faces,
  decor,
  couleur,
  inactif,
  dit,
  parti = false,
  tire,
  cadre,
  className = '',
  seul,
  onLancer
}: {
  faces: number
  decor?: string | null
  /** La couleur du joueur, en style (`teinte`). */
  couleur?: React.CSSProperties
  inactif: boolean
  /** Ce qu'on lit sous le dé. */
  dit?: string
  /** Il a quitté la main : il roule ailleurs, sa place est vide. */
  parti?: boolean
  /** Le chiffre sur lequel il vient de se poser : il brille encore, prêt à repartir. */
  tire?: number | null
  /** Ce dont il ne sort pas ; à défaut, tout l'écran. */
  cadre?: React.RefObject<HTMLElement>
  className?: string
  /** De quoi le faire partir sans le doigt : le bouton « Lancer » s'en sert. */
  seul: React.MutableRefObject<(() => void) | null>
  onLancer: (jet: Roulant) => void
}): JSX.Element {
  const boite = useRef<HTMLDivElement>(null)
  /* En main, le dé montre toutes ses faces ; posé, celles de devant suffisent. */
  const [enMain, setEnMain] = useState(false)
  const geste = useRef<{ id: number; traces: Point[]; depart: Point; de: Point; libre: Bords | null } | null>(null)
  const revient = useRef<ReturnType<typeof setTimeout> | null>(null)
  const q = useRef<Quat>(DROIT)
  useEffect(() => () => void (revient.current && clearTimeout(revient.current)), [])

  const remettre = (): void => {
    for (const e of [boite.current, solideDe(boite.current)])
      if (e) e.style.transition = e.style.transform = ''
    q.current = DROIT
    revient.current = null
    setEnMain(false)
  }

  /** Il quitte le tapis d'où il est, avec cet élan. */
  const partir = (vx: number, vy: number): void => {
    const r = boite.current?.getBoundingClientRect()
    if (!r) return
    geste.current = null
    if (revient.current) clearTimeout(revient.current)
    /* Dans un petit cadre, le même élan ferait dix rebonds : on le mesure à la place. */
    const c = cadre?.current?.getBoundingClientRect()
    const v = Math.hypot(vx, vy)
    const k = borner(v, ELAN[0], c ? Math.min(ELAN[1], (c.width + c.height) / 350) : ELAN[1]) / v
    onLancer({ x: r.x + r.width / 2, y: r.y + r.height / 2, vx: vx * k, vy: vy * k, taille: r.width, haut: 0, q: q.current })
    remettre()
  }

  /* Au bouton, il se jette tout seul : vers le haut, jamais deux fois pareil. */
  seul.current = () => {
    const angle = (Math.random() - 0.5) * 2
    const v = 1.5 + Math.random()
    partir(Math.sin(angle) * v, -Math.cos(angle) * v)
  }

  const lacher = (e: React.PointerEvent, annule: boolean): void => {
    const g = geste.current
    const b = boite.current
    if (!g || !b || g.id !== e.pointerId) return
    geste.current = null
    const jet = annule ? null : lancerDuGeste([...g.traces, { x: e.clientX, y: e.clientY, t: e.timeStamp }])
    if (jet) return partir(jet.dx * jet.vitesse, jet.dy * jet.vitesse)
    const s = solideDe(b)
    b.style.transition = `transform ${RETOUR_MS}ms cubic-bezier(0.2, 1.3, 0.4, 1)`
    b.style.transform = 'translate(0px, 0px)'
    if (s) {
      s.style.transition = `transform ${RETOUR_MS}ms ease-out`
      s.style.transform = enCss(DROIT)
    }
    revient.current = setTimeout(remettre, RETOUR_MS)
  }

  return (
    <div
      className={`de-main ${className}${enMain ? ' en-main' : ''}${inactif ? ' inactif' : ''}${parti ? ' parti' : ''}`}
      aria-hidden="true"
    >
      <div
        ref={boite}
        className="de-main-de"
        style={couleur}
        onPointerDown={(e) => {
          if (inactif || parti || revient.current || geste.current || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const p = { x: e.clientX, y: e.clientY, t: e.timeStamp }
          /* Jusqu'où il peut suivre la main, compté depuis sa place. */
          const r = e.currentTarget.getBoundingClientRect()
          const b = cadre?.current ? bordsDe(cadre.current, r.width) : null
          const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
          geste.current = {
            id: e.pointerId,
            traces: [p],
            depart: p,
            de: { x: 0, y: 0, t: 0 },
            libre: b && { gauche: b.gauche - x, haut: b.haut - y, droite: b.droite - x, bas: b.bas - y }
          }
          setEnMain(true)
        }}
        onPointerMove={(e) => {
          const g = geste.current
          if (!g || g.id !== e.pointerId) return
          const avant = g.de
          const p = { x: e.clientX, y: e.clientY, t: e.timeStamp }
          g.traces = [...g.traces.slice(-20), p]
          const [dx, dy, l] = [p.x - g.depart.x, p.y - g.depart.y, g.libre]
          g.de = l ? { x: borner(dx, l.gauche, l.droite), y: borner(dy, l.haut, l.bas), t: p.t } : { x: dx, y: dy, t: p.t }
          e.currentTarget.style.transform = `translate(${g.de.x}px, ${g.de.y}px) scale(1.12)`
          q.current = rouler(q.current, g.de.x - avant.x, g.de.y - avant.y, e.currentTarget.offsetWidth / 2)
          const s = solideDe(e.currentTarget)
          if (s) s.style.transform = enCss(q.current)
        }}
        onPointerUp={(e) => lacher(e, false)}
        onPointerCancel={(e) => lacher(e, true)}
      >
        {tire == null ? (
          <D20 key={faces} faces={faces} valeur={faces} decor={decor} vitrine entier={enMain} />
        ) : (
          <D20 faces={faces} valeur={tire} decor={decor} mene={enMain ? 'roule' : 'pose'} />
        )}
      </div>
      {dit ? <span className="de-main-dit">{dit}</span> : null}
    </div>
  )
}

/**
 * Le dé lancé, repris là où le doigt l'a lâché. Tant que le poste n'a pas
 * répondu, il file à son élan et rebondit sur les bords de l'écran ; dès que
 * le chiffre est connu, il ralentit et vient se poser dessus.
 */
export function DeJete({
  jet,
  faces,
  valeur,
  depuis: montrait = faces,
  decor,
  cadre,
  onPose
}: {
  jet: Roulant
  faces: number
  /** Le chiffre tiré par le poste ; `null` tant qu'il n'est pas là. */
  valeur: number | null
  /** Le chiffre qu'il montrait au repos, avant qu'on le prenne. */
  depuis?: number
  cadre?: React.RefObject<HTMLElement>
  decor?: string | null
  onPose: () => void
}): JSX.Element {
  const boite = useRef<HTMLDivElement>(null)
  const etat = useRef<Roulant>(jet)
  const [pose, setPose] = useState(false)
  const rappel = useRef(onPose)
  rappel.current = onPose
  const place = useRef<{ x: number; y: number; taille: number } | null>(null)

  const montrer = (d: Roulant): void => {
    const b = boite.current
    const p = place.current
    if (!b || !p) return
    etat.current = d
    b.style.transform = `translate(${d.x - p.x}px, ${d.y - p.y}px) scale(${d.taille / p.taille})`
    const saut = b.querySelector<HTMLElement>('.d20-saut')
    const ombre = b.querySelector<HTMLElement>('.d20-ombre')
    const s = solideDe(b)
    /* En l'air, il monte et grossit un peu ; son ombre reste au sol et pâlit. */
    if (saut) saut.style.transform = `translateY(${-45 * d.haut}%) scale(${1 + 0.12 * d.haut})`
    if (ombre) ombre.style.opacity = String(0.9 - 0.6 * d.haut)
    if (s) s.style.transform = enCss(d.q)
  }

  /** Sa place d'arrivée, celle que la page lui donne quand rien ne le déplace. */
  const mesurer = (): { x: number; y: number; taille: number } => {
    const b = boite.current!
    b.style.transform = ''
    const r = b.getBoundingClientRect()
    return (place.current = { x: r.x + r.width / 2, y: r.y + r.height / 2, taille: r.width })
  }

  const depuis = useMemo(() => facesDuDe(faces, montrait)[0], [faces, montrait])
  useLayoutEffect(() => {
    /* À chaque fois : le calcul qui s'écrit dessous peut avoir décalé la page. */
    const p = mesurer()
    montrer(etat.current)
    const bords = bordsDe(cadre?.current, p.taille)
    let image = 0
    if (valeur === null) {
      let avant = performance.now()
      const filer = (t: number): void => {
        montrer(avancer(etat.current, bords, Math.max(0, Math.min(PAS_MAX_MS, t - avant))))
        avant = t
        image = requestAnimationFrame(filer)
      }
      image = requestAnimationFrame(filer)
      return () => cancelAnimationFrame(image)
    }
    const finir = (): void => {
      montrer({ ...etat.current, x: p.x, y: p.y, taille: p.taille, haut: 0, q: DROIT })
      setPose(true)
      rappel.current()
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finir()
    /* Le même solide, désormais numéroté pour finir sur ce chiffre : on le
       tourne d'autant, dans la même image, et rien ne bouge à l'écran. */
    const d = { ...etat.current, q: composer(etat.current.q, passage(depuis, facesDuDe(faces, valeur)[0])) }
    montrer(d)
    const trajet = tracer(d, bords, p, CHUTE_MS)
    let ecoule = 0
    let avant = performance.now()
    const suivre = (t: number): void => {
      ecoule += Math.max(0, Math.min(PAS_MAX_MS, t - avant))
      avant = t
      if (ecoule >= CHUTE_MS) return finir()
      montrer(trajet(ecoule))
      image = requestAnimationFrame(suivre)
    }
    image = requestAnimationFrame(suivre)
    return () => cancelAnimationFrame(image)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valeur])

  return (
    <div ref={boite} className="de-jete">
      <D20 faces={faces} valeur={valeur ?? montrait} decor={decor} mene={pose ? 'pose' : 'roule'} />
    </div>
  )
}
