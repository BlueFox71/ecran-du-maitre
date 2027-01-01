import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Le voile sur l'écran du MJ, avec sa carte et son œil qui dort. L'œil de la
 * barre du haut le pose (`CacheMJ`), et l'horloge de séance quand plus
 * personne ne touche au PC (`Inactivite`). Dans le body : il couvre tout.
 */
export function VoileMJ({
  titre,
  etiquette,
  onClic,
  children
}: {
  titre: string
  /** Ce qu'un lecteur d'écran annonce. */
  etiquette: string
  /** Un clic n'importe où ; absent, il faut choisir un bouton. */
  onClic?: () => void
  children: ReactNode
}): JSX.Element {
  return createPortal(
    <div
      className={`cache-mj-voile${onClic ? '' : ' a-choisir'}`}
      role="dialog"
      aria-modal="true"
      aria-label={etiquette}
      onClick={onClic}
    >
      <div className="cache-mj-carte">
        <svg className="cache-mj-icone" viewBox="0 0 120 80" aria-hidden="true">
          {/* Un œil qui dort, ses cils, et deux « z » qui s'envolent. */}
          <path className="paupiere" d="M14 40 C 34 62, 86 62, 106 40" />
          <path className="cil" d="M24 50 l-7 9 M40 56 l-4 10 M60 58 v11 M80 56 l4 10 M96 50 l7 9" />
          <path className="z" d="M84 10 h10 l-10 12 h10" />
          <path className="z petit" d="M100 2 h7 l-7 8 h7" />
        </svg>
        <h2>{titre}</h2>
        {children}
      </div>
    </div>,
    document.body
  )
}
