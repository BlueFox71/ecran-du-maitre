/**
 * Les vignettes d'assets d'une étape.
 *
 * Rangées (`parCategorie`) : une rangée d'icônes pour les catégories, une
 * rangée d'icônes plus petites pour les sous-catégories de celle qui est
 * ouverte, et une loupe pour chercher par nom. Le choix est retenu le temps de
 * la session, d'une étape à l'autre.
 *
 * L'icône d'un rayon est une image du pack (`icones/<nom>.png`) ; tant qu'elle
 * n'existe pas, on montre la vignette d'un objet du rayon.
 */
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  colonnesDuCatalogue,
  estAzeroth,
  filtrerAssets,
  filtrerObjets,
  placeDansLeCatalogue,
  rangement,
  THEMES,
  type AssetConstruction
} from '@shared/constructionAssets'
import { urlAsset } from './images'

/** Le rangement choisi, retenu tant que l'application est ouverte — un par palette (sols, objets…). */
type Memoire = {
  categorie: string | null
  sous: string | null
  recherche: string
  chercher: boolean
  /** Le catalogue des objets : le décor choisi (`null` : tous). */
  theme?: string | null
}
const memoires = new Map<string, Memoire>()
const ecoutes = new Set<() => void>()
const memoireDe = (cle: string): Memoire => {
  let m = memoires.get(cle)
  if (!m) memoires.set(cle, (m = { categorie: null, sous: null, recherche: '', chercher: false }))
  return m
}
/* Un rangement partagé : les filtres et la grille d'une même palette peuvent
   vivre à deux endroits du panneau (les filtres figés, la grille qui défile). */
function useRangement(cle: string): [Memoire, (patch: Partial<Memoire>) => void] {
  const m = useSyncExternalStore(
    (f) => {
      ecoutes.add(f)
      return () => ecoutes.delete(f)
    },
    () => memoireDe(cle)
  )
  const changer = (patch: Partial<Memoire>): void => {
    memoires.set(cle, { ...memoireDe(cle), ...patch })
    for (const f of ecoutes) f()
  }
  return [m, changer]
}

/* Le filtre World of Warcraft : un seul bouton, dans la barre de la construction,
   qui ne laisse que les assets d'Azeroth dans toutes les palettes. */
let wow = false
const ecoutesWow = new Set<() => void>()
export function useFiltreWow(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore(
    (f) => {
      ecoutesWow.add(f)
      return () => ecoutesWow.delete(f)
    },
    () => wow
  )
  const changer = (n: boolean): void => {
    wow = n
    for (const f of ecoutesWow) f()
  }
  return [v, changer]
}

/** Le nom de fichier de l'icône d'un rayon : « Toiles d'araignées » → `toiles-d-araignees`. */
export function slug(nom: string): string {
  return nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** L'icône d'un rayon : son image dédiée, sinon celle d'un objet qui y est rangé. */
function IconeRayon({ nom, repli }: { nom: string; repli: AssetConstruction | undefined }): JSX.Element {
  const [manque, setManque] = useState(false)
  if (!manque) return <img src={`jdr://construction/pack/icones/${slug(nom)}.png`} alt="" onError={() => setManque(true)} />
  return repli ? <img src={urlAsset(repli)} alt="" /> : <span className="at-icone-vide" />
}

/** « Tout » : quatre petits carrés. */
const IconeTout = (): JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="4" y="4" width="7" height="7" rx="1.5" />
    <rect x="13" y="4" width="7" height="7" rx="1.5" />
    <rect x="4" y="13" width="7" height="7" rx="1.5" />
    <rect x="13" y="13" width="7" height="7" rx="1.5" />
  </svg>
)

const IconeLoupe = (): JSX.Element => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="6" fill="none" strokeWidth="2.2" />
    <path d="M15 15l5 5" strokeWidth="2.4" strokeLinecap="round" />
  </svg>
)

