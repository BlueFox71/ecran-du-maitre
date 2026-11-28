/**
 * Outils de chasse (ex-« Simulation Objets ») — le matériel du chasseur de fantômes, essayé à part
 * avant d'aller sur la carte : l'EMF, le thermomètre, la Spirit Box, la planche
 * de spiritisme, le tarot, le livre d'écriture, la lampe UV.
 *
 * Un petit menu en tête, un bouton par objet (sa photo, son nom) ; on n'en
 * voit qu'un à la fois. Les autres restent montés, cachés : changer d'objet
 * ne vide pas le livre ni n'éteint le thermomètre.
 *
 * Les objets du menu sont pour le MJ seul : rien n'en part vers l'écran ni
 * les portables. La liste des appareils en jeu, en tête, montre ceux que les
 * joueurs ont en main ou ont posés ; en prendre le contrôle change ce que
 * lisent leurs téléphones et ce qu'affiche la table.
 */
import { useEffect, useMemo, useState } from 'react'
import { entitesParOutil, type ElementCarnet } from '@shared/carnetChasse'
import { useGrimoire } from '../chasse/grimoire'
import { Emf } from './Emf'
import { AppareilsDuParavent } from '../components/AppareilsDuParavent'
import { Livre } from '../chasse/Livre'
import { Thermometre } from '../chasse/Thermometre'
import { SpiritBox } from '../chasse/SpiritBox'
import { Planche } from '../chasse/Planche'
import { Tarot } from '../chasse/Tarot'
import { LampeUv } from '../chasse/LampeUv'
import imageEmf from '../../assets/chasse/emf.png'
import imageThermometre from '../../assets/chasse/thermometre.png'
import imageLivre from '../../assets/chasse/livre.jpg'
import imageSpirit from '../../assets/chasse/spirit-box.png'
import imagePlanche from '../../assets/chasse/planche.jpg'
import imageTarot from '../../assets/chasse/tarot-hante/17-la-lune.jpg'
import imageLampeUv from '../../assets/chasse/lampe-uv.png'

type IdObjet = 'emf' | 'thermometre' | 'spirit' | 'planche' | 'tarot' | 'livre' | 'uv'

const OBJETS: { id: IdObjet; nom: string; image?: string; aide: string }[] = [
  {
    id: 'emf',
    nom: 'EMF',
    image: imageEmf,
    aide: 'Plus le niveau monte, plus les LED s’allument et plus le son s’emballe.'
  },
  {
    id: 'thermometre',
    nom: 'Thermomètre',
    image: imageThermometre,
    aide: 'Choisis une température : l’écran la rejoint en douceur.'
  },
  {
    id: 'spirit',
    nom: 'Spirit Box',
    image: imageSpirit,
    aide: 'La radio balaie les fréquences ; tape ce que l’esprit répond, sa voix passe dans le grésillement.'
  },
  {
    id: 'planche',
    nom: 'Planche',
    image: imagePlanche,
    aide: 'Clique une case ou tape une lettre : la goutte glisse jusqu’à elle.'
  },
  {
    id: 'tarot',
    nom: 'Tarot',
    image: imageTarot,
    aide: 'Choisis les cartes : elles se retournent sur le tapis, leur texte dessous.'
  },
  {
    id: 'livre',
    nom: 'Livre d’écriture',
    image: imageLivre,
    aide: 'Tape ce que le fantôme écrit : une main invisible le trace au crayon.'
  },
  {
    id: 'uv',
    nom: 'Lampe UV',
    image: imageLampeUv,
    aide: 'Les empreintes de la séance, plan par plan : ce que les joueurs en ont vu, et leur photo pour la pochette.'
  }
]

const CLE_OBJET = 'simulation.objet'

function objetEnregistre(): IdObjet {
  try {
    const v = localStorage.getItem(CLE_OBJET)
    if (OBJETS.some((o) => o.id === v)) return v as IdObjet
  } catch {
    /* sans stockage, on ouvre le premier */
  }
  return OBJETS[0].id
}

