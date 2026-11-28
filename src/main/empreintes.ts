/**
 * Le moteur des empreintes UV : il regarde quelles lampes UV allumées
 * touchent quelles empreintes cachées, prévient le MJ, et applique ce qu'il
 * décide (voir `@shared/empreintes`).
 */
import * as display from './display'

/** Une empreinte posée, déplacée ou retirée : la table relit son calque. */
export function apresEdition(): void {
  display.calqueABouge()
}
