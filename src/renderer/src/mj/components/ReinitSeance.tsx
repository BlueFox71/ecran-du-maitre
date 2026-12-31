import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../store'
import { useEchap } from '../echap'
import { useSm } from '../santeMentale/etat'
import { useSurligneur } from '../surligneur'
import { PIONS_POSES } from './FicheDuLieu'
import { IconRecommencer } from './Icons'
import type { ChoixReinit } from '@shared/types'

/**
 * « Réinitialiser la séance » : on coche ce qu'on remet à son départ, et on
 * valide. Pour rejouer une séance, ou l'essayer seul avant la table. Un
 * Ctrl+Z rend tout ce qui est en base ; l'état de la santé mentale (chronos,
 * jets attendus), lui, ne vit qu'ici et ne revient pas.
 */
interface Case {
  k: keyof ChoixReinit
  nom: string
  aide: string
  /** Va au-delà de la séance ouverte : ça se dit, avant de cocher. */
  campagne?: boolean
  sm?: boolean
}
const GROUPES: { nom: string; cases: Case[] }[] = [
  {
    nom: 'Lieux et indices',
    cases: [
      { k: 'objets', nom: 'Ranger les objets', aide: 'À leur emplacement initial, de nouveau à trouver.' },
      { k: 'lieux', nom: 'Recacher les lieux', aide: 'Pas encore découverts, et le brouillard oublie tout.' },
      { k: 'nomsPieces', nom: 'Masquer les noms des pièces', aide: 'Ceux affichés sur le plan des joueurs.' },
      { k: 'portes', nom: 'Refermer les portes', aide: 'Fenêtres et murs à abattre aussi. Les verrous restent.' },
      { k: 'empreintes', nom: 'Recacher les empreintes UV', aide: 'Celles déjà révélées, floues ou nettes.' },
      { k: 'pochette', nom: 'Recacher la Pochette', aide: 'Sauf les documents montrés par défaut. Lus par personne.' },
      { k: 'mots', nom: 'Reprendre les mots secrets', aide: 'Retirés des portables, prêts à repartir.' }
    ]
  },
  {
    nom: 'Personnages',
    cases: [
      { k: 'jaugesPj', nom: 'Jauges des joueurs au maximum', aide: 'PV, santé mentale, chance…' },
      { k: 'jaugesPnj', nom: 'Jauges des PNJ au maximum', aide: 'Ceux de la séance et de la campagne.', campagne: true },
      { k: 'modifs', nom: 'Retirer les bonus et malus', aide: 'Ceux posés sur les fiches des joueurs.' },
      { k: 'pionsPj', nom: 'Retirer les pions des joueurs', aide: 'De tous les lieux. Ceux des PNJ restent.', campagne: true },
      { k: 'etatSm', nom: 'Effacer la santé mentale en cours', aide: 'Chronos, jets attendus, alertes, remèdes pris.', sm: true }
    ]
  },
  {
    nom: 'Jets et journaux',
    cases: [
      { k: 'journalJets', nom: 'Jets des joueurs', aide: 'Le journal de la séance ouverte.' },
      { k: 'jetsMj', nom: 'Jets MJ', aide: 'Ceux de « Jet de dés MJ ».' },
      { k: 'tiragesTables', nom: 'Tirages des tables de dés', aide: 'Et les « déjà sortis ». Les tables restent.' },
      { k: 'journalJauges', nom: 'Journal des jauges', aide: 'L’historique des fiches et de la santé mentale.', campagne: true }
    ]
  },
  {
    nom: 'Déroulé de la partie',
    cases: [
      { k: 'coches', nom: 'Tout décocher', aide: 'Moments joués, trame, fiches des lieux.' },
      { k: 'carnet', nom: 'Effacer le carnet des chasseurs', aide: 'Indices et entités marqués. L’entité choisie reste.' },
      { k: 'sons', nom: 'Réarmer les sons', aide: 'Ceux « une seule fois » déjà joués.', campagne: true },
      { k: 'surlignages', nom: 'Retirer les surlignages', aide: 'Tous ceux du Paravent.', campagne: true }
    ]
  }
]

const DEFAUT: ChoixReinit = {
  objets: true,
  jaugesPj: true,
  jaugesPnj: false,
  modifs: false,
  journalJauges: true,
  journalJets: true,
  jetsMj: true,
  tiragesTables: true,
  etatSm: true,
  surlignages: false,
  pionsPj: true,
  sons: true,
  mots: true,
  lieux: true,
  nomsPieces: true,
  portes: true,
  empreintes: true,
  pochette: true,
  coches: true,
  carnet: true
}