export function SimulationObjets(): JSX.Element {
  const [choisi, setChoisi] = useState<IdObjet>(objetEnregistre)
  const [{ elements, grimoire }, appliquer] = useGrimoire()
  const entites = elements.filter((e) => e.genre === 'entite')
  const parOutil = useMemo(() => entitesParOutil(elements, grimoire), [elements, grimoire])
  /* La lampe UV n'est pas (encore) un outil du carnet : aucune entité ne s'y rattache. */
  const entitesDe = (id: IdObjet): ElementCarnet[] => (id === 'uv' ? [] : parOutil[id])
  const basculerEntite = (id: number): void => {
    const deja = grimoire.choisies.includes(id)
    appliquer(
      window.jdr.carnetChasse.choisir(deja ? grimoire.choisies.filter((c) => c !== id) : [...grimoire.choisies, id])
    )
  }

  useEffect(() => {
    try {
      localStorage.setItem(CLE_OBJET, choisi)
    } catch {
      /* rien de grave */
    }
  }, [choisi])

  const contenu: Record<IdObjet, JSX.Element> = {
    emf: <Emf />,
    thermometre: <Thermometre />,
    spirit: <SpiritBox />,
    planche: <Planche visible={choisi === 'planche'} />,
    tarot: <Tarot />,
    livre: <Livre />,
    uv: <LampeUv visible={choisi === 'uv'} />
  }

  return (
    <section className="view simu-vue">
      <div className="vhead">
        <div>
          <h2>Outils de chasse</h2>
          <p>
            Le matériel des chasseurs de fantômes, à essayer et à régler pour toi seul. Les appareils
            en jeu, eux, sont ceux des joueurs : en prendre le contrôle change ce que montrent leurs
            portables et l’écran.
          </p>
        </div>
      </div>

      {/* Les appareils en jeu, avec les mêmes commandes que dans le panneau
          Objets du Paravent : la main sur l'EMF et le thermomètre, les textes
          de la spirit box et du livre, la goutte de la planche, le tarot. */}
      {/* Les entités de la séance : chaque outil dit ensuite lesquelles il
          révèle, d'après le grimoire des Paramètres › Carnet. */}
      {entites.length ? (
        <div className="simu-entites" role="group" aria-label="Entités de la séance">
          <span className="simu-entites-titre">Entités</span>
          <div className="simu-entites-liste">
            {entites.map((e) => {
              const on = grimoire.choisies.includes(e.id)
              return (
                <button key={e.id} className={`tag${on ? ' on' : ''}`} aria-pressed={on} onClick={() => basculerEntite(e.id)}>
                  {e.nom}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}

      <div className="simu-appareils">
        <AppareilsDuParavent apercuIci />
      </div>

      <nav className="simu-menu" aria-label="Objets à simuler">
        {OBJETS.map((o) => (
          <button
            key={o.id}
            className={`simu-menu-objet${o.id === choisi ? ' on' : ''}`}
            aria-pressed={o.id === choisi}
            onClick={() => setChoisi(o.id)}
          >
            {o.image ? (
              <img src={o.image} alt="" draggable={false} className={`simu-vignette v-${o.id}`} />
            ) : (
              <span className="simu-vignette-icone" aria-hidden>
                {/* Une radio et ses ondes, en attendant la photo. */}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                  <rect x="5" y="8" width="14" height="13" rx="2" />
                  <rect x="8" y="11" width="8" height="3" rx="0.5" />
                  <circle cx="12" cy="17.5" r="1.6" />
                  <path d="M15 8 18 3" />
                  <path d="M20 5.5a4 4 0 0 1 1 3" />
                </svg>
              </span>
            )}
            <span>{o.nom}</span>
            {entitesDe(o.id).length ? (
              <span className="simu-menu-tags">
                {entitesDe(o.id).map((e) => (
                  <span key={e.id} className="tag c-brass">
                    {e.nom}
                  </span>
                ))}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {OBJETS.map((o) => (
        <article key={o.id} className={`simu-case simu-${o.id}`} hidden={o.id !== choisi}>
          <header>
            <h3>
              {o.nom}
              {entitesDe(o.id).map((e) => (
                <span key={e.id} className="tag c-brass simu-tag-titre">
                  {e.nom}
                </span>
              ))}
            </h3>
            <p>{o.aide}</p>
          </header>
          {contenu[o.id]}
        </article>
      ))}
    </section>
  )
}
