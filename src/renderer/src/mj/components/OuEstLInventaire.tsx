import { useEffect, useMemo, useRef, useState } from 'react'
import { itemById, useStore } from '../store'
import { useEchap } from '../echap'
import { urlAsset } from '../construction/images'
import { IconSearch } from './Icons'
import type { Inventaire, MeubleDuPlan } from '@shared/types'

type Dit = MeubleDuPlan & { dit: string }

const simple = (t: string): string =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

type Tri = 'nom' | 'position'
/* Le dernier tri choisi, gardé d'une ouverture à l'autre. */
let dernierTri: Tri = 'nom'

const parNom = (a: Dit, b: Dit): number => a.dit.localeCompare(b.dit, 'fr', { numeric: true })
/**
 * De gauche à droite ; à peu près à la même hauteur de colonne (2 % du plan),
 * de haut en bas — sinon le point sauterait d'un bout à l'autre pour un cheveu.
 */
const parPosition = (a: MeubleDuPlan, b: MeubleDuPlan): number =>
  Math.floor(a.x * 50) - Math.floor(b.x * 50) || a.y - b.y

/** Plusieurs chaises dans la même salle : on les numérote, de gauche à droite. */
function nommer(meubles: MeubleDuPlan[]): Dit[] {
  const cle = (m: MeubleDuPlan): string => `${m.lieu}|${m.nom}`
  const combien = new Map<string, number>()
  for (const m of meubles) combien.set(cle(m), (combien.get(cle(m)) ?? 0) + 1)
  const rang = new Map<string, number>()
  return [...meubles].sort(parPosition).map((m) => {
    const n = (rang.get(cle(m)) ?? 0) + 1
    rang.set(cle(m), n)
    return { ...m, dit: combien.get(cle(m))! > 1 ? `${m.nom} (${n})` : m.nom }
  })
}

/**
 * Où se trouve l'inventaire : partout, ou dans un objet du plan — le camion
 * garé, la malle.
 */
export function OuEstLInventaire({
  inv,
  onChoisir
}: {
  inv: Inventaire
  onChoisir: (meubleId: string | null) => void
}): JSX.Element {
  const [meubles, setMeubles] = useState<Dit[] | null>(null)
  const [ouvert, setOuvert] = useState(false)
  /* Relus à l'ouverture : un objet a pu être posé ou déplacé entre-temps. */
  useEffect(() => {
    let vif = true
    window.jdr.objets
      .meublesDuPlan()
      .then((m) => vif && setMeubles(nommer(m)))
      .catch((e) => {
        console.error('[inventaire] objets du plan', e)
        if (vif) setMeubles([])
      })
    return () => void (vif = false)
  }, [inv.id, ouvert])

  const lie = inv.meubleId ? meubles?.find((m) => m.id === inv.meubleId) : undefined
  const perdu = !!inv.meubleId && !!meubles && !lie
  return (
    <div className="inv-ou">
      <div className="inv-ou-ligne">
        <span>
          {!inv.meubleId ? (
            inv.aFouiller ? <b className="inv-ou-perdu">Choisis le meuble : sans lui, personne ne peut le fouiller.</b> : 'Accessible partout'
          ) : (
            <>
              {inv.aFouiller ? 'Le meuble :' : 'Accessible à côté de :'} <b>{lie ? `${lie.dit} — ${lie.lieu}` : perdu ? 'un objet disparu' : '…'}</b>
            </>
          )}
        </span>
        <button className="btn btn-sm" disabled={!meubles?.length} onClick={() => setOuvert(true)}>
          {inv.meubleId ? 'Changer…' : 'Relier à un objet du plan…'}
        </button>
        {inv.meubleId && !inv.aFouiller ? (
          <button className="btn btn-ghost btn-sm" onClick={() => onChoisir(null)}>
            Rendre accessible partout
          </button>
        ) : null}
      </div>
      {perdu ? (
        <p className="inv-ou-perdu">Cet objet n’est plus sur le plan : aucun joueur ne peut y accéder.</p>
      ) : meubles?.length === 0 ? (
        <p className="inv-aide">Aucun plan construit dans cette séance : rien à quoi le relier.</p>
      ) : null}
      {ouvert && meubles ? (
        <ChoixSurLePlan
          titre={`Où se trouve « ${inv.nom} » ?`}
          nom={inv.nom}
          choisiId={inv.meubleId}
          meubles={meubles}
          onClose={() => setOuvert(false)}
          onChoisir={(m) => {
            setOuvert(false)
            onChoisir(m.id)
          }}
        />
      ) : null}
    </div>
  )
}

