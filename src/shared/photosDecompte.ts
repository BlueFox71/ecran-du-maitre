// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// /*
 // * Les photos du décompte du Nouvel An : un dossier « Décompte » à la racine de
 // * la campagne, des fichiers nommés par leur numéro (« 1.jpg », « 2.jpg »…).
 // * Ils passent dans l'ordre de ces numéros, un par seconde ; deux fichiers du
 // * même numéro (« 8 (1).jpg », « 8 (2).jpg ») passent ensemble.
 // */

// /** Ce qui se montre : les images, pas le reste du dossier. */
// export const EST_PHOTO = /\.(jpe?g|png|webp|gif|bmp|avif)$/i

// /**
 // * Les noms du dossier, rangés en groupes : un groupe par numéro, dans l'ordre
 // * des numéros. Un fichier sans numéro en tête n'a pas de place : il reste de
 // * côté.
 // */
// export function groupesDePhotos(noms: string[]): string[][] {
  // const parNumero = new Map<number, string[]>()
  // for (const nom of noms) {
    // if (!EST_PHOTO.test(nom)) continue
    // const m = /^\s*(\d+)/.exec(nom)
    // if (!m) continue
    // const n = Number(m[1])
    // parNumero.set(n, [...(parNumero.get(n) ?? []), nom])
  // }
  // const ordre = (a: string, b: string): number => a.localeCompare(b, 'fr', { numeric: true })
  // return [...parNumero.entries()].sort(([a], [b]) => a - b).map(([, groupe]) => groupe.sort(ordre))
// }

// /** Le son : ce que le navigateur sait jouer. */
// const EST_SON = /\.(mp3|ogg|oga|wav|m4a|aac|flac|opus|webm)$/i

// /** Un nom sans accents ni majuscules : « Musique Décompte » vaut « musique decompte ». */
// const simple = (nom: string): string =>
  // nom.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

// /**
 // * Les deux musiques du dossier, par leur nom : « musique décompte… » part avec
 // * les gros chiffres, « musique minuit… » une seconde et demie avant minuit,
 // * « musique après… » dès que celle de minuit se tait.
 // */
// export function musiquesDuDossier(noms: string[]): {
  // decompte: string | null
  // minuit: string | null
  // apres: string | null
// } {
  // const sons = noms.filter((n) => EST_SON.test(n)).sort()
  // const qui = (debut: string): string | null => sons.find((n) => simple(n).startsWith(debut)) ?? null
  // return { decompte: qui('musique decompte'), minuit: qui('musique minuit'), apres: qui('musique apres') }
// }

// /** Les dernières secondes n'ont que le chiffre : 5, 4, 3, 2, 1. */
// export const SECONDES_SANS_PHOTO = 5

// /**
 // * Le créneau des photos, `ecouleMs` après le début du décompte : du premier
 // * chiffre jusqu'aux secondes nues, partagé à parts égales entre les groupes
 // * (treize groupes sur 25 s : un peu moins de 2 s chacun). `index` passe la
 // * fin des groupes une fois leur temps écoulé ; nul sans photos.
 // */
// export function creneauDesPhotos(
  // nbGroupes: number,
  // decompteMs: number,
  // ecouleMs: number
// ): { index: number; dureeMs: number } | null {
  // if (nbGroupes <= 0) return null
  // const totalMs = decompteMs - SECONDES_SANS_PHOTO * 1000
  // /* En entiers d'abord : 25 000 / (25 000 / 13) ne fait pas tout à fait 13. */
  // return { index: Math.floor((Math.max(0, ecouleMs) * nbGroupes) / totalMs), dureeMs: totalMs / nbGroupes }
// }
