import { useEffect, useRef } from 'react'
import { CAP, DIRECTIONS, type Direction } from '@shared/fleches'

/*
 * Deux roses de huit flèches : l'une fait faire un pas, l'autre tourne le pion
 * sur place. Partagée par le détail du pion, l'éditeur de plan et le téléphone ;
 * chacun l'habille de sa classe (`rf` au poste, `m-rf` au téléphone), et tous
 * les noms de classes internes en dérivent.
 */

/** Les cases d'une grille 3×3, ligne après ligne ; `null`, le centre vide. */
const GRILLE: Array<Direction | null> = ['NO', 'N', 'NE', 'O', null, 'E', 'SO', 'S', 'SE']

const FLECHE: Record<Direction, string> = {
  N: '↑',
  NE: '↗',
  E: '→',
  SE: '↘',
  S: '↓',
  SO: '↙',
  O: '←',
  NO: '↖'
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
      <div className={`${classe}-rose ${classe}-marcher`} role="group" aria-label="Marcher">
        {GRILLE.map((d, i) =>
          d ? (
            <button
              key={d}
              type="button"
              className={`${classe}-fleche${grisee(d) ? ` ${classe}-ferme` : ''}`}
              disabled={grisee(d)}
              aria-label={`Un pas vers ${NOM[d]}`}
              title={clavier ? `Un pas vers ${NOM[d]} (touches fléchées ou pavé numérique)` : `Un pas vers ${NOM[d]}`}
              onClick={() => onPas(d)}
            >
              {FLECHE[d]}
            </button>
          ) : (
            <span key={i} className={`${classe}-centre`} aria-hidden="true" />
          )
        )}
      </div>
      <div className={`${classe}-rose ${classe}-tourner`} role="group" aria-label="Tourner sur place">
        {GRILLE.map((d, i) =>
          d ? (
            <button
              key={d}
              type="button"
              className={`${classe}-fleche${vise === d ? ` ${classe}-vise` : ''}`}
              disabled={!!toutGrise}
              aria-label={`Regarder vers ${NOM[d]}`}
              title={`Regarder vers ${NOM[d]}`}
              onClick={() => onTourner(d)}
            >
              {FLECHE[d]}
            </button>
          ) : (
            <span key={i} className={`${classe}-centre`} aria-hidden="true" />
          )
        )}
      </div>
    </div>
  )
}
