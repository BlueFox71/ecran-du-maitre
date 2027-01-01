/**
 * Le cache du MJ : un œil dans la barre du haut, et d'un clic l'écran du MJ se
 * voile. Un joueur qui passe derrière lui pour aller chercher à boire ne lit
 * plus rien des notes ni des pièces pas encore découvertes.
 *
 * Seule la fenêtre du MJ se voile : l'écran des joueurs et les téléphones ne
 * bougent pas. Ctrl+W le ferme aussi. Un clic n'importe où, Échap, Ctrl+W ou
 * l'œil à nouveau : on revient.
 */
import { useEffect, useState } from 'react'
import { IconEyeOff } from './Icons'
import { useEchap } from '../echap'
import { VoileMJ } from './VoileMJ'

const PHRASES = [
  'Pas de coup d’œil, aventurier !',
  'Les secrets du MJ sont bien gardés.',
  'Ce qui se trame ici ne vous regarde pas… encore.',
  'Un jet de Discrétion ne suffira pas.',
  'Retournez à votre place, les dés vous attendent.'
]

export function CacheMJ(): JSX.Element {
  const [cache, setCache] = useState(false)
  const [phrase, setPhrase] = useState(0)

  const basculer = (): void => {
    setCache((c) => {
      if (!c) setPhrase(Math.floor(Math.random() * PHRASES.length))
      return !c
    })
  }

  useEchap(() => setCache(false), cache)

  /* Ctrl+W ferme l'œil d'un geste, même en pleine saisie ; à nouveau, on revient. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.repeat) return
      if (e.key.toLowerCase() !== 'w') return
      e.preventDefault()
      basculer()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      <button
        className="cache-mj-oeil"
        aria-pressed={cache}
        title="Cacher l’écran aux regards indiscrets (Ctrl+W)"
        aria-label="Cacher l’écran"
        onClick={basculer}
      >
        <IconEyeOff />
      </button>
      {cache ? (
        <VoileMJ titre="L’œil du Maître est fermé" etiquette="Écran caché" onClic={() => setCache(false)}>
          <p>{PHRASES[phrase]}</p>
          <span className="cache-mj-aide">Clic, Échap ou Ctrl+W pour revenir</span>
        </VoileMJ>
      ) : null}
    </>
  )
}
