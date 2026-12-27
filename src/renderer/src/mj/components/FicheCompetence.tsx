/**
 * La fiche d'une compétence, telle que le joueur la parcourt sur son
 * téléphone : son image, ce qu'elle permet, le jet qu'elle demande (d20 + une
 * caractéristique, contre un seuil), et ce que la réussite apporte — un texte
 * à lire, un bonus posé tout seul sur la fiche, ou les deux.
 *
 * Elle écrit dans le brouillon de la fiche de campagne : rien n'est gardé
 * avant « Enregistrer la compétence » ou « Appliquer à la campagne ».
 *
 * Ctrl+V colle une image du presse-papiers : elle va dans le dossier
 * « Compétences » de la campagne, au nom de la compétence.
 */
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { itemById, useStore } from '../store'
import { useEchap } from '../echap'
import { useCollageImage } from '../collageImage'
import { ChoixDansArbre } from './ChoixDansArbre'
import { IconImage } from './Icons'
import { signe } from '@shared/jet'
import { exigenceDe } from '@shared/preparation'
import type { DureeModif } from '@shared/modifs'
import type { ReussiteCompetence, SkillSpec, StatSpec } from '@shared/types'

type Genre = 'prochain' | 'jets' | 'tours' | 'retrait'

const DUREES: { k: Genre; l: string }[] = [
  { k: 'prochain', l: 'Prochain jet' },
  { k: 'jets', l: 'Nombre de jets' },
  { k: 'tours', l: 'Nombre de tours' },
  { k: 'retrait', l: 'Jusqu’au retrait' }
]

const genreDe = (d: DureeModif): Genre =>
  d.genre === 'retrait' ? 'retrait' : d.genre === 'jets' && d.reste === 1 ? 'prochain' : d.genre

function duree(g: Genre, n: number): DureeModif {
  if (g === 'retrait') return { genre: 'retrait' }
  if (g === 'prochain') return { genre: 'jets', reste: 1 }
  return { genre: g, reste: Math.max(1, Math.round(n) || 1) }
}

type Bonus = NonNullable<ReussiteCompetence['bonus']>

