import { useEffect, useMemo, useRef, useState } from 'react'
import { itemById, useStore } from '../store'
import { IconCheck, IconClose, IconPeople, IconPlus, IconSearch, IconTrash } from '../components/Icons'
import { fusionnerRegles } from '@shared/regles'
import { ouvrirParametres } from '../components/parametres/registre'
import type {
  CatalogueEntry,
  GaugeSpec,
  SheetModel,
  SkillSpec,
  StatSpec,
  TemplateSpec
} from '@shared/types'
import { useEchap } from '../echap'
import { exigenceDe } from '@shared/preparation'
import { FicheCompetence } from '../components/FicheCompetence'

/**
 * La fiche de la campagne.
 *
 * Une campagne se joue avec une seule fiche : la même pour tous ses
 * personnages, la même d'une séance à l'autre. C'est ici qu'on la compose —
 * ses caractéristiques, ses compétences, ses jauges — en piochant dans un
 * catalogue qui, lui, appartient à l'application et traverse les campagnes.
 *
 * Deux niveaux de réutilisation, qui ne se recouvrent pas :
 *  — le **catalogue** garde les briques (une carac, une compétence) ;
 *  — un **modèle** garde une fiche entière, pour en ouvrir une autre dessus.
 */

type Partie = 'stats' | 'skills' | 'gauges'

const PARTIES: Record<Partie, { un: string; des: string; titre: string; sous: string }> = {
  stats: {
    un: 'caractéristique',
    des: 'caractéristiques',
    titre: 'Les caractéristiques',
    sous: 'c’est à elles que les jets de dés se rapportent'
  },
  skills: {
    un: 'compétence',
    des: 'compétences',
    titre: 'Les compétences',
    sous: 'chaque joueur prend les siennes dans cette liste'
  },
  gauges: {
    un: 'jauge',
    des: 'jauges',
    titre: 'Les jauges',
    sous: 'les +/− du MJ, journalisés à l’heure exacte'
  }
}

const GENRE: Record<Partie, CatalogueEntry['kind']> = {
  stats: 'stat',
  skills: 'skill',
  gauges: 'gauge'
}

/** Les couleurs qu'une jauge peut porter, dans l'ordre où on les propose : le tour du cercle des teintes. */
const DIT: Record<GaugeSpec['color'], string> = {
  blood: 'sang',
  orange: 'orange',
  argile: 'argile',
  brass: 'laiton',
  olive: 'olive',
  moss: 'mousse',
  fougere: 'fougère',
  jade: 'jade',
  azur: 'azur',
  ardoise: 'ardoise',
  outremer: 'outremer',
  iris: 'iris',
  amethyste: 'améthyste',
  prune: 'prune',
  bruyere: 'bruyère',
  neutral: 'neutre'
}
const COULEURS = Object.keys(DIT) as GaugeSpec['color'][]

