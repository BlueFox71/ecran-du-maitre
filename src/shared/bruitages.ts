/**
 * Les bruitages de la table : le d20 qui tombe, la porte qui s'ouvre ou se
 * ferme, les pas d'un pion qui marche.
 *
 * Ils ne sont pas des fichiers de la sonothèque : la fenêtre du MJ les
 * fabrique à la volée (`renderer/src/mj/bruitages.ts`), si bien qu'ils
 * marchent dans toute campagne, sans rien importer, et qu'aucun pas ne sonne
 * deux fois tout à fait pareil.
 */

/** La démarche d'un pion : ce que ses pas font entendre. */
export const DEMARCHES = [
  { id: 'normal', nom: 'Normale' },
  { id: 'talons', nom: 'Talons' },
  { id: 'bottes', nom: 'Bottes' },
  { id: 'pieds-nus', nom: 'Pieds nus' },
  { id: 'sabots', nom: 'Sabots' },
  { id: 'griffes', nom: 'Griffes' },
  { id: 'aucun', nom: 'Silencieuse' }
] as const
export type Demarche = (typeof DEMARCHES)[number]['id']

/** Ce que la base rend, ramené à une démarche connue ; rien, la démarche normale. */
export function lireDemarche(v: unknown): Demarche {
  return DEMARCHES.some((d) => d.id === v) ? (v as Demarche) : 'normal'
}

/** Un bruitage que le processus principal signale à la fenêtre du MJ. */
export type BruitageSignal = { quoi: 'porte'; ouverte: boolean }

/**
 * La distance parcourue, en fraction de **largeur** d'écran : les positions
 * des pions sont en fractions de largeur et de hauteur d'un écran 16:9, et
 * un pas vers le bas ne doit pas compter plus qu'un pas de côté.
 */
export function parcouru(de: { x: number; y: number }, a: { x: number; y: number }): number {
  return Math.hypot(a.x - de.x, (a.y - de.y) * (9 / 16))
}
