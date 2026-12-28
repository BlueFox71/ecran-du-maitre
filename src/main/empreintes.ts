/**
 * Le moteur des empreintes UV : il regarde quelles lampes UV allumées
 * touchent quelles empreintes cachées, prévient le MJ, et applique ce qu'il
 * décide (voir `@shared/empreintes`).
 *
 * Une empreinte cachée ne prévient qu'au moment où un faisceau **arrive**
 * dessus : un joueur qui balaie la pièce ne déclenche pas une rafale, et
 * après « Ne pas montrer », il faut repasser la lampe pour retenter.
 */
import * as display from './display'
import * as mobile from './mobile'
import { getDb } from './db'
import * as repo from './db/repos/empreintes'
import { porteursDeLumiere } from './db/repos/lumieres'
import { listMurs } from './db/repos/murs'
import { listOuvertures } from './db/repos/ouvertures'
import { pionsPartout } from './db/repos/pions'
import { listPlaces } from './db/repos/places'
import { echelleDe, planDe } from './db/repos/echelle'
import * as objets from './db/repos/objets'
import * as pochette from './db/repos/pochette'
import type { Objet } from '@shared/types'
import { pionSurPlan } from '@shared/chasse'
import {
  TAILLE_EMPREINTE_M,
  TEINTE_UV,
  eclairees,
  faisceauxUv,
  pieceDe,
  type AlerteEmpreinte,
  type EmpreinteDeSeance,
  type EmpreinteMj,
  type EtatEmpreinte
} from '@shared/empreintes'

export type { AlerteEmpreinte }

/** Qui éclairait chaque empreinte au dernier calcul. */
let eclaireesAvant = new Map<number, Set<number>>()
const attente = new Map<number, AlerteEmpreinte>()
let dernierEnvoi = '[]'

export function attentes(): AlerteEmpreinte[] {
  return [...attente.values()]
}

function prevenir(): void {
  const a = attentes()
  const texte = JSON.stringify(a)
  if (texte === dernierEnvoi) return
  dernierEnvoi = texte
  display.versMj('empreintes:attente', a)
}

const nomDe = (characterId: number): string =>
  (getDb().prepare(`SELECT name FROM character WHERE id = ?`).get(characterId) as { name: string } | undefined)?.name ??
  '?'

const nomDuLieu = (placeId: number): string =>
  (getDb().prepare(`SELECT name FROM place WHERE id = ?`).get(placeId) as { name: string } | undefined)?.name ?? ''

/** La pièce où tombe ce point du plan : le lieu enfant dont le contour le contient. */
export function pieceDuPoint(plan: number, x: number, y: number): string {
  const pieces = listPlaces()
    .filter((p) => p.parentId === plan && p.zone)
    .map((p) => ({ nom: p.name, zone: p.zone as [number, number][] }))
  return pieceDe([x, y], pieces) ?? nomDuLieu(plan)
}

/**
 * Un pion a bougé ou tourné, une lampe s'est allumée, une empreinte a
 * changé : on regarde ce que les faisceaux UV touchent maintenant.
 */
export function recalculer(): void {
  /* On suit la lumière sur toutes les empreintes, révélées comprises : une
     empreinte qu'on recache sous la lampe ne doit pas resonner aussitôt. */
  const toutes = repo.empreintesDeLaSeance()
  const cachees = toutes.filter((e) => e.etat === 'cache')
  const maintenant = new Map<number, Set<number>>()

  if (toutes.length) {
    const parPlan = new Map<number, typeof toutes>()
    for (const e of toutes) parPlan.set(e.placeId, [...(parPlan.get(e.placeId) ?? []), e])
    const pions = pionsPartout().filter((p) => p.characterId != null && !p.pnj)
    for (const [plan, liste] of parPlan) {
      const yeux = pions.filter((p) => planDe(p.placeId) === plan)
      if (!yeux.length) continue
      /* La même échelle que le calque des écrans : le faisceau détecté est celui qu'on voit. */
      const porteurs = porteursDeLumiere(echelleDe(plan).metres).filter((p) => p.uv)
      if (!porteurs.length) continue
      const { w, h } = mobile.repereDuPlan(plan)
      const ratio = display.ratioEcran()
      const faisceaux = faisceauxUv(
        { murs: listMurs(plan), ouvertures: listOuvertures(plan), porteurs },
        yeux.map((p) => {
          const q = pionSurPlan(p, w / h, ratio)
          return {
            characterId: p.characterId!,
            x: q.x,
            y: q.y,
            cap: p.rotation ?? 0
          }
        }),
        w,
        h
      )
      for (const [id, qui] of eclairees(liste, faisceaux, w, h)) maintenant.set(id, new Set(qui))
    }
  }

  const ids = new Set(cachees.map((e) => e.id))
  for (const id of [...attente.keys()]) if (!ids.has(id)) attente.delete(id)
  for (const e of cachees) {
    const qui = maintenant.get(e.id)
    if (!qui || attente.has(e.id)) continue
    const avant = eclaireesAvant.get(e.id) ?? new Set<number>()
    const arrive = [...qui].find((c) => !avant.has(c))
    if (arrive == null) continue
    attente.set(e.id, {
      empreinteId: e.id,
      characterId: arrive,
      perso: nomDe(arrive),
      piece: pieceDuPoint(e.placeId, e.x, e.y),
      vignette: repo.imageDe(e.imageItemId),
      miroir: e.miroir
    })
  }
  eclaireesAvant = maintenant
  prevenir()
}