export function FicheCampagne({ onClose }: { onClose: () => void }): JSX.Element {
  const s = useStore()
  const fiche = s.sheet

  const [nom, setNom] = useState(fiche?.name ?? '')
  const [spec, setSpec] = useState<TemplateSpec>(
    () => fiche?.spec ?? { rollSystem: 'd20-plus', gauges: [], stats: [], skills: [], skillLimit: null }
  )
  const [partie, setPartie] = useState<Partie>('stats')
  const [filtre, setFiltre] = useState('')
  const [catalogue, setCatalogue] = useState<CatalogueEntry[]>([])
  const [modeles, setModeles] = useState<SheetModel[]>([])
  const [tiroir, setTiroir] = useState(false)
  const [sale, setSale] = useState(false)
  const modifie = sale
  /* Les règles du jeu — le jet, les compétences, la santé mentale — se
     règlent dans les Paramètres : l'éditeur les lit sur la fiche courante,
     jamais dans son brouillon, qui peut dater d'avant qu'on les change. */
  const regles = s.sheet?.spec ?? spec
  const [saisie, setSaisie] = useState({ code: '', label: '' })
  const champNeuf = useRef<HTMLInputElement>(null)
  /** La compétence dont on ouvre la fiche (image, description, jet, réussite). */
  const [enFiche, setEnFiche] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const [c, m] = await Promise.all([window.jdr.catalogue.list(), window.jdr.models.list()])
      setCatalogue(c)
      setModeles(m)
    })()
  }, [])

  /* Échap referme le tiroir des modèles, puis l'écran. */
  useEchap(onClose, !enFiche)
  useEchap(() => setTiroir(false), tiroir)

  const p = PARTIES[partie]
  const lignes = spec[partie] as (StatSpec | SkillSpec | GaugeSpec)[]
  const posees = useMemo(() => new Set(lignes.map((x) => x.key)), [lignes])

  const toucher = (suite: TemplateSpec): void => {
    setSpec(suite)
    setSale(true)
  }

  /* ---------------- poser, ôter, ranger ---------------- */

  /**
   * Une brique du catalogue bascule : elle se pose si elle manque, elle s'ôte
   * si elle est déjà là. Le même clic dans les deux sens — on n'a pas à viser
   * une autre cible pour défaire ce qu'on vient de faire.
   */
  const basculer = (e: CatalogueEntry): void => {
    /* Le même nom donne toujours la même clé : une brique déjà posée se
       reconnaît, et le second clic la retire au lieu de la doubler. */
    const key = cleDe(e.label)
    if (posees.has(key)) {
      oter(key)
      return
    }
    if (partie === 'stats' && spec.statsArchivees?.some((x) => x.key === key)) {
      retablir(key)
      return
    }
    const neuf =
      partie === 'stats'
        ? ({
            key,
            label: e.label,
            code: e.code?.trim() || undefined,
            derive: regles.rollSystem === 'd20-plus' ? 'mod' : 'halves'
          } as StatSpec)
        : partie === 'skills'
          ? ({ key, label: e.label } as SkillSpec)
          : ({
              key,
              label: e.label,
              min: 0,
              max: e.max ?? 10,
              color: (e.color as GaugeSpec['color']) ?? 'neutral',
              maxEditable: true
            } as GaugeSpec)
    toucher({ ...spec, [partie]: [...lignes, neuf] } as TemplateSpec)
  }

  /**
   * Retirer une ligne. Une caractéristique qui a déjà servi dans la campagne
   * (enregistrée sur la fiche, et des personnages pour la porter) ne se
   * supprime pas : elle s'archive, grisée, avec les valeurs des personnages.
   */
  const archivable = (key: string): boolean =>
    partie === 'stats' && !!fiche?.spec.stats.some((x) => x.key === key) && s.characters.length > 0
  const oter = (key: string): void => {
    if (archivable(key)) {
      const st = spec.stats.find((x) => x.key === key)
      if (!st) return
      toucher({
        ...spec,
        stats: spec.stats.filter((x) => x.key !== key),
        statsArchivees: [...(spec.statsArchivees ?? []).filter((x) => x.key !== key), st]
      })
      return
    }
    toucher({ ...spec, [partie]: lignes.filter((x) => x.key !== key) } as TemplateSpec)
  }

  /** Une caractéristique archivée revient sur la fiche, à la fin, avec ses valeurs. */
  const retablir = (key: string): void => {
    const st = (spec.statsArchivees ?? []).find((x) => x.key === key)
    if (!st) return
    toucher({
      ...spec,
      stats: [...spec.stats, st],
      statsArchivees: (spec.statsArchivees ?? []).filter((x) => x.key !== key)
    })
  }

  const renommer = (key: string, label: string): void =>
    toucher({
      ...spec,
      [partie]: lignes.map((x) => (x.key === key ? { ...x, label } : x))
    } as TemplateSpec)

  const retoucher = (key: string, patch: Partial<GaugeSpec>): void =>
    toucher({
      ...spec,
      [partie]: lignes.map((x) => (x.key === key ? { ...x, ...patch } : x))
    } as TemplateSpec)

  const deplacer = (key: string, sens: -1 | 1): void => {
    const i = lignes.findIndex((x) => x.key === key)
    const j = i + sens
    if (i < 0 || j < 0 || j >= lignes.length) return
    const suite = [...lignes]
    ;[suite[i], suite[j]] = [suite[j], suite[i]]
    toucher({ ...spec, [partie]: suite } as TemplateSpec)
  }

  /** Les caractéristiques et les compétences n'ont plus de catalogue : elles s'ajoutent sur place. */
  const sansCatalogue = partie === 'skills' || partie === 'stats'

  /** Une caractéristique neuve, en bas de la liste : son abrégé et son nom s'écrivent sur sa ligne. */
  const ajouterCarac = (): void => {
    const key = cleDe('Nouvelle caractéristique', [
      ...spec.stats.map((x) => x.key),
      ...(spec.statsArchivees ?? []).map((x) => x.key)
    ])
    toucher({
      ...spec,
      stats: [
        ...spec.stats,
        { key, label: 'Nouvelle caractéristique', derive: regles.rollSystem === 'd20-plus' ? 'mod' : 'halves' }
      ]
    })
    /* Le nom de la nouvelle ligne prend la main, tout sélectionné : on tape par-dessus. */
    setTimeout(() => {
      const champ = document.querySelector<HTMLInputElement>(`[data-cle="${key}"]`)
      champ?.focus()
      champ?.select()
    }, 0)
  }

  /** Une compétence neuve, sans catalogue : posée sur la fiche, et sa fiche ouverte pour la remplir. */
  const ajouterCompetence = (): void => {
    const key = cleDe('Nouvelle compétence', spec.skills.map((x) => x.key))
    toucher({ ...spec, skills: [...spec.skills, { key, label: 'Nouvelle compétence' }] })
    setEnFiche(key)
  }

  /* ---------------- créer, et garder pour plus tard ---------------- */

  /**
   * Écrire une brique la pose sur la fiche *et* l'inscrit au catalogue. C'est
   * tout l'intérêt : tapée une fois ce soir, elle sera là dans la campagne
   * suivante sans qu'on la retape.
   */
  const creer = async (): Promise<void> => {
    const label = saisie.label.trim()
    if (!label) {
      champNeuf.current?.focus()
      return
    }
    const entree = await window.jdr.catalogue.add({
      kind: GENRE[partie],
      label,
      code: partie === 'stats' ? saisie.code.trim() || label.slice(0, 3).toUpperCase() : null,
      color: partie === 'gauges' ? 'brass' : null,
      max: partie === 'gauges' ? 10 : null
    })
    setCatalogue(await window.jdr.catalogue.list())
    setSaisie({ code: '', label: '' })
    setFiltre('')
    if (!posees.has(cleDe(entree.label))) basculer(entree)
    s.toast(`« ${label} » posée sur la fiche et gardée au catalogue.`)
  }

  const oublier = async (e: CatalogueEntry): Promise<void> => {
    if (!confirm(`Retirer « ${e.label} » de ton catalogue ? Les fiches qui la portent la gardent.`))
      return
    await window.jdr.catalogue.remove(e.uid)
    setCatalogue(await window.jdr.catalogue.list())
  }

  /* ---------------- modèles ---------------- */

  const partirDe = (m: SheetModel): void => {
    if (
      !confirm(
        `Repartir de « ${m.name} » ?\n\nLes trois listes de la fiche sont remplacées. ` +
          `Rien n'est écrit tant que tu n'as pas cliqué « Appliquer ».`
      )
    )
      return
    setTiroir(false)
    setNom(m.name)
    toucher({ ...m.spec })
    /* L'éditeur ne pose pas les règles (« Appliquer » garde celles de la
       campagne) : si le modèle en a d'autres, on le dit au lieu de les perdre
       sans un mot. Le toast ne montre que ce qui est marqué raté : d'où le
       `true`, pour qu'il se voie. Une jauge de santé mentale « devinée »
       (undefined) n'est pas « aucune » (null). */
    const ici = s.sheet?.spec
    const regles = (t: TemplateSpec): string =>
      JSON.stringify([
        t.rollSystem,
        !!t.sansCompetences,
        t.skillLimit ?? null,
        t.sanityGauge === undefined ? '?' : t.sanityGauge
      ])
    if (ici && regles(ici) !== regles(m.spec))
      s.toast(
        'Les règles du modèle ne sont pas reprises : règle-les dans Paramètres › Règles du jeu.',
        true
      )
  }

  const garder = async (): Promise<void> => {
    setTiroir(false)
    const m = await window.jdr.models.save(nom.trim() || 'Fiche sans nom', spec)
    setModeles(await window.jdr.models.list())
    s.toast(`« ${m.name} » gardé comme modèle — proposé dans tes autres campagnes.`)
  }

  /* ---------------- appliquer ---------------- */

  /** Ce que les personnages perdront : une ligne ôtée emporte ses valeurs. */
  const pertes = useMemo(() => {
    if (!fiche) return { stats: [], skills: [], gauges: [] as string[] }
    const avant = fiche.spec
    const disparu = <T extends { key: string; label: string }>(a: T[], b: T[]): string[] =>
      a.filter((x) => !b.some((y) => y.key === x.key)).map((x) => x.label)
    return {
      /* Une caractéristique archivée n'est pas perdue : ses valeurs restent. */
      stats: disparu(avant.stats, [...spec.stats, ...(spec.statsArchivees ?? [])]),
      skills: disparu(avant.skills, spec.skills),
      gauges: disparu(avant.gauges, spec.gauges)
    }
  }, [fiche, spec])

  const nbPertes = pertes.stats.length + pertes.skills.length + pertes.gauges.length

  /**
   * Écrire le brouillon sur la fiche de la campagne, sans fermer l'écran.
   * Faux si l'on a renoncé devant les valeurs qui seraient perdues.
   */
  const enregistrer = async (): Promise<boolean> => {
    if (sale && nbPertes > 0 && s.characters.length > 0) {
      const liste = [...pertes.stats, ...pertes.skills, ...pertes.gauges].join(', ')
      if (
        !confirm(
          `${nbPertes} ligne${nbPertes > 1 ? 's' : ''} disparaît de la fiche : ${liste}.\n\n` +
            `Les valeurs que ${s.characters.length} personnage${s.characters.length > 1 ? 's ont' : ' a'} ` +
            `saisies dessus seront perdues dans cette séance et les suivantes ` +
            `(les séances d’avant les gardent). Continuer ?`
        )
      )
        return false
    }
    if (sale) {
      /* La composition vient du brouillon, les règles de la fiche courante :
         une règle changée dans les Paramètres pendant qu'on composait tient. */
      await window.jdr.sheet.save({
        name: nom.trim() || fiche?.name || 'Fiche',
        spec: fusionnerRegles(spec, s.sheet?.spec ?? spec)
      })
      await s.refreshCharacters()
    }
    setSale(false)
    return true
  }

  const appliquer = async (): Promise<void> => {
    if (!(await enregistrer())) return
    s.toast(
      s.characters.length > 0
        ? `Fiche appliquée aux ${s.characters.length} personnage${s.characters.length > 1 ? 's' : ''} de la campagne.`
        : 'Fiche enregistrée.'
    )
    onClose()
  }

  /** Vrai si l'écran s'est fermé — on a pu y renoncer pour garder ses changements. */
  const fermer = (): boolean => {
    if (modifie && !confirm('Fermer sans appliquer ? Les changements seront perdus.')) return false
    onClose()
    return true
  }

  /* ---------------- le catalogue affiché ---------------- */

  const propositions = useMemo(() => {
    const q = sansAccent(filtre.trim())
    return catalogue
      .filter((e) => e.kind === GENRE[partie])
      .filter((e) => !q || sansAccent(e.label).includes(q) || sansAccent(e.code ?? '').includes(q))
  }, [catalogue, partie, filtre])

  return (
    <div className="scrim plein" onClick={fermer}>
      <div className="fiche-camp" onClick={(e) => e.stopPropagation()}>
        <header className="fc-tete">
          <div className="fc-titre">
            <IconPeople />
            <div>
              <h3>Fiche de campagne</h3>
              <p>
                Une seule fiche pour tous les personnages. Ce que tu changes vaut pour{' '}
                <b>{s.session?.label ?? 'la séance ouverte'}</b> et les séances suivantes ; les
                séances d’avant gardent leur fiche telle qu’elle était.
              </p>
            </div>
          </div>
          <div className="spacer" />
          <div className="fc-nom">
            <input
              id="fc-nom"
              type="text"
              value={nom}
              onChange={(e) => {
                setNom(e.target.value)
                setSale(true)
              }}
              aria-label="Nom de la fiche"
              spellCheck={false}
            />
            <span className={`fc-etat${modifie ? ' sale' : ''}`}>
              <span className="pt" />
              {modifie ? 'modifié' : 'enregistré'}
            </span>
          </div>
          <div className="fc-tiroir-hote">
            <button
              className="btn btn-sm"
              aria-haspopup="true"
              aria-expanded={tiroir}
              onClick={(e) => {
                e.stopPropagation()
                setTiroir(!tiroir)
              }}
            >
              Modèles…
            </button>
            {tiroir && (
              <div className="fc-tiroir" onClick={(e) => e.stopPropagation()}>
                <div className="eyebrow">Repartir d’un modèle</div>
                {modeles.map((m) => (
                  <div className="fc-mod" key={m.uid}>
                    <button onClick={() => partirDe(m)}>
                      <span className="t">{m.name}</span>
                      <span className="d">
                        {m.spec.stats.length} caractéristiques · {m.spec.skills.length} compétences ·{' '}
                        {m.spec.gauges.length} jauges
                      </span>
                    </button>
                    {m.builtin ? (
                      <span className="q">livré</span>
                    ) : (
                      <button
                        className="btn btn-ghost btn-sm btn-ico"
                        title="Oublier ce modèle"
                        aria-label={`Oublier le modèle ${m.name}`}
                        onClick={async () => {
                          await window.jdr.models.remove(m.uid)
                          setModeles(await window.jdr.models.list())
                        }}
                      >
                        <IconTrash />
                      </button>
                    )}
                  </div>
                ))}
                <hr />
                <button className="fc-garder" onClick={() => void garder()}>
                  <span className="t">Enregistrer cette fiche comme modèle</span>
                  <span className="d">Disponible dans toutes tes campagnes.</span>
                </button>
              </div>
            )}
          </div>
          <button className="btn btn-sm btn-ghost btn-ico" onClick={fermer} aria-label="Fermer">
            <IconClose />
          </button>
        </header>

        <div className="fc-onglets" role="tablist" aria-label="Partie de la fiche">
          {(Object.keys(PARTIES) as Partie[]).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={partie === k}
              onClick={() => {
                setPartie(k)
                setFiltre('')
                setSaisie({ code: '', label: '' })
              }}
            >
              {PARTIES[k].titre.replace('Les ', '')}
              <span className="n">{(spec[k] as unknown[]).length}</span>
            </button>
          ))}
          <div className="spacer" />
          {/* Les règles et les monnaies ne sont plus ici : elles ont leur
              rubrique dans les Paramètres. */}
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              if (fermer()) ouvrirParametres('regles')
            }}
          >
            Règles du jeu dans les Paramètres →
          </button>
        </div>

        {/* Les compétences n'ont plus de catalogue : chacune a sa fiche, propre
            à la campagne, et s'ajoute ici même. */}
        <div className={`fc-colonnes${sansCatalogue ? ' fc-une' : ''}`}>
          <section className="card fc-carte">
            <header>
              <h4>{p.titre}</h4>
              <span className="sous">{p.sous}</span>
              {partie === 'skills' ? (
                <button className="btn btn-sm btn-brass fc-ajout-comp" onClick={ajouterCompetence}>
                  <IconPlus /> Ajouter une compétence
                </button>
              ) : partie === 'stats' ? (
                <button className="btn btn-sm btn-brass fc-ajout-comp" onClick={ajouterCarac}>
                  <IconPlus /> Ajouter une caractéristique
                </button>
              ) : null}
            </header>
            <div className="fc-defile">
              {lignes.length === 0 ? (
                <div className="fc-vide">
                  <b>Aucune {p.un} sur la fiche</b>
                  {sansCatalogue
                    ? 'Ajoute la première avec le bouton en haut à droite.'
                    : 'Prends-en dans le catalogue, à droite, ou écris la tienne.'}
                </div>
              ) : (
                <>
                {/* Les caractéristiques ont deux noms : qu'on sache lequel va où. */}
                {partie === 'stats' ? (
                  <div className="fc-ligne fc-tete-colonnes" aria-hidden="true">
                    <span className="poignee">⠿</span>
                    <span className="fc-code-tete">Abrégé</span>
                    <span className="fc-nom-tete">Nom complet</span>
                  </div>
                ) : null}
                {lignes.map((x, i) => (
                  <div className="fc-ligne" key={x.key}>
                    <span className="poignee" aria-hidden="true">
                      ⠿
                    </span>
                    {partie === 'gauges' ? (
                      <Teinte
                        couleur={(x as GaugeSpec).color}
                        onChange={(c) => retoucher(x.key, { color: c })}
                      />
                    ) : partie === 'stats' ? (
                      <input
                        className="fc-code"
                        type="text"
                        maxLength={4}
                        value={(x as StatSpec).code ?? ''}
                        placeholder={x.label.slice(0, 3).toUpperCase()}
                        onChange={(e) => retoucher(x.key, { code: e.target.value } as never)}
                        aria-label={`Abrégé — ${x.label}`}
                        title="L’abrégé : FOR, DEX…"
                        spellCheck={false}
                      />
                    ) : null}
                    {partie === 'skills' ? (
                      <LigneCompetence
                        sk={x as SkillSpec}
                        stats={spec.stats}
                        image={itemById(s.allItems, (x as SkillSpec).imageItemId ?? null)}
                        onOuvrir={() => setEnFiche(x.key)}
                      />
                    ) : (
                      <input
                        className="nom"
                        data-cle={x.key}
                        type="text"
                        value={x.label}
                        onChange={(e) => renommer(x.key, e.target.value)}
                        aria-label={`Nom — ${x.label}`}
                        spellCheck={false}
                      />
                    )}

                    {partie === 'gauges' && (
                      <label
                        className="fc-pnj"
                        title="Décochée, les fiches de PNJ ne montrent pas cette jauge"
                      >
                        <input
                          type="checkbox"
                          checked={(x as GaugeSpec).pnj !== false}
                          onChange={(e) => retoucher(x.key, { pnj: e.target.checked })}
                          aria-label={`${x.label} — aussi pour les PNJ`}
                        />
                        PNJ
                      </label>
                    )}
                    {partie === 'gauges' && (
                      <input
                        className="plafond"
                        type="number"
                        min={1}
                        value={(x as GaugeSpec).max}
                        onChange={(e) => retoucher(x.key, { max: Math.max(1, Number(e.target.value) || 1) })}
                        aria-label={`Maximum — ${x.label}`}
                      />
                    )}
                    <span className="outils">
                      <button
                        onClick={() => deplacer(x.key, -1)}
                        disabled={i === 0}
                        title="Monter"
                        aria-label={`Monter ${x.label}`}
                      >
                        ↑
                      </button>
                      <button
                        onClick={() => deplacer(x.key, 1)}
                        disabled={i === lignes.length - 1}
                        title="Descendre"
                        aria-label={`Descendre ${x.label}`}
                      >
                        ↓
                      </button>
                      <button
                        className="oter"
                        onClick={() => oter(x.key)}
                        title={archivable(x.key) ? 'Archiver : mise de côté, les valeurs restent' : 'Retirer de la fiche'}
                        aria-label={`${archivable(x.key) ? 'Archiver' : 'Retirer'} ${x.label}`}
                      >
                        ✕
                      </button>
                    </span>
                  </div>
                ))}
                </>
              )}
              {partie === 'stats' && spec.statsArchivees?.length ? (
                <div className="fc-archives">
                  <span className="eyebrow">Archivées — hors du jeu, valeurs gardées</span>
                  {spec.statsArchivees.map((x) => (
                    <div className="fc-ligne fc-archivee" key={x.key}>
                      <span className="poignee" aria-hidden="true">
                        ⠿
                      </span>
                      <span className="fc-code">{x.code || x.label.slice(0, 3).toUpperCase()}</span>
                      <span className="nom">{x.label}</span>
                      <button className="btn btn-sm btn-ghost" onClick={() => retablir(x.key)}>
                        Rétablir
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </section>

          {!sansCatalogue ? (
          <section className="card fc-carte">
            <header>
              <h4>Catalogue</h4>
              <div className="fc-cherche">
                <IconSearch />
                <input
                  type="search"
                  value={filtre}
                  onChange={(e) => setFiltre(e.target.value)}
                  placeholder="Chercher…"
                  aria-label="Chercher dans le catalogue"
                />
              </div>
            </header>
            <div className="fc-defile">
              {propositions.length === 0 ? (
                <p className="fc-rien">
                  {filtre ? (
                    <>
                      Rien qui ressemble à <b>« {filtre} »</b>. Écris-le en bas : il entrera au
                      catalogue et te suivra dans tes autres campagnes.
                    </>
                  ) : (
                    <>Ton catalogue de {p.des} est vide. Écris la première en bas.</>
                  )}
                </p>
              ) : (
                <div className="fc-puces">
                  {propositions.map((e) => {
                    const pose = posees.has(cleDe(e.label))
                    return (
                      <span className={`fc-puce${pose ? ' posee' : ''}${e.builtin ? '' : ' mienne'}`} key={e.uid}>
                        <button
                          onClick={() => basculer(e)}
                          title={pose ? `Retirer ${e.label} de la fiche` : `Poser ${e.label} sur la fiche`}
                        >
                          <span className="marque">{pose ? <IconCheck /> : <IconPlus />}</span>
                          {e.code ? <span className="cod">{e.code}</span> : null}
                          <span>{e.label}</span>
                        </button>
                        {!e.builtin && (
                          <button
                            className="oublier"
                            onClick={() => void oublier(e)}
                            title="Oublier du catalogue"
                            aria-label={`Oublier ${e.label} du catalogue`}
                          >
                            ✕
                          </button>
                        )}
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="fc-creer">
              <span className="eyebrow">Écrire une {p.un}</span>
              <div className="rang">
                <input
                  ref={champNeuf}
                  className="long"
                  type="text"
                  value={saisie.label}
                  onChange={(e) => setSaisie({ ...saisie, label: e.target.value })}
                  onKeyDown={(e) => e.key === 'Enter' && void creer()}
                  placeholder={
                    { stats: 'Nom complet : Sang-froid', skills: 'Tenir le choc', gauges: 'Souffle' }[partie]
                  }
                  aria-label={`Nom de la ${p.un}`}
                  spellCheck={false}
                />
                <button className="btn btn-sm btn-brass" onClick={() => void creer()}>
                  Ajouter
                </button>
              </div>
              <p className="note">
                Posée sur la fiche <b>et gardée dans ton catalogue</b> — tu la retrouveras dans tes
                autres campagnes sans la retaper.
              </p>
            </div>
          </section>
          ) : null}
        </div>

        <footer className="fc-pied">
          <p className="fc-suite">
            {s.characters.length === 0 ? (
              <>Aucun personnage pour l’instant : cette fiche servira aux premiers créés.</>
            ) : (
              <>
                <details className="fc-qui">
                  <summary>
                    <b>
                      {s.characters.length} personnage{s.characters.length > 1 ? 's' : ''}
                    </b>{' '}
                    suive{s.characters.length > 1 ? 'nt' : ''} cette fiche
                    {(() => {
                      const pj = s.characters.filter((c) => c.kind === 'pj').length
                      const pnj = s.characters.length - pj
                      return ` (${pj} joueur${pj > 1 ? 's' : ''}, ${pnj} PNJ)`
                    })()}
                  </summary>
                  <span className="fc-qui-liste">
                    <span>
                      <em>Joueurs :</em>{' '}
                      {s.characters
                        .filter((c) => c.kind === 'pj')
                        .map((c) => c.name)
                        .join(', ') || 'aucun'}
                    </span>
                    <span>
                      <em>PNJ :</em>{' '}
                      {s.characters
                        .filter((c) => c.kind !== 'pj')
                        .map((c) => c.name)
                        .join(', ') || 'aucun'}
                    </span>
                  </span>
                </details>
                . Les valeurs déjà saisies sont
                conservées
                {nbPertes > 0 ? (
                  <span className="perte">
                    {' '}
                    — sauf sur {nbPertes} ligne{nbPertes > 1 ? 's' : ''} que tu retires.
                  </span>
                ) : (
                  '.'
                )}
              </>
            )}
          </p>
          <div className="spacer" />
          <button className="btn" onClick={fermer}>
            Annuler
          </button>
          <button className="btn btn-brass" onClick={() => void appliquer()} disabled={!modifie}>
            Appliquer à la campagne
          </button>
        </footer>

        {(() => {
          const sk = enFiche ? spec.skills.find((x) => x.key === enFiche) : undefined
          return sk ? (
            <FicheCompetence
              sk={sk}
              stats={spec.stats}
              onChange={(patch) =>
                toucher({
                  ...spec,
                  skills: spec.skills.map((x) => (x.key === sk.key ? { ...x, ...patch } : x))
                })
              }
              onClose={() => setEnFiche(null)}
              onEnregistrer={async () => {
                if (!(await enregistrer())) return
                s.toast(`« ${sk.label.trim() || 'La compétence'} » enregistrée sur la fiche.`)
                setEnFiche(null)
              }}
            />
          ) : null
        })()}
      </div>
    </div>
  )
}

/**
 * Une compétence dans la liste : sa vignette, son nom, le début de sa
 * description et son jet — comme le joueur la verra. Un clic ouvre sa fiche,
 * où tout se modifie, le nom compris.
 */
function LigneCompetence({
  sk,
  stats,
  image,
  onOuvrir
}: {
  sk: SkillSpec
  stats: StatSpec[]
  image: { url?: string | null; poster?: string | null } | null
  onOuvrir: () => void
}): JSX.Element {
  const ex = exigenceDe(sk, stats)
  const st = sk.caracKey ? stats.find((x) => x.key === sk.caracKey) : undefined
  const g = sk.reussite?.bonus
  const src = image ? (image.poster ?? image.url ?? null) : null
  return (
    <button className="fc-comp" onClick={onOuvrir} title="Ouvrir la fiche : image, nom, description, jet, réussite">
      <span className="fc-comp-img">
        {src ? <img src={src} alt="" draggable={false} loading="lazy" /> : <span>{ex.nom.slice(0, 1)}</span>}
      </span>
      <span className="fc-comp-texte">
        <span className="fc-comp-nom">
          <b>{ex.nom || 'Sans nom'}</b>
          {ex.texte ? <em>{ex.texte}</em> : null}
        </span>
        <span className={`fc-comp-desc${sk.description?.trim() ? '' : ' vide'}`}>
          {sk.description?.trim() || 'Pas encore de description'}
        </span>
      </span>
      <span className="fc-comp-jet">
        {st && sk.seuil != null ? (
          <span className="or">
            {st.code ?? st.label} {sk.seuil}+
          </span>
        ) : (
          <span className="vide">pas de jet</span>
        )}
        {g && g.valeur ? (
          <span className="gain">
            {g.valeur > 0 ? '+' : '−'}
            {Math.abs(g.valeur)} {g.caracKey ? (stats.find((x) => x.key === g.caracKey)?.code ?? '') : 'tout'}
          </span>
        ) : sk.reussite?.texte?.trim() ? (
          <span className="gain">texte</span>
        ) : null}
      </span>
    </button>
  )
}

/* ============================================================
   La couleur d'une jauge
   ============================================================ */

function Teinte({
  couleur,
  onChange
}: {
  couleur: GaugeSpec['color']
  onChange: (c: GaugeSpec['color']) => void
}): JSX.Element {
  /* La grille s'ouvre sous la pastille, en position fixe : la liste qui la
     porte défile, et la couperait. */
  const [ouverte, setOuverte] = useState<{ x: number; y: number } | null>(null)
  const grille = useRef<HTMLDivElement>(null)
  useEchap(() => setOuverte(null), !!ouverte)
  useEffect(() => {
    if (!ouverte) return
    const h = (e: MouseEvent): void => {
      if (!grille.current?.contains(e.target as Node)) setOuverte(null)
    }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ouverte])
  return (
    <span className="fc-teintes">
      <button
        className={`fc-pastille g-${couleur}`}
        aria-label={`Couleur de la jauge : ${DIT[couleur]}`}
        aria-expanded={!!ouverte}
        title={DIT[couleur]}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setOuverte(ouverte ? null : { x: r.left, y: r.bottom + 4 })
        }}
      />
      {ouverte ? (
        <div
          ref={grille}
          className="fc-grille-teintes"
          role="radiogroup"
          aria-label="Couleur de la jauge"
          style={{ left: ouverte.x, top: ouverte.y }}
        >
          {COULEURS.map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={c === couleur}
              aria-label={DIT[c]}
              title={DIT[c]}
              className={`fc-pastille g-${c}`}
              onClick={() => {
                onChange(c)
                setOuverte(null)
              }}
            />
          ))}
        </div>
      ) : null}
    </span>
  )
}

/* ---------------- utilitaires ---------------- */

function sansAccent(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}

/**
 * La clé d'une brique se déduit de son nom : c'est elle qui relie la fiche
 * aux valeurs déjà saisies. Deux briques de même nom donneraient la même clé —
 * `prises` sert à en écarter une, au prix d'un suffixe.
 */
function cleDe(label: string, prises: string[] = []): string {
  const base = sansAccent(label).replace(/[^a-z0-9]+/g, '') || 'brique'
  if (!prises.includes(base)) return base
  let n = 2
  while (prises.includes(base + n)) n++
  return base + n
}
