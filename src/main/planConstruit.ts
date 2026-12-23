/**
 * La construction des lieux, côté processus principal : créer un lieu bâti,
 * enregistrer sa construction, et faire en sorte que le reste de
 * l'application n'y voie qu'un plan ordinaire.
 *
 * Le renderer dessine la construction et envoie l'image ; ici, on la range,
 * on la donne au lieu, et on dérive le calque. Ce qui était posé sur le lieu
 * — pions, lampes, sons, repères, pièces nommées — se recale exactement comme
 * après un rognage : c'est le même calcul.
 */
import * as places from './db/repos/places'
import * as lib from './db/repos/library'
import * as fsLib from './library'
import { getDb } from './db'
import {
  brechesDuLieu,
  getConstruction,
  poserBreches,
  setConstruction,
  synchroniserCalque
} from './db/repos/construction'
import { brecheEnBase, type BrecheEnBase } from './db/repos/ouvertures'
import {
  constructionVide,
  deriverCalque,
  lireConstruction,
  type Cadre,
  type Construction
} from '@shared/construction'
import { dossierDeLApp } from '@shared/dossierDeLApp'
import type { Place } from '@shared/types'

/** Où vont les images des plans bâtis, dans le dossier de l'app. */
export const DOSSIER_PLANS_BATIS = 'Plans construits'

export function creer(nom: string, parentId: number | null): Place {
  const p = places.upsertPlace({ name: nom.trim() || 'Lieu construit', parentId })
  setConstruction(p.id, constructionVide())
  return places.getPlace(p.id)!
}

/** Un niveau de plus : le lieu bâti doublé, à retoucher pour l'étage. */
export function ajouterNiveau(placeId: number): Place {
  return places.getPlace(places.dupliquerEnNiveau(placeId))!
}

/** Bâtir un lieu qui existe déjà — à condition qu'il n'ait pas encore d'image. */
export function construire(placeId: number): Place {
  const p = places.getPlace(placeId)
  if (!p) throw new Error('Lieu introuvable')
  if (p.construit) return p
  if (p.mapItemId) throw new Error('Ce lieu a déjà une image : un plan construit part de zéro')
  setConstruction(placeId, constructionVide())
  return places.getPlace(placeId)!
}

export function de(placeId: number): Construction | null {
  return getConstruction(placeId)
}

/** Ce que lisent les outils de chasse : les zones peintes et la température ambiante. */
export type Mesures = Pick<Construction, 'emf' | 'temperature' | 'ambiante'>

/**
 * Repeindre les zones d'EMF et de température depuis le plan du lieu, sans
 * repasser par la construction : seuls ces calques changent. Ils ne se voient sur
 * aucune image, rien n'est donc à redessiner ni à recaler.
 */
export function peindreMesures(placeId: number, m: Mesures): Mesures {
  const c = getConstruction(placeId)
  if (!c) throw new Error('Ce lieu n’a pas de plan construit')
  const { emf: _e, temperature: _t, ambiante: _a, ...reste } = c
  const neuve = lireConstruction({ ...reste, emf: m.emf, temperature: m.temperature, ambiante: m.ambiante })
  setConstruction(placeId, neuve)
  return { emf: neuve.emf, temperature: neuve.temperature, ambiante: neuve.ambiante }
}

const CADRE_IDENTITE: Cadre = { x: 0, y: 0, w: 1, h: 1 }

/** Efface des images que l'app a écrites ; celle qui résiste reste dans son dossier, sans conséquence. */
function effacerTout(rels: string[]): void {
  for (const r of rels)
    try {
      fsLib.effacerDeLApp(r)
    } catch {
      /* sans conséquence */
    }
}

/**
 * Ce document sert-il encore quelque part ? Une copie du lieu dans une autre
 * séance, une image attachée, un moment, la Pochette… On le demande à la base
 * elle-même : toute colonne qui déclare pointer vers `item`, plus les deux
 * colonnes de lieu qui ne le déclarent pas.
 */
function itemEncoreUtilise(itemId: number): boolean {
  const db = getDb()
  const n = (sql: string, ...v: number[]): number => (db.prepare(sql).get(...v) as { n: number }).n
  if (n(`SELECT COUNT(*) AS n FROM place WHERE map_item_id = ? OR ambience_item_id = ?`, itemId, itemId)) return true
  const tables = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]
  for (const { name } of tables) {
    const fks = db.prepare(`PRAGMA foreign_key_list("${name}")`).all() as { table: string; from: string }[]
    for (const fk of fks)
      if (fk.table === 'item' && n(`SELECT COUNT(*) AS n FROM "${name}" WHERE "${fk.from}" = ?`, itemId)) return true
  }
  return false
}

/** La taille d'un PNG, écrite dans son en-tête ; `null` si ce n'en est pas un. */
export function tailleDuPng(png: Uint8Array): { w: number; h: number } | null {
  const b = Buffer.from(png.buffer, png.byteOffset, png.byteLength)
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47 || b.toString('latin1', 12, 16) !== 'IHDR') return null
  const w = b.readUInt32BE(16)
  const h = b.readUInt32BE(20)
  return w && h ? { w, h } : null
}

