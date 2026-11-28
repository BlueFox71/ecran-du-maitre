/**
 * Le carnet des chasseurs, côté réglages : les indices et les entités que les
 * joueurs entourent ou barrent sur leur téléphone. On les écrit ici, on les
 * renomme, on les range ; ils partent aussitôt sur les téléphones. Rien ne se
 * déduit côté joueurs : c'est le livre des fantômes qui fait le travail.
 *
 * Le MJ, lui, peut noter ici son grimoire — l'outil qui révèle chaque indice,
 * les indices de chaque entité. Il ne quitte pas le poste ; il sert aux tags
 * de l'écran « Outils de chasse ».
 */
import { useEffect, useState } from 'react'
import { OUTILS_INDICE, estOutilIndice, type CarnetVu, type ElementCarnet, type GenreCarnet } from '@shared/carnetChasse'
import { useGrimoire } from '../../../chasse/grimoire'
import type { Reglage } from '../registre'

/** Les lignes du carnet, relues à chaque changement — d'ici, d'un téléphone ou d'un Ctrl+Z (le serveur prévient). */
function useCarnet(): [CarnetVu | null, (c: CarnetVu) => void] {
  const [carnet, setCarnet] = useState<CarnetVu | null>(null)
  useEffect(() => {
    let vivant = true
    const relire = (): void =>
      void window.jdr.carnetChasse.etat().then((c) => {
        if (vivant) setCarnet(c)
      })
    relire()
    const fin = window.jdr.carnetChasse.onChange(relire)
    return () => {
      vivant = false
      fin()
    }
  }, [])
  return [carnet, setCarnet]
}

/** Un nom qu'on corrige sur place : il part quand on quitte le champ, ou à Entrée. */
function NomEnPlace({ el, onRenommer }: { el: ElementCarnet; onRenommer: (nom: string) => void }): JSX.Element {
  const [v, setV] = useState(el.nom)
  useEffect(() => setV(el.nom), [el.nom])
  const valider = (): void => {
    if (v.trim() && v.trim() !== el.nom) onRenommer(v)
    else setV(el.nom)
  }
  return (
    <input
      className="cn-nom"
      value={v}
      aria-label={`Renommer ${el.nom}`}
      onChange={(e) => setV(e.target.value)}
      onBlur={valider}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') setV(el.nom)
      }}
    />
  )
}

/**
 * Le comportement d'une entité : une note du MJ, qui part quand on quitte le
 * champ. Échap rend le texte d'avant.
 */
function ComportementEnPlace({
  nom,
  texte,
  onPoser
}: {
  nom: string
  texte: string
  onPoser: (t: string) => void
}): JSX.Element {
  const [v, setV] = useState(texte)
  useEffect(() => setV(texte), [texte])
  return (
    <textarea
      className="cn-comportement"
      value={v}
      rows={2}
      placeholder="Son comportement : ce qu’elle fait, ce qui l’énerve, ce qui l’arrête…"
      aria-label={`Comportement de ${nom}`}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if (v.trim() !== texte.trim()) onPoser(v)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setV(texte)
      }}
    />
  )
}

