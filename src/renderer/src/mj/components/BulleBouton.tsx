/**
 * Un bouton de barre qui ouvre une bulle sous lui — comme « Affichage » ou
 * « Entités ». La bulle est fixe, pour passer par-dessus ce qui rogne ; elle
 * se ferme à Échap ou d'un clic à côté.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useEchap } from '../echap'

export function BulleBouton({
  bouton,
  titre,
  etiquette,
  largeur = 270,
  className = '',
  children
}: {
  bouton: ReactNode
  titre: string
  etiquette: string
  largeur?: number
  className?: string
  children: ReactNode
}): JSX.Element {
  const [ouvert, setOuvert] = useState<{ gauche: number; haut: number } | null>(null)
  const zone = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ouvert) return
    const dehors = (e: MouseEvent): void => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(null)
    }
    window.addEventListener('mousedown', dehors)
    return () => window.removeEventListener('mousedown', dehors)
  }, [ouvert])
  useEchap(() => setOuvert(null), !!ouvert)

  return (
    <div className="aff" ref={zone}>
      <button
        type="button"
        className={`btn btn-sm ${className}${ouvert ? ' btn-on' : ''}`}
        aria-expanded={!!ouvert}
        aria-label={etiquette}
        title={titre}
        onClick={(e) => {
          if (ouvert) return setOuvert(null)
          const r = e.currentTarget.getBoundingClientRect()
          /* Calée sur le bord gauche du bouton, sans sortir de la fenêtre. */
          setOuvert({
            gauche: Math.max(8, Math.min(r.left, window.innerWidth - largeur - 8)),
            haut: r.bottom + 6
          })
        }}
      >
        {bouton}
      </button>
      {ouvert ? (
        <div
          className="aff-pop"
          role="dialog"
          aria-label={etiquette}
          style={{ left: ouvert.gauche, top: ouvert.haut, width: largeur }}
        >
          {children}
        </div>
      ) : null}
    </div>
  )
}
