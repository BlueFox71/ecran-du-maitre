/**
 * « Synchroniser le projet », dans la barre du haut, à gauche de l'œil — en
 * mode développeur seulement (absent de l'application installée). Même geste
 * que « Relire le dossier » de la Chronologie, à portée de clic depuis
 * n'importe quelle page quand on écrit la séance à côté.
 */
import { useEffect, useState } from 'react'
import { relireDossier } from '../relireDossier'

export function SynchroDev(): JSX.Element | null {
  /* null : application installée, pas de mode développeur. */
  const [dev, setDev] = useState(false)
  const [encours, setEncours] = useState(false)
  useEffect(() => {
    void window.jdr.app.modePortable().then((p) => setDev(p !== null))
  }, [])
  if (!dev) return null

  return (
    <button
      className="synchro-dev"
      disabled={encours}
      title="Relire le dossier de la campagne (mode développeur)"
      onClick={async () => {
        setEncours(true)
        try {
          await relireDossier()
        } finally {
          setEncours(false)
        }
      }}
    >
      {encours ? 'Synchronisation…' : 'Synchroniser le projet'}
    </button>
  )
}
