import { Curseur } from '../briques'
import { useSons } from '../../../sons'
import { useStore } from '../../../store'
import { essayer } from '../../../bruitages'
import { DEMARCHES } from '@shared/bruitages'
import type { Reglage } from '../registre'

/* ============================================================
   Sons — le niveau et le déclenchement, en direct comme au pupitre
   ============================================================ */

export const reglages: Reglage[] = [
  {
    id: 'direct.sons.general',
    rubrique: 'sons',
    nom: 'Volume général des sons',
    aide: 'Les sons posés sur les cartes et les bruitages.',
    mots: ['volume', 'général', 'niveau', 'bruitages'],
    direct: true,
    Cmd: function SonsGeneral() {
      const general = useSons((x) => x.regie?.general ?? 0.8)
      return (
        <Curseur
          label="Volume général des sons"
          valeur={general * 100}
          min={0}
          max={100}
          volume
          texte={(v) => `${v} %`}
          onPoser={(v) => void window.jdr.regieSon.regler({ general: v / 100 })}
        />
      )
    }
  },
  {
    id: 'direct.sons.auto',
    rubrique: 'sons',
    nom: 'Déclenchement auto',
    aide: 'Coupé : rien ne part tout seul, les sons posés attendent ton feu vert.',
    mots: ['automatique', 'déclencheur', 'feu vert', 'zones', 'proche'],
    direct: true,
    Cmd: function SonsAuto() {
      const auto = useSons((x) => x.regie?.auto ?? true)
      return (
        <input
          type="checkbox"
          aria-label="Déclenchement auto"
          checked={auto}
          onChange={(e) => void window.jdr.regieSon.regler({ auto: e.target.checked })}
        />
      )
    }
  },
  {
    id: 'bruitages.volume',
    rubrique: 'sons',
    nom: 'Volume des bruitages de la table',
    aide: 'Le d20 qui tombe, les portes, les pas des pions — sous le volume général.',
    mots: ['bruitages', 'dé', 'porte', 'pas', 'volume'],
    Cmd: function BruitagesVolume() {
      const s = useStore()
      return (
        <Curseur
          label="Volume des bruitages de la table"
          valeur={s.reglages.bruitages.volume * 100}
          min={0}
          max={100}
          volume
          texte={(v) => `${v} %`}
          onPoser={(v) => void s.poserReglage('bruitages.volume', v / 100)}
        />
      )
    }
  },
  {
    id: 'bruitages.des',
    rubrique: 'sons',
    nom: 'Bruit du d20',
    aide: 'Le dé qu’un joueur lance depuis son téléphone claque en tombant sur l’écran de la table.',
    mots: ['bruitages', 'dé', 'd20', 'jet', 'lancer'],
    Cmd: function BruitagesDes() {
      const s = useStore()
      return (
        <>
          <input
            type="checkbox"
            aria-label="Bruit du d20"
            checked={s.reglages.bruitages.des}
            onChange={(e) => void s.poserReglage('bruitages.des', e.target.checked)}
          />
          <button className="btn btn-sm btn-ghost" onClick={() => essayer('de')}>
            Écouter
          </button>
        </>
      )
    }
  },
  {
    id: 'bruitages.portes',
    rubrique: 'sons',
    nom: 'Bruit des portes',
    aide: 'Une porte du lieu à l’écran grince en s’ouvrant et claque en se fermant — que ce soit toi ou un joueur qui la pousse.',
    mots: ['bruitages', 'porte', 'ouvrir', 'fermer', 'grincement'],
    Cmd: function BruitagesPortes() {
      const s = useStore()
      return (
        <>
          <input
            type="checkbox"
            aria-label="Bruit des portes"
            checked={s.reglages.bruitages.portes}
            onChange={(e) => void s.poserReglage('bruitages.portes', e.target.checked)}
          />
          <button className="btn btn-sm btn-ghost" onClick={() => essayer('porte-ouvre')}>
            Ouvrir
          </button>
          <button className="btn btn-sm btn-ghost" onClick={() => essayer('porte-ferme')}>
            Fermer
          </button>
        </>
      )
    }
  },
  {
    id: 'bruitages.pas',
    rubrique: 'sons',
    nom: 'Bruit des pas',
    aide: 'Un pion qui marche fait entendre ses pas. Sa démarche (normale, talons, bottes…) se choisit au clic droit sur le pion.',
    mots: ['bruitages', 'pas', 'marche', 'pion', 'talons', 'bottes', 'démarche'],
    Cmd: function BruitagesPas() {
      const s = useStore()
      return (
        <>
          <input
            type="checkbox"
            aria-label="Bruit des pas"
            checked={s.reglages.bruitages.pas}
            onChange={(e) => void s.poserReglage('bruitages.pas', e.target.checked)}
          />
          <select
            aria-label="Écouter une démarche"
            value=""
            onChange={(e) => e.target.value && essayer(e.target.value as (typeof DEMARCHES)[number]['id'])}
          >
            <option value="">Écouter…</option>
            {DEMARCHES.filter((d) => d.id !== 'aucun').map((d) => (
              <option key={d.id} value={d.id}>
                {d.nom}
              </option>
            ))}
          </select>
        </>
      )
    }
  }
]
