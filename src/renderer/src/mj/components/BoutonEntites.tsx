/**
 * « Entités », dans la barre du Paravent : les entités de la séance — celles
 * choisies en tête d'« Outils de chasse » —, chacune avec son comportement et
 * ses indices, tels que les Paramètres › Carnet les notent. De quoi jouer le
 * fantôme sans quitter la scène. Pour le MJ seul : rien n'en part ailleurs.
 */
import { useEffect, useRef, useState } from 'react'
import { useGrimoire } from '../chasse/grimoire'
import { useEchap } from '../echap'

export function BoutonEntites(): JSX.Element {
  const [{ elements, grimoire }] = useGrimoire()
  /* Comme « Affichage » : une fenêtre fixe sous le bouton, pour passer
     par-dessus ce qui rogne. */
  const [ouvert, setOuvert] = useState<{ gauche: number; haut: number } | null>(null)
  const zone = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ouvert) return
    const dehors = (e: MouseEvent): void => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(null)
    }
    window.addEventListener('mousedown', dehors)
    return () => window.removeEventListener('mousedown', dehors)
  }, [ouvert])
  useEchap(() => setOuvert(null), !!ouvert)

  const nomDe = new Map(elements.map((e) => [e.id, e.nom]))
  const comportementDe = new Map(grimoire.comportements.map((c) => [c.entiteId, c.texte]))
  const ordreIndice = new Map(elements.filter((e) => e.genre === 'indice').map((e, i) => [e.id, i]))
  const presentes = elements.filter((e) => e.genre === 'entite' && grimoire.choisies.includes(e.id))
  const indicesDe = (id: number): string[] =>
    grimoire.liens
      .filter((l) => l.entiteId === id && nomDe.has(l.indiceId))
      .sort((a, b) => (ordreIndice.get(a.indiceId) ?? 0) - (ordreIndice.get(b.indiceId) ?? 0))
      .map((l) => nomDe.get(l.indiceId)!)

  const LARGEUR = 340

  return (
    <div className="aff" ref={zone}>
      <button
        className={`btn btn-sm barre-teinte bt-prune${ouvert ? ' btn-on' : ''}`}
        aria-expanded={!!ouvert}
        onClick={(e) => {
          if (ouvert) return setOuvert(null)
          const r = e.currentTarget.getBoundingClientRect()
          /* Calée sur le bord droit du bouton, sans sortir de la fenêtre. */
          setOuvert({
            gauche: Math.max(8, Math.min(r.right - LARGEUR, window.innerWidth - LARGEUR - 8)),
            haut: r.bottom + 6
          })
        }}
        title="Les entités de la séance : comportement et indices"
      >
        Entités ▾
      </button>
      {ouvert ? (
        <div
          className="aff-pop ent-pop"
          role="dialog"
          aria-label="Entités de la séance"
          style={{ left: ouvert.gauche, top: ouvert.haut, width: LARGEUR }}
        >
          {presentes.length ? (
            presentes.map((e) => {
              const indices = indicesDe(e.id)
              const texte = comportementDe.get(e.id)
              return (
                <section key={e.id} className="ent-fiche">
                  <b className="ent-nom">{e.nom}</b>
                  {texte ? (
                    <p className="ent-comportement">{texte}</p>
                  ) : (
                    <p className="ent-vide">Aucun comportement noté.</p>
                  )}
                  {indices.length ? (
                    <div className="ent-indices">
                      {indices.map((n) => (
                        <span key={n} className="tag c-brass">
                          {n}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="ent-vide">Aucun indice coché.</p>
                  )}
                </section>
              )
            })
          ) : (
            <p className="ent-vide">
              Aucune entité choisie pour cette séance. Choisis-les en tête d’« Outils de chasse ».
            </p>
          )}
        </div>
      ) : null}
    </div>
  )
}
