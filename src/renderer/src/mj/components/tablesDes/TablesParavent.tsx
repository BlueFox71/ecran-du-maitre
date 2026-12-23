import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../../store'
import { ouvrirParametres } from '../parametres/registre'
import { heureLocale } from '@shared/heure'
import type { ContenuDes, LigneTable, ResultatTirage, TableDes, TirageDes, TypeEffet } from '@shared/tablesDes'
import { Effet, Note, PastilleCouleur } from './Effet'
import { FenetreTirage } from './FenetreTirage'
import { D20 } from '../../../shared/D20'

/**
 * Les tables de dés au Paravent — pour le MJ seul : rien ne part vers l'écran
 * des joueurs ni vers les téléphones. Le fil (colonne étroite) choisit la
 * table ; la lecture lance et montre le résultat. Les deux lisent le même état,
 * tenu par `useTablesParavent`, appelé une fois par le Paravent.
 */

const CLE_TABLE = 'paravent.tableDes'
const CLE_SANS_REPETITION = 'paravent.tableDes.sansRepetition'

const lireNombre = (cle: string): number | null => {
  const v = Number(localStorage.getItem(cle))
  return Number.isFinite(v) && v > 0 ? v : null
}

export interface EtatTables {
  contenu: ContenuDes
  types: TypeEffet[]
  tirages: TirageDes[]
  table: TableDes | null
  choisir: (id: number) => void
  dernier: ResultatTirage | null
  sansRepetition: boolean
  setSansRepetition: (v: boolean) => void
  /** La fenêtre où le dé se lance. */
  enLance: boolean
  setEnLance: (v: boolean) => void
  /** Tire et note ; la lecture ne le montre qu'à `montrer`, le dé une fois posé. */
  tirer: () => Promise<ResultatTirage>
  montrer: (r: ResultatTirage) => void
  effacer: () => Promise<void>
  /** Monte à chaque tirage : un dé neuf, qui brille. */
  coup: number
}

