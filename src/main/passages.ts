/**
 * Poser des joueurs au point de départ d'un plan, depuis le Paravent : un seul,
 * ou tout le groupe d'un coup, rangé en cercle autour du point.
 */
import { addPion } from './db/repos/pions'
import { listPoints } from './db/repos/passages'
import { echelleDe, planDe } from './db/repos/echelle'
import { planVersPionDuLieu, repereDuPlan } from './mobile'
import { rangerAutour } from '@shared/passages'

export function poserAuDepart(placeId: number, characterIds: number[]): void {
  const plan = planDe(placeId)
  const depart = listPoints(plan).find((p) => p.nature === 'depart')
  if (!depart) throw new Error('Ce plan n’a pas de point de départ : pose-le d’abord en mode plan')
  const { w, h } = repereDuPlan(plan)
  /* Un pion et un peu d'air entre deux voisins. */
  const ecart = Math.max(0.015, (echelleDe(plan).pionPourcent / 100) * 1.25)
  const places = rangerAutour(depart, characterIds.length, ecart, h / w)
  /* Le départ est un point de la carte ; un pion se range à l'écran. */
  characterIds.forEach((characterId, i) => addPion({ placeId, characterId, ...planVersPionDuLieu(plan, places[i]) }))
}
