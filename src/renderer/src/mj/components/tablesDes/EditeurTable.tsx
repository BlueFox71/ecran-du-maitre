import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  controlerPlages,
  FACES_TABLE,
  type EffetLigne,
  type GroupeDes,
  type LigneTable,
  type TableDes,
  type TypeEffet
} from '@shared/tablesDes'
import type { GameSession } from '@shared/types'
import { Champ, Num, Txt } from '../parametres/rubriques/smChamps'
import { Confirmer } from '../Rangement'
import { Brouillon } from './brouillon'

/** Un texte sur plusieurs lignes, écrit au blur ; il grandit avec ce qu'on y tape. */
export function TexteLong({
  v,
  label,
  onCommit,
  placeholder
}: {
  v: string
  label: string
  onCommit: (v: string) => void
  placeholder?: string
}): JSX.Element {
  const [t, setT] = useState(v)
  useEffect(() => setT(v), [v])
  const zone = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const z = zone.current
    if (!z) return
    z.style.height = 'auto'
    z.style.height = `${z.scrollHeight + 2}px`
  }, [t])
  return (
    <textarea
      ref={zone}
      rows={2}
      className="td-long"
      value={t}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => setT(e.target.value)}
      onBlur={() => t !== v && onCommit(t)}
    />
  )
}

type Base = Omit<TableDes, 'ord' | 'sortis' | 'sessionId'>
type Ecrire = (t: Omit<TableDes, 'id' | 'ord' | 'sortis' | 'sessionId'> & { id?: number }) => Promise<void>

const baseDe = (t: TableDes): Base => ({
  id: t.id,
  groupeId: t.groupeId,
  nom: t.nom,
  note: t.note,
  faces: t.faces,
  lignes: t.lignes
})

/**
 * Une table, dépliée dans la rubrique : son nom, son dé, son groupe, sa note,
 * puis ses lignes. Chaque champ s'écrit en quittant le champ.
 */
