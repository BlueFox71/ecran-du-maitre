import { useState } from 'react'
import { useStore } from '../store'
import { emojiDe, useSons } from '../sons'
import { useEchap } from '../echap'
import { COURSE, positionDe, texteVolume, volumeDe } from '../volume'
import { IconAudio, IconLecture, IconPause, IconStop } from './Icons'
import { EmblemeSon } from './EmblemeSon'

/**
 * L'ambiance du direct, dans la barre du Paravent (27/11/2026) : la bande
 * qui la portait au pied de la page — avec le Voile, parti lui aussi — n'est
 * plus. Le nom s'ouvre sur toutes les ambiances de la sonothèque ; puis
 * reprendre ou mettre en pause, couper, le volume.
 */
export function AmbianceDirect(): JSX.Element {
  const audio = useStore((x) => x.display?.audio)

  return (
    <div className="cd-amb cd-haut">
      <IconAudio />
      <ChoixAmbiance nom={audio?.title ?? null} sonId={audio?.sonId ?? null} />
      <button
        className="btn btn-sm btn-ico"
        disabled={!audio?.itemId}
        onClick={() => void window.jdr.display.audio({ playing: !audio?.playing })}
        aria-label={audio?.playing ? 'Mettre l’ambiance en pause' : 'Reprendre l’ambiance'}
        title={audio?.playing ? 'Pause' : 'Reprendre'}
      >
        {audio?.playing ? <IconPause /> : <IconLecture />}
      </button>
      <button
        className="btn btn-sm btn-ico"
        disabled={!audio?.itemId}
        onClick={() =>
          void window.jdr.display.audio({ itemId: null, url: null, title: null, playing: false, sonId: null })
        }
        aria-label="Couper l’ambiance"
        title="Couper l’ambiance"
      >
        <IconStop />
      </button>
      <input
        type="range"
        min={0}
        max={COURSE}
        step={1}
        value={positionDe(audio?.volume ?? 0.35)}
        aria-label="Volume de l’ambiance"
        /* Le chiffre ne tient plus dans la barre : il passe à l'info-bulle. */
        title={`Volume de l’ambiance — ${texteVolume((audio?.volume ?? 0.35) * 100)}`}
        onChange={(e) => void window.jdr.display.audio({ volume: volumeDe(Number(e.target.value)) })}
      />
    </div>
  )
}

/**
 * Le nom de l'ambiance, qui s'ouvre sur toutes celles de la sonothèque : on en
 * change à la main, quel que soit le lieu à l'écran. La nouvelle arrive en
 * fondu enchaîné, comme d'une tuile.
 */
function ChoixAmbiance({ nom, sonId }: { nom: string | null; sonId: number | null }): JSX.Element {
  const liste = useSons((x) => x.liste)
  const [ouvert, setOuvert] = useState(false)
  const [q, setQ] = useState('')
  useEchap(() => setOuvert(false), ouvert)
  const mot = q.trim().toLowerCase()
  const ambiances = liste
    .filter((x) => x.nature === 'ambiance' && x.fichiers.length)
    .filter((x) => !mot || `${x.nom} ${x.planche}`.toLowerCase().includes(mot))
    .sort((a, b) => a.planche.localeCompare(b.planche, 'fr') || a.nom.localeCompare(b.nom, 'fr'))

  return (
    <span className="cd-amb-hote">
      <button
        className="cd-amb-nom"
        aria-expanded={ouvert}
        title={nom ? `${nom} — changer d’ambiance` : 'Choisir une ambiance'}
        onClick={() => setOuvert((o) => !o)}
      >
        <span className="cd-amb-txt">{nom ?? 'Aucune ambiance'}</span>
        <span className="cd-amb-fl" aria-hidden>
          ▾
        </span>
      </button>
      {ouvert ? (
        <>
          <span className="cd-amb-fond" onClick={() => setOuvert(false)} />
          <span className="spx-menu cd-amb-menu" role="menu">
            <span className="eyebrow">Changer d’ambiance</span>
            {liste.filter((x) => x.nature === 'ambiance').length > 8 ? (
              <input
                className="spx-cherche"
                type="search"
                autoFocus
                placeholder="Chercher une ambiance…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            ) : null}
            <span className="cd-amb-liste">
              {ambiances.map((x) => (
                <button
                  key={x.id}
                  role="menuitem"
                  className={x.id === sonId ? 'on' : ''}
                  onClick={() => {
                    setOuvert(false)
                    void window.jdr.regieSon.ambiance(x.id)
                  }}
                >
                  <span className="emo">
                    <EmblemeSon son={x} />
                  </span>
                  <span className="nm">{x.nom || 'Sans nom'}</span>
                  {x.planche ? <small>{x.planche}</small> : null}
                </button>
              ))}
              {!ambiances.length ? (
                <span className="spx-rien">
                  {mot ? 'Rien ne correspond.' : 'Aucune ambiance dans la sonothèque.'}
                </span>
              ) : null}
            </span>
          </span>
        </>
      ) : null}
    </span>
  )
}
