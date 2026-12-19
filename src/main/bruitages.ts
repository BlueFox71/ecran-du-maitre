/**
 * Les bruitages que seul le processus principal voit passer.
 *
 * Le d20 et les pas se lisent dans l'état de l'écran, que la fenêtre du MJ
 * reçoit déjà : elle les entend toute seule. Une porte, non — l'état ne dit
 * que « le calque a bougé », lampe ou porte. On la signale donc ici, une fois
 * qu'elle a vraiment changé, et seulement sur le lieu que la table regarde :
 * fermer une porte dans l'éditeur d'un autre lieu ne fait aucun bruit.
 */
import * as display from './display'
import { getDb } from './db/index'
import { dansLeLieu } from './db/repos/echelle'
import type { Ouverture } from '@shared/types'
import type { BruitageSignal } from '@shared/bruitages'

/** Une porte est passée de `avant` à `apres` : la table l'entend-elle ? */
export function porteABouge(avant: Ouverture | null, apres: Ouverture | null): void {
  if (!avant || !apres || apres.nature !== 'porte' || avant.ouverte === apres.ouverte) return
  /* Un mur qu'on abat ne grince pas comme une porte : le MJ le fait entendre lui-même. */
  if (apres.murPorte) return
  const d = display.getState()
  /* Écran gelé : les joueurs ne la voient pas bouger, ils ne l'entendent pas. */
  if (d.frozen || d.placeId == null) return
  const lieu = getDb().prepare(`SELECT place_id FROM mur WHERE id = ?`).get(apres.murId) as
    | { place_id: number }
    | undefined
  /* Le lieu à l'écran, ou une pièce qu'il contient — ou celui qui le contient. */
  if (!lieu || !(dansLeLieu(lieu.place_id, d.placeId) || dansLeLieu(d.placeId, lieu.place_id))) return
  const signal: BruitageSignal = { quoi: 'porte', ouverte: apres.ouverte }
  display.versMj('sons:bruitage', signal)
}
