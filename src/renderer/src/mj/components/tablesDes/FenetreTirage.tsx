import { useEffect, useRef, useState } from 'react'
import { useStore } from '../../store'
import { useEchap } from '../../echap'
import { IconDie } from '../Icons'
import { TapisDe } from '../TapisDe'
import type { ResultatTirage, TableDes } from '@shared/tablesDes'

/** Le temps de lire le résultat ; ensuite la table, derrière, le garde sous les yeux. */
const FERMETURE_MS = 2000

/**
 * Lancer sur une table de dés : au bouton ou à la souris, puis la fenêtre se
 * ferme d'elle-même. La lecture n'apprend le résultat (`montrer`) qu'une fois
 * le dé posé — ou tout de suite si on ferme pendant qu'il roule : le tirage est
 * fait, il ne doit pas se perdre.
 */
export function FenetreTirage({
  table,
  tirer,
  montrer,
  onClose
}: {
  table: TableDes
  tirer: () => Promise<ResultatTirage>
  montrer: (r: ResultatTirage) => void
  onClose: () => void
}): JSX.Element {
  const [res, setRes] = useState<ResultatTirage | null>(null)
  const [enRoute, setEnRoute] = useState(false)
  const [fini, setFini] = useState(false)
  const seul = useRef<(() => void) | null>(null)
  const attente = useRef<ResultatTirage | null>(null)
  const ouverte = useRef(true)
  const rappels = useRef({ montrer, onClose })
  rappels.current = { montrer, onClose }

  useEchap(onClose)
  const livrer = (): void => {
    if (attente.current) rappels.current.montrer(attente.current)
    attente.current = null
  }
  useEffect(() => {
    ouverte.current = true
    return () => {
      ouverte.current = false
      livrer()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    if (!fini) return
    const t = setTimeout(() => rappels.current.onClose(), FERMETURE_MS)
    return () => clearTimeout(t)
  }, [fini])

  return (
    <div className="scrim" onClick={onClose}>
      <div
        className="modal jet-mj"
        role="dialog"
        aria-modal="true"
        aria-labelledby="td-tirage-titre"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <h3 id="td-tirage-titre">{table.nom}</h3>
          <p className="jm-sous">Table de dés, pour toi seul.</p>
        </header>
        <div className="body">
          <TapisDe
            faces={table.faces}
            tire={res?.n ?? null}
            inactif={fini}
            seul={seul}
            tirer={async () => {
              setEnRoute(true)
              try {
                const r = await tirer()
                attente.current = r
                if (ouverte.current) setRes(r)
                else livrer()
                return r.n
              } catch (e) {
                setEnRoute(false)
                useStore.getState().toast((e as Error).message, true)
                throw e
              }
            }}
            onPose={() => {
              setEnRoute(false)
              setFini(true)
              livrer()
            }}
          >
            {res ? (
              <div className={`jm-total${fini ? ' on' : ''}`} aria-live="polite">
                <b className="num">{res.n}</b>
                <span className="td-tirage-ligne">{res.ligne?.titre ?? `Aucune ligne pour ${res.n}`}</span>
              </div>
            ) : enRoute ? null : (
              <p className="jm-attente">Attrape le dé avec la souris et lance-le, ou clique sur « Lancer ».</p>
            )}
          </TapisDe>
        </div>
        <footer>
          <button className="btn" onClick={onClose}>
            Fermer
          </button>
          {/* `aria-disabled` : grisé pour de bon, il perdrait le focus, donc Espace. */}
          <button
            className="btn btn-c"
            onClick={() => (fini || enRoute ? undefined : seul.current?.())}
            aria-disabled={fini || enRoute}
            autoFocus
          >
            <IconDie />
            Lancer le d{table.faces}
          </button>
        </footer>
      </div>
    </div>
  )
}
