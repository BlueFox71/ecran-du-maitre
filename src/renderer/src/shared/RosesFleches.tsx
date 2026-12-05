import { useEffect, useRef, type CSSProperties } from 'react'
import { CAP, DIRECTIONS, type Direction } from '@shared/fleches'

/*
 * Deux commandes : une croix de manette qui fait faire un pas (branches pour les
 * pas droits, coins ronds pour les diagonales) et un cadran qui tourne le pion
 * sur place. Partagées par le détail du pion, l'éditeur de plan et le téléphone ;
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

export function RosesFleches({
  onPas,
  onTourner,
  fermees,
  toutGrise,
  cap,
  clavier,
  classe = 'rf'
}: {
  onPas: (d: Direction) => void
  onTourner: (d: Direction) => void
  /** `true` : la flèche de marche est grisée. */
  fermees?: Partial<Record<Direction, boolean>>
  toutGrise?: boolean
  /** Pour marquer la flèche « tourner » la plus proche du regard. */
  cap?: number
  /** Les touches flèches et le pavé numérique font marcher (poste du MJ). */
  clavier?: boolean
  classe?: string
}): JSX.Element {
  const vise = cap == null ? null : directionDuCap(cap)
  const grisee = (d: Direction): boolean => !!toutGrise || !!fermees?.[d]

  /* Le clavier s'écoute sur la fenêtre : il marche sans qu'une flèche ait le
     focus (qu'une flèche grisée vient de perdre, par exemple). */
  const pas = useRef({ grisee, onPas })
  pas.current = { grisee, onPas }
  useEffect(() => {
    if (!clavier) return
    const touche = (e: KeyboardEvent): void => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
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
  }, [clavier])

  return (
    <div className={classe}>
      <div className={`${classe}-bloc`}>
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
        <span className={`${classe}-legende`}>marcher</span>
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
