import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { templateOf, useStore } from '../store'
import { useEchap } from '../echap'
import { D20 } from '../../shared/D20'
import { IconDie } from './Icons'
import { modificateur, signe } from '@shared/jet'
import { bonusDuJet, sommeBonus } from '@shared/modifs'
import { heureLocale } from '@shared/heure'
import type { Character } from '@shared/types'

/**
 * Le jet de dés du MJ, au Paravent.
 *
 * Le MJ choisit le dé, et s'il veut un PNJ de la séance et une de ses caracs ;
 * « Lancer » fait tirer l'application. Le résultat tombe dans le mini-écran
 * sous le formulaire — le même d20 qu'au téléphone et à la table — et **nulle
 * part ailleurs** : ni l'écran des joueurs ni les téléphones ne le voient.
 * Le jet va au journal, marqué MJ, et les statistiques ne le comptent jamais.
 */

const FACES_MJ = [4, 6, 8, 10, 12, 20, 100]
const CLE = 'paravent.jetMj'

interface Choix {
  faces: number
  pnjId: number | null
  caracKey: string | null
}

const lireChoix = (): Choix => {
  try {
    const c = JSON.parse(localStorage.getItem(CLE) ?? '{}') as Partial<Choix>
    return {
      faces: FACES_MJ.includes(Number(c.faces)) ? Number(c.faces) : 20,
      pnjId: typeof c.pnjId === 'number' ? c.pnjId : null,
      caracKey: typeof c.caracKey === 'string' ? c.caracKey : null
    }
  } catch {
    return { faces: 20, pnjId: null, caracKey: null }
  }
}

interface Resultat {
  de: number
  bonus: number
  total: number
  faces: number
  couleur: string | null
  coup: number
}

/** Le bouton de la barre d'outils du Paravent. */
export function BoutonJetMj(): JSX.Element {
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <button
        className={`btn btn-sm${ouvert ? ' btn-on' : ''}`}
        onClick={() => setOuvert(true)}
        title="Lancer un dé pour toi seul — avec ou sans la carac d’un PNJ. Jamais montré aux joueurs, hors statistiques"
      >
        <IconDie />
        Jet de dés MJ
      </button>
      {/* Dans le body, comme la fenêtre d'attente : posée dans la barre, elle
          hériterait de ses boutons sans fond. */}
      {ouvert ? createPortal(<FenetreJetMj onClose={() => setOuvert(false)} />, document.body) : null}
    </>
  )
}

