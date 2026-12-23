/**
 * La règle du jet d20, la même partout : le dé plus le **modificateur** de la
 * caractéristique, à la manière de D&D — FOR 16 donne +3, FOR 9 donne −1.
 *
 * Avant, chaque jet ajoutait la valeur brute (d20 + 16) alors que la fiche
 * affichait le modificateur : le joueur lisait +3 et recevait 19 de plus.
 * Le téléphone, la saisie du MJ et l'initiative passent tous par ici.
 */
export const modificateur = (valeur: number): number => Math.floor((valeur - 10) / 2)

/** « +3 », « +0 », « −1 » : le signe toujours écrit, le vrai moins. */
export const signe = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)

/**
 * Un jet qui ne se rapporte à aucune carac : le d20 nu, sans modificateur ni
 * bonus ni malus. `DE_SEUL` est son nom au journal ; `SANS_CARAC`, le choix
 * « aucune carac » dans les listes de l'interface — jamais une clé de fiche.
 * Vers le poste, ce choix s'écrit `caracKey: null`.
 */
export const DE_SEUL = 'Dé seul'
export const SANS_CARAC = '__sans-carac'

/** Les dés qu'on peut lancer, joueurs comme MJ. Le d20 reste celui par défaut. */
export const FACES_DES = [4, 6, 8, 10, 12, 20, 100]

/** « FOR », « Dé seul · d6 » : le dé ne se nomme que s'il n'est pas le d20. */
export const nomDuJet = (nom: string, faces = 20): string => (faces === 20 ? nom : `${nom} · d${faces}`)

/** Le dé lui-même, pas le total : un 20 reste un 20 quel que soit le bonus. Le d20 seul en a. */
export type Naturel = 'critique' | 'maladresse' | null
export const naturel = (de: number, faces = 20): Naturel =>
  faces !== 20 ? null : (de === 20 ? 'critique' : de === 1 ? 'maladresse' : null)
