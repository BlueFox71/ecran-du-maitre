import { useSyncExternalStore } from 'react'
import { BoutonCopier } from './BoutonCopier'
import { erreurBandeau } from './gardeErreurs'

/**
 * Une erreur attrapée au vol, en petit dans un coin, qu'on ferme d'une croix.
 * Sur l'écran de la table, que les joueurs regardent, elle reste discrète.
 */
export function BandeauErreur(): JSX.Element | null {
  const e = useSyncExternalStore(erreurBandeau.abonner, erreurBandeau.lire)
  if (!e) return null
  return (
    <div className="err-bandeau" role="alert">
      <span className="err-bandeau-msg" title={e.message}>
        {e.message}
      </span>
      <BoutonCopier message={e.message} detail={e.detail} libelle="Copier" />
      <button type="button" className="err-fermer" aria-label="Fermer" onClick={() => erreurBandeau.fermer()}>
        ×
      </button>
    </div>
  )
}