function Liste({ genre }: { genre: GenreCarnet }): JSX.Element {
  const [carnet, setCarnet] = useCarnet()
  const [{ grimoire }, appliquer] = useGrimoire()
  const [neuf, setNeuf] = useState('')
  const api = window.jdr.carnetChasse
  const lignes = (carnet?.elements ?? []).filter((e) => e.genre === genre)
  const indices = (carnet?.elements ?? []).filter((e) => e.genre === 'indice')
  const outilDe = new Map(grimoire.outils.map((o) => [o.indiceId, o.outil]))
  const comportementDe = new Map(grimoire.comportements.map((c) => [c.entiteId, c.texte]))
  const lie = (entiteId: number, indiceId: number): boolean =>
    grimoire.liens.some((l) => l.entiteId === entiteId && l.indiceId === indiceId)

  const deplacer = (i: number, de: -1 | 1): void => {
    const ids = lignes.map((e) => e.id)
    const j = i + de
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    void api.ordonner(genre, ids).then(setCarnet)
  }
  const ajouter = (): void => {
    if (!neuf.trim()) return
    void api.ajouter(genre, neuf).then(setCarnet)
    setNeuf('')
  }

  return (
    <div className="cn-liste">
      {lignes.map((el, i) => (
        <div key={el.id} className="cn-bloc">
        <div className="cn-ligne">
          <NomEnPlace el={el} onRenommer={(nom) => void api.renommer(el.id, nom).then(setCarnet)} />
          {genre === 'indice' ? (
            <select
              className="cn-outil"
              value={outilDe.get(el.id) ?? ''}
              aria-label={`Outil qui révèle ${el.nom}`}
              title="L’outil de chasse qui révèle cet indice"
              onChange={(e) => {
                const v = e.target.value
                appliquer(api.poserOutil(el.id, estOutilIndice(v) ? v : null))
              }}
            >
              <option value="">Aucun outil</option>
              {OUTILS_INDICE.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nom}
                </option>
              ))}
            </select>
          ) : null}
          <button
            className="btn btn-sm btn-ghost"
            disabled={i === 0}
            onClick={() => deplacer(i, -1)}
            aria-label={`Monter ${el.nom}`}
            title="Monter"
          >
            ↑
          </button>
          <button
            className="btn btn-sm btn-ghost"
            disabled={i === lignes.length - 1}
            onClick={() => deplacer(i, 1)}
            aria-label={`Descendre ${el.nom}`}
            title="Descendre"
          >
            ↓
          </button>
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => void api.retirer(el.id).then(setCarnet)}
            aria-label={`Retirer ${el.nom}`}
            title="Retirer — ses marques partent avec lui (Ctrl+Z le ramène)"
          >
            ✕
          </button>
        </div>
        {genre === 'entite' && indices.length ? (
          <div className="cn-indices" role="group" aria-label={`Indices que laisse ${el.nom}`}>
            {indices.map((ind) => {
              const on = lie(el.id, ind.id)
              return (
                <button
                  key={ind.id}
                  className={`tag${on ? ' on' : ''}`}
                  aria-pressed={on}
                  onClick={() => appliquer(api.lier(el.id, ind.id, !on))}
                >
                  {ind.nom}
                </button>
              )
            })}
          </div>
        ) : null}
        {genre === 'entite' ? (
          <ComportementEnPlace
            nom={el.nom}
            texte={comportementDe.get(el.id) ?? ''}
            onPoser={(t) => appliquer(api.poserComportement(el.id, t))}
          />
        ) : null}
        </div>
      ))}
      {!lignes.length ? (
        <p className="aide">
          {genre === 'indice' ? 'Aucun indice' : 'Aucune entité'} : sans aucune ligne, le carnet n’apparaît pas sur
          les téléphones.
        </p>
      ) : null}
      <div className="cn-ligne cn-ajout">
        <input
          className="cn-nom"
          value={neuf}
          placeholder={genre === 'indice' ? 'Un indice de plus…' : 'Une entité de plus…'}
          onChange={(e) => setNeuf(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ajouter()}
        />
        <button className="btn btn-sm" onClick={ajouter} disabled={!neuf.trim()}>
          Ajouter
        </button>
      </div>
    </div>
  )
}

export const reglages: Reglage[] = [
  {
    id: 'carnet.indices',
    rubrique: 'carnet',
    nom: 'Indices',
    aide: 'Ce que les joueurs constatent avec leurs outils, à entourer ou à barrer. L’outil rattaché à un indice fait apparaître, dans Outils de chasse, les entités qui le laissent.',
    mots: ['indice', 'preuve', 'emf', 'spirit box', 'phasmo', 'outil', 'thermomètre', 'planche', 'livre', 'tarot'],
    pleine: true,
    Cmd: function Indices() {
      return <Liste genre="indice" />
    }
  },
  {
    id: 'carnet.entites',
    rubrique: 'carnet',
    nom: 'Entités',
    aide: 'Les types d’entités du livre des fantômes, à entourer ou à barrer. Sous chacune, coche les indices qu’elle laisse et note son comportement — les joueurs n’en voient rien.',
    mots: ['entité', 'fantôme', 'type', 'démon', 'phasmo', 'indice', 'associer', 'lien', 'comportement'],
    pleine: true,
    Cmd: function Entites() {
      return <Liste genre="entite" />
    }
  }
]