export function useTablesParavent(actif: boolean): EtatTables {
  const sid = useStore((s) => s.session?.id ?? null)
  const [contenu, setContenu] = useState<ContenuDes>({ groupes: [], tables: [] })
  const [types, setTypes] = useState<TypeEffet[]>([])
  const [tirages, setTirages] = useState<TirageDes[]>([])
  const [tableId, setTableId] = useState<number | null>(() => lireNombre(CLE_TABLE))
  const [dernier, setDernier] = useState<ResultatTirage | null>(null)
  const [coup, setCoup] = useState(0)
  const [sansRepetition, setSR] = useState(() => localStorage.getItem(CLE_SANS_REPETITION) !== '0')

  const relire = useCallback(() => {
    void window.jdr.tablesDes.listTypes().then(setTypes)
    if (sid === null) {
      setContenu({ groupes: [], tables: [] })
      setTirages([])
      return
    }
    void window.jdr.tablesDes.contenu(sid).then(setContenu)
    void window.jdr.tablesDes.tirages(sid).then(setTirages)
  }, [sid])

  useEffect(relire, [relire])
  /* Une autre séance : le dernier résultat était le sien. */
  useEffect(() => setDernier(null), [sid])
  useEffect(() => {
    const f = (): void => relire()
    window.addEventListener('jdr:tables-des', f)
    window.addEventListener('jdr:defait', f)
    return () => {
      window.removeEventListener('jdr:tables-des', f)
      window.removeEventListener('jdr:defait', f)
    }
  }, [relire])

  const table = contenu.tables.find((t) => t.id === tableId) ?? contenu.tables[0] ?? null
  const choisir = (id: number): void => {
    setTableId(id)
    localStorage.setItem(CLE_TABLE, String(id))
    setDernier(null)
  }
  const setSansRepetition = (v: boolean): void => {
    setSR(v)
    localStorage.setItem(CLE_SANS_REPETITION, v ? '1' : '0')
  }

  const [enLance, setEnLance] = useState(false)
  const tirer = async (): Promise<ResultatTirage> => {
    if (!table) throw new Error('Aucune table de dés.')
    return window.jdr.tablesDes.tirer(table.id, sansRepetition)
  }
  const montrer = (r: ResultatTirage): void => {
    setDernier(r)
    setCoup((c) => c + 1)
    setContenu((c) => ({ ...c, tables: c.tables.map((t) => (t.id === r.table.id ? r.table : t)) }))
    setTirages((l) => (l.some((x) => x.id === r.tirage.id) ? l : [r.tirage, ...l].slice(0, 60)))
  }

  const effacer = async (): Promise<void> => {
    if (sid === null) return
    await window.jdr.tablesDes.effacerTirages(sid)
    setTirages([])
    setContenu((c) => ({ ...c, tables: c.tables.map((t) => ({ ...t, sortis: [] })) }))
  }

  /* Espace ouvre la fenêtre du dé (et l'y lance, son bouton ayant le focus), tant que l'onglet est ouvert et qu'on n'écrit nulle part. */
  useEffect(() => {
    if (!actif || !table) return
    const f = (e: KeyboardEvent): void => {
      if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      const el = document.activeElement as HTMLElement | null
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return
      /* Une fenêtre ouverte par-dessus (paramètres, confirmation) garde ses touches. */
      if (document.querySelector('.scrim')) return
      e.preventDefault()
      setEnLance(true)
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [actif, table])

  return { contenu, types, tirages, table, choisir, dernier, sansRepetition, setSansRepetition, enLance, setEnLance, tirer, montrer, effacer, coup }
}

/* ---------------- le fil : choisir la table ---------------- */

export function FilTables({ e }: { e: EtatTables }): JSX.Element {
  if (e.contenu.tables.length === 0)
    return (
      <div className="fil">
        <p className="vide">Aucune table de dés pour cette séance.</p>
        <button className="btn btn-sm" onClick={() => ouvrirParametres('tables')}>
          Préparer les tables
        </button>
      </div>
    )
  return (
    <div className="fil td-fil">
      {e.contenu.groupes.map((g) => {
        const siennes = e.contenu.tables.filter((t) => t.groupeId === g.id)
        if (siennes.length === 0) return null
        return (
          <div className="td-fil-groupe" key={g.id}>
            <span className="eyebrow">{g.nom}</span>
            <div className="td-chips">
              {siennes.map((t) => (
                <button
                  key={t.id}
                  className={`td-chip${e.table?.id === t.id ? ' on' : ''}`}
                  aria-pressed={e.table?.id === t.id}
                  onClick={() => e.choisir(t.id)}
                >
                  {t.nom}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ---------------- la lecture : lancer, lire ---------------- */

const plage = (l: LigneTable): string => (l.de === l.a ? String(l.de) : `${l.de}–${l.a}`)

export function LectureTable({ e }: { e: EtatTables }): JSX.Element {
  const [voir, setVoir] = useState(false)
  const poste = useStore((s) => s.poste)
  const t = e.table
  if (!t)
    return (
      <div className="vide-grand">
        Aucune table de dés.
        <br />
        Prépare-les dans les Paramètres › Tables de dés.
      </div>
    )
  const r = e.dernier && e.dernier.table.id === t.id ? e.dernier : null
  const typesVus = e.types.filter((ty) =>
    e.contenu.tables.some((x) => x.lignes.some((l) => l.effets.some((ef) => ef.typeId === ty.id)))
  )

  return (
    <>
      {e.enLance
        ? createPortal(
            <FenetreTirage table={t} tirer={e.tirer} montrer={e.montrer} onClose={() => e.setEnLance(false)} />,
            document.body
          )
        : null}
      <header className="lect-head">
        <div>
          <span className="eyebrow">table de dés · pour toi seul</span>
          <h3 className="display">{t.nom}</h3>
        </div>
      </header>
      <div className="lect-body td-lecture">
        {t.note.trim() ? (
          <div className="td-note">
            <Note texte={t.note} />
          </div>
        ) : null}

        <div className="td-lancer">
          <button className="btn btn-brass td-bouton" onClick={(x) => {
              x.currentTarget.blur()
              e.setEnLance(true)
            }} title="Espace">
            Lancer le d{t.faces}
          </button>
          <label className="td-opt">
            <input
              type="checkbox"
              checked={e.sansRepetition}
              onChange={(x) => {
                e.setSansRepetition(x.target.checked)
                /* Le focus rendu : sinon la prochaine Espace cocherait la case au lieu de lancer. */
                x.currentTarget.blur()
              }}
            />
            Pas deux fois le même
          </label>
          <button
            className="btn btn-sm btn-ghost"
            onClick={(x) => {
              setVoir(!voir)
              x.currentTarget.blur()
            }}
          >
            {voir ? 'Cacher la table' : 'Voir la table'}
          </button>
        </div>

        <div className="td-resultat">
          {/* Le dé qu'on vient de lancer, posé : il a déjà roulé dans la fenêtre. */}
          <div className="td-de" aria-live="polite" style={{ ['--d20-couleur' as string]: poste.mjDe }}>
            {r ? <D20 key={e.coup} valeur={r.n} faces={t.faces} decor={poste.mjDeDecor} sansChute /> : <span className="td-de-vide">?</span>}
          </div>
          <div className="td-res">
            {r ? (
              <>
                <span className="eyebrow">{t.nom}</span>
                {r.ligne ? (
                  <>
                    <h4>{r.ligne.titre}</h4>
                    {r.ligne.description ? <p>{r.ligne.description}</p> : null}
                    {r.ligne.effets.length ? (
                      <div>
                        {r.ligne.effets.map((ef, i) => (
                          <Effet key={i} e={ef} types={e.types} />
                        ))}
                      </div>
                    ) : (
                      <span className="td-eff td-eff-sans">Aucun effet chiffré</span>
                    )}
                  </>
                ) : (
                  <h4>Aucune ligne pour {r.n}</h4>
                )}
              </>
            ) : (
              <p className="td-attente">Choisis la table, puis lance.</p>
            )}
          </div>
        </div>

        {voir ? (
          <table className="td-complete">
            <tbody>
              {t.lignes.map((l, i) => (
                <tr key={i} className={r && r.n >= l.de && r.n <= l.a ? 'tiree' : ''}>
                  <td className="td-num">{plage(l)}</td>
                  <td>
                    <b>{l.titre}</b>
                    {l.description ? ` — ${l.description}` : ''}
                    {l.effets.length ? (
                      <div>
                        {l.effets.map((ef, k) => (
                          <Effet key={k} e={ef} types={e.types} />
                        ))}
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        <div className="td-historique">
          <div className="pu-sect">
            <span className="eyebrow">Derniers tirages</span>
            <span className="pu-line" />
            {e.tirages.length ? (
              <button className="btn btn-ghost btn-sm" onClick={() => void e.effacer()}>
                effacer
              </button>
            ) : null}
          </div>
          {e.tirages.length ? (
            <ul>
              {e.tirages.map((h) => (
                <li key={h.id}>
                  <span className="td-num">{h.n}</span> {h.titre}
                  <span className="td-quand">
                    {heureLocale(h.at)} · {h.tableNom}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="vide">Aucun tirage.</p>
          )}
        </div>

        {typesVus.length ? (
          <details className="td-legende">
            <summary>Légende</summary>
            {typesVus.map((ty) => (
              <div className="td-legende-un" key={ty.id}>
                <PastilleCouleur couleur={ty.couleur} />
                <div>
                  <b>{ty.nom}</b>
                  {ty.explication.trim() ? <Note texte={ty.explication} /> : null}
                </div>
              </div>
            ))}
          </details>
        ) : null}
      </div>
    </>
  )
}
