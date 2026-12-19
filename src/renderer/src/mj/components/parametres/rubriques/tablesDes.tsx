import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore } from '../../../store'
import { Confirmer } from '../../Rangement'
import type { Reglage } from '../registre'
import { Champ, Txt } from './smChamps'
import { COULEURS_EFFET, type ContenuDes, type TableDes, type TypeEffet } from '@shared/tablesDes'
import { PastilleCouleur } from '../../tablesDes/Effet'
import { EditeurTable, TexteLong } from '../../tablesDes/EditeurTable'
import { Brouillon } from '../../tablesDes/brouillon'

/* ============================================================
   Tables de dés : les types d'effets de la campagne, puis les
   tables de chaque séance
   ============================================================ */

/** Prévient le Paravent qu'il doit relire ses tables. */
const prevenir = (): void => void window.dispatchEvent(new Event('jdr:tables-des'))

/** Relit sur un Ctrl+Z / Ctrl+Y, qui a pu changer la liste sous nos yeux. */
function useRelireSurDefait(relire: () => void): void {
  useEffect(() => {
    const f = (): void => relire()
    window.addEventListener('jdr:defait', f)
    window.addEventListener('jdr:tables-des', f)
    return () => {
      window.removeEventListener('jdr:defait', f)
      window.removeEventListener('jdr:tables-des', f)
    }
  }, [relire])
}

/* ---------------- les types d'effets ---------------- */

/** Un type d'effet : ses champs écrivent depuis un brouillon, pour qu'un nom
    tapé puis une couleur cliquée aussitôt partent ensemble. */
function LigneType({
  t,
  premier,
  dernier,
  ecrit,
  onMonter,
  onDescendre,
  onEffacer
}: {
  t: TypeEffet
  premier: boolean
  dernier: boolean
  ecrit: (l: TypeEffet[]) => void
  onMonter: () => void
  onDescendre: () => void
  onEffacer: () => void
}): JSX.Element {
  const ecritRef = useRef(ecrit)
  ecritRef.current = ecrit
  const brouillon = useRef<Brouillon<TypeEffet> | null>(null)
  if (!brouillon.current)
    brouillon.current = new Brouillon<TypeEffet>(t, async (x) => {
      const { ord: _o, ...reste } = x
      void _o
      ecritRef.current(await window.jdr.tablesDes.ecrireType(reste))
    })
  useEffect(() => brouillon.current!.recevoir(t), [t])
  const maj = (p: Partial<TypeEffet>): void => void brouillon.current!.modifier(p)
  return (
    <div className="sm-rang">
      <div className="sm-champs">
        <Champ label="Nom">
          <Txt v={t.nom} label="Nom du type" onCommit={(v) => maj({ nom: v.trim() || t.nom })} />
        </Champ>
        <Champ label="Couleur">
          <span className="td-couleurs" role="radiogroup" aria-label="Couleur">
            {COULEURS_EFFET.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={t.couleur === c.id}
                aria-label={c.nom}
                title={c.nom}
                className={`td-couleur${t.couleur === c.id ? ' on' : ''}`}
                onClick={() => maj({ couleur: c.id })}
              >
                <PastilleCouleur couleur={c.id} />
              </button>
            ))}
          </span>
        </Champ>
        <Champ label="Nom devant le texte">
          <input
            type="checkbox"
            checked={t.prefixe}
            aria-label="Nom devant le texte"
            onChange={(e) => maj({ prefixe: e.target.checked })}
          />
        </Champ>
        <Champ label="Explication (la légende du Paravent)">
          <TexteLong v={t.explication} label="Explication" onCommit={(v) => maj({ explication: v })} />
        </Champ>
      </div>
      <div className="sm-outils">
        <button className="btn btn-sm btn-ghost" aria-label="Monter" disabled={premier} onClick={onMonter}>
          ▲
        </button>
        <button
          className="btn btn-sm btn-ghost"
          aria-label="Descendre"
          disabled={dernier}
          onClick={onDescendre}
        >
          ▼
        </button>
        <button className="btn btn-sm btn-ghost" aria-label="Supprimer le type" onClick={onEffacer}>
          ✕
        </button>
      </div>
    </div>
  )
}

