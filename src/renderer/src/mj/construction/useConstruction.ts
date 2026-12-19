/**
 * La construction ouverte dans la construction : son état, son historique, et
 * l'enregistrement qui en fait le plan du lieu.
 *
 * L'historique est local à la construction : tant qu'on n'a pas enregistré, rien
 * n'a touché la base, et Ctrl+Z ne fait que revenir sur un geste d'ici.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  agrandir as agrandirC,
  composerCadres,
  type Cadre,
  type Construction,
  type ObjetPose
} from '@shared/construction'
import { assetsManquants, type AssetConstruction } from '@shared/constructionAssets'
import { exporterBreches, exporterPng } from './rendu'
import type { ImagesConstruction } from './images'

const HISTOIRE = 100

/**
 * Les constructions modifiées et pas encore enregistrées, par lieu. On peut
 * quitter la construction pour jeter un œil au Paravent : en revenant, le chantier
 * est où on l'a laissé. Elles ne survivent pas à la fermeture de l'app.
 */
const brouillons = new Map<number, { c: Construction; cadre: Cadre | null }>()

/**
 * Un meuble déplacé ou tourné en séance l'est aussi dans le chantier resté
 * ouvert sur ce lieu : sans quoi son prochain enregistrement le remettrait
 * comme avant.
 */
export function meubleDansLeBrouillon(placeId: number, objetId: string, f: (o: ObjetPose) => ObjetPose): void {
  const b = brouillons.get(placeId)
  if (!b) return
  brouillons.set(placeId, {
    ...b,
    c: { ...b.c, objets: b.c.objets.map((o) => (o.id === objetId ? f(o) : o)) }
  })
}

export interface ConstructionOuverte {
  c: Construction | null
  /** Un geste : la fonction reçoit la construction courante et rend la suivante. */
  modifier: (f: (c: Construction) => Construction) => void
  /** Comme `modifier`, mais sans nouveau pas d'historique : un glisser en cours. */
  remplacer: (f: (c: Construction) => Construction) => void
  /** Ouvre un pas d'historique pour un geste qui se fera en plusieurs `remplacer`. */
  marquer: () => void
  annuler: () => void
  retablir: () => void
  peutAnnuler: boolean
  peutRetablir: boolean
  sale: boolean
  /** Le terrain a grandi depuis le dernier enregistrement : les fractions du lieu ne suivent pas encore. */
  agrandi: boolean
  enregistrement: boolean
  enregistrer: () => Promise<boolean>
  agrandir: (bords: { gauche: number; haut: number; droite: number; bas: number }) => void
  abandonner: () => void
}

