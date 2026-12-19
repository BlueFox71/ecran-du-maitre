/**
 * « Ajouter bonus et malus », depuis le Paravent : le même formulaire que sur
 * la fiche d'un pion, et les joueurs présents en boutons pour dire à qui il
 * s'applique — « la porte claque, −1 à tous les jets pour Léa et Tom ».
 * Chacun reçoit le sien sur sa fiche : il s'use à ses propres jets.
 */
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../store'
import { useEchap } from '../echap'
import { useFormModif } from './BonusMalus'

export function AjoutBonusMalus({ onClose }: { onClose: () => void }): JSX.Element {
  const s = useStore()
  const joueurs = s.characters.filter((c) => c.kind === 'pj' && c.present && !c.horsJeu)
  /* Les caracs de la fiche de la campagne, sinon celles du premier joueur. */
  const stats =
    s.sheet?.spec.stats ??
    s.templates.find((t) => t.id === joueurs[0]?.templateId)?.spec.stats ??
    []
  const [choisis, setChoisis] = useState<Set<number>>(() => new Set())
  const [envoi, setEnvoi] = useState(false)
  const form = useFormModif(stats, () => void appliquer())
  useEchap(onClose)

  const basculer = (id: number): void =>
    setChoisis((c) => {
      const n = new Set(c)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const tous = joueurs.length > 0 && joueurs.every((j) => choisis.has(j.id))

  async function appliquer(): Promise<void> {
    const m = form.modif()
    const cibles = joueurs.filter((j) => choisis.has(j.id))
    if (!m || !cibles.length || envoi) return
    setEnvoi(true)
    try {
      for (const c of cibles) {
        /* La fiche relue : un bonus posé entre-temps ailleurs n'est pas écrasé. */
        const frais = (await window.jdr.characters.get(c.id)) ?? c
        await window.jdr.characters.setModifs(c.id, [...(frais.data.modifs ?? []), { id: crypto.randomUUID(), ...m }])
      }
      await s.refreshCharacters()
      s.toast(`${m.valeur > 0 ? 'Bonus' : 'Malus'} « ${m.raison} » pour ${cibles.map((c) => c.name).join(', ')}.`)
      onClose()
    } finally {
      setEnvoi(false)
    }
  }

  return createPortal(
    <div className="scrim" onClick={onClose}>
      <div
        className="modal ajout-bm"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ajout-bm-titre"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h3 id="ajout-bm-titre">Ajouter bonus et malus</h3>
        </header>
        <div className="body">
          <div className="ajout-bm-qui">
            <span className="eyebrow">Pour qui</span>
            {joueurs.length ? (
              <div className="ajout-bm-joueurs">
                {joueurs.map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    className={`btn btn-sm${choisis.has(j.id) ? ' btn-on' : ''}`}
                    aria-pressed={choisis.has(j.id)}
                    onClick={() => basculer(j.id)}
                  >
                    {j.name}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setChoisis(tous ? new Set() : new Set(joueurs.map((j) => j.id)))}
                >
                  {tous ? 'Personne' : 'Tout le groupe'}
                </button>
              </div>
            ) : (
              <p className="note">Aucun joueur présent.</p>
            )}
          </div>
          <div className="dp-modif-neuf">{form.champs}</div>
        </div>
        <footer>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Annuler
          </button>
          <button
            type="button"
            className="btn btn-sm btn-brass"
            disabled={!choisis.size || envoi}
            onClick={() => void appliquer()}
          >
            Ajouter{choisis.size ? ` (${choisis.size})` : ''}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  )
}