/**
 * Enregistrer : l'image devient la carte, la construction est retenue, le
 * calque en dérive.
 *
 * `cadre` dit où l'ancienne carte se place dans la nouvelle quand le terrain
 * a grandi depuis le dernier enregistrement ; sans lui, la carte garde son
 * cadrage. Rend l'ancienne et la nouvelle image, pour que l'appelant prévienne
 * l'écran des joueurs.
 */
export function enregistrer(
  placeId: number,
  brut: unknown,
  png: Uint8Array,
  cadre?: Cadre | null,
  brechesBrutes?: unknown
): { place: Place; ancienne: number | null; neuve: number } {
  const p = places.getPlace(placeId)
  if (!p) throw new Error('Lieu introuvable')
  if (!p.construit) throw new Error('Ce lieu n’a pas de plan construit')
  const c = lireConstruction(brut)

  /* Les brèches des murs à abattre : une image chacune, à côté du plan. */
  const mursPortes = new Set(c.ouvertures.filter((o) => o.murPorte).map((o) => o.id))
  const ecrites: string[] = []
  const breches = new Map<string, BrecheEnBase>()
  const fini = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  try {
    for (const b of Array.isArray(brechesBrutes) ? brechesBrutes : []) {
      if (!b || !mursPortes.has(b.constructionId) || !(b.png instanceof Uint8Array)) continue
      if (![b.x, b.y, b.w, b.h].every(fini) || b.w <= 0 || b.h <= 0) continue
      const rel = fsLib.ecrireImageDeLApp(
        dossierDeLApp(null, `${DOSSIER_PLANS_BATIS}/Brèches`),
        `${p.name} (mur abattu)`,
        b.png
      )
      ecrites.push(rel)
      breches.set(b.constructionId, { rel, x: b.x, y: b.y, w: b.w, h: b.h })
    }
  } catch (e) {
    effacerTout(ecrites)
    throw e
  }
  const anciennesBreches = brechesDuLieu(placeId)

  let rel: string
  try {
    rel = fsLib.ecrireImageDeLApp(dossierDeLApp(null, DOSSIER_PLANS_BATIS), `${p.name} (construit)`, png)
  } catch (e) {
    effacerTout(ecrites)
    throw e
  }
  const neuf = lib.itemByPath(rel)
  if (!neuf) {
    effacerTout([...ecrites, rel])
    throw new Error('Le plan enregistré n’a pas été retrouvé')
  }

  /* Ses dimensions tout de suite, lues dans l'image : l'examen des fichiers ne
     passe que plus tard, et d'ici là les téléphones n'auraient pas de repère
     pour dessiner l'ombre. */
  const taille = tailleDuPng(png)
  if (taille) getDb().prepare(`UPDATE item SET width = ?, height = ? WHERE id = ?`).run(taille.w, taille.h, neuf.id)

  const ancienne = p.mapItemId
  const ancienItem = ancienne ? lib.getItem(ancienne) : null
  const db = getDb()
  /* Tout ou rien : un recalage écrit sans la construction qui va avec serait
     rejoué au prochain essai, et tout ce qui est posé se décalerait deux fois. */
  try {
    db.transaction(() => {
      if (ancienne) places.recalerApresRognage(placeId, ancienne, neuf.id, cadre ?? CADRE_IDENTITE)
      else db.prepare(`UPDATE place SET map_item_id = ? WHERE id = ?`).run(neuf.id, placeId)

      /* L'échelle se lit dans la construction : on sait combien mesure une case.
         Le recalage vient d'y toucher ; c'est celle-ci qui fait foi. */
      db.prepare(`UPDATE place SET echelle = ? WHERE id = ?`).run(c.largeur * c.metresParCase, placeId)

      setConstruction(placeId, c)
      synchroniserCalque(placeId, deriverCalque(c))
      poserBreches(placeId, breches)
    })()
  } catch (e) {
    /* Les nouvelles images ne servent à rien : on ne les laisse pas traîner. */
    effacerTout([rel, ...ecrites])
    throw e
  }

  /* Les anciennes brèches : refaites à chaque enregistrement. On garde celles
     qu'une copie du lieu (une autre séance) porte encore. */
  const encore = new Set<string>()
  for (const r of db.prepare(`SELECT breche FROM ouverture WHERE breche IS NOT NULL`).all() as { breche: string }[]) {
    const b = brecheEnBase(r.breche)
    if (b) encore.add(b.rel)
  }
  effacerTout(anciennesBreches.filter((r) => !encore.has(r) && r.includes(DOSSIER_PLANS_BATIS)))

  /* L'ancienne image n'était qu'un tirage de la construction : on ne la garde
     que si elle n'est pas de nous. */
  if (
    ancienItem?.relPath &&
    ancienItem.id !== neuf.id &&
    ancienItem.relPath.includes(DOSSIER_PLANS_BATIS) &&
    !itemEncoreUtilise(ancienItem.id)
  )
    try {
      fsLib.effacerDeLApp(ancienItem.relPath)
    } catch {
      /* elle restera dans le dossier de l'app : sans conséquence */
    }

  return { place: places.getPlace(placeId)!, ancienne, neuve: neuf.id }
}
