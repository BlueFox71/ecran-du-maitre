import { useEffect, useState } from 'react'
import { useEchap } from '../echap'
import { depuisQuandInactif, type Evenement } from '../horloge'
import { VoileMJ } from './VoileMJ'

/** L'intervalle entre deux coups d'œil à l'inactivité du PC. */
const BATTEMENT = 5000

/**
 * Plus personne ne touche à la souris ni au clavier du PC : l'écran se voile
 * et propose la pause qu'on a oublié de cliquer. Monté seulement pendant que
 * la séance court. C'est tout le PC qui compte, pas notre seule fenêtre : un
 * MJ qui lit son PDF à côté n'est pas parti.
 */
export function Inactivite({
  evs,
  onPause
}: {
  evs: Evenement[]
  /** La pause, à l'heure du dernier geste sur le PC. */
  onPause: (at: number) => void
}): JSX.Element | null {
  const [depuis, setDepuis] = useState<number | null>(null)

  useEffect(() => {
    /* Déjà voilé : l'heure ne bouge plus, même quand la souris repart. */
    if (depuis !== null) return
    let vivant = true
    const voir = (): void =>
      void window.jdr.app
        .inactif()
        .then((s) => vivant && setDepuis(depuisQuandInactif(evs, s, Date.now())))
        .catch(() => undefined)
    const t = window.setInterval(voir, BATTEMENT)
    return () => {
      vivant = false
      window.clearInterval(t)
    }
  }, [evs, depuis])

  const continuer = (): void => setDepuis(null)
  useEchap(continuer, depuis !== null)

  /* Ctrl+W lève ce voile au lieu d'en poser un second, celui de l'œil. */
  useEffect(() => {
    if (depuis === null) return
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'w') return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) setDepuis(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [depuis])

  if (depuis === null) return null
  const d = new Date(depuis)
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return (
    <VoileMJ titre="Mettre en pause ?" etiquette="Mettre la séance en pause ?">
      <p>
        Vous ne bougez plus depuis <b className="num">{hhmm}</b>
      </p>
      <div className="cache-mj-choix">
        <button type="button" className="btn" title={`La pause comptera depuis ${hhmm}`} onClick={() => onPause(depuis)}>
          Mettre en pause
        </button>
        <button type="button" className="btn btn-ghost" onClick={continuer}>
          Continuer la séance
        </button>
      </div>
      <span className="cache-mj-aide">La pause comptera depuis {hhmm}</span>
    </VoileMJ>
  )
}
