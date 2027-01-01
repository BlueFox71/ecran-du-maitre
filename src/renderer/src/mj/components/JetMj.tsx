import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { templateOf, useStore } from '../store'
import { useEchap } from '../echap'
import { IconDie, IconRouage } from './Icons'
import { TapisDe } from './TapisDe'
import { ouvrirParametres } from './parametres/registre'
import { DE_SEUL, FACES_DES, modificateur, SANS_CARAC, signe } from '@shared/jet'
import { bonusDuJet, sommeBonus } from '@shared/modifs'
import { heureLocale } from '@shared/heure'
import type { Character, Roll } from '@shared/types'

/**
 * Le jet de dés du MJ, au Paravent.
 *
 * Le MJ choisit le dé, et s'il veut un PNJ de la séance et une de ses caracs ;
 * « Lancer », ou le dé jeté à la souris, fait tirer l'application. Le résultat tombe dans le mini-écran
 * sous le formulaire — le même d20 qu'au téléphone et à la table — et **nulle
 * part ailleurs** : ni l'écran des joueurs ni les téléphones ne le voient.
 * Le jet va au journal, marqué MJ, et les statistiques ne le comptent jamais.
 */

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
      faces: FACES_DES.includes(Number(c.faces)) ? Number(c.faces) : 20,
      pnjId: typeof c.pnjId === 'number' ? c.pnjId : null,
      caracKey: typeof c.caracKey === 'string' ? c.caracKey : null
    }
  } catch {
    return { faces: 20, pnjId: null, caracKey: null }
  }
}

interface Resultat {
  /** Sa ligne au journal. */
  id: number
  de: number
  bonus: number
  total: number
  faces: number
}