function Tuiles({
  liste,
  estChoisi,
  onChoisir
}: {
  liste: AssetConstruction[]
  estChoisi: (a: AssetConstruction) => boolean
  onChoisir: (a: AssetConstruction) => void
}): JSX.Element {
  return (
    <div className="at-tuiles">
      {liste.map((a) => (
        <button
          key={a.id}
          className="at-tuile"
          aria-pressed={estChoisi(a)}
          title={a.sousCategorie ? `${a.nom} · ${a.categorie} › ${a.sousCategorie}` : a.nom}
          onClick={() => onChoisir(a)}
        >
          {/* Une bande de mur, si mince, se lit mieux quand elle remplit le carré. */}
          <img className={a.type === 'mur' ? 'couvre' : undefined} src={urlAsset(a)} alt="" loading="lazy" />
          {a.nom}
        </button>
      ))}
    </div>
  )
}

export function Palette({
  assets,
  choisi,
  choisis,
  onChoisir,
  parCategorie = false,
  cle = 'objets',
  partie = 'tout'
}: {
  assets: AssetConstruction[]
  choisi: string | null
  /** Plusieurs vignettes cochées à la fois (le mode aléatoire de la Déco). */
  choisis?: string[]
  onChoisir: (a: AssetConstruction) => void
  parCategorie?: boolean
  /** La palette dont on retient le rangement : deux palettes ne se mélangent pas. */
  cle?: string
  /** Ce qu'on affiche ici : tout, seulement les filtres, ou seulement la grille. */
  partie?: 'tout' | 'filtres' | 'tuiles'
}): JSX.Element {
  const [{ categorie, sous, recherche, chercher }, changer] = useRangement(cle)
  const [filtreWow] = useFiltreWow()
  const setCategorie = (v: string | null): void => changer({ categorie: v, sous: null })
  const setSous = (v: string | null): void => changer({ sous: v })
  const setRecherche = (v: string): void => changer({ recherche: v })
  const setChercher = (v: boolean): void => changer({ chercher: v, ...(v ? {} : { recherche: '' }) })

  if (!assets.length) return <p className="at-vide">Aucun asset de ce type pour l’instant.</p>
  if (filtreWow) assets = assets.filter(estAzeroth)
  if (!assets.length) return partie === 'tuiles' ? <></> : <p className="at-vide">Aucun asset World of Warcraft ici.</p>
  const estChoisi = (a: AssetConstruction): boolean => (choisis ? choisis.includes(a.id) : choisi === a.id)
  if (!parCategorie) return <Tuiles liste={assets} estChoisi={estChoisi} onChoisir={onChoisir} />

  const rayons = rangement(assets)
  /* Un rayon retenu qui n'existe plus (un import retiré) : on revient à tout. */
  const cat = rayons.some((r) => r.categorie === categorie) ? categorie : null
  const sousCats = rayons.find((r) => r.categorie === cat)?.sous ?? []
  const sc = sous && sousCats.includes(sous) ? sous : null
  const liste = filtrerAssets(assets, { categorie: cat, sous: sc, recherche: chercher ? recherche : '' })
  const repliCat = (c: string): AssetConstruction | undefined => assets.find((a) => a.categorie === c)
  const repliSous = (c: string, s: string): AssetConstruction | undefined =>
    assets.find((a) => a.categorie === c && a.sousCategorie === s)

  /* Sans filtre, on titre par catégorie ; dans une catégorie, par sous-catégorie. */
  const groupes: { titre: string; liste: AssetConstruction[] }[] =
    chercher && recherche.trim()
      ? [{ titre: '', liste }]
      : !cat
        ? rayons.map((r) => ({ titre: r.categorie, liste: liste.filter((a) => a.categorie === r.categorie) }))
        : !sc && sousCats.length
          ? [
              ...sousCats.map((s) => ({ titre: s, liste: liste.filter((a) => a.sousCategorie === s) })),
              { titre: '', liste: liste.filter((a) => !a.sousCategorie) }
            ]
          : [{ titre: '', liste }]

  const filtres = (
    <>
      <div className="at-icones" role="group" aria-label="Catégories">
        <button className="at-icone" aria-pressed={!cat} title="Tout" onClick={() => setCategorie(null)}>
          <IconeTout />
          <span>Tout</span>
        </button>
        {rayons.map((r) => (
          <button
            key={r.categorie}
            className="at-icone"
            aria-pressed={cat === r.categorie}
            title={r.categorie}
            onClick={() => setCategorie(r.categorie)}
          >
            <IconeRayon nom={r.categorie} repli={repliCat(r.categorie)} />
            <span>{r.categorie}</span>
          </button>
        ))}
        <button className="at-icone" aria-pressed={chercher} title="Chercher par nom" onClick={() => setChercher(!chercher)}>
          <IconeLoupe />
          <span>Chercher</span>
        </button>
      </div>
      {chercher ? (
        <input
          className="at-champ at-recherche"
          type="search"
          autoFocus
          placeholder="Chercher un objet…"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
      ) : null}
      {cat && sousCats.length ? (
        <div className="at-icones at-sous" role="group" aria-label="Sous-catégories">
          <button className="at-icone" aria-pressed={!sc} title={`Tout ${cat}`} onClick={() => setSous(null)}>
            <IconeTout />
            <span>Tout</span>
          </button>
          {sousCats.map((s) => (
            <button key={s} className="at-icone" aria-pressed={sc === s} title={s} onClick={() => setSous(s)}>
              <IconeRayon nom={s} repli={repliSous(cat, s)} />
              <span>{s}</span>
            </button>
          ))}
        </div>
      ) : null}
    </>
  )
  const grille = (
    <>
      {liste.length ? (
        groupes
          .filter((g) => g.liste.length)
          .map((g, i) => (
            <div key={g.titre || i} className="at-section">
              {g.titre ? <span className="eyebrow">{g.titre}</span> : null}
              <Tuiles liste={g.liste} estChoisi={estChoisi} onChoisir={onChoisir} />
            </div>
          ))
      ) : (
        <p className="at-vide">Rien ne correspond.</p>
      )}
    </>
  )
  if (partie === 'filtres') return <div className="at-rangement">{filtres}</div>
  if (partie === 'tuiles') return <div className="at-rangement">{grille}</div>
  return (
    <div className="at-rangement">
      {filtres}
      {grille}
    </div>
  )
}