/** Choisir sur le plan le meuble que les joueurs pourront fouiller. */
export function ChoisirMeubleAFouiller({
  onClose,
  onChoisir
}: {
  onClose: () => void
  onChoisir: (m: MeubleDuPlan) => void
}): JSX.Element | null {
  const toast = useStore((s) => s.toast)
  const [meubles, setMeubles] = useState<Dit[] | null>(null)
  useEffect(() => {
    let vif = true
    window.jdr.objets
      .meublesDuPlan()
      .then((m) => {
        if (!vif) return
        if (m.length) return setMeubles(nommer(m))
        toast('Aucun plan construit dans cette séance : pas de meuble à fouiller.', true)
        onClose()
      })
      .catch((e) => {
        console.error('[fouille] meubles du plan', e)
        if (!vif) return
        toast('Les meubles du plan n’ont pas pu être lus.', true)
        onClose()
      })
    return () => void (vif = false)
  }, [])
  return meubles ? (
    <ChoixSurLePlan
      titre="Quel meuble peut-on fouiller ?"
      nom=""
      choisiId={null}
      meubles={meubles}
      onClose={onClose}
      onChoisir={onChoisir}
    />
  ) : null
}

/**
 * La liste des objets à gauche, le plan à droite : l'objet survolé — ou atteint
 * au clavier — y porte un point rouge. Un clic le choisit.
 */
