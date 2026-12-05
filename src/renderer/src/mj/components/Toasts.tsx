import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { BoutonCopier } from '../../shared/BoutonCopier'
import { IconClose } from './Icons'

/** Combien de temps un raté reste, une fois la souris partie. */
const DUREE_RATE = 12_000

/** Retours d'action, en bas de l'écran du MJ. Jamais sur l'écran des joueurs. */
export function Toasts(): JSX.Element {
  const toasts = useStore((s) => s.toasts)
  const fermer = useStore((s) => s.dismissToast)
  const retours = toasts.filter((t) => !t.annonce)
  const last = retours[retours.length - 1]
  const [survol, setSurvol] = useState(false)
  /* Un raté s'efface de lui-même, sauf pendant qu'on le survole : le temps de
     viser « Copier ». Le décompte repart à zéro quand la souris le quitte. */
  const idRate = last?.error ? last.id : null
  useEffect(() => {
    if (idRate === null || survol) return
    const t = window.setTimeout(() => fermer(idRate), DUREE_RATE)
    return () => window.clearTimeout(t)
  }, [idRate, survol, fermer])
  useEffect(() => {
    if (idRate === null) setSurvol(false)
  }, [idRate])
  /* Les annonces de partie (une perte de SM) s'empilent en bas à droite :
     plusieurs tombent parfois d'un coup, et aucune ne doit cacher l'autre. */
  const annonces = toasts.filter((t) => t.annonce).slice(-5)
  return (
    <>
      <div
        className={`toast${last ? ' show' : ''}${last?.error ? ' err' : ''}`}
        role="status"
        onMouseEnter={() => setSurvol(true)}
        onMouseLeave={() => setSurvol(false)}
      >
        <span className="dot" />
        <span>{last?.msg ?? ''}</span>
        {last?.error ? <BoutonCopier message={last.msg} detail={last.detail} libelle="Copier" /> : null}
      </div>
      {annonces.length ? (
        <div className="annonces" role="status">
          {annonces.map((t) => (
            <div key={t.id} className="annonce">
              <span className="dot" />
              <span>{t.msg}</span>
              <button type="button" title="Fermer" aria-label="Fermer" onClick={() => fermer(t.id)}>
                <IconClose />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  )
}
