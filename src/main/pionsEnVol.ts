/**
 * Les pions qui glissent au poste du MJ, le temps d'un pas aux flèches.
 *
 * Le glissement range cinq positions de suite ; tout autre geste sur le même
 * pion (le MJ qui le lâche à la souris, le téléphone du joueur qui le fait
 * marcher) doit l'arrêter net, sinon les positions restantes écraseraient le
 * nouveau déplacement. Un module à part, pour que `ipc` et `mobile` puissent
 * tous deux l'interrompre sans s'importer l'un l'autre.
 */
export interface Vol {
  cible: { x: number; y: number }
  timer: ReturnType<typeof setInterval>
}

export const enVol = new Map<number, Vol>()

/** Arrête le glissement du pion, s'il glisse : il reste où il en est. */
export function arreterVol(id: number): Vol | undefined {
  const vol = enVol.get(id)
  if (vol) clearInterval(vol.timer)
  enVol.delete(id)
  return vol
}
