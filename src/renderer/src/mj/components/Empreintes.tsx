/**
 * Les empreintes UV, côté MJ.
 *
 * - `DemandesEmpreintes` : « Ana éclaire une empreinte — Cuisine ». Le MJ fait
 *   lancer le jet, puis tranche : Ne pas montrer, Flou, Net. La question suit
 *   le MJ partout, comme les portes.
 * - `EmpreintesDuLieu` : dans le volet des objets du Paravent, les empreintes
 *   du lieu à l'écran, ce qu'on en a vu, et de quoi en faire une photo.
 */
import { useCallback, useEffect, useState } from 'react'
import type { AlerteEmpreinte, EmpreinteMj, EtatEmpreinte } from '@shared/empreintes'
import { useStore } from '../store'

export function DemandesEmpreintes(): JSX.Element | null {
  const [alertes, setAlertes] = useState<AlerteEmpreinte[]>([])

  useEffect(() => {
    let vivant = true
    void window.jdr.empreintes.attentes().then((a) => vivant && setAlertes(a))
    const off = window.jdr.empreintes.onAttente(setAlertes)
    return () => {
      vivant = false
      off()
    }
  }, [])

  if (!alertes.length) return null
  const juger = (id: number, etat: EtatEmpreinte): void => void window.jdr.empreintes.juger(id, etat)

  return (
    <div className="pt-portes" role="region" aria-label="Empreintes trouvées à la lampe UV">
      {alertes.map((a) => (
        <div className="pt-porte uv-alerte" key={a.empreinteId} role="alert">
          {a.vignette ? <img className="uv-vignette" src={a.vignette} alt="" /> : null}
          <span className="pt-porte-dit">
            <b>{a.perso}</b> éclaire une empreinte — {a.piece}
          </span>
          <span className="pt-porte-choix">
            <button className="btn btn-sm btn-ghost" onClick={() => juger(a.empreinteId, 'cache')}>
              Ne pas montrer
            </button>
            <button className="btn btn-sm" onClick={() => juger(a.empreinteId, 'flou')}>
              Flou
            </button>
            <button className="btn btn-sm btn-brass" onClick={() => juger(a.empreinteId, 'net')}>
              Net
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}

const ETAT: Record<EtatEmpreinte, string> = { cache: 'Cachée', flou: 'Floue', net: 'Nette' }

/** Les empreintes du plan de ce lieu, relues quand elles changent. */
export function useEmpreintesDuLieu(placeId: number | null): { liste: EmpreinteMj[]; relire: () => void } {
  const [liste, setListe] = useState<EmpreinteMj[]>([])
  const calqueRev = useStore((s) => s.display?.calqueRev)
  const relire = useCallback(() => {
    void window.jdr.empreintes.duLieu(placeId).then(setListe)
  }, [placeId])
  useEffect(relire, [relire, calqueRev])
  useEffect(() => {
    const off = window.jdr.empreintes.onAttente(relire)
    window.addEventListener('jdr:defait', relire)
    return () => {
      off()
      window.removeEventListener('jdr:defait', relire)
    }
  }, [relire])
  return { liste, relire }
}

export function EmpreintesDuLieu({ placeId }: { placeId: number | null }): JSX.Element | null {
  const { liste, relire } = useEmpreintesDuLieu(placeId)
  if (!liste.length) return null

  const recacher = (id: number): void => void window.jdr.empreintes.juger(id, 'cache').then(relire)

  return (
    <section className="tb-salle uv-volet">
      <div className="tb-salle-tete">
        <b>Empreintes UV</b>
      </div>
      <ul className="uv-liste">
        {liste.map((e) => (
          <li key={e.id} className={`uv-ligne uv-${e.enAttente ? 'attente' : e.etat}`}>
            {e.url ? (
              <img className={`uv-vignette${e.etat === 'flou' ? ' flou' : ''}`} src={e.url} alt="" />
            ) : (
              <span className="uv-vignette vide" />
            )}
            <span className="uv-dit">
              <b>{e.piece}</b>
              <em>{e.enAttente ? 'En attente' : ETAT[e.etat]}</em>
            </span>
            {e.etat !== 'cache' ? (
              <span className="uv-gestes">
                <button className="btn btn-sm btn-ghost" onClick={() => recacher(e.id)}>
                  Recacher
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
