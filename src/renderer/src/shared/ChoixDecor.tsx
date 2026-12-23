import { useEffect, useMemo, useRef } from 'react'
import {
  DECOR_UNI,
  ecrireDecor,
  ENCRES,
  GRAVURES,
  lireDecor,
  MATIERES,
  type DecorDe,
  type Gravure,
  type Matiere
} from '@shared/decorDes'
import { graver, TAILLE_CHIFFRE } from '@shared/gravures'
import { facesDuDe } from '@shared/polyedres'
import { peindreEchantillon } from './matieres'
import './choixDecor.css'

/**
 * Le choix du décor d'un dé : matière, gravure, encre. Le même au téléphone
 * d'un joueur et dans les Paramètres du MJ ; la couleur se choisit à côté, et
 * les échantillons la prennent (`--d20-couleur` ou `--pion-ring`).
 *
 * Chaque matière se montre à plat, sur une petite toile : quatorze dés en 3D
 * pour choisir coûteraient bien plus que celui qu'on règle.
 */
export function ChoixDecor({
  decor,
  onChoisir
}: {
  decor: string | null | undefined
  onChoisir: (decor: string | null) => void
}): JSX.Element {
  const d = lireDecor(decor)
  const poser = (p: Partial<DecorDe>): void => onChoisir(ecrireDecor({ ...d, ...p }))
  return (
    <div className="cd">
      <div className="cd-groupe" role="group" aria-label="Matière">
        <span className="cd-titre">Matière</span>
        <div className="cd-choix">
          {MATIERES.map((m) => (
            <button
              key={m.cle}
              type="button"
              className="cd-carte"
              aria-pressed={d.matiere === m.cle}
              onClick={() => poser({ matiere: m.cle })}
            >
              <Echantillon matiere={m.cle} encre={d.encre} />
              <span>{m.nom}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="cd-groupe" role="group" aria-label="Gravure">
        <span className="cd-titre">Gravure</span>
        <div className="cd-choix">
          {GRAVURES.map((g) => (
            <button
              key={g.cle}
              type="button"
              className="cd-carte"
              aria-pressed={d.gravure === g.cle}
              onClick={() => poser({ gravure: g.cle })}
            >
              <FaceGravee gravure={g.cle} encre={ENCRES.find((e) => e.cle === d.encre)!.hex} />
              <span>{g.nom}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="cd-groupe" role="group" aria-label="Encre">
        <span className="cd-titre">Encre des chiffres et de la gravure</span>
        <div className="cd-choix cd-encres">
          {ENCRES.map((e) => (
            <button
              key={e.cle}
              type="button"
              className="cd-encre"
              aria-pressed={d.encre === e.cle}
              onClick={() => poser({ encre: e.cle })}
            >
              <i style={{ background: e.hex }} />
              {e.nom}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function Echantillon({ matiere, encre }: { matiere: Matiere; encre: DecorDe['encre'] }): JSX.Element {
  const toile = useRef<HTMLCanvasElement>(null)
  /* Seules les veines du marbre sont faites d'encre : les autres ne se repeignent pas. */
  const veines = matiere === 'marbre' ? encre : DECOR_UNI.encre
  useEffect(() => {
    if (toile.current) peindreEchantillon(toile.current, { matiere, gravure: 'aucune', encre: veines })
  }, [matiere, veines])
  return <canvas ref={toile} className="cd-pierre" width={72} height={72} aria-hidden="true" />
}

/** La face d'un d20, à plat, avec sa gravure. */
function FaceGravee({ gravure, encre }: { gravure: Gravure; encre: string }): JSX.Element {
  const f = useMemo(() => facesDuDe(20, 14).find((x) => x.tiree)!, [])
  const g = useMemo(() => graver(f, gravure), [f, gravure])
  return (
    <svg className="cd-face" viewBox="-31 -36 62 56" aria-hidden="true">
      <polygon points={f.contour.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')} />
      <g style={{ stroke: encre }}>{g?.traits.map((t, i) => <path key={i} d={t.d} strokeWidth={t.l} />)}</g>
      {g?.plein ? <path d={g.plein} style={{ fill: encre }} /> : null}
      <text
        textAnchor="middle"
        dominantBaseline="central"
        style={{ fill: encre, fontSize: f.rayon * 105 * TAILLE_CHIFFRE[gravure] }}
      >
        20
      </text>
    </svg>
  )
}