export function EditeurTable({
  t,
  types,
  groupes,
  autres,
  ecrire,
  onEffacer,
  onCopier
}: {
  t: TableDes
  types: TypeEffet[]
  groupes: GroupeDes[]
  autres: GameSession[]
  ecrire: Ecrire
  onEffacer: () => void
  onCopier: (versSessionId: number) => void
}): JSX.Element {
  const [confirme, setConfirme] = useState(false)
  /* Chaque modification part du brouillon, jamais de `t` : deux écritures
     coup sur coup (un champ quitté par un clic sur un bouton) se cumulent. */
  const ecrireRef = useRef(ecrire)
  ecrireRef.current = ecrire
  const brouillon = useRef<Brouillon<Base> | null>(null)
  if (!brouillon.current) brouillon.current = new Brouillon<Base>(baseDe(t), (x) => ecrireRef.current(x))
  useEffect(() => brouillon.current!.recevoir(baseDe(t)), [t])
  const modifier = (p: Partial<Base> | ((x: Base) => Base)): void => void brouillon.current!.modifier(p)
  const maj = (p: Partial<Base>): void => modifier(p)
  const lignes = (f: (l: LigneTable[]) => LigneTable[]): void => modifier((x) => ({ ...x, lignes: f(x.lignes) }))
  const majLigne = (i: number, p: Partial<LigneTable> | ((l: LigneTable) => Partial<LigneTable>)): void =>
    lignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...(typeof p === 'function' ? p(l) : p) } : l)))
  const majEffet = (i: number, k: number, p: Partial<EffetLigne>): void =>
    majLigne(i, (l) => ({ effets: l.effets.map((e, j) => (j === k ? { ...e, ...p } : e)) }))
  const deplacer = (i: number, d: number): void =>
    lignes((ls) => {
      const j = i + d
      if (j < 0 || j >= ls.length) return ls
      const l = [...ls]
      ;[l[i], l[j]] = [l[j], l[i]]
      return l
    })
  const ajouterLigne = (): void =>
    modifier((x) => {
      const de = Math.min(x.lignes.reduce((m, l) => Math.max(m, l.a), 0) + 1, x.faces)
      return { ...x, lignes: [...x.lignes, { de, a: de, titre: '', description: '', effets: [] }] }
    })
  const pb = controlerPlages(t.faces, t.lignes)
  const avertir = [
    pb.manquants.length ? `Sans ligne : ${pb.manquants.join(', ')}` : '',
    pb.chevauches.length ? `En double : ${pb.chevauches.join(', ')}` : '',
    pb.horsDe.length ? `Au-delà du d${t.faces} : ${pb.horsDe.join(', ')}` : ''
  ].filter(Boolean)

  return (
    <div className="td-editeur">
      <div className="sm-champs">
        <Champ label="Nom">
          <Txt v={t.nom} label="Nom de la table" onCommit={(v) => maj({ nom: v.trim() || t.nom })} />
        </Champ>
        <Champ label="Dé">
          <select value={t.faces} aria-label="Dé" onChange={(e) => maj({ faces: Number(e.target.value) })}>
            {FACES_TABLE.map((f) => (
              <option key={f} value={f}>
                d{f}
              </option>
            ))}
          </select>
        </Champ>
        <Champ label="Groupe">
          <select value={t.groupeId} aria-label="Groupe" onChange={(e) => maj({ groupeId: Number(e.target.value) })}>
            {groupes.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nom}
              </option>
            ))}
          </select>
        </Champ>
        {autres.length ? (
          <Champ label="Copier">
            <select
              value=""
              aria-label="Copier vers une séance"
              onChange={(e) => {
                const vers = Number(e.target.value)
                if (vers) onCopier(vers)
              }}
            >
              <option value="">Copier vers une séance…</option>
              {autres.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </Champ>
        ) : null}
        <button className="btn btn-sm btn-ghost" onClick={() => setConfirme(true)}>
          Supprimer la table
        </button>
      </div>
      <Champ label="Note (quand la lancer ; **gras**, une ligne vide entre deux paragraphes)">
        <TexteLong v={t.note} label="Note" onCommit={(v) => maj({ note: v })} />
      </Champ>

      <div className="td-lignes">
        {t.lignes.map((l, i) => (
          <div className="td-ligne" key={i}>
            <div className="td-plage">
              <Num v={l.de} label="De" min={1} onCommit={(v) => majLigne(i, (x) => ({ de: v ?? x.de, a: Math.max(v ?? x.de, x.a) }))} />
              <span>à</span>
              <Num v={l.a} label="À" min={1} onCommit={(v) => majLigne(i, (x) => ({ a: Math.max(v ?? x.a, x.de) }))} />
            </div>
            <div className="td-ligne-corps">
              <Txt v={l.titre} label="Titre" onCommit={(v) => majLigne(i, { titre: v })} />
              <TexteLong v={l.description} label="Description" placeholder="Ce qui arrive" onCommit={(v) => majLigne(i, { description: v })} />
              {l.effets.map((e, k) => (
                <div className="td-effet-ed" key={k}>
                  <select
                    value={e.typeId != null && types.some((x) => x.id === e.typeId) ? e.typeId : ''}
                    aria-label="Type d’effet"
                    onChange={(x) => majEffet(i, k, { typeId: x.target.value === '' ? null : Number(x.target.value) })}
                  >
                    <option value="">Sans type</option>
                    {types.map((ty) => (
                      <option key={ty.id} value={ty.id}>
                        {ty.nom}
                      </option>
                    ))}
                  </select>
                  <Txt v={e.texte} label="Texte de l’effet" onCommit={(v) => majEffet(i, k, { texte: v })} />
                  <button
                    className="btn btn-sm btn-ghost"
                    aria-label="Retirer l’effet"
                    onClick={() => majLigne(i, (x) => ({ effets: x.effets.filter((_, j) => j !== k) }))}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <div>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => majLigne(i, (x) => ({ effets: [...x.effets, { typeId: types[0]?.id ?? null, texte: '' }] }))}
                >
                  + Effet
                </button>
              </div>
            </div>
            <div className="sm-outils">
              <button className="btn btn-sm btn-ghost" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(i, -1)}>
                ▲
              </button>
              <button
                className="btn btn-sm btn-ghost"
                aria-label="Descendre"
                disabled={i === t.lignes.length - 1}
                onClick={() => deplacer(i, 1)}
              >
                ▼
              </button>
              <button
                className="btn btn-sm btn-ghost"
                aria-label="Retirer la ligne"
                title="Retirer la ligne (Ctrl+Z la rend)"
                onClick={() => lignes((ls) => ls.filter((_, j) => j !== i))}
              >
                ✕
              </button>
            </div>
          </div>
        ))}
        {avertir.length ? <p className="td-avertir">{avertir.join(' · ')}</p> : null}
        <div>
          <button className="btn btn-sm" onClick={ajouterLigne}>
            + Ajouter une ligne
          </button>
        </div>
      </div>

      {confirme ? (
        <Confirmer
          titre={`Supprimer « ${t.nom} » ?`}
          oui="Supprimer"
          danger
          onOui={() => {
            setConfirme(false)
            onEffacer()
          }}
          onNon={() => setConfirme(false)}
        >
          <p>Ses {t.lignes.length} lignes partent avec elle. Ctrl+Z la rend.</p>
        </Confirmer>
      ) : null}
    </div>
  )
}