export function ReinitSeance({ onFerme }: { onFerme: () => void }): JSX.Element {
  const s = useStore()
  const smActif = s.reglages.sm.actif
  const [choix, setChoix] = useState<ChoixReinit>({ ...DEFAUT, etatSm: smActif })
  const [occupe, setOccupe] = useState(false)
  useEchap(onFerme)

  const groupes = GROUPES.map((g) => ({ ...g, cases: g.cases.filter((c) => !c.sm || smActif) }))
  const cases = groupes.flatMap((g) => g.cases)
  const nb = cases.filter((c) => choix[c.k]).length
  const poser = (lesquelles: Case[], v: boolean): void =>
    setChoix((x) => ({ ...x, ...Object.fromEntries(lesquelles.map((c) => [c.k, v])) }))

  const valider = async (): Promise<void> => {
    setOccupe(true)
    try {
      await window.jdr.seance.reinitialiser(choix)
      if (choix.etatSm) useSm.getState().remettreAZero()
      if (choix.surlignages) await useSurligneur.getState().charger()
      /* Le plan qu'on arrange dans Lieux relit ses pions. */
      if (choix.pionsPj) window.dispatchEvent(new Event(PIONS_POSES))
      if (choix.mots) s.setMots(await window.jdr.mots.list())
      await Promise.all([
        s.refreshCharacters(),
        s.refreshObjets(),
        s.refreshRolls(),
        s.refreshPlaces(),
        s.refreshTimeline(),
        s.refreshPochette()
      ])
      /* Fiches des lieux, trame, portes, empreintes, Pochette : chacun relit,
         comme après un Ctrl+Z. */
      window.dispatchEvent(new CustomEvent('jdr:defait'))
      s.annoncer('Séance réinitialisée — Ctrl+Z pour revenir en arrière.')
      onFerme()
    } catch (e) {
      console.error('[réinitialiser]', e)
      s.toast('La séance n’a pas pu être réinitialisée.', true)
      setOccupe(false)
    }
  }

  return createPortal(
    <div className="scrim par-dessus" onClick={onFerme}>
      <div
        className="modal reinit-seance"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rs-titre"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <IconRecommencer />
          <h3 id="rs-titre">Réinitialiser la séance</h3>
          <span className="rs-raccourcis">
            <button className="btn btn-ghost btn-sm" onClick={() => poser(cases, true)}>
              Tout
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => poser(cases, false)}>
              Rien
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setChoix({ ...DEFAUT, etatSm: smActif })}>
              Par défaut
            </button>
          </span>
        </header>
        <div className="body">
          <p className="rs-intro">
            Coche ce qui repart de zéro, le reste ne bouge pas. Ctrl+Z annule, sauf pour les sons, le brouillard
            {smActif ? ' et la santé mentale en cours' : ''}.
          </p>
          <div className="rs-groupes">
            {groupes.map((g) => {
              const n = g.cases.filter((c) => choix[c.k]).length
              return (
                <section className="rs-groupe" key={g.nom} aria-label={g.nom}>
                  <label className="rs-tete">
                    <input
                      type="checkbox"
                      checked={n === g.cases.length}
                      ref={(el) => {
                        if (el) el.indeterminate = n > 0 && n < g.cases.length
                      }}
                      onChange={() => poser(g.cases, n < g.cases.length)}
                      aria-label={`${g.nom} : tout cocher`}
                    />
                    <b>{g.nom}</b>
                    <span className="rs-compte">
                      {n}/{g.cases.length}
                    </span>
                  </label>
                  {g.cases.map((c) => (
                    <label key={c.k} className={`rs-case${choix[c.k] ? ' on' : ''}`}>
                      <input
                        type="checkbox"
                        checked={choix[c.k]}
                        onChange={(e) => poser([c], e.target.checked)}
                      />
                      <span>
                        <b>
                          {c.nom}
                          {c.campagne ? (
                            <i className="rs-portee" title="Va au-delà de la séance ouverte">
                              toute la campagne
                            </i>
                          ) : null}
                        </b>
                        <span className="rs-aide">{c.aide}</span>
                      </span>
                    </label>
                  ))}
                </section>
              )
            })}
          </div>
        </div>
        <footer>
          <span className="rs-bilan" role="status">
            {nb === 0 ? 'Rien de coché' : `${nb} sur ${cases.length} repart${nb > 1 ? 'ent' : ''} de zéro`}
          </span>
          <button className="btn" onClick={onFerme}>
            Annuler
          </button>
          <button className="btn btn-danger" disabled={nb === 0 || occupe} onClick={() => void valider()}>
            Réinitialiser
          </button>
        </footer>
      </div>
    </div>,
    document.body
  )
}
