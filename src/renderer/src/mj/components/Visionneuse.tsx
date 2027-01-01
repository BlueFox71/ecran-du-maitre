/**
 * Regarder un document en grand, sur le poste du MJ seulement : une image
 * tenue entière dans la fenêtre, une vidéo avec ses commandes, un PDF dans le
 * lecteur de Chromium. Rien ne part vers l'écran des joueurs ni vers les
 * téléphones.
 *
 * Échap, la croix ou un clic à côté referment. Une image se lit comme une
 * page : la molette défile, Ctrl + molette agrandit. Avec `zoom`, elle se
 * scrute comme un plan : la molette agrandit sous le curseur, le glisser
 * déplace, un double-clic remet l'image entière.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useEchap } from '../echap'
import { IconClose, kindIcon } from './Icons'
import type { ItemKind } from '@shared/types'

export function Visionneuse({
  titre,
  kind,
  url,
  zoom = false,
  onClose
}: {
  titre: string
  kind: ItemKind
  url: string | null
  /** Un plan : la molette agrandit au lieu de faire défiler. */
  zoom?: boolean
  onClose: () => void
}): JSX.Element {
  useEchap(onClose)
  return (
    <div className="scrim visionneuse" onClick={onClose}>
      <div className="vis-cadre" onClick={(e) => e.stopPropagation()}>
        <header className="vis-tete">
          {kindIcon(kind, 'ico')}
          <span className="vis-titre" title={titre}>
            {titre}
          </span>
          {/* Un vrai bouton, avec son mot : la petite croix pâle d'avant ne se
              voyait pas, et on cherchait comment sortir de l'aperçu. */}
          <button className="btn btn-sm vis-fermer" onClick={onClose} title="Fermer — Échap">
            <IconClose />
            Fermer
          </button>
        </header>
        <div className="vis-corps">
          {!url ? (
            <p className="vis-rien">Ce fichier est introuvable sur le disque.</p>
          ) : kind === 'image' && zoom ? (
            <ImageZoom url={url} titre={titre} />
          ) : kind === 'image' ? (
            <ImagePage url={url} titre={titre} />
          ) : kind === 'video' ? (
            <video src={url} controls autoPlay />
          ) : kind === 'pdf' ? (
            <iframe title={titre} src={url} />
          ) : (
            <p className="vis-rien">Ce genre de fichier ne se regarde pas ici.</p>
          )}
        </div>
      </div>
    </div>
  )
}

/** Le glisser d'une page : d'où l'on est parti, et où en était le défilement. */
interface Prise {
  x: number
  y: number
  gauche: number
  haut: number
}

/**
 * Une image qu'on lit : un document scanné, une lettre, une carte. Une page en
 * hauteur s'ouvre à une largeur lisible et défile ; une image en largeur
 * s'ouvre entière. Les boutons et Ctrl + molette agrandissent, la molette et
 * le glisser parcourent.
 */