function ChoixSurLePlan({
  titre: question,
  nom: nomCherche,
  choisiId,
  meubles,
  onClose,
  onChoisir
}: {
  titre: string
  /** Les meubles de ce nom sont proposés d'abord. */
  nom: string
  choisiId: string | null
  meubles: Dit[]
  onClose: () => void
  onChoisir: (m: Dit) => void
}): JSX.Element {
  const items = useStore((s) => s.allItems)
  const [mot, setMot] = useState('')
  const [tri, setTri] = useState<Tri>(dernierTri)
  const trier = (t: Tri): void => {
    dernierTri = t
    setTri(t)
    liste.current?.scrollTo({ top: 0 })
  }
  const [vuId, setVuId] = useState<string | null>(choisiId)
  const liste = useRef<HTMLDivElement>(null)
  useEchap(onClose)

  /* Ceux qui portent le nom de l'inventaire d'abord ; puis lieu par lieu. Par
     position, on parcourt le plan : personne n'y passe devant son tour. */
  const groupes = useMemo(() => {
    const m = simple(mot)
    const gardes = meubles
      .filter((x) => !m || simple(`${x.dit} ${x.lieu}`).includes(m))
      .sort(tri === 'nom' ? parNom : parPosition)
    const nom = simple(nomCherche)
    const proposes = tri === 'nom' && nom.length > 2 ? gardes.filter((x) => simple(x.nom).includes(nom)) : []
    const parLieu = new Map<string, Dit[]>()
    for (const x of gardes)
      if (!proposes.includes(x)) parLieu.set(x.lieu, [...(parLieu.get(x.lieu) ?? []), x])
    return [
      ...(proposes.length ? [{ titre: 'Proposé', liste: proposes, propose: true }] : []),
      ...[...parLieu].map(([titre, l]) => ({ titre, liste: l, propose: false }))
    ]
  }, [meubles, mot, tri, nomCherche])

  const premier = groupes[0]?.liste[0] ?? null
  const vu = meubles.find((m) => m.id === vuId) ?? null
  /* Rien de survolé encore : on montre au moins un plan, sans point. */
  const plan = vu ?? premier ?? meubles[0]
  const carte = itemById(items, plan?.mapItemId ?? null)

  /* Flèches haut et bas : d'une ligne à l'autre, depuis la recherche aussi. */
  const auClavier = (e: React.KeyboardEvent): void => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const lignes = [...(liste.current?.querySelectorAll<HTMLButtonElement>('.cp-ligne') ?? [])]
    if (!lignes.length) return
    e.preventDefault()
    const i = lignes.indexOf(document.activeElement as HTMLButtonElement)
    const j = i < 0 ? 0 : i + (e.key === 'ArrowDown' ? 1 : -1)
    if (j < 0) e.currentTarget.querySelector('input')?.focus()
    else lignes[Math.min(j, lignes.length - 1)].focus()
  }

  return (
    <div className="scrim" onClick={onClose}>
      <div
        className="modal choix-plan"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cp-titre"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={auClavier}
      >
        <header>
          <h3 id="cp-titre">{question}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Fermer
          </button>
        </header>
        <div className="cp-corps">
          <div className="cp-gauche">
            <label className="cp-cherche">
              <IconSearch />
              <input
                autoFocus
                type="search"
                value={mot}
                placeholder="Chercher un objet…"
                aria-label="Chercher un objet du plan"
                onChange={(e) => setMot(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && mot.trim() && premier) onChoisir(premier)
                }}
              />
            </label>
            <div className="cp-tri" role="radiogroup" aria-label="Trier les objets">
              <button role="radio" aria-checked={tri === 'nom'} onClick={() => trier('nom')}>
                A-Z
              </button>
              <button
                role="radio"
                aria-checked={tri === 'position'}
                onClick={() => trier('position')}
                title="De gauche à droite sur le plan"
              >
                Position
              </button>
            </div>
            <div className="cp-liste" ref={liste}>
              {groupes.map((g) => (
                <section key={(g.propose ? '*' : '') + g.titre}>
                  <h4>{g.titre}</h4>
                  {g.liste.map((m) => (
                    <button
                      key={m.id}
                      className={`cp-ligne${m.id === vuId ? ' vu' : ''}`}
                      aria-current={m.id === choisiId || undefined}
                      onMouseEnter={() => setVuId(m.id)}
                      onFocus={() => setVuId(m.id)}
                      onClick={() => onChoisir(m)}
                    >
                      <span className="cp-vig">
                        {m.asset ? <img src={urlAsset(m.asset)} alt="" loading="lazy" draggable={false} /> : null}
                      </span>
                      <span className="cp-nom">{m.dit}</span>
                      {m.id === choisiId ? <span className="cp-note">choisi</span> : null}
                      {g.propose && m.id !== choisiId ? <span className="cp-note">{m.lieu}</span> : null}
                    </button>
                  ))}
                </section>
              ))}
              {!premier ? <p className="inv-aide">Aucun objet ne porte ce nom.</p> : null}
            </div>
          </div>
          <div className="cp-droite">
            <p className="cp-lieu">{vu ? `${vu.dit} — ${vu.lieu}` : (plan?.lieu ?? '')}</p>
            <div className="cp-cadre">
              {carte?.url ? (
                <div
                  className="cp-plan"
                  style={{ ['--ratio' as string]: carte.width && carte.height ? carte.width / carte.height : 1.6 }}
                >
                  <img src={carte.url} alt={`Plan de ${plan.lieu}`} draggable={false} />
                  {vu ? (
                    <span
                      key={vu.id}
                      className="cp-point"
                      style={{ left: `${vu.x * 100}%`, top: `${vu.y * 100}%` }}
                    />
                  ) : null}
                </div>
              ) : (
                <p className="inv-aide">Ce lieu n’a pas d’image de plan.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