export function useConstruction(
  placeId: number | null,
  assets: Map<string, AssetConstruction>,
  images: ImagesConstruction,
  surErreur: (msg: string) => void,
  /** Le lieu n'a pas encore d'image : sa construction attend son premier enregistrement. */
  sansImage = false
): ConstructionOuverte {
  const [c, setC] = useState<Construction | null>(null)
  const [passe, setPasse] = useState<Construction[]>([])
  const [futur, setFutur] = useState<Construction[]>([])
  const [sale, setSale] = useState(false)
  const [enregistrement, setEnregistrement] = useState(false)
  /* Les agrandissements depuis le dernier enregistrement, cumulés. */
  const cadre = useRef<Cadre | null>(null)
  const courant = useRef<Construction | null>(null)
  courant.current = c

  const charger = useCallback(async () => {
    setPasse([])
    setFutur([])
    setSale(false)
    cadre.current = null
    if (placeId == null) return setC(null)
    const b = brouillons.get(placeId)
    if (b) {
      cadre.current = b.cadre
      setC(b.c)
      setSale(true)
      return
    }
    const lue = await window.jdr.construction.de(placeId)
    setC(lue)
    /* Une construction sans image (écrite mais jamais enregistrée) n'est pas
       encore un plan : elle est à enregistrer dès l'ouverture. */
    if (lue && sansImage) setSale(true)
  }, [placeId, sansImage])

  useEffect(() => {
    if (placeId != null && c && sale) brouillons.set(placeId, { c, cadre: cadre.current })
  }, [placeId, c, sale])

  useEffect(() => {
    void charger()
  }, [charger])

  const marquer = useCallback(() => {
    const cur = courant.current
    if (!cur) return
    setPasse((p) => [...p.slice(-(HISTOIRE - 1)), cur])
    setFutur([])
  }, [])

  const remplacer = useCallback((f: (c: Construction) => Construction) => {
    setC((cur) => (cur ? f(cur) : cur))
    setSale(true)
  }, [])

  const modifier = useCallback(
    (f: (c: Construction) => Construction) => {
      marquer()
      remplacer(f)
    },
    [marquer, remplacer]
  )

  const annuler = useCallback(() => {
    setPasse((p) => {
      if (!p.length || !courant.current) return p
      const prec = p[p.length - 1]
      setFutur((f) => [courant.current!, ...f])
      setC(prec)
      setSale(true)
      return p.slice(0, -1)
    })
  }, [])

  const retablir = useCallback(() => {
    setFutur((f) => {
      if (!f.length || !courant.current) return f
      setPasse((p) => [...p, courant.current!])
      setC(f[0])
      setSale(true)
      return f.slice(1)
    })
  }, [])

  /* Agrandir n'entre pas dans l'historique : défaire un agrandissement
     ferait diverger le cadre de recalage de ce qui a été dessiné. */
  const agrandir = useCallback(
    (bords: { gauche: number; haut: number; droite: number; bas: number }) => {
      const cur = courant.current
      if (!cur) return
      const r = agrandirC(cur, bords)
      cadre.current = cadre.current ? composerCadres(cadre.current, r.cadre) : r.cadre
      setPasse([])
      setFutur([])
      setC(r.construction)
      setSale(true)
    },
    []
  )

  const enCours = useRef(false)
  const enregistrer = useCallback(async (): Promise<boolean> => {
    const cur = courant.current
    /* Un seul enregistrement à la fois : deux envois du même cadre
       recaleraient deux fois tout ce qui est posé sur le lieu. */
    if (placeId == null || !cur || enCours.current) return false
    /* Des assets absents du catalogue (retirés) : les dessiner
       en gris remplacerait le plan par une image amputée. On refuse. */
    const manquent = assetsManquants(cur, new Set(assets.keys()))
    if (manquent.length) {
      surErreur(
        `Ce lieu utilise ${manquent.length} asset${manquent.length > 1 ? 's' : ''} qui n’existe${manquent.length > 1 ? 'nt' : ''} plus dans le catalogue : retire-${manquent.length > 1 ? 'les' : 'le'} avant d’enregistrer.`
      )
      return false
    }
    enCours.current = true
    /* Le cadre part avec cette construction-ci ; un agrandissement fait
       pendant l'envoi repart de zéro, par rapport à elle. */
    const envoye = cadre.current
    cadre.current = null
    setEnregistrement(true)
    try {
      const png = await exporterPng(cur, assets, images)
      const breches = await exporterBreches(cur, assets, images)
      await window.jdr.construction.enregistrer(placeId, cur, png, envoye, breches)
      /* Ce qu'on a modifié pendant l'export n'est pas enregistré, lui. */
      if (courant.current === cur) {
        brouillons.delete(placeId)
        setSale(false)
      }
      return true
    } catch (e) {
      cadre.current = envoye
        ? cadre.current
          ? composerCadres(envoye, cadre.current)
          : envoye
        : cadre.current
      surErreur(e instanceof Error ? e.message : String(e))
      return false
    } finally {
      enCours.current = false
      setEnregistrement(false)
    }
  }, [placeId, assets, images, surErreur])

  return {
    c,
    modifier,
    remplacer,
    marquer,
    annuler,
    retablir,
    peutAnnuler: passe.length > 0,
    peutRetablir: futur.length > 0,
    sale,
    agrandi: cadre.current !== null,
    enregistrement,
    enregistrer,
    agrandir,
    abandonner: () => {
      if (placeId != null) brouillons.delete(placeId)
      void charger()
    }
  }
}
