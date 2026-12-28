/**
 * Les empreintes UV, côté MJ.
 *
 * - `DemandesEmpreintes` : « Ana éclaire une empreinte — Cuisine ». Le MJ fait
 *   lancer le jet, puis tranche : Ne pas montrer, Flou, Net. La question suit
 *   le MJ partout, comme les portes. Flou ou Net, la photo part d'elle-même
 *   dans la pochette.
 * - `EmpreintesDuLieu` : dans le volet des objets du Paravent, les empreintes
 *   du lieu à l'écran, ce qu'on en a vu, et de quoi en faire une photo.
 */
import { useCallback, useEffect, useState } from 'react'
import { styleMiroir, type AlerteEmpreinte, type EmpreinteMj, type EtatEmpreinte } from '@shared/empreintes'
import { useStore } from '../store'

export function DemandesEmpreintes(): JSX.Element | null {
  const [alertes, setAlertes] = useState<AlerteEmpreinte[]>([])

  useEffect(() => {
    let vivant = true
    void window.jdr.empreintes.attentes().then((a) => vivant && setAlertes(a))
    const off = window.jdr.empreintes.onAttente(setAlertes)
    return () => {
      vivant = false
      off()
    }
  }, [])

  if (!alertes.length) return null
  /* Révélée floue ou nette, sa photo part aussitôt dans la pochette, à toute
     la table — ou y revient, si elle en avait été retirée ou recachée. */
  const juger = async (id: number, etat: EtatEmpreinte): Promise<void> => {
    await window.jdr.empreintes.juger(id, etat)
    if (etat === 'cache') return
    const e = (await window.jdr.empreintes.seance()).find((x) => x.id === id)
    if (!e) return
    try {
      await transposer(e)
      useStore.getState().toast('Photo de l’empreinte rangée dans la pochette')
    } catch (err) {
      console.error('[empreintes] photo', err)
      useStore.getState().toast('La photo n’a pas pu partir dans la pochette', true)
    }
  }

  return (
    <div className="pt-portes" role="region" aria-label="Empreintes trouvées à la lampe UV">
      {alertes.map((a) => (
        <div className="pt-porte uv-alerte" key={a.empreinteId} role="alert">
          {a.vignette ? <img className="uv-vignette" src={a.vignette} alt="" style={styleMiroir(a.miroir)} /> : null}
          <span className="pt-porte-dit">
            <b>{a.perso}</b> éclaire une empreinte — {a.piece}
          </span>
          <span className="pt-porte-choix">
            <button className="btn btn-sm btn-ghost" onClick={() => void juger(a.empreinteId, 'cache')}>
              Ne pas montrer
            </button>
            <button className="btn btn-sm" onClick={() => void juger(a.empreinteId, 'flou')}>
              Flou
            </button>
            <button className="btn btn-sm btn-brass" onClick={() => void juger(a.empreinteId, 'net')}>
              Net
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}

export const ETAT: Record<EtatEmpreinte, string> = { cache: 'Cachée', flou: 'Floue', net: 'Nette' }

/**
 * La photo d'une empreinte, comme on la prendrait sous la lampe : l'image sur
 * fond de nuit, sa lueur bleu-violet, floue si elle a été vue floue, et un
 * bandeau « Photo n°3 — Cuisine ». L'image est lue par `fetch` : dessinée
 * depuis une balise <img> du protocole jdr://, la toile refuserait de s'exporter.
 */
async function dessinerPhoto(url: string, flou: boolean, miroir: boolean, legende: string): Promise<Uint8Array> {
  const image = await createImageBitmap(await (await fetch(url)).blob())
  const L = 1024
  const BANDEAU = 156
  const toile = document.createElement('canvas')
  toile.width = L
  toile.height = L + BANDEAU
  const ctx = toile.getContext('2d')!
  ctx.fillStyle = '#0b0918'
  ctx.fillRect(0, 0, L, L + BANDEAU)
  const halo = ctx.createRadialGradient(L / 2, L / 2, L * 0.05, L / 2, L / 2, L * 0.62)
  halo.addColorStop(0, 'rgba(123, 92, 255, 0.28)')
  halo.addColorStop(1, 'rgba(123, 92, 255, 0)')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, L, L)
  const marge = 80
  const k = Math.min((L - 2 * marge) / image.width, (L - 2 * marge) / image.height)
  const w = image.width * k
  const h = image.height * k
  ctx.save()
  ctx.filter = `${flou ? 'blur(18px) ' : ''}drop-shadow(0 0 22px rgba(123, 92, 255, 0.9))`
  if (miroir) {
    ctx.translate(L, 0)
    ctx.scale(-1, 1)
  }
  ctx.drawImage(image, (L - w) / 2, (L - h) / 2, w, h)
  ctx.restore()
  ctx.fillStyle = '#f0e8d6'
  ctx.fillRect(0, L, L, BANDEAU)
  ctx.fillStyle = '#1b1530'
  ctx.font = '600 54px Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(legende, L / 2, L + BANDEAU / 2, L - 60)
  const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, 'image/png'))
  if (!blob) throw new Error('La photo n’a pas pu être dessinée')
  return new Uint8Array(await blob.arrayBuffer())
}

/** Photographier une empreinte révélée et la mettre dans la pochette, à toute la table. */
export async function transposer(e: EmpreinteMj): Promise<void> {
  if (!e.url) return
  const n = await window.jdr.empreintes.numero(e.id)
  if (!n) return
  const png = await dessinerPhoto(e.url, e.etat === 'flou', e.miroir, `Photo n°${n.photo} — ${n.piece}`)
  await window.jdr.empreintes.transposer(e.id, png)
}

/** Les empreintes du plan de ce lieu, relues quand elles changent. */
export function useEmpreintesDuLieu(placeId: number | null): { liste: EmpreinteMj[]; relire: () => void } {
  const [liste, setListe] = useState<EmpreinteMj[]>([])
  const calqueRev = useStore((s) => s.display?.calqueRev)
  const relire = useCallback(() => {
    void window.jdr.empreintes.duLieu(placeId).then(setListe)
  }, [placeId])
  useEffect(relire, [relire, calqueRev])
  useEffect(() => {
    const off = window.jdr.empreintes.onAttente(relire)
    window.addEventListener('jdr:defait', relire)
    return () => {
      off()
      window.removeEventListener('jdr:defait', relire)
    }
  }, [relire])
  return { liste, relire }
}

export function EmpreintesDuLieu({ placeId }: { placeId: number | null }): JSX.Element | null {
  const { liste, relire } = useEmpreintesDuLieu(placeId)
  const [enCours, setEnCours] = useState<number | null>(null)
  if (!liste.length) return null

  const recacher = (id: number): void => void window.jdr.empreintes.juger(id, 'cache').then(relire)
  const photographier = (e: EmpreinteMj): void => {
    setEnCours(e.id)
    void transposer(e)
      .catch((err) => console.error('[empreintes] photo', err))
      .finally(() => {
        setEnCours(null)
        relire()
      })
  }

  return (
    <section className="tb-salle uv-volet">
      <div className="tb-salle-tete">
        <b>Empreintes UV</b>
      </div>
      <ul className="uv-liste">
        {liste.map((e) => (
          <li key={e.id} className={`uv-ligne uv-${e.enAttente ? 'attente' : e.etat}`}>
            {e.url ? (
              <img className={`uv-vignette${e.etat === 'flou' ? ' flou' : ''}`} src={e.url} alt="" style={styleMiroir(e.miroir)} />
            ) : (
              <span className="uv-vignette vide" />
            )}
            <span className="uv-dit">
              <b>{e.piece}</b>
              <em>{e.enAttente ? 'En attente' : ETAT[e.etat]}</em>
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
    </section>
  )
}