/* ============================================================
   Le catalogue des objets : thème, familles, rayons, grille
   ============================================================ */

/**
 * Le pictogramme d'une famille ou d'un rayon : l'icône blanche du pack
 * (assombrie en thème clair), sinon la vignette d'un objet du rayon.
 */
function Picto({ nom, repli }: { nom: string; repli: AssetConstruction | undefined }): JSX.Element {
  const [manque, setManque] = useState(false)
  if (!manque)
    return (
      <img className="at-picto" src={`jdr://construction/pack/icones/${slug(nom)}.png`} alt="" onError={() => setManque(true)} />
    )
  return repli ? <img src={urlAsset(repli)} alt="" /> : <span className="at-icone-vide" />
}

/**
 * Les objets de la Déco, rangés comme dans un éditeur de cartes : le décor
 * en liste déroulante, une colonne de familles, une colonne de rayons pour la
 * famille ouverte, et à droite la recherche et une grille de grandes
 * vignettes, le nom au survol. La recherche porte sur tout le décor.
 */
export function CatalogueObjets({
  assets,
  choisi,
  choisis,
  onChoisir,
  apres
}: {
  assets: AssetConstruction[]
  choisi: string | null
  choisis?: string[]
  onChoisir: (a: AssetConstruction) => void
  /** Ce qui suit la grille, dans la même zone qui défile (l'import d'une image). */
  apres?: ReactNode
}): JSX.Element {
  const [m, changer] = useRangement('catalogue-objets')
  const [filtreWow] = useFiltreWow()
  if (filtreWow) assets = assets.filter(estAzeroth)
  /* Le filtre WoW tient lieu de thème : la liste déroulante se fige sur Azeroth. */
  const theme = filtreWow ? null : m.theme && THEMES.includes(m.theme) ? m.theme : null
  const colonnes = colonnesDuCatalogue(assets, theme)
  /* Une famille, un rayon retenus qui n'existent pas dans ce décor : on revient à tout. */
  const famille = colonnes.some((c) => c.famille === m.categorie) ? m.categorie : null
  const rayons = colonnes.find((c) => c.famille === famille)?.rayons ?? []
  const rayon = m.sous && rayons.includes(m.sous) ? m.sous : null
  const recherche = m.recherche.trim()
  const liste = filtrerObjets(assets, recherche ? { theme, recherche } : { theme, famille, rayon })
  const estChoisi = (a: AssetConstruction): boolean => (choisis ? choisis.includes(a.id) : choisi === a.id)
  const premier = (f: string, r?: string): AssetConstruction | undefined =>
    assets.find((a) => {
      const p = placeDansLeCatalogue(a)
      return p.famille === f && (!r || p.rayon === r)
    })

  /* Sans recherche ni rayon, des titres discrets disent où l'on est dans la grille. */
  const titreDe = (a: AssetConstruction): string => {
    const p = placeDansLeCatalogue(a)
    return famille ? (p.rayon ?? '') : p.famille
  }
  const ordre = (a: AssetConstruction): number => {
    const p = placeDansLeCatalogue(a)
    const f = colonnes.findIndex((c) => c.famille === p.famille)
    const r = colonnes[f]?.rayons.indexOf(p.rayon ?? '') ?? 0
    return f * 100 + r
  }
  const groupes: { titre: string; liste: AssetConstruction[] }[] = []
  if (recherche || rayon) groupes.push({ titre: '', liste })
  else
    for (const a of [...liste].sort((x, y) => ordre(x) - ordre(y))) {
      const t = titreDe(a)
      const g = groupes[groupes.length - 1]
      if (g && g.titre === t) g.liste.push(a)
      else groupes.push({ titre: t, liste: [a] })
    }

  return (
    <div className="at-catalogue">
      <label className="at-theme">
        <span className="eyebrow">Thème</span>
        <select
          className="at-champ"
          value={filtreWow ? 'Azeroth' : (theme ?? '')}
          disabled={filtreWow}
          title={filtreWow ? 'Filtre World of Warcraft actif (bouton WoW de la barre)' : undefined}
          onChange={(e) => changer({ theme: e.target.value || null })}
        >
          <option value="">Tous les thèmes</option>
          {THEMES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <div className="at-catalogue-corps">
        <div className="at-col-icones" role="group" aria-label="Familles">
          <button
            className="at-icone"
            aria-pressed={!famille}
            title="Tout"
            onClick={() => changer({ categorie: null, sous: null, recherche: '' })}
          >
            <IconeTout />
          </button>
          {colonnes.map((c) => (
            <button
              key={c.famille}
              className="at-icone"
              aria-pressed={famille === c.famille}
              title={c.famille}
              onClick={() => changer({ categorie: c.famille, sous: null, recherche: '' })}
            >
              <Picto nom={c.famille} repli={premier(c.famille)} />
            </button>
          ))}
        </div>
        {famille && rayons.length ? (
          <div className="at-col-icones" role="group" aria-label={`Rayons · ${famille}`}>
            <button
              className="at-icone"
              aria-pressed={!rayon}
              title={`Tout · ${famille}`}
              onClick={() => changer({ sous: null, recherche: '' })}
            >
              <IconeTout />
            </button>
            {rayons.map((r) => (
              <button
                key={r}
                className="at-icone"
                aria-pressed={rayon === r}
                title={r}
                onClick={() => changer({ sous: r, recherche: '' })}
              >
                <Picto nom={r} repli={premier(famille, r)} />
              </button>
            ))}
          </div>
        ) : null}
        <div className="at-catalogue-droite">
          <div className="at-recherche-ligne">
            <IconeLoupe />
            <input
              className="at-champ at-recherche"
              type="search"
              placeholder={theme ? `Chercher · ${theme}` : 'Chercher un objet…'}
              value={m.recherche}
              onChange={(e) => changer({ recherche: e.target.value })}
            />
          </div>
          <div className="at-catalogue-grille">
            {liste.length ? (
              groupes.map((g, i) => (
                <div key={`${g.titre}-${i}`} className="at-groupe-objets">
                  {g.titre ? <span className="eyebrow">{g.titre}</span> : null}
                  <div className="at-vignettes">
                    {g.liste.map((a) => (
                      <button
                        key={a.id}
                        className="at-vignette"
                        aria-pressed={estChoisi(a)}
                        title={a.nom}
                        aria-label={a.nom}
                        onClick={() => onChoisir(a)}
                      >
                        <img src={urlAsset(a)} alt="" loading="lazy" />
                      </button>
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="at-vide">Rien ne correspond.</p>
            )}
            {apres}
          </div>
        </div>
      </div>
    </div>
  )
}
