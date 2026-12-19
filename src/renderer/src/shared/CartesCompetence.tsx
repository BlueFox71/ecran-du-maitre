import type { CarteCompetence } from '@shared/types'
import './cartesCompetence.css'

/**
 * Les fiches compétence que les joueurs montrent à la table : l'image, le nom,
 * ce qu'elle permet, et ce qu'il faut faire au dé. Elles restent jusqu'à ce
 * que le joueur ou le MJ les retire.
 *
 * Sur l'écran de la table, rien ne se touche ; dans la Régie, `onRetirer`
 * pose une croix sur chaque carte.
 */
export function CartesCompetence({
  cartes,
  onRetirer
}: {
  cartes: CarteCompetence[]
  onRetirer?: (id: number) => void
}): JSX.Element | null {
  if (cartes.length === 0) return null
  return (
    <div className={`cartes-comp${cartes.length > 1 ? ' plusieurs' : ''}`}>
      {cartes.map((c) => (
        <article className={`carte-comp c-${c.couleur ?? 'neutral'}`} key={c.id}>
          {c.image ? <img className="carte-comp-img" src={c.image} alt="" draggable={false} /> : null}
          <div className="carte-comp-corps">
            <span className="carte-comp-qui">{c.perso || c.joueur}</span>
            <h2>{c.nom}</h2>
            {c.code && c.seuil != null ? (
              <span className="carte-comp-jet">
                d20 + {c.code} · réussi sur {c.seuil}+
              </span>
            ) : null}
            {c.description ? <p>{c.description}</p> : null}
            {c.effet ? (
              <div className="carte-comp-effet">
                <span>Effet</span>
                <p>{c.effet}</p>
              </div>
            ) : null}
          </div>
          {onRetirer ? (
            <button className="carte-comp-retirer" onClick={() => onRetirer(c.id)} aria-label={`Retirer ${c.nom} de l’écran`}>
              Retirer
            </button>
          ) : null}
        </article>
      ))}
    </div>
  )
}