function FenetreJetMj({ onClose }: { onClose: () => void }): JSX.Element {
  const s = useStore()
  const [choix, setChoix] = useState<Choix>(lireChoix)
  const [res, setRes] = useState<Resultat | null>(null)
  const [pose, setPose] = useState(false)
  const [enVol, setEnVol] = useState(false)

  useEchap(onClose)
  useEffect(() => localStorage.setItem(CLE, JSON.stringify(choix)), [choix])

  /* Les PNJ de la séance ouverte, ceux que montre « Fiches ». */
  const pnjs = useMemo(() => s.characters.filter((c) => c.kind === 'pnj' && !c.horsJeu), [s.characters])
  const pnj: Character | null = pnjs.find((c) => c.id === choix.pnjId) ?? null
  const caracs = useMemo(() => templateOf(s, pnj)?.spec.stats ?? [], [s, pnj])
  const carac = pnj ? caracs.find((c) => c.key === choix.caracKey) ?? caracs[0] ?? null : null

  const bonusDe = (key: string): number => {
    if (!pnj) return 0
    const st = caracs.find((x) => x.key === key) ?? null
    return modificateur(pnj.data.stats[key] ?? 10) + sommeBonus(bonusDuJet(pnj.data.modifs, s.objets, pnj.id, st))
  }
  const bonus = carac ? bonusDe(carac.key) : 0

  const lancer = async (): Promise<void> => {
    if (enVol) return
    setEnVol(true)
    try {
      const r = await window.jdr.rolls.mj(choix.faces, pnj?.id ?? null, carac?.key ?? null)
      setPose(false)
      setRes((avant) => ({
        de: r.de,
        bonus: r.bonus,
        total: r.total,
        faces: r.faces,
        couleur: pnj?.color ?? null,
        coup: (avant?.coup ?? 0) + 1
      }))
      await s.refreshRolls()
      if (pnj?.data.modifs?.length) await s.refreshCharacters()
    } finally {
      setEnVol(false)
    }
  }

  const derniers = s.rolls.filter((r) => r.mj).slice(0, 3)

  return (
    <div className="scrim" onClick={onClose}>
      <div
        className="modal jet-mj"
        role="dialog"
        aria-modal="true"
        aria-labelledby="jet-mj-titre"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h3 id="jet-mj-titre">Jet de dés MJ</h3>
          <p className="jm-sous">Pour toi seul : jamais à l’écran des joueurs, hors statistiques.</p>
        </header>
        <div className="body">
          <div className="jr-bloc">
            <span className="eyebrow">Dé</span>
            <div className="jr-opts" role="radiogroup" aria-label="Dé">
              {FACES_MJ.map((f) => (
                <label key={f} className="jr-opt">
                  <input
                    type="radio"
                    name="jm-de"
                    checked={choix.faces === f}
                    onChange={() => setChoix((c) => ({ ...c, faces: f }))}
                  />
                  <span className="t">d{f}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="jr-bloc">
            <span className="eyebrow">PNJ</span>
            <select
              className="jm-pnj"
              value={pnj?.id ?? ''}
              onChange={(e) =>
                setChoix((c) => ({ ...c, pnjId: e.target.value ? Number(e.target.value) : null }))
              }
              aria-label="PNJ"
            >
              <option value="">Aucun PNJ — sans modificateur</option>
              {pnjs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {pnjs.length === 0 ? <p className="rien">Aucun PNJ dans cette séance.</p> : null}
          </div>

          {pnj ? (
            <div className="jr-bloc">
              <span className="eyebrow">Caractéristique</span>
              {caracs.length === 0 ? (
                <p className="rien">Sa fiche n’a aucune caractéristique.</p>
              ) : (
                <div className="jr-opts jr-caracs" role="radiogroup" aria-label="Caractéristique">
                  {caracs.map((x) => (
                    <label key={x.key} className="jr-opt" title={x.label}>
                      <input
                        type="radio"
                        name="jm-carac"
                        checked={x.key === carac?.key}
                        onChange={() => setChoix((c) => ({ ...c, caracKey: x.key }))}
                      />
                      <span className="t">{x.code?.trim() || x.label}</span>
                      <b className="v">{signe(bonusDe(x.key))}</b>
                    </label>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <div className="jm-lancer">
            <span className="jm-formule">
              1d{choix.faces}
              {bonus ? ` ${signe(bonus)}` : ''}
              {pnj && carac ? ` · ${pnj.name}, ${carac.code?.trim() || carac.label}` : ''}
            </span>
            <button className="btn btn-c" onClick={() => void lancer()} disabled={enVol} autoFocus>
              <IconDie />
              Lancer
            </button>
          </div>

          {/* Le mini-écran : le dé tombe ici, et nulle part ailleurs. */}
          <div className="jm-ecran" aria-live="polite">
            {res ? (
              <>
                <div className={`jm-de c-${res.couleur ?? 'neutral'}${res.couleur ? '' : ' jm-or'}`}>
                  <D20 key={res.coup} valeur={res.de} faces={res.faces} onPose={() => setPose(true)} />
                </div>
                <div className={`jm-total${pose ? ' on' : ''}`}>
                  {res.bonus ? (
                    <>
                      <span className="num">
                        {res.de} {signe(res.bonus)} =
                      </span>{' '}
                      <b className="num">{res.total}</b>
                    </>
                  ) : (
                    <b className="num">{res.total}</b>
                  )}
                  <small>d{res.faces}</small>
                </div>
              </>
            ) : (
              <p className="jm-attente">Choisis le dé, puis lance : il tombera ici.</p>
            )}
          </div>

          {derniers.length ? (
            <div className="jr-derniers">
              <span className="eyebrow">Derniers jets MJ</span>
              {derniers.map((r) => (
                <div className={`jr-ligne c-${r.characterColor ?? 'neutral'}`} key={r.id}>
                  <span className="h">{heureLocale(r.at)}</span>
                  <span className="t" title={r.detail ?? ''}>
                    {(r.characterName ? `${r.characterName} · ${r.label}` : r.label) + ' · ' + r.formula}
                  </span>
                  <b className="n">{r.result}</b>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <footer>
          <button className="btn" onClick={onClose}>
            Fermer
          </button>
        </footer>
      </div>
    </div>
  )
}