/** Le bouton de l'en-tête du Paravent. */
export function BoutonJetMj(): JSX.Element {
  const [ouvert, setOuvert] = useState(false)
  return (
    <>
      <button
        className={`btn btn-sm jet-mj-bouton${ouvert ? ' btn-on' : ''}`}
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
  /* Le dé roule : son résultat est connu, mais pas encore à dire. */
  const [route, setRoute] = useState(false)
  const jeterSeul = useRef<(() => void) | null>(null)

  useEchap(onClose)
  useEffect(() => localStorage.setItem(CLE, JSON.stringify(choix)), [choix])

  /* Les PNJ de la séance ouverte, ceux que montre « Fiches ». */
  const pnjs = useMemo(() => s.characters.filter((c) => c.kind === 'pnj' && !c.horsJeu), [s.characters])
  const pnj: Character | null = pnjs.find((c) => c.id === choix.pnjId) ?? null
  const caracs = useMemo(() => templateOf(s, pnj)?.spec.stats ?? [], [s, pnj])
  const deSeul = choix.caracKey === SANS_CARAC
  const carac = pnj && !deSeul ? caracs.find((c) => c.key === choix.caracKey) ?? caracs[0] ?? null : null

  const bonusDe = (key: string): number => {
    if (!pnj) return 0
    const st = caracs.find((x) => x.key === key) ?? null
    return modificateur(pnj.data.stats[key] ?? 10) + sommeBonus(bonusDuJet(pnj.data.modifs, s.objets, pnj.id, st))
  }
  const bonus = carac ? bonusDe(carac.key) : 0

  const tirer = async (): Promise<number> => {
    setRoute(true)
    setRes(null)
    try {
      const r = await window.jdr.rolls.mj(choix.faces, pnj?.id ?? null, carac?.key ?? null)
      setRes({ id: r.roll.id, de: r.de, bonus: r.bonus, total: r.total, faces: r.faces })
      void s.refreshRolls()
      if (pnj?.data.modifs?.length) void s.refreshCharacters()
      return r.de
    } catch (e) {
      setRoute(false)
      s.toast((e as Error).message, true)
      throw e
    }
  }

  /* À la corbeille du journal, d'où il se rappelle ; et s'il est encore sous les
     yeux, le mini-écran l'oublie aussi. */
  const retirer = async (id: number): Promise<void> => {
    try {
      await window.jdr.rolls.trash(id)
      setRes((r) => (r?.id === id ? null : r))
      await s.refreshRolls()
    } catch (e) {
      s.toast((e as Error).message, true)
    }
  }

  /* La liste attend que le dé soit posé : elle dirait le résultat avant lui. */
  const vus = useRef<Roll[]>([])
  if (!route) vus.current = s.rolls.filter((r) => r.mj).slice(0, 3)
  const derniers = vus.current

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
          <button
            className="pm-fermer jm-reglages"
            title="Couleur et décor du dé — ouvre les Paramètres"
            aria-label="Régler la couleur et le décor du dé"
            onClick={() => ouvrirParametres('mj', 'mj.de')}
          >
            <IconRouage />
          </button>
        </header>
        <div className="body">
          <div className="jr-bloc">
            <span className="eyebrow">Dé</span>
            <div className="jr-opts" role="radiogroup" aria-label="Dé">
              {FACES_DES.map((f) => (
                <label key={f} className="jr-opt">
                  <input
                    type="radio"
                    name="jm-de"
                    checked={choix.faces === f}
                    disabled={route}
                    onChange={() => {
                      setChoix((c) => ({ ...c, faces: f }))
                      setRes(null)
                    }}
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
                  <label className="jr-opt" title="Le dé nu : ni modificateur, ni bonus, ni malus">
                    <input
                      type="radio"
                      name="jm-carac"
                      checked={deSeul}
                      onChange={() => setChoix((c) => ({ ...c, caracKey: SANS_CARAC }))}
                    />
                    <span className="t">{DE_SEUL}</span>
                  </label>
                </div>
              )}
            </div>
          ) : null}

          <div className="jm-lancer">
            <span className="jm-formule">
              1d{choix.faces}
              {bonus ? ` ${signe(bonus)}` : ''}
              {pnj ? ` · ${pnj.name}${carac ? `, ${carac.code?.trim() || carac.label}` : ''}` : ''}
            </span>
            <button className="btn btn-c" onClick={() => jeterSeul.current?.()} aria-disabled={route} autoFocus>
              <IconDie />
              Lancer
            </button>
          </div>

          {/* Le mini-écran : le dé attend là, y roule, s'y pose — et nulle part ailleurs. */}
          <TapisDe
            faces={choix.faces}
            tire={res?.de ?? null}
            couleur={pnj?.color}
            seul={jeterSeul}
            tirer={tirer}
            onPose={() => setRoute(false)}
          >
            {res ? (
              <div className={`jm-total${route ? '' : ' on'}`} aria-live="polite">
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
            ) : route ? null : (
              <p className="jm-attente">Attrape le dé avec la souris et lance-le, ou clique sur « Lancer ».</p>
            )}
          </TapisDe>

          {/* Toujours trois lignes : une de plus à l'arrivée du dé recentrait la fenêtre sous lui. */}
          <div className="jr-derniers">
            <span className="eyebrow">Derniers jets MJ</span>
            {derniers.map((r) => (
              <div className={`jr-ligne c-${r.characterColor ?? 'neutral'}`} key={r.id}>
                <span className="h">{heureLocale(r.at)}</span>
                <span className="t" title={r.detail ?? ''}>
                  {(r.characterName ? `${r.characterName} · ${r.label}` : r.label) + ' · ' + r.formula}
                </span>
                <b className="n">{r.result}</b>
                <button
                  className="btn btn-sm"
                  onClick={() => void retirer(r.id)}
                  disabled={route}
                  title="Supprimer ce jet — il reste dans la corbeille des Jets de dés"
                  aria-label={`Supprimer ce jet : ${r.formula}, ${r.result}`}
                >
                  ✕
                </button>
              </div>
            ))}
            {Array.from({ length: 3 - derniers.length }, (_, i) => (
              <div className="jr-ligne jm-vide" key={`vide${i}`} aria-hidden="true">
                <span className="t">{i === 0 && !derniers.length ? 'Aucun jet pour l’instant.' : '\u00a0'}</span>
              </div>
            ))}
          </div>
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
