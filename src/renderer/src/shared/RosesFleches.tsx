import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Pt } from '@shared/murs'
import { CAP, DIRECTIONS, VECTEUR, type Direction } from '@shared/fleches'

/*
 * Deux commandes : une croix de manette qui fait faire un pas (branches pour les
 * pas droits, coins ronds pour les diagonales) et un cadran qui tourne le pion
 * sur place. La croix laisse la place, au choix, à un disque qu'on pousse : le
 * déplacement libre, où le pion marche tant qu'on pousse. Partagées par le détail du pion, l'éditeur de plan et le téléphone ;
 * chacun les habille de sa classe (`rf` au poste, `m-rf` au téléphone), et tous
 * les noms de classes internes en dérivent.
 */

/** Les cases d'une grille 3×3, ligne après ligne ; `null`, le centre (une plaque). */
const GRILLE: Array<Direction | null> = ['NO', 'N', 'NE', 'O', null, 'E', 'SO', 'S', 'SE']

/** Une diagonale se range dans le coin extérieur de sa case. */
const COIN: Partial<Record<Direction, { alignSelf: string; justifySelf: string }>> = {
  NO: { alignSelf: 'end', justifySelf: 'end' },
  NE: { alignSelf: 'end', justifySelf: 'start' },
  SO: { alignSelf: 'start', justifySelf: 'end' },
  SE: { alignSelf: 'start', justifySelf: 'start' }
}

/** La flèche, tournée selon le cap de sa direction. */
function Fleche({ d }: { d: Direction }): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ transform: `rotate(${CAP[d]}deg)` }}
    >
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  )
}

const NOM: Record<Direction, string> = {
  N: 'le nord',
  NE: 'le nord-est',
  E: 'l’est',
  SE: 'le sud-est',
  S: 'le sud',
  SO: 'le sud-ouest',
  O: 'l’ouest',
  NO: 'le nord-ouest'
}

/** Le clavier : touches flèches et pavé numérique. */
const TOUCHES: Record<string, Direction> = {
  ArrowUp: 'N',
  ArrowDown: 'S',
  ArrowLeft: 'O',
  ArrowRight: 'E',
  Numpad8: 'N',
  Numpad2: 'S',
  Numpad4: 'O',
  Numpad6: 'E',
  Numpad7: 'NO',
  Numpad9: 'NE',
  Numpad1: 'SO',
  Numpad3: 'SE'
}

/** On écrit dans un champ : les flèches y déplacent le curseur, pas le pion. */
const dansUnChamp = (cible: EventTarget | null): boolean => {
  const t = cible as HTMLElement | null
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || !!t.isContentEditable)
}

/** La direction la plus proche d'un cap en degrés. */
function directionDuCap(cap: number): Direction {
  let meilleure: Direction = 'N'
  let ecart = Infinity
  for (const d of DIRECTIONS) {
    const e = Math.abs((((cap - CAP[d] + 180) % 360) + 360) % 360 - 180)
    if (e < ecart) {
      ecart = e
      meilleure = d
    }
  }
  return meilleure
}

/** Le pilote choisi, gardé sur cet appareil. */
type Mode = 'fleches' | 'libre'
const CLE_MODE = 'pion.pilote'
const lireMode = (): Mode => {
  try {
    return localStorage.getItem(CLE_MODE) === 'libre' ? 'libre' : 'fleches'
  } catch {
    return 'fleches'
  }
}

/** En deçà, le doigt est posé, il ne pousse pas encore. */
const SEUIL_POUSSEE = 0.12
const IMMOBILE: Pt = { x: 0, y: 0 }

/**
 * Le disque du déplacement libre : on le pousse, le pion marche, d'autant plus
 * vite qu'on pousse loin ; on lâche, il s'arrête. Au clavier, les touches
 * fléchées tenues le poussent aussi.
 */
