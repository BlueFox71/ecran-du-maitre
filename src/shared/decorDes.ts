/**
 * Le décor d'un dé : sa matière, sa gravure, l'encre de ses chiffres.
 *
 * Un seul décor pour les sept dés d'un joueur. Il voyage et s'enregistre en
 * une chaîne, « nuit/celeste/or » ; rien du tout, c'est le dé uni à chiffres
 * blancs — celui de tous ceux qui n'ont jamais rien choisi.
 */
export const MATIERES = [
  { cle: 'unie', nom: 'Unie' },
  { cle: 'nuit', nom: 'Nuit étoilée' },
  { cle: 'marbre', nom: 'Marbre' },
  { cle: 'malachite', nom: 'Malachite' },
  { cle: 'tigre', nom: 'Œil-de-tigre' },
  { cle: 'amethyste', nom: 'Améthyste' },
  { cle: 'granit', nom: 'Granit' }
] as const

export const GRAVURES = [
  { cle: 'aucune', nom: 'Aucune' },
  { cle: 'filet', nom: 'Filet' },
  { cle: 'celeste', nom: 'Céleste' },
  { cle: 'runes', nom: 'Runes' },
  { cle: 'ronces', nom: 'Ronces' },
  { cle: 'deco', nom: 'Art déco' }
] as const

/** `reflets` : du plus clair au plus sombre, pour l'éclat du métal ; un seul, l'encre est plate. */
export const ENCRES = [
  { cle: 'blanc', nom: 'Blanc', hex: '#ffffff', reflets: null },
  { cle: 'or', nom: 'Or', hex: '#e3b24f', reflets: ['#fff0b5', '#dba63f', '#a06a1c'] },
  { cle: 'argent', nom: 'Argent', hex: '#cfd6da', reflets: ['#ffffff', '#c3ccd2', '#808c95'] },
  { cle: 'cuivre', nom: 'Cuivre', hex: '#cf7d4c', reflets: ['#ffd0ae', '#cc7643', '#7f3d1c'] },
  { cle: 'noir', nom: 'Noir', hex: '#14110f', reflets: null }
] as const

export type Matiere = (typeof MATIERES)[number]['cle']
export type Gravure = (typeof GRAVURES)[number]['cle']
export type Encre = (typeof ENCRES)[number]['cle']

export interface DecorDe {
  matiere: Matiere
  gravure: Gravure
  encre: Encre
}

export const DECOR_UNI: DecorDe = { matiere: 'unie', gravure: 'aucune', encre: 'blanc' }

/** Ce qu'une chaîne dit d'un décor ; ce qu'elle dit de travers retombe sur l'uni. */
export function lireDecor(s: string | null | undefined): DecorDe {
  const [m, g, e] = (s ?? '').split('/')
  return {
    matiere: MATIERES.find((x) => x.cle === m)?.cle ?? DECOR_UNI.matiere,
    gravure: GRAVURES.find((x) => x.cle === g)?.cle ?? DECOR_UNI.gravure,
    encre: ENCRES.find((x) => x.cle === e)?.cle ?? DECOR_UNI.encre
  }
}

/** La chaîne à garder ; `null` pour le dé uni, qui n'a rien à retenir. */
export function ecrireDecor(d: DecorDe): string | null {
  const s = `${d.matiere}/${d.gravure}/${d.encre}`
  return s === 'unie/aucune/blanc' ? null : s
}

/** Une chaîne venue d'ailleurs, ramenée à un décor connu. */
export const decorSur = (s: string | null | undefined): string | null => ecrireDecor(lireDecor(s))