export function FicheCompetence({
  sk,
  stats,
  onChange,
  onClose,
  onEnregistrer
}: {
  sk: SkillSpec
  stats: StatSpec[]
  onChange: (patch: Partial<SkillSpec>) => void
  onClose: () => void
  /** Écrire la fiche de la campagne tout de suite, et refermer cette fiche. */
  onEnregistrer: () => void | Promise<void>
}): JSX.Element {
  const s = useStore()
  const [choixImage, setChoixImage] = useState(false)
  useEchap(onClose, !choixImage)

  const image = itemById(s.allItems, sk.imageItemId ?? null)
  const reussite = sk.reussite ?? {}
  const bonus = reussite.bonus ?? null
  const nom = exigenceDe(sk, stats).nom
  const colle = useCollageImage({
    actif: !choixImage,
    nom: sk.label.trim() || 'Compétence',
    dossier: 'Compétences',
    onImage: (id) => onChange({ imageItemId: id })
  })

  const poserReussite = (patch: Partial<ReussiteCompetence>): void =>
    onChange({ reussite: { ...reussite, ...patch } })
  const poserBonus = (patch: Partial<Bonus>): void =>
    poserReussite({
      bonus: { caracKey: null, valeur: 2, duree: { genre: 'jets', reste: 1 }, ...bonus, ...patch }
    })

  const sansJet = !sk.caracKey || sk.seuil == null

  return createPortal(
    <div className="scrim fcp-scrim" onClick={onClose}>
      <div
        className="modal fiche-comp"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fiche-comp-titre"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h3 id="fiche-comp-titre">Fiche compétence — {nom}</h3>
        </header>
        <div className="body">
          <div className="fcp-haut">
            <button
              type="button"
              className="fcp-image"
              onClick={() => setChoixImage(true)}
              disabled={colle}
              title="Choisir l’image dans la bibliothèque — ou Ctrl+V pour coller une image copiée"
            >
              {image?.url ? (
                <img src={image.poster ?? image.url} alt="" draggable={false} />
              ) : (
                <span>
                  <IconImage />
                  {colle ? 'Collage…' : 'Choisir une image'}
                  {colle ? null : <small className="fcp-coller">ou Ctrl+V pour la coller</small>}
                </span>
              )}
            </button>
            <div className="field fcp-description">
              <label htmlFor="fcp-nom">Nom</label>
              <input
                id="fcp-nom"
                className="input"
                type="text"
                value={sk.label}
                onChange={(e) => onChange({ label: e.target.value })}
                spellCheck={false}
                autoFocus
              />
              <label htmlFor="fcp-desc">Description — ce que la compétence est, son récit</label>
              <textarea
                id="fcp-desc"
                rows={4}
                value={sk.description ?? ''}
                placeholder="Se déplacer sans bruit, se fondre dans l’ombre…"
                onChange={(e) => onChange({ description: e.target.value })}
              />
              <label htmlFor="fcp-effet">Effet — ce qu’elle fait en jeu</label>
              <textarea
                id="fcp-effet"
                rows={3}
                value={sk.effet ?? ''}
                placeholder="Relance un jet de discrétion raté, une fois par scène."
                onChange={(e) => onChange({ effet: e.target.value })}
              />
              {image ? (
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange({ imageItemId: null })}>
                  Retirer l’image
                </button>
              ) : null}
            </div>
          </div>

          <section className="fcp-bloc">
            <span className="eyebrow">Le jet</span>
            <div className="fcp-ligne">
              <span>d20 +</span>
              <select
                className="input"
                value={sk.caracKey ?? ''}
                onChange={(e) => onChange({ caracKey: e.target.value || null })}
                aria-label="Caractéristique du jet"
              >
                <option value="">— pas de jet —</option>
                {stats.map((st) => (
                  <option key={st.key} value={st.key}>
                    {st.label}
                  </option>
                ))}
              </select>
              <span>réussi sur</span>
              <input
                className="input n"
                type="number"
                min={1}
                value={sk.seuil ?? ''}
                placeholder="14"
                onChange={(e) => onChange({ seuil: e.target.value === '' ? null : Math.round(Number(e.target.value)) })}
                aria-label="Seuil de réussite"
              />
              <span>ou plus</span>
            </div>
            <div className="fcp-ligne">
              <span>Utilisations par séance</span>
              <input
                className="input n"
                type="number"
                min={1}
                value={sk.usagesParSeance ?? ''}
                placeholder="∞"
                disabled={sansJet}
                onChange={(e) => {
                  const n = Math.round(Number(e.target.value))
                  onChange({ usagesParSeance: e.target.value === '' || !(n > 0) ? null : n })
                }}
                aria-label="Utilisations par séance"
              />
              <span className="fcp-aide">vide : sans limite</span>
            </div>
            {sansJet ? (
              <p className="note">
                Sans caractéristique ni seuil, le joueur lit la fiche mais ne peut pas l’utiliser.
              </p>
            ) : sk.usagesParSeance ? (
              <p className="note">
                Chaque jet en consomme une, réussi ou raté. Pour en rendre une, clique sur «&nbsp;+1&nbsp;» sur
                la carte de la compétence, dans la fiche du joueur ; une nouvelle séance repart à {sk.usagesParSeance}.
              </p>
            ) : null}
          </section>

          <section className="fcp-bloc">
            <span className="eyebrow">Si c’est réussi</span>
            <div className="field">
              <label htmlFor="fcp-reussite">Ce que le joueur lit sous « Réussi » (facultatif)</label>
              <textarea
                id="fcp-reussite"
                rows={2}
                value={reussite.texte ?? ''}
                placeholder="Les cartes te répondent."
                onChange={(e) => poserReussite({ texte: e.target.value })}
              />
            </div>
            <label className="fcp-case">
              <input
                type="checkbox"
                checked={!!bonus}
                onChange={(e) => (e.target.checked ? poserBonus({}) : poserReussite({ bonus: null }))}
              />
              Poser un bonus sur sa fiche
            </label>
            {bonus ? (
              <div className="fcp-ligne">
                <button
                  type="button"
                  className="btn btn-sm btn-ico"
                  onClick={() => poserBonus({ valeur: bonus.valeur - 1 === 0 ? -1 : bonus.valeur - 1 })}
                  aria-label="Moins"
                >
                  −
                </button>
                <b className={`num v ${bonus.valeur > 0 ? 'plus' : 'moins'}`}>{signe(bonus.valeur)}</b>
                <button
                  type="button"
                  className="btn btn-sm btn-ico"
                  onClick={() => poserBonus({ valeur: bonus.valeur + 1 === 0 ? 1 : bonus.valeur + 1 })}
                  aria-label="Plus"
                >
                  +
                </button>
                <select
                  className="input"
                  value={bonus.caracKey ?? ''}
                  onChange={(e) => poserBonus({ caracKey: e.target.value || null })}
                  aria-label="Sur quel jet"
                >
                  <option value="">Tous les jets</option>
                  {stats.map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.label}
                    </option>
                  ))}
                </select>
                <select
                  className="input"
                  value={genreDe(bonus.duree)}
                  onChange={(e) =>
                    poserBonus({
                      duree: duree(e.target.value as Genre, 'reste' in bonus.duree ? bonus.duree.reste : 2)
                    })
                  }
                  aria-label="Combien de temps"
                >
                  {DUREES.map((d) => (
                    <option key={d.k} value={d.k}>
                      {d.l}
                    </option>
                  ))}
                </select>
                {genreDe(bonus.duree) === 'jets' || genreDe(bonus.duree) === 'tours' ? (
                  <input
                    className="input n"
                    type="number"
                    min={2}
                    value={'reste' in bonus.duree ? bonus.duree.reste : 2}
                    onChange={(e) => poserBonus({ duree: duree(genreDe(bonus.duree), Number(e.target.value)) })}
                    aria-label="Combien"
                  />
                ) : null}
              </div>
            ) : null}
            <p className="note">
              Le bonus se pose au nom de « {nom} » à chaque réussite ; tu le retrouves dans ses bonus et
              malus, où tu peux l’enlever.
            </p>
          </section>
        </div>
        <footer>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Fermer
          </button>
          <button type="button" className="btn btn-sm btn-brass" onClick={() => void onEnregistrer()}>
            Enregistrer la compétence
          </button>
        </footer>
      </div>

      {choixImage ? (
        <div onClick={(e) => e.stopPropagation()}>
          <ChoixDansArbre
            titre={`Image — ${nom}`}
            icone={<IconImage />}
            kinds={['image']}
            rendu="vignettes"
            courant={sk.imageItemId ?? null}
            sansLibelle="Pas d’image"
            onPick={(id) => {
              setChoixImage(false)
              onChange({ imageItemId: id })
            }}
            onClose={() => setChoixImage(false)}
          />
        </div>
      ) : null}
    </div>,
    document.body
  )
}