function DisqueLibre({
  onPousser,
  grise,
  clavier,
  classe
}: {
  onPousser: (pousse: Pt) => void
  grise: boolean
  clavier?: boolean
  classe: string
}): JSX.Element {
  const [pouce, setPouce] = useState<Pt>(IMMOBILE)
  const doigt = useRef<number | null>(null)
  const dire = useRef(onPousser)
  dire.current = onPousser

  const pousser = (v: Pt): void => {
    setPouce(v)
    dire.current(Math.hypot(v.x, v.y) < SEUIL_POUSSEE ? IMMOBILE : v)
  }
  const lacher = (): void => {
    doigt.current = null
    pousser(IMMOBILE)
  }
  const suivre = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (doigt.current !== e.pointerId) return
    const b = e.currentTarget.getBoundingClientRect()
    /* Le pouce ne sort pas du disque : il fait les deux cinquièmes de sa largeur. */
    const max = b.width * 0.3
    const x = (e.clientX - b.left - b.width / 2) / max
    const y = (e.clientY - b.top - b.height / 2) / max
    const k = Math.max(1, Math.hypot(x, y))
    pousser({ x: x / k, y: y / k })
  }

  /* Figé, ou le disque s'en va (autre pilote, autre page) : le pion s'arrête. */
  useEffect(() => {
    if (grise) lacher()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grise])
  useEffect(() => () => dire.current(IMMOBILE), [])

  useEffect(() => {
    if (!clavier || grise) return
    const tenues = new Map<string, Direction>()
    const mener = (): void => {
      let x = 0
      let y = 0
      for (const d of tenues.values()) {
        x += VECTEUR[d].x
        y += VECTEUR[d].y
      }
      const l = Math.hypot(x, y)
      pousser(l < 1e-6 ? IMMOBILE : { x: x / l, y: y / l })
    }
    const baisse = (e: KeyboardEvent): void => {
      if (e.altKey || e.ctrlKey || e.metaKey || dansUnChamp(e.target)) return
      const d = TOUCHES[e.code] ?? TOUCHES[e.key]
      if (!d) return
      e.preventDefault()
      if (e.repeat) return
      tenues.set(e.code, d)
      mener()
    }
    const leve = (e: KeyboardEvent): void => {
      if (tenues.delete(e.code)) mener()
    }
    /* La fenêtre perd la main : le relâché n'arrivera jamais. */
    const perdu = (): void => {
      if (!tenues.size) return
      tenues.clear()
      mener()
    }
    window.addEventListener('keydown', baisse)
    window.addEventListener('keyup', leve)
    window.addEventListener('blur', perdu)
    return () => {
      window.removeEventListener('keydown', baisse)
      window.removeEventListener('keyup', leve)
      window.removeEventListener('blur', perdu)
      perdu()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clavier, grise])

  return (
    <div
      className={`${classe}-disque${grise ? ` ${classe}-eteint` : ''}`}
      role="group"
      aria-label="Déplacement libre : pousse le disque"
      title={clavier ? 'Pousse le disque : le pion marche tant que tu pousses (touches fléchées ou pavé numérique)' : undefined}
      onPointerDown={(e) => {
        if (grise || doigt.current !== null || e.button !== 0) return
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        doigt.current = e.pointerId
        suivre(e)
      }}
      onPointerMove={suivre}
      onPointerUp={(e) => doigt.current === e.pointerId && lacher()}
      onPointerCancel={(e) => doigt.current === e.pointerId && lacher()}
      onLostPointerCapture={(e) => doigt.current === e.pointerId && lacher()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span
        className={`${classe}-pouce${pouce.x || pouce.y ? ` ${classe}-pris` : ''}`}
        style={{ left: `${50 + pouce.x * 30}%`, top: `${50 + pouce.y * 30}%` }}
        aria-hidden="true"
      />
    </div>
  )
}

export function RosesFleches({
  onPas,
  onPousser,
  onTourner,
  fermees,
  toutGrise,
  cap,
  clavier,
  classe = 'rf'
}: {
  onPas: (d: Direction) => void
  /** Le déplacement libre : où l'on pousse, de longueur 1 au plus ; zéro, on a lâché. */
  onPousser: (pousse: Pt) => void
  onTourner: (d: Direction) => void
  /** `true` : la flèche de marche est grisée. */
  fermees?: Partial<Record<Direction, boolean>>
  toutGrise?: boolean
  /** Pour marquer la flèche « tourner » la plus proche du regard. */
  cap?: number
  /** Les touches flèches et le pavé numérique font marcher (au poste, et chez un joueur sur PC). */
  clavier?: boolean
  classe?: string
}): JSX.Element {
  const [mode, setMode] = useState<Mode>(lireMode)
  const choisir = (m: Mode): void => {
    setMode(m)
    try {
      localStorage.setItem(CLE_MODE, m)
    } catch {
      /* Rien à garder : le choix vaut le temps de la page. */
    }
  }
  const vise = cap == null ? null : directionDuCap(cap)
  const grisee = (d: Direction): boolean => !!toutGrise || !!fermees?.[d]

  /* Le clavier s'écoute sur la fenêtre : il marche sans qu'une flèche ait le
     focus (qu'une flèche grisée vient de perdre, par exemple). */
  const pas = useRef({ grisee, onPas })
  pas.current = { grisee, onPas }
  useEffect(() => {
    if (!clavier || mode === 'libre') return
    const touche = (e: KeyboardEvent): void => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (dansUnChamp(e.target)) return
      const d = TOUCHES[e.code] ?? TOUCHES[e.key]
      if (!d) return
      e.preventDefault()
      /* Une touche tenue ne fait qu'un pas : on ne marche pas en continu. La
         répétition reste avalée, pour ne pas faire défiler la page. */
      if (e.repeat) return
      if (!pas.current.grisee(d)) pas.current.onPas(d)
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [clavier, mode])

  return (
    <div className={classe}>
      <div className={`${classe}-bloc`}>
        {mode === 'libre' ? (
          <DisqueLibre onPousser={onPousser} grise={!!toutGrise} clavier={clavier} classe={classe} />
        ) : (
        <div className={`${classe}-croix`} role="group" aria-label="Marcher">
          {GRILLE.map((d, i) =>
            d ? (
              <button
                key={d}
                type="button"
                className={`${classe}-pas ${classe}-${COIN[d] ? 'coin' : 'branche'}${grisee(d) ? ` ${classe}-ferme` : ''}`}
                style={COIN[d]}
                disabled={grisee(d)}
                aria-label={`Un pas vers ${NOM[d]}`}
                title={clavier ? `Un pas vers ${NOM[d]} (touches fléchées ou pavé numérique)` : `Un pas vers ${NOM[d]}`}
                onClick={() => onPas(d)}
              >
                <Fleche d={d} />
              </button>
            ) : (
              <span key={i} className={`${classe}-centre`} aria-hidden="true" />
            )
          )}
        </div>
        )}
        <div className={`${classe}-choix`} role="group" aria-label="Façon de marcher">
          <button type="button" aria-pressed={mode === 'fleches'} title="Un appui, un pas" onClick={() => choisir('fleches')}>
            Flèches
          </button>
          <button
            type="button"
            aria-pressed={mode === 'libre'}
            title="Déplacement libre : le pion marche tant qu’on pousse"
            onClick={() => choisir('libre')}
          >
            Libre
          </button>
        </div>
      </div>
      <div className={`${classe}-bloc`}>
        <div className={`${classe}-cadran`} role="group" aria-label="Tourner sur place">
          <span
            className={`${classe}-pion`}
            aria-hidden="true"
            style={{ transform: `rotate(${cap ?? 0}deg)` }}
          >
            <svg viewBox="0 0 64 64">
              <path d="M32 2 L40 14 L24 14 Z" className={`${classe}-nez`} />
              <circle cx="32" cy="34" r="12" className={`${classe}-corps`} />
            </svg>
          </span>
          {DIRECTIONS.map((d) => (
            <button
              key={d}
              type="button"
              className={`${classe}-cran${vise === d ? ` ${classe}-vise` : ''}`}
              style={{ '--rf-angle': `${CAP[d]}deg` } as CSSProperties}
              disabled={!!toutGrise}
              aria-label={`Regarder vers ${NOM[d]}`}
              title={`Regarder vers ${NOM[d]}`}
              onClick={() => onTourner(d)}
            >
              <span className={`${classe}-trait`} />
            </button>
          ))}
        </div>
        <span className={`${classe}-legende`}>tourner</span>
      </div>
    </div>
  )
}
