/**
 * Les outils de chasse du joueur, sur la page Pion : ceux qu'il porte et ceux
 * qu'il a posés, sous le plan (au téléphone, en bande) ou à côté (à la
 * tablette en paysage, en colonne).
 *
 * Chaque carte montre l'appareil vivant — les LED de l'EMF, les degrés du
 * thermomètre — et, en main, de quoi l'allumer ou le poser sans quitter le
 * plan. Un toucher sur la carte ouvre l'appareil en grand par-dessus la page ;
 * le retour du téléphone le referme. Un appareil posé à portée de main — le
 * sien ou celui d'un autre, pourvu qu'on le voie — porte un bouton
 * « Ramasser ». Sa valeur ne s'affiche que si le joueur a de quoi la lire
 * d'où il est.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { styleMiroir } from '@shared/empreintes'

/** Une empreinte révélée, prise dans le faisceau de sa lampe UV. */
export interface EmpreinteEclairee {
  id: number
  url: string
  /** Le MJ ne l'a donnée que floue : elle le reste ici aussi. */
  flou: boolean
  /** Posée en miroir : son image se montre retournée. */
  miroir: boolean
  /** Le faisceau vient de la quitter : elle reste un moment. */
  passee: boolean
}

/** Tous les combien on redemande l'heure du poste (les horloges dérivent un peu). */
const HEURE_MS = 5 * 60 * 1000

/**
 * Ce qu'il faut ajouter à l'horloge de ce téléphone pour lire celle du poste,
 * mesuré au milieu de l'aller-retour. Demandé seulement quand un outil qui
 * parle est en vue, puis toutes les cinq minutes.
 */
function useDecalagePoste(api: string, utile: boolean): number {
  const [decalage, setDecalage] = useState(0)
  useEffect(() => {
    if (!utile) return
    let vivant = true
    const mesurer = async (): Promise<void> => {
      try {
        const avant = Date.now()
        const r = await fetch(`${api}/api/heure`)
        const { t } = (await r.json()) as { t: number }
        const apres = Date.now()
        if (vivant && Number.isFinite(t)) setDecalage(t - (avant + apres) / 2)
      } catch {
        /* le poste ne répond pas : on garde le dernier décalage connu */
      }
    }
    void mesurer()
    const minuterie = setInterval(() => void mesurer(), HEURE_MS)
    return () => {
      vivant = false
      clearInterval(minuterie)
    }
  }, [api, utile])
  return decalage
}
import { seRegleAllume, type OutilChasse, type OutilTelephone } from '@shared/chasse'
import type { ParoleTelephone } from '@shared/parole'
import type { CadreCarre } from '@shared/types'
import { VueLivre, VuePlanche, VueSpirit, dureeVoix, livreEcrit, plancheBouge } from '../shared/chasse/Vues'
import { useMaintenant } from '../shared/chasse/temps'
import { PhotoEmf } from '../mj/chasse/PhotoEmf'
import { EcranThermometre } from '../mj/chasse/EcranThermometre'
import { useNiveauVivant, useTemperatureVivante } from '../mj/chasse/vivant'
import { texteTemperature } from '../mj/chasse/temperature'
import { LEDS_EMF, ledsVisibles } from '../mj/chasse/emf'
import { imageOutil } from '../shared/outilsChasse'
import { Visage } from '../shared/Visage'
import { useRetourFerme } from './Mobile'