function TypesEffets(): JSX.Element {
  const [types, setTypes] = useState<TypeEffet[]>([])
  const [aEffacer, setAEffacer] = useState<{ t: TypeEffet; n: number } | null>(null)
  const relire = useCallback(() => void window.jdr.tablesDes.listTypes().then(setTypes), [])
  useEffect(relire, [relire])
  useRelireSurDefait(relire)

  const ecrit = (l: TypeEffet[]): void => {
    setTypes(l)
    prevenir()
  }
  const deplacer = async (i: number, d: number): Promise<void> => {
    const j = i + d
    if (j < 0 || j >= types.length) return
    const ids = types.map((t) => t.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    ecrit(await window.jdr.tablesDes.rangerTypes(ids))
  }
  const effacer = async (t: TypeEffet): Promise<void> => {
    const n = await window.jdr.tablesDes.usagesType(t.id)
    if (n > 0) setAEffacer({ t, n })
    else ecrit(await window.jdr.tablesDes.effacerType(t.id))
  }

  return (
    <div className="sm-liste">
      {types.length === 0 ? (
        <p className="rgm-aide">Aucun type. Crée-en un (« Choc », « Indice »…) pour colorer les effets de tes tables.</p>
      ) : null}
      {types.map((t, i) => (
        <LigneType
          key={t.id}
          t={t}
          premier={i === 0}
          dernier={i === types.length - 1}
          ecrit={ecrit}
          onMonter={() => void deplacer(i, -1)}
          onDescendre={() => void deplacer(i, 1)}
          onEffacer={() => void effacer(t)}
        />
      ))}
      <div>
        <button
          className="btn btn-sm"
          onClick={async () =>
            ecrit(await window.jdr.tablesDes.ecrireType({ nom: 'Nouveau type', couleur: 'gris', prefixe: true, explication: '' }))
          }
        >
          + Ajouter un type
        </button>
      </div>
      {aEffacer ? (
        <Confirmer
          titre={`Supprimer le type « ${aEffacer.t.nom} » ?`}
          oui="Supprimer"
          danger
          onOui={async () => {
            ecrit(await window.jdr.tablesDes.effacerType(aEffacer.t.id))
            setAEffacer(null)
          }}
          onNon={() => setAEffacer(null)}
        >
          <p>
            {aEffacer.n > 1 ? `${aEffacer.n} effets citent ce type.` : 'Un effet cite ce type.'} Ils resteront, sans type.
          </p>
        </Confirmer>
      ) : null}
    </div>
  )
}

/* ---------------- les tables de la séance ---------------- */

function TablesSeance(): JSX.Element {
  const sessions = useStore((s) => s.sessions)
  const active = useStore((s) => s.session)
  const [choisie, setChoisie] = useState<number | null>(null)
  const [c, setC] = useState<ContenuDes>({ groupes: [], tables: [] })
  const [types, setTypes] = useState<TypeEffet[]>([])
  const [ouverte, setOuverte] = useState<number | null>(null)
  const [groupeAEffacer, setGroupeAEffacer] = useState<{ id: number; nom: string; n: number } | null>(null)
  const sid =
    choisie !== null && sessions.some((x) => x.id === choisie) ? choisie : (active?.id ?? sessions[0]?.id ?? null)

  const relire = useCallback(() => {
    void window.jdr.tablesDes.listTypes().then(setTypes)
    if (sid === null) setC({ groupes: [], tables: [] })
    else void window.jdr.tablesDes.contenu(sid).then(setC)
  }, [sid])
  useEffect(relire, [relire])
  useRelireSurDefait(relire)

  if (sid === null) return <p className="rgm-aide">Aucune séance : crée-en une pour y poser des tables.</p>

  const ecrit = (n: ContenuDes): void => {
    setC(n)
    prevenir()
  }
  const autres = sessions.filter((x) => x.id !== sid)
  const deplacerGroupe = async (i: number, d: number): Promise<void> => {
    const j = i + d
    if (j < 0 || j >= c.groupes.length) return
    const ids = c.groupes.map((g) => g.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    ecrit(await window.jdr.tablesDes.rangerGroupes(sid, ids))
  }
  const deplacerTable = async (liste: TableDes[], i: number, d: number): Promise<void> => {
    const j = i + d
    if (j < 0 || j >= liste.length) return
    const ids = liste.map((t) => t.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    ecrit(await window.jdr.tablesDes.rangerTables(liste[0].groupeId, ids))
  }
  const ajouterTable = async (groupeId: number): Promise<void> => {
    const n = await window.jdr.tablesDes.ecrireTable({ groupeId, nom: 'Nouvelle table', note: '', faces: 20, lignes: [] })
    ecrit(n)
    const neuve = n.tables.filter((t) => t.groupeId === groupeId).at(-1)
    if (neuve) setOuverte(neuve.id)
  }

  return (
    <div className="sm-liste">
      <Champ label="Séance">
        <select value={sid} aria-label="Séance" onChange={(e) => setChoisie(Number(e.target.value))}>
          {sessions.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </Champ>
      {c.groupes.length === 0 ? (
        <p className="rgm-aide">Aucune table dans cette séance. Commence par un groupe (« Exploration », « Colère »…).</p>
      ) : null}
      {c.groupes.map((g, gi) => {
        const siennes = c.tables.filter((t) => t.groupeId === g.id)
        return (
          <div className="td-groupe" key={g.id}>
            <div className="td-groupe-tete">
              <Txt
                v={g.nom}
                label="Nom du groupe"
                onCommit={async (v) => ecrit(await window.jdr.tablesDes.ecrireGroupe({ id: g.id, sessionId: sid, nom: v.trim() || g.nom }))}
              />
              <span className="sm-outils">
                <button className="btn btn-sm btn-ghost" aria-label="Monter le groupe" disabled={gi === 0} onClick={() => void deplacerGroupe(gi, -1)}>
                  ▲
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  aria-label="Descendre le groupe"
                  disabled={gi === c.groupes.length - 1}
                  onClick={() => void deplacerGroupe(gi, 1)}
                >
                  ▼
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  aria-label="Supprimer le groupe"
                  onClick={async () =>
                    siennes.length
                      ? setGroupeAEffacer({ id: g.id, nom: g.nom, n: siennes.length })
                      : ecrit(await window.jdr.tablesDes.effacerGroupe(g.id))
                  }
                >
                  ✕
                </button>
              </span>
            </div>
            {siennes.map((t, ti) => (
              <div className={`td-table-ed${ouverte === t.id ? ' ouverte' : ''}`} key={t.id}>
                <div className="td-table-tete">
                  <button
                    className="td-table-nom"
                    aria-expanded={ouverte === t.id}
                    onClick={() => setOuverte(ouverte === t.id ? null : t.id)}
                  >
                    <span aria-hidden="true">{ouverte === t.id ? '▾' : '▸'}</span> {t.nom}
                    <span className="td-table-info">
                      d{t.faces} · {t.lignes.length} {t.lignes.length > 1 ? 'lignes' : 'ligne'}
                    </span>
                  </button>
                  <span className="sm-outils">
                    <button className="btn btn-sm btn-ghost" aria-label="Monter la table" disabled={ti === 0} onClick={() => void deplacerTable(siennes, ti, -1)}>
                      ▲
                    </button>
                    <button
                      className="btn btn-sm btn-ghost"
                      aria-label="Descendre la table"
                      disabled={ti === siennes.length - 1}
                      onClick={() => void deplacerTable(siennes, ti, 1)}
                    >
                      ▼
                    </button>
                  </span>
                </div>
                {ouverte === t.id ? (
                  <EditeurTable
                    t={t}
                    types={types}
                    groupes={c.groupes}
                    autres={autres}
                    ecrire={async (x) => ecrit(await window.jdr.tablesDes.ecrireTable(x))}
                    onEffacer={async () => ecrit(await window.jdr.tablesDes.effacerTable(t.id))}
                    onCopier={(vers) => void window.jdr.tablesDes.copierTable(t.id, vers).then(prevenir)}
                  />
                ) : null}
              </div>
            ))}
            <div>
              <button className="btn btn-sm btn-ghost" onClick={() => void ajouterTable(g.id)}>
                + Ajouter une table
              </button>
            </div>
          </div>
        )
      })}
      <div>
        <button
          className="btn btn-sm"
          onClick={async () => ecrit(await window.jdr.tablesDes.ecrireGroupe({ sessionId: sid, nom: 'Nouveau groupe' }))}
        >
          + Ajouter un groupe
        </button>
      </div>
      {groupeAEffacer ? (
        <Confirmer
          titre={`Supprimer le groupe « ${groupeAEffacer.nom} » ?`}
          oui="Supprimer"
          danger
          onOui={async () => {
            ecrit(await window.jdr.tablesDes.effacerGroupe(groupeAEffacer.id))
            setGroupeAEffacer(null)
          }}
          onNon={() => setGroupeAEffacer(null)}
        >
          <p>
            {groupeAEffacer.n > 1 ? `Ses ${groupeAEffacer.n} tables partent avec lui.` : 'Sa table part avec lui.'} Ctrl+Z
            les rend.
          </p>
        </Confirmer>
      ) : null}
    </div>
  )
}

export const reglages: Reglage[] = [
  {
    id: 'tables.types',
    rubrique: 'tables',
    nom: 'Types d’effets',
    aide: 'Ce qu’un effet veut dire : sa couleur, son nom devant le texte, et l’explication que reprend la légende du Paravent. Communs à toute la campagne.',
    mots: ['type', 'effet', 'couleur', 'légende', 'choc', 'prix'],
    pleine: true,
    Cmd: TypesEffets
  },
  {
    id: 'tables.liste',
    rubrique: 'tables',
    nom: 'Les tables de la séance',
    aide: 'Rangées en groupes. Chaque ligne couvre une plage du dé, avec ce qui arrive et ses effets. Une table se copie vers une autre séance.',
    mots: ['tables', 'dés', 'd20', 'tirage', 'aléatoire', 'palier', 'colère', 'copier', 'séance'],
    pleine: true,
    Cmd: TablesSeance
  }
]
