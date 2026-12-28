/**
 * La lampe UV dans Outils de chasse : un récapitulatif, pas l'endroit où l'on
 * pose. Les empreintes se posent sur le plan d'un lieu bâti (bloc « Lampe UV »
 * du mode plan) ; ici, on voit celles de la séance, plan par plan, ce que les
 * joueurs en savent, et l'on va au plan d'un clic. Plus la fiche de la lampe
 * à créer, et la galerie livrée à feuilleter.
 */
import { useCallback, useEffect, useState } from 'react'
import { styleMiroir, type EmpreinteDeSeance } from '@shared/empreintes'
import { useStore } from '../store'
import { ETAT, transposer } from '../components/Empreintes'

export function LampeUv({ visible }: { visible: boolean }): JSX.Element {
  const s = useStore()
  const [liste, setListe] = useState<EmpreinteDeSeance[]>([])
  const [galerie, setGalerie] = useState<{ fichier: string; url: string }[]>([])
  const [enCours, setEnCours] = useState<number | null>(null)
  const calqueRev = useStore((st) => st.display?.calqueRev)

  const relire = useCallback(() => void window.jdr.empreintes.seance().then(setListe), [])
  /* Relue en arrivant sur la case : les empreintes se posent ailleurs. */
  useEffect(() => {
    if (visible) relire()
  }, [visible, relire, calqueRev, s.session?.id])
  useEffect(() => {
    void window.jdr.empreintes.galerie().then(setGalerie)
    const off = window.jdr.empreintes.onAttente(relire)
    window.addEventListener('jdr:defait', relire)
    return () => {
      off()
      window.removeEventListener('jdr:defait', relire)
    }
  }, [relire])

  const allerAuPlan = (placeId: number): void => useStore.setState({ view: 'places', lieuARouvrir: placeId })
  const recacher = (id: number): void => void window.jdr.empreintes.juger(id, 'cache').then(relire)
  const photographier = (e: EmpreinteDeSeance): void => {
    setEnCours(e.id)
    void transposer(e)
      .catch((err) => console.error('[empreintes] photo', err))
      .finally(() => {
        setEnCours(null)
        relire()
      })
  }
  const ajouterLampe = (): void =>
    void window.jdr.empreintes
      .lampe()
      .then(() => s.toast('Objet « Lampe UV » créé, dans la page Objets'))
      .catch(() => s.toast('La lampe n’a pas pu être créée', true))

  /* Plan par plan, dans l'ordre où le serveur les rend (celui des lieux). */
  const plans: { placeId: number; nom: string; empreintes: EmpreinteDeSeance[] }[] = []
  for (const e of liste) {
    let p = plans.find((x) => x.placeId === e.placeId)
    if (!p) plans.push((p = { placeId: e.placeId, nom: e.plan, empreintes: [] }))
    p.empreintes.push(e)
  }
  const revelees = liste.filter((e) => e.etat !== 'cache').length

  return (
    <div className="uv-outil">
      <div className="uv-outil-actions">
        <button
          className="btn btn-sm"
          title="Crée la fiche « Lampe UV » dans les objets : en main, 5 m, faisceau de 30°, lumière UV"
          onClick={ajouterLampe}
        >
          Créer l’objet « Lampe UV »
        </button>
        <span className="snd-aide">
          Ou fais d’un objet existant une lampe UV : sa fiche, « Outil de chasse » → Lampe UV. Les empreintes se
          posent sur le plan d’un lieu construit : Lieux → le plan → onglet « Objets et PNJ », bloc « Lampe UV ».
        </span>
      </div>

      <section className="uv-outil-bloc">
        <span className="eyebrow">
          Empreintes de la séance
          {liste.length ? ` · ${liste.length}, dont ${revelees} révélée${revelees > 1 ? 's' : ''}` : ''}
        </span>
        {plans.length ? (
          plans.map((p) => (
            <div key={p.placeId} className="uv-outil-plan">
              <div className="uv-outil-plan-tete">
                <b>{p.nom}</b>
                <button className="btn btn-sm btn-ghost" onClick={() => allerAuPlan(p.placeId)}>
                  Ouvrir le plan
                </button>
              </div>
              <ul className="uv-liste">
                {p.empreintes.map((e) => (
                  <li key={e.id} className={`uv-ligne uv-${e.enAttente ? 'attente' : e.etat}`}>
                    {e.url ? (
                      <img className={`uv-vignette${e.etat === 'flou' ? ' flou' : ''}`} src={e.url} alt="" style={styleMiroir(e.miroir)} />
                    ) : (
                      <span className="uv-vignette vide" />
                    )}
                    <span className="uv-dit">
                      <b>{e.piece}</b>
                      <em>{e.enAttente ? 'En attente de ta décision' : ETAT[e.etat]}</em>
                    </span>
                    {e.etat !== 'cache' ? (
                      <span className="uv-gestes">
                        {e.photo != null && e.transposee ? (
                          <span className="uv-photo">Photo n°{e.photo}</span>
                        ) : (
                          <button
                            className="btn btn-sm btn-brass"
                            disabled={!e.url || enCours === e.id}
                            title="La photographier : elle part dans la pochette, à toute la table, onglet « Empreintes UV »"
                            onClick={() => photographier(e)}
                          >
                            {enCours === e.id ? 'Photo…' : 'Transposer à la pochette'}
                          </button>
                        )}
                        <button className="btn btn-sm btn-ghost" onClick={() => recacher(e.id)}>
                          Recacher
                        </button>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))
        ) : (
          <p className="snd-aide">Aucune empreinte posée dans cette séance.</p>
        )}
      </section>

      <section className="uv-outil-bloc">
        <span className="eyebrow">La galerie · {galerie.length} images</span>
        <div className="uv-outil-galerie">
          {galerie.map((g) => {
            const nom = g.fichier.replace(/\.[a-z]+$/i, '')
            return (
              <figure key={g.fichier} title={nom}>
                <img src={g.url} alt="" draggable={false} />
                <figcaption>{nom}</figcaption>
              </figure>
            )
          })}
        </div>
      </section>
    </div>
  )
}
