/**
 * Déplacer un meuble de la construction en pleine séance.
 *
 * Les meubles font partie de l'image du plan : on ne les bouge donc pas à
 * part, on redessine le plan. Le MJ arme l'outil, prend l'étagère sur la carte
 * de séance et la pose ailleurs ; ici, on la déplace dans la construction
 * enregistrée, on redessine le plan (et les brèches des murs à abattre), et on
 * l'enregistre — exactement ce que ferait « Enregistrer » dans la
 * construction. L'écran des joueurs suit, le passage et la vue aussi ; les
 * pions, les lampes et l'état des portes ne bougent pas.
 */
import { useEffect, useMemo, useState } from 'react'
import type { Construction, ObjetPose } from '@shared/construction'
import { assetsManquants, type AssetConstruction } from '@shared/constructionAssets'
import type { MeubleSurCarte } from '../../shared/Slide'
import { chargerImages, urlAsset, type ImagesConstruction } from './images'
import { exporterBreches, exporterPng } from './rendu'
import { meubleDansLeBrouillon } from './useConstruction'

/* Les images des assets, gardées d'un usage à l'autre. */
const images: ImagesConstruction = new Map()

/** Les assets dont le plan se sert : on ne charge pas tout le catalogue pour une étagère. */
function utiles(c: Construction, assets: Map<string, AssetConstruction>): AssetConstruction[] {
  const ids = new Set<string>([
    ...(c.base ? [c.base] : []),
    ...c.sols.map((s) => s.assetId),
    ...c.murs.flatMap((m) => [m.assetId, ...(m.cote2 ? [m.cote2.assetId] : [])]),
    ...(c.habillages ?? []).map((h) => h.assetId),
    ...c.ouvertures.map((o) => o.assetId),
    ...c.objets.map((o) => o.assetId)
  ])
  return [...ids].flatMap((id) => {
    const a = assets.get(id)
    return a ? [a] : []
  })
}

export interface MeublesEnSeance {
  arme: boolean
  basculer: () => void
  /** Le lieu à l'écran a une construction : l'outil a un sens. */
  possible: boolean
  /** Les meubles à montrer sur la carte, l'outil armé et la construction lue. */
  meubles: MeubleSurCarte[] | null
  deplacer: (id: string, dx: number, dy: number) => void
  /** Tourner un meuble sur lui-même, en degrés (sens des aiguilles d'une montre). */
  tourner: (id: string, deg: number) => void
  /** Le plan se redessine. */
  enCours: boolean
  erreur: string | null
}

export function useMeublesEnSeance(placeId: number | null, construit: boolean): MeublesEnSeance {
  const [arme, setArme] = useState(false)
  const [c, setC] = useState<Construction | null>(null)
  const [assets, setAssets] = useState<Map<string, AssetConstruction> | null>(null)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const possible = placeId != null && construit

  /* On change de lieu : l'outil se désarme. */
  useEffect(() => {
    setArme(false)
    setC(null)
  }, [placeId])
  useEffect(() => {
    if (!possible) setArme(false)
  }, [possible])

  /* Armé : la construction est relue telle qu'enregistrée, ses images chargées. */
  useEffect(() => {
    if (!arme || placeId == null) return
    let vivant = true
    setErreur(null)
    void (async () => {
      try {
        const [lue, tous] = await Promise.all([window.jdr.construction.de(placeId), window.jdr.construction.assets()])
        if (!vivant) return
        const parId = new Map(tous.map((a) => [a.id, a]))
        setAssets(parId)
        setC(lue)
        if (lue) await chargerImages(utiles(lue, parId), images)
      } catch (e) {
        if (vivant) setErreur(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => {
      vivant = false
    }
  }, [arme, placeId])

  /* Échap repose l'outil. */
  useEffect(() => {
    if (!arme) return
    const h = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setArme(false)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [arme])

  /* Gardée d'un rendu à l'autre : une liste neuve à chaque rendu lâcherait le meuble qu'on tire. */
  const meubles = useMemo<MeubleSurCarte[] | null>(
    () =>
      arme && c && assets
        ? c.objets.map((o) => {
            const a = assets.get(o.assetId)
            return {
              id: o.id,
              x: o.x / c.largeur,
              y: o.y / c.hauteur,
              l: o.l / c.largeur,
              h: o.h / c.hauteur,
              angle: o.angle,
              image: a ? urlAsset(a) : null,
              ...(o.miroirX ? { miroirX: true } : {}),
              ...(o.miroirY ? { miroirY: true } : {})
            }
          })
        : null,
    [arme, c, assets]
  )

  /* Un geste sur un meuble : la construction change, le plan se redessine et s'enregistre. */
  const modifier = (id: string, f: (o: ObjetPose) => ObjetPose): void => {
    if (!c || !assets || placeId == null || enCours) return
    const neuve: Construction = {
      ...c,
      objets: c.objets.map((o) => (o.id === id ? f(o) : o))
    }
    const manquent = assetsManquants(neuve, new Set(assets.keys()))
    if (manquent.length) {
      setErreur('Ce plan utilise des assets retirés du catalogue : passe par la construction pour les remplacer.')
      setC({ ...c })
      return
    }
    setEnCours(true)
    setErreur(null)
    void (async () => {
      try {
        await chargerImages(utiles(neuve, assets), images)
        const png = await exporterPng(neuve, assets, images)
        const breches = await exporterBreches(neuve, assets, images)
        await window.jdr.construction.enregistrer(placeId, neuve, png, null, breches)
        meubleDansLeBrouillon(placeId, id, f)
        setC(neuve)
      } catch (e) {
        setErreur(e instanceof Error ? e.message : String(e))
        /* Le meuble revient à sa place sur la carte. */
        setC({ ...c })
      } finally {
        setEnCours(false)
      }
    })()
  }

  const deplacer = (id: string, dx: number, dy: number): void => {
    if (!c) return
    const dxC = dx * c.largeur
    const dyC = dy * c.hauteur
    modifier(id, (o) => ({ ...o, x: o.x + dxC, y: o.y + dyC }))
  }

  /* Un quart de tour, autour de son centre ; l'angle reste entre 0 et 360. */
  const tourner = (id: string, deg: number): void =>
    modifier(id, (o) => ({ ...o, angle: (((o.angle + deg) % 360) + 360) % 360 }))

  return {
    arme,
    basculer: () => setArme((v) => !v && possible),
    possible,
    meubles,
    deplacer,
    tourner,
    enCours,
    erreur
  }
}
