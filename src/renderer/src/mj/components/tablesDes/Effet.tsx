import { Fragment } from 'react'
import {
  effetAffiche,
  noteEnParagraphes,
  type CouleurEffet,
  type EffetLigne,
  type TypeEffet
} from '@shared/tablesDes'

/**
 * Un effet d'une ligne de table : son texte, dans la couleur de son type, et
 * le nom du type devant quand il le veut. Un type disparu : texte gris, seul.
 */
export function Effet({ e, types }: { e: EffetLigne; types: TypeEffet[] }): JSX.Element {
  const a = effetAffiche(e, types)
  return (
    <span className={`td-eff td-eff-${a.couleur ?? 'sans'}`}>
      {a.prefixe ? <b>{a.prefixe} · </b> : null}
      {a.texte}
    </span>
  )
}

/** La note d'une table, ou l'explication d'un type : paragraphes et gras. */
export function Note({ texte }: { texte: string }): JSX.Element {
  return (
    <>
      {noteEnParagraphes(texte).map((p, i) => (
        <p key={i} className="td-note-p">
          {p.map((m, j) => (
            <Fragment key={j}>
              {m.gras ? <strong>{m.texte}</strong> : m.texte}
            </Fragment>
          ))}
        </p>
      ))}
    </>
  )
}

export function PastilleCouleur({ couleur }: { couleur: CouleurEffet }): JSX.Element {
  return <span className={`td-pastille td-eff-${couleur}`} aria-hidden="true" />
}