function ImagePage({ url, titre }: { url: string; titre: string }): JSX.Element {
  const cadre = useRef<HTMLDivElement>(null)
  const prise = useRef<Prise | null>(null)
  const [place, setPlace] = useState({ l: 0, h: 0 })
  const [nat, setNat] = useState<{ l: number; h: number } | null>(null)
  /* Le grossissement depuis l'image entière ; `null`, celui de l'ouverture. */
  const [choisi, setChoisi] = useState<number | null>(null)
  /* Le point de l'image à garder en place pendant qu'elle grandit, et où. */
  const ancre = useRef<{ fx: number; fy: number; x: number; y: number } | null>(null)

  useEffect(() => {
    const el = cadre.current
    if (!el) return
    /* La boîte, barres de défilement comprises : leur venue ne change pas la taille. */
    const ro = new ResizeObserver(() => setPlace({ l: el.offsetWidth, h: el.offsetHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const entiere = nat && place.l ? Math.min(place.l, (place.h * nat.l) / nat.h, nat.l) : 0
  const lisible = nat && nat.h > nat.l ? Math.min(place.l - 20, nat.l) : entiere
  const k = choisi ?? (entiere ? Math.max(1, lisible / entiere) : 1)

  const grossir = (f: number, x?: number, y?: number): void => {
    const el = cadre.current
    const img = el?.querySelector('img')
    if (!el || !img) return
    const r = el.getBoundingClientRect()
    const i = img.getBoundingClientRect()
    const cx = x ?? r.left + r.width / 2
    const cy = y ?? r.top + r.height / 2
    ancre.current = { fx: (cx - i.left) / i.width, fy: (cy - i.top) / i.height, x: cx, y: cy }
    setChoisi(Math.min(ZOOM_MAX, Math.max(1, k * f)))
  }
  const grossirRef = useRef(grossir)
  grossirRef.current = grossir

  useLayoutEffect(() => {
    const el = cadre.current
    const img = el?.querySelector('img')
    const a = ancre.current
    ancre.current = null
    if (!el || !img || !a) return
    const i = img.getBoundingClientRect()
    el.scrollLeft += i.left + a.fx * i.width - a.x
    el.scrollTop += i.top + a.fy * i.height - a.y
  }, [k])

  /* Ctrl + molette : posé à la main, React n'écoute la molette qu'en passif
     et ne pourrait pas retenir le zoom de la fenêtre. */
  useEffect(() => {
    const el = cadre.current
    if (!el) return
    const molette = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      grossirRef.current(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY)
    }
    el.addEventListener('wheel', molette, { passive: false })
    return () => el.removeEventListener('wheel', molette)
  }, [])

  return (
    <div className="vis-page">
      <div
        ref={cadre}
        className="vis-defile"
        /* Le clavier aussi : flèches, page suivante, début, fin. */
        tabIndex={0}
        autoFocus
        onPointerDown={(e) => {
          /* Pas sur la barre de défilement : elle se tire toute seule. */
          if (e.button !== 0 || !(e.target instanceof HTMLImageElement)) return
          const el = e.currentTarget
          el.setPointerCapture(e.pointerId)
          prise.current = { x: e.clientX, y: e.clientY, gauche: el.scrollLeft, haut: el.scrollTop }
        }}
        onPointerMove={(e) => {
          const p = prise.current
          if (!p) return
          e.currentTarget.scrollLeft = p.gauche - (e.clientX - p.x)
          e.currentTarget.scrollTop = p.haut - (e.clientY - p.y)
        }}
        onPointerUp={() => (prise.current = null)}
        onPointerCancel={() => (prise.current = null)}
      >
        <img
          src={url}
          alt={titre}
          draggable={false}
          onLoad={(e) => setNat({ l: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          style={entiere ? { width: entiere * k } : { visibility: 'hidden' }}
        />
      </div>
      <div className="vis-outils" role="toolbar" aria-label="Taille de l’image">
        <button className="btn btn-sm" disabled={k <= 1} onClick={() => grossir(1 / 1.25)} title="Réduire — Ctrl + molette" aria-label="Réduire">
          −
        </button>
        <button className="btn btn-sm" disabled={k >= ZOOM_MAX} onClick={() => grossir(1.25)} title="Agrandir — Ctrl + molette" aria-label="Agrandir">
          +
        </button>
        <button className="btn btn-sm" disabled={k <= 1} onClick={() => setChoisi(1)} title="Voir toute l’image">
          Entière
        </button>
      </div>
    </div>
  )
}

/** Le zoom tient entre l'image entière et huit fois sa taille. */
const ZOOM_MAX = 8

/**
 * Une image qu'on agrandit sous le curseur et qu'on promène au glisser. Le
 * point visé reste sous la souris : c'est ce qu'on attend d'un plan qu'on
 * scrute, pas un agrandissement depuis le centre qui ferait chercher.
 */
function ImageZoom({ url, titre }: { url: string; titre: string }): JSX.Element {
  const [vue, setVue] = useState({ k: 1, x: 0, y: 0 })
  const cadre = useRef<HTMLDivElement>(null)
  const prise = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null)

  const molette = (e: React.WheelEvent): void => {
    const r = cadre.current?.getBoundingClientRect()
    if (!r) return
    /* Le point sous le curseur, depuis le centre du cadre. */
    const px = e.clientX - r.left - r.width / 2
    const py = e.clientY - r.top - r.height / 2
    setVue((v) => {
      const k = Math.min(ZOOM_MAX, Math.max(1, v.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2)))
      if (k === 1) return { k: 1, x: 0, y: 0 }
      const f = k / v.k
      return { k, x: px - (px - v.x) * f, y: py - (py - v.y) * f }
    })
  }

  return (
    <div
      ref={cadre}
      className={`vis-zoom${vue.k > 1 ? ' agrandi' : ''}`}
      onWheel={molette}
      onDoubleClick={() => setVue({ k: 1, x: 0, y: 0 })}
      onPointerDown={(e) => {
        if (vue.k === 1) return
        e.currentTarget.setPointerCapture(e.pointerId)
        prise.current = { x: e.clientX, y: e.clientY, vx: vue.x, vy: vue.y }
      }}
      onPointerMove={(e) => {
        const p = prise.current
        if (p) setVue((v) => ({ ...v, x: p.vx + e.clientX - p.x, y: p.vy + e.clientY - p.y }))
      }}
      onPointerUp={() => (prise.current = null)}
      title="Molette : agrandir · glisser : se déplacer · double-clic : l’image entière"
    >
      <img
        src={url}
        alt={titre}
        draggable={false}
        style={{ transform: `translate(${vue.x}px, ${vue.y}px) scale(${vue.k})` }}
      />
    </div>
  )
}