/** Un geste vers le serveur ; le refus (`{ erreur }`) revient en clair, `null` si tout va bien. */
async function envoyer(
  api: string,
  jeton: string,
  route: 'allumer' | 'poser',
  corps: Record<string, unknown>
): Promise<string | null> {
  try {
    const r = await fetch(`${api}/api/${route}?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corps)
    })
    if (r.ok) return null
    const erreur = (await r.json().catch(() => ({}))).erreur ?? 'Le serveur a refusé.'
    return erreur === 'gele' ? 'L’écran est figé : rien ne part.' : erreur
  } catch {
    return 'Le serveur ne répond pas.'
  }
}

/** L'appareil en grand, vivant : le niveau tremble, la température glisse, le livre s'écrit… */
function Appareil({
  o,
  p,
  decalage
}: {
  o: { outil: OutilChasse; allume: boolean; valeur: number | null }
  p?: ParoleTelephone
  decalage: number
}): JSX.Element {
  if (o.outil === 'emf' || o.outil === 'thermometre')
    return (
      <div className="m-appareil">
        {o.outil === 'emf' ? <EmfVivant o={o} /> : <ThermometreVivant o={o} />}
      </div>
    )
  return (
    <div className={`m-parle m-parle-${o.outil}`}>
      <Parle outil={o.outil} allume={o.allume} p={p} decalage={decalage} />
    </div>
  )
}

/** Un outil qui parle, réglé sur l'horloge du poste : il ne s'anime que quand il se passe quelque chose. */
function Parle({
  outil,
  allume,
  p,
  decalage
}: {
  outil: 'spiritbox' | 'livre' | 'planche'
  allume: boolean
  p?: ParoleTelephone
  decalage: number
}): JSX.Element {
  const maintenant = Date.now() + decalage
  const actif =
    outil === 'livre'
      ? livreEcrit(p?.pages ?? [], maintenant)
      : outil === 'planche'
        ? plancheBouge(p?.goutte ?? null, maintenant)
        : !!p?.dit && maintenant < p.dit.a + dureeVoix(p.dit.texte)
  const t = useMaintenant(actif, decalage)
  if (outil === 'spiritbox') return <VueSpirit allume={allume} dit={p?.dit} maintenant={t} />
  if (outil === 'livre') return <VueLivre pages={p?.pages ?? []} maintenant={t} />
  return <VuePlanche goutte={p?.goutte ?? null} maintenant={t} />
}

/* Un composant par outil : chacun ne fait tourner que son animation. */
function EmfVivant({ o }: { o: { valeur: number | null; allume: boolean } }): JSX.Element {
  const niveau = useNiveauVivant(o.valeur ?? 0, o.allume)
  return <PhotoEmf n={niveau} eteint={!o.allume} />
}

function ThermometreVivant({ o }: { o: { valeur: number | null; allume: boolean } }): JSX.Element {
  const temperature = useTemperatureVivante(o.valeur ?? 0)
  return <EcranThermometre t={temperature} eteint={!o.allume} />
}

/** La lecture d'une carte, vivante elle aussi : les LED et le niveau, ou les degrés. */
function LectureEmf({ o }: { o: OutilTelephone }): JSX.Element {
  const niveau = useNiveauVivant(o.valeur ?? 0, o.allume)
  const n = ledsVisibles(niveau, o.allume)
  return (
    <>
      <span className="m-op-leds" aria-hidden="true">
        {LEDS_EMF.map((l, i) => (
          <i key={l.nom} style={i < n ? { background: l.couleur, boxShadow: `0 0 6px ${l.couleur}` } : undefined} />
        ))}
      </span>
      <span className="m-op-lu">
        {!o.allume ? 'éteint' : o.valeur == null ? '—' : `Niveau ${Math.max(0, Math.round(o.valeur))}`}
      </span>
    </>
  )
}

function LectureThermometre({ o }: { o: OutilTelephone }): JSX.Element {
  const t = useTemperatureVivante(o.valeur ?? 0)
  return (
    <span className={`m-op-lu m-op-degres${t < 10 ? ' froid' : ''}`}>
      {o.allume ? `${texteTemperature(t).replace('.', ',')} °C` : 'éteint'}
    </span>
  )
}

/** Ce que lit l'appareil, s'il y a de quoi le lire d'ici. */
function Lecture({ o }: { o: OutilTelephone }): JSX.Element {
  /* Les outils qui parlent ne mesurent rien : on dit s'ils sont en marche, ou comment les lire. */
  if (o.outil === 'spiritbox') return <span className="m-op-lu">{o.allume ? 'allumée' : 'éteinte'}</span>
  if (o.outil === 'livre' || o.outil === 'planche') return <small>touche pour {o.outil === 'livre' ? 'le' : 'la'} lire</small>
  /* Rien à lire d'ici : l'EMF garde ses LED éteintes et le thermomètre un tiret,
     pour que la carte ne change pas de taille. */
  if (o.valeur == null && o.outil !== 'emf') return <span className="m-op-lu">{o.allume ? '—' : 'éteint'}</span>
  return o.outil === 'emf' ? <LectureEmf o={o} /> : <LectureThermometre o={o} />
}

/** Un appareil — ou un objet découvert — posé assez près du pion pour qu'on le ramasse. */
export interface AppareilAPortee {
  id: number
  nom: string
  /** Absent pour un objet ordinaire : on montre alors son image. */
  outil?: OutilChasse
  image?: string | null
  cadre?: CadreCarre | null
}

/** L'endroit du corps où un objet est porté. */
export interface PlacePortee {
  cle: string
  nom: string
}

/** La main gauche, la main droite, puis le reste : partout dans le même ordre. */
export const rangPlace = (cle: string | null | undefined): number =>
  cle === 'main-g' ? 0 : cle === 'main-d' ? 1 : 2

/** L'étiquette de l'endroit où un objet est porté ; une main se remarque davantage. */
export function EtiquettePlace({ place }: { place: PlacePortee }): JSX.Element {
  return <span className={`m-place${rangPlace(place.cle) < 2 ? ' main' : ''}`}>{place.nom}</span>
}

export function ObjetsDuPion({
  outils,
  lampesUv = [],
  places,
  empreintes = [],
  jeton,
  api,
  aPortee = [],
  onRamasser,
  paroles = []
}: {
  outils: OutilTelephone[]
  /** Ses lampes UV en main : pas des appareils, mais des outils de chasse qu'on allume. */
  lampesUv?: { placementId: number; nom: string; allumee: boolean }[]
  /** Où il porte chaque objet, par exemplaire : on dit dans quelle main il est. */
  places?: Map<number, PlacePortee>
  /** Les empreintes que sa lampe éclaire à cet instant, la plus proche d'abord. */
  empreintes?: EmpreinteEclairee[]
  jeton: string
  api: string
  aPortee?: AppareilAPortee[]
  onRamasser?: (placementId: number) => void
  /** Ce que disent la spirit box, le livre, la planche qu'il tient ou qui sont posés près de lui. */
  paroles?: ParoleTelephone[]
}): JSX.Element | null {
  const [ouvert, setOuvert] = useState<number | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  /* Les empreintes en grand : gardées telles quelles, même si le faisceau bouge. */
  const [loupe, setLoupe] = useState<EmpreinteEclairee[] | null>(null)
  useRetourFerme(!!loupe, () => setLoupe(null))
  /* Ce qu'il faut ajouter à l'horloge de cet appareil pour lire celle du poste. */
  const decalage = useDecalagePoste(api, paroles.length > 0)
  const parole = (placementId: number): ParoleTelephone | undefined => paroles.find((p) => p.placementId === placementId)
  /* Un outil qui parle, posé près de lui par quelqu'un d'autre : il le lit sans l'avoir. */
  const proches = paroles.filter((p) => !outils.some((o) => o.placementId === p.placementId))
  /* L'appareil en grand : un outil en main, ou un outil qui parle qu'il voit. */
  const grand = outils.find((o) => o.placementId === ouvert && o.ou === 'main') ?? null
  const grandProche = !grand
    ? (paroles.find((p) => p.placementId === ouvert) ?? null)
    : null
  useRetourFerme(!!grand || !!grandProche, () => setOuvert(null))

  /* Ceux qu'un autre a posés : ils ne sont pas dans ma liste, mais je peux les prendre. */
  const autres = aPortee.filter(
    (a) => !outils.some((o) => o.placementId === a.id) && !proches.some((p) => p.placementId === a.id)
  )
  const peutRamasser = (id: number): boolean => !!onRamasser && aPortee.some((a) => a.id === id)
  /* Seulement ce qu'on porte ; un appareil posé ne revient que quand on est
     assez près pour le ramasser. */
  const visibles = outils.filter(
    (o) => o.ou === 'main' || peutRamasser(o.placementId) || (o.ou === 'lieu' && !!parole(o.placementId))
  )
  if (!visibles.length && !autres.length && !proches.length && !lampesUv.length) return null

  const geste = async (route: 'allumer' | 'poser', o: OutilTelephone): Promise<void> => {
    setErreur(null)
    setEnvoi(true)
    const refus = await envoyer(
      api,
      jeton,
      route,
      route === 'allumer' ? { placementId: o.placementId, allumee: !o.allume } : { placementId: o.placementId }
    )
    setEnvoi(false)
    if (refus) return setErreur(refus)
    if (route === 'poser' && ouvert === o.placementId) history.back()
  }

  const allumerLampe = async (placementId: number, allumee: boolean): Promise<void> => {
    setErreur(null)
    setEnvoi(true)
    const refus = await envoyer(api, jeton, 'allumer', { placementId, allumee })
    setEnvoi(false)
    if (refus) setErreur(refus)
  }

  /* En main d'abord : ce sont eux qu'on manie. */
  const tries = [...visibles.filter((o) => o.ou === 'main'), ...visibles.filter((o) => o.ou !== 'main')]

  const etiquette = (placementId: number): JSX.Element | null => {
    const place = places?.get(placementId)
    return place ? <EtiquettePlace place={place} /> : null
  }
  /* Les cartes ont pour clé leur exemplaire. Ce qui est posé n'a pas de place : il reste après. */
  const parMain = (cartes: JSX.Element[]): JSX.Element[] => {
    const rang = (c: JSX.Element): number => {
      const place = places?.get(Number(c.key))
      return place ? rangPlace(place.cle) : 3
    }
    return cartes.sort((a, b) => rang(a) - rang(b))
  }

  return (
    <section className="m-objets-pion">
      {loupe
        ? createPortal(
            <button className="m-zoom-pnj m-loupe-uv" onClick={() => setLoupe(null)} aria-label="Fermer l’image">
              <span className="m-loupe-images">
                {loupe.map((e) => (
                  <img key={e.id} className={e.flou ? 'flou' : ''} src={e.url} alt="Empreinte" style={styleMiroir(e.miroir)} />
                ))}
              </span>
              <span className="m-zoom-pnj-nom">
                <b>{loupe.length > 1 ? `${loupe.length} empreintes` : 'Une empreinte'}</b>
                <span>touche pour fermer</span>
              </span>
            </button>,
            document.body
          )
        : null}
      <span className="m-eyebrow">Mes objets</span>
      {erreur ? <p className="m-erreur">{erreur}</p> : null}
      <div className="m-op-liste">
        {/* La lampe UV : sa photo, son état, l'interrupteur. Ce qu'elle éclaire
            se voit sur le plan, dans son faisceau, et prend ici la place de
            sa photo ; un toucher l'agrandit. */}
        {parMain([...lampesUv.map((l) => (
          <div key={l.placementId} className="m-op-carte">
            {l.allumee && empreintes.length ? (
              <button
                className="m-op-ouvrir"
                aria-label="Agrandir ce que la lampe éclaire"
                onClick={() => setLoupe(empreintes)}
              >
                <span className={`m-op-img m-op-empreinte${empreintes[0].passee ? ' passee' : ''}`}>
                  <img
                    className={empreintes[0].flou ? 'flou' : ''}
                    src={empreintes[0].url}
                    alt=""
                    draggable={false}
                    style={styleMiroir(empreintes[0].miroir)}
                  />
                </span>
                <span className="m-op-texte" role="status">
                  {etiquette(l.placementId)}
                  <b>{l.nom}</b>
                  <span className="m-op-lu">
                    {empreintes[0].passee
                      ? 'vue à l’instant'
                      : empreintes.length > 1
                        ? `${empreintes.length} empreintes`
                        : 'Une empreinte'}
                  </span>
                </span>
              </button>
            ) : (
              <span className="m-op-ouvrir">
                <span className="m-op-img">
                  <Visage url={imageOutil('uv')} cadre={null} alt="" />
                </span>
                <span className="m-op-texte">
                  {etiquette(l.placementId)}
                  <b>{l.nom}</b>
                  <span className="m-op-lu">{l.allumee ? 'allumée' : 'éteinte'}</span>
                </span>
              </span>
            )}
            <span className="m-op-actions">
              <button
                className={`m-op-btn m-op-marche${l.allumee ? ' on' : ''}`}
                disabled={envoi}
                aria-pressed={l.allumee}
                aria-label={l.allumee ? `Éteindre ${l.nom}` : `Allumer ${l.nom}`}
                onClick={() => void allumerLampe(l.placementId, !l.allumee)}
              >
                <IconMarche />
                {l.allumee ? 'Éteindre' : 'Allumer'}
              </button>
            </span>
          </div>
        )),
        ...tries.map((o) =>
          o.ou === 'main' ? (
            <div key={o.placementId} className="m-op-carte">
              <button
                className="m-op-ouvrir"
                aria-label={`Ouvrir ${o.nom} en grand`}
                onClick={() => setOuvert(o.placementId)}
              >
                <span className="m-op-img">
                  <Visage url={imageOutil(o.outil)} cadre={null} alt="" />
                </span>
                <span className="m-op-texte">
                  {etiquette(o.placementId)}
                  <b>{o.nom}</b>
                  <Lecture o={o} />
                </span>
              </button>
              <span className="m-op-actions">
                {seRegleAllume(o.outil) ? (
                  <button
                    className={`m-op-btn m-op-marche${o.allume ? ' on' : ''}`}
                    disabled={envoi}
                    aria-pressed={o.allume}
                    aria-label={o.allume ? `Éteindre ${o.nom}` : `Allumer ${o.nom}`}
                    onClick={() => void geste('allumer', o)}
                  >
                    <IconMarche />
                    {o.allume ? 'Éteindre' : 'Allumer'}
                  </button>
                ) : null}
                <button className="m-op-btn m-op-poser" disabled={envoi} onClick={() => void geste('poser', o)}>
                  Poser par terre
                </button>
              </span>
            </div>
          ) : (
            <div key={o.placementId} className={`m-op-carte pose${peutRamasser(o.placementId) ? ' proche' : ''}`}>
              <button
                className="m-op-ouvrir"
                disabled={!parole(o.placementId)}
                aria-label={`Lire ${o.nom}`}
                onClick={() => setOuvert(o.placementId)}
              >
                <span className="m-op-img">
                  <Visage url={imageOutil(o.outil)} cadre={null} alt="" />
                </span>
                <span className="m-op-texte">
                  <b>{o.nom}</b>
                  <small>{peutRamasser(o.placementId) ? 'posé, à portée de main' : 'posé près de toi'}</small>
                  <Lecture o={o} />
                </span>
              </button>
              {peutRamasser(o.placementId) ? (
                <button className="m-op-btn m-op-ramasser" onClick={() => onRamasser!(o.placementId)}>
                  Ramasser
                </button>
              ) : null}
            </div>
          )
        )])}
        {proches.map((p) => (
          <div key={p.placementId} className={`m-op-carte pose${peutRamasser(p.placementId) ? ' proche' : ''}`}>
            <button className="m-op-ouvrir" aria-label={`Lire ${p.nom}`} onClick={() => setOuvert(p.placementId)}>
              <span className="m-op-img">
                <Visage url={imageOutil(p.outil)} cadre={null} alt="" />
              </span>
              <span className="m-op-texte">
                <b>{p.nom}</b>
                <small>posé près de toi</small>
              </span>
            </button>
            {peutRamasser(p.placementId) ? (
              <button className="m-op-btn m-op-ramasser" onClick={() => onRamasser!(p.placementId)}>
                Ramasser
              </button>
            ) : null}
          </div>
        ))}
        {autres.map((a) => (
          <div key={a.id} className="m-op-carte pose proche">
            <span className="m-op-img">
              {a.outil ? (
                <Visage url={imageOutil(a.outil)} cadre={null} alt="" />
              ) : a.image ? (
                <span className="m-op-vignette">
                  <Visage url={api + a.image} cadre={a.cadre ?? null} alt="" />
                </span>
              ) : (
                <span className="m-op-init" aria-hidden="true">
                  {a.nom.slice(0, 1).toUpperCase()}
                </span>
              )}
            </span>
            <span className="m-op-texte">
              <b>{a.nom}</b>
              <small>posé là, à portée de main</small>
            </span>
            {onRamasser ? (
              <button className="m-op-btn m-op-ramasser" onClick={() => onRamasser(a.id)}>
                Ramasser
              </button>
            ) : null}
          </div>
        ))}
      </div>

      {grand ? (
        <EnGrand nom={grand.nom}>
          <Appareil o={grand} p={parole(grand.placementId)} decalage={decalage} />
          {erreur ? <p className="m-erreur">{erreur}</p> : null}
          <div className="m-outil-actions">
            {seRegleAllume(grand.outil) ? (
              <button className="m-outil-btn" disabled={envoi} onClick={() => void geste('allumer', grand)}>
                {grand.allume ? 'Éteindre' : 'Allumer'}
              </button>
            ) : null}
            <button className="m-outil-btn m-op-poser" disabled={envoi} onClick={() => void geste('poser', grand)}>
              Poser par terre
            </button>
          </div>
        </EnGrand>
      ) : grandProche ? (
        <EnGrand nom={grandProche.nom}>
          {/* Posé, il ne s'allume pas d'ici : une spirit box qu'on entend est allumée. */}
          <Appareil
            o={{ outil: grandProche.outil, allume: !!grandProche.dit || grandProche.outil !== 'spiritbox', valeur: null }}
            p={grandProche}
            decalage={decalage}
          />
        </EnGrand>
      ) : null}
    </section>
  )
}

/**
 * Un appareil en grand, par-dessus toute la page : posé dans le body, rien de
 * ce qui l'entoure ne le rogne ni ne passe devant. Le bouton « Fermer » reste
 * en haut quand on fait défiler ; Échap et le retour du téléphone ferment aussi.
 */
function EnGrand({ nom, children }: { nom: string; children: ReactNode }): JSX.Element {
  useEffect(() => {
    const touche = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') history.back()
      /* Le plan est caché : les flèches ne doivent pas y faire marcher le pion. */
      else if (e.key.startsWith('Arrow') || e.code.startsWith('Numpad')) e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', touche, true)
    return () => window.removeEventListener('keydown', touche, true)
  }, [])
  return createPortal(
    <div className="m-op-grand" role="dialog" aria-modal="true" aria-label={nom}>
      <div className="m-op-grand-tete">
        <h2 className="m-outil-titre">{nom}</h2>
        <button className="m-op-fermer" onClick={() => history.back()}>
          <span aria-hidden="true">✕</span> Fermer
        </button>
      </div>
      {children}
    </div>,
    document.body
  )
}

/** Le symbole marche/arrêt, dessiné : le glyphe ⏻ manque à bien des téléphones. */
function IconMarche(): JSX.Element {
  return (
    <svg className="m-op-icone" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v8" />
      <path d="M6.3 7.2a7.5 7.5 0 1 0 11.4 0" />
    </svg>
  )
}
