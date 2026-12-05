import { useEffect, useRef, useState } from 'react'
import { copierTexte, rapportPour } from './copierErreur'

/**
 * « Copier l'erreur » : met le rapport dans le presse-papiers, puis annonce
 * « Copié » un instant. Le rapport se construit au clic, pas avant.
 */
export function BoutonCopier({
  message,
  detail,
  rapport,
  libelle = 'Copier l’erreur',
  className = ''
}: {
  message?: string
  detail?: string
  /** Un rapport déjà prêt, à la place de celui qu'on bâtit du message. */
  rapport?: () => string
  libelle?: string
  className?: string
}): JSX.Element {
  const [etat, setEtat] = useState<'' | 'copie' | 'echec'>('')
  const minuteur = useRef<number>()
  useEffect(() => () => window.clearTimeout(minuteur.current), [])
  const copier = async (): Promise<void> => {
    const ok = await copierTexte(rapport ? rapport() : rapportPour(message ?? '', detail))
    setEtat(ok ? 'copie' : 'echec')
    window.clearTimeout(minuteur.current)
    minuteur.current = window.setTimeout(() => setEtat(''), 2000)
  }
  return (
    <button type="button" className={`err-copier ${className}`.trim()} onClick={() => void copier()}>
      {etat === 'copie' ? 'Copié' : etat === 'echec' ? 'Copie impossible' : libelle}
    </button>
  )
}

/** Un message d'erreur du téléphone, avec son bouton. */
export function ErreurCopiable({
  message,
  className = 'm-erreur'
}: {
  message: string
  className?: string
}): JSX.Element {
  return (
    <p className={className}>
      <span>{message}</span>
      <BoutonCopier message={message} libelle="Copier" className="err-copier-ligne" />
    </p>
  )
}

