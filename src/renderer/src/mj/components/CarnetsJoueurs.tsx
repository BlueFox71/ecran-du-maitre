/**
 * Les carnets des chasseurs, vus du Paravent (onglet Portables) : pour chaque
 * indice et chaque entité, qui l'a entouré et qui l'a barré. Le MJ regarde
 * seulement — savoir si la table est sur la bonne piste, sans rien y écrire.
 *
 * Des pastilles plutôt qu'une colonne de lignes (27/11/2026) : les 28 noms
 * tiennent en quelques rangées. Une pastille que personne n'a touchée reste
 * en retrait ; entourée par quelqu'un, elle s'allume ; barrée par tous ceux
 * qui l'ont marquée, elle s'éteint. Les bulles aux couleurs des joueurs disent
 * qui a fait quoi.
 */
import { useEffect, useState } from 'react'
import type { CarnetVu, ElementCarnet, MarqueCarnet } from '@shared/carnetChasse'

type Etat = 'vide' | 'entoure' | 'barre'

const etatDe = (marques: MarqueCarnet[]): Etat =>
  !marques.length ? 'vide' : marques.some((m) => m.etat === 'entoure') ? 'entoure' : 'barre'

export function CarnetsJoueurs(): JSX.Element | null {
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

  if (!carnet || !carnet.elements.length) return null

  const marquesDe = (id: number): MarqueCarnet[] => carnet.marques.filter((m) => m.elementId === id)

  const pastille = (el: ElementCarnet): JSX.Element => {
    const marques = marquesDe(el.id)
    const etat = etatDe(marques)
    const dit = marques
      .map((m) => {
        const j = carnet.joueurs.find((p) => p.characterId === m.characterId)
        return `${j?.nom ?? '?'} : ${m.etat === 'entoure' ? 'entouré' : 'barré'}`
      })
      .join('\n')
    return (
      <li key={el.id} className={`crn-pas est-${etat}`} title={dit || 'Personne ne l’a marqué'}>
        <span className="crn-nom">{el.nom}</span>
        {marques.length ? (
          <span className="crn-qui">
            {marques.map((m) => {
              const j = carnet.joueurs.find((p) => p.characterId === m.characterId)
              return (
                <span key={m.characterId} className={`crn-bulle c-${j?.color ?? 'neutral'} est-${m.etat}`}>
                  {j?.initiales ?? '?'}
                </span>
              )
            })}
          </span>
        ) : null}
      </li>
    )
  }

  const groupe = (titre: string, els: ElementCarnet[]): JSX.Element | null => {
    if (!els.length) return null
    const touches = els.filter((e) => marquesDe(e.id).length).length
    return (
      <div className="crn-groupe">
        <span className="crn-genre">
          {titre}
          <span className="crn-genre-cpt">{touches ? `${touches} / ${els.length}` : els.length}</span>
        </span>
        <ul className="crn-nuage">{els.map(pastille)}</ul>
      </div>
    )
  }

  const etats = carnet.elements.map((e) => etatDe(marquesDe(e.id)))
  const entoures = etats.filter((e) => e === 'entoure').length
  const barres = etats.filter((e) => e === 'barre').length

  return (
    <section className="crn">
      <div className="pt-titre">
        <span className="eyebrow">Carnets</span>
        <span className="pt-cpt">
          {entoures || barres
            ? [entoures ? `${entoures} entouré${entoures > 1 ? 's' : ''}` : '', barres ? `${barres} barré${barres > 1 ? 's' : ''}` : '']
                .filter(Boolean)
                .join(' · ')
            : 'rien de marqué'}
        </span>
      </div>
      {groupe('Indices', carnet.elements.filter((e) => e.genre === 'indice'))}
      {groupe('Entités', carnet.elements.filter((e) => e.genre === 'entite'))}
    </section>
  )
}