/** Ce que le MJ décide : ne pas montrer (`cache`), flou ou net. */
export function juger(id: number, etat: EtatEmpreinte): void {
  const av = repo.getEmpreinte(id)
  attente.delete(id)
  prevenir()
  if (!av) return
  repo.juger(id, etat)
  if (av.etat !== etat) display.calqueABouge()
}

/** Une empreinte posée, déplacée ou retirée : la table relit son calque, le moteur recompte. */
export function apresEdition(): void {
  recalculer()
  display.calqueABouge()
}

export function brancher(): void {
  /* Une erreur ici ne doit empêcher ni les pions de bouger ni les portes de s'ouvrir. */
  const sansCasser = (): void => {
    try {
      recalculer()
    } catch (err) {
      console.error('[empreintes]', err)
    }
  }
  display.ecouterPions(sansCasser)
  /* Une lampe allumée ou prise en main, une porte ouverte : le calque bouge. */
  display.ecouterCalque(sansCasser)
}

/** La campagne se ferme : on oublie tout. */
export function oublier(): void {
  eclaireesAvant = new Map()
  attente.clear()
  dernierEnvoi = '[]'
}

/** Les empreintes du plan de ce lieu, pour le volet du MJ. */
export function duLieu(placeId: number | null): EmpreinteMj[] {
  if (placeId == null) return []
  const plan = planDe(placeId)
  return repo.listEmpreintes(plan).map((e) => ({
    ...e,
    url: repo.imageDe(e.imageItemId),
    piece: pieceDuPoint(plan, e.x, e.y),
    enAttente: attente.has(e.id),
    transposee: repo.photoMontree(e.id),
    taille: TAILLE_EMPREINTE_M / repo.metresDe(plan)
  }))
}

/**
 * Toutes les empreintes de la séance, plan par plan dans l'ordre des lieux :
 * la page Outils de chasse les récapitule.
 */
export function deLaSeance(): EmpreinteDeSeance[] {
  return listPlaces().flatMap((p) =>
    repo.listEmpreintes(p.id).map((e) => ({
      ...e,
      url: repo.imageDe(e.imageItemId),
      piece: pieceDuPoint(p.id, e.x, e.y),
      enAttente: attente.has(e.id),
      transposee: repo.photoMontree(e.id),
      taille: TAILLE_EMPREINTE_M / repo.metresDe(p.id),
      plan: p.name
    }))
  )
}

/** Les empreintes révélées d'un lieu, pour le calque (voir le dépôt). */
export const empreintesVues = repo.empreintesVues

/** La fiche « Lampe UV » toute prête : en main, 5 m, faisceau de 30°, teinte UV. */
export function creerLampe(): Objet | null {
  const o = objets.addObjet({ nom: 'Lampe UV' })
  /* L'outil « Lampe UV » règle le reste : lumière UV, tenue en main. */
  return objets.updateObjet(o.id, { outil: 'uv' })
}

/** Le numéro de photo d'une empreinte (le prochain de la séance la première fois) et sa pièce. */
export function numero(id: number): { photo: number; piece: string } | null {
  const e = repo.getEmpreinte(id)
  const photo = repo.numeroterPhoto(id)
  if (!e || photo == null) return null
  return { photo, piece: pieceDuPoint(e.placeId, e.x, e.y) }
}

/**
 * La photo d'une empreinte, déjà écrite dans la bibliothèque, part dans la
 * pochette : à toute la table, dans l'onglet « Empreintes UV ». Une empreinte
 * n'y a qu'une photo : la même se remontre, une nouvelle (vue nette après
 * floue) prend la place de l'ancienne.
 */
export function transposerItem(id: number, itemId: number): boolean {
  if (!repo.getEmpreinte(id)) return false
  const avant = repo.imageTransposee(id)
  if (avant != null && avant !== itemId) pochette.retirerImage(avant)
  pochette.donnerATable(itemId, pochette.ongletEmpreintes())
  repo.marquerTransposee(id, itemId)
  return true
}
