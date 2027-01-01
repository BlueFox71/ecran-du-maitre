// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// /*
 // * Le décompte du Nouvel An, réglé sur l'heure du PC.
 // *
 // * Le 31 décembre seulement : à 23:55 l'horloge de la table se met en avant, à
 // * 23:59:30 les gros chiffres prennent le relais, à minuit « Bonne année ! »
 // * reste jusqu'à ce que le MJ le ferme ; la musique de minuit finie, le feu
 // * d'artifice s'éteint et les photos tombent en tas, sans fin. Rien ne part de la régie à l'instant voulu : chaque écran
 // * (la table, l'aperçu du MJ) lit la même horloge et calcule la même phase.
 // */
// import type { DisplayState } from '@shared/types'

// export type ReglageNouvelAn = DisplayState['nouvelAn']

// /** L'horloge en avant, avant minuit : cinq minutes pour de vrai. */
// export const AVANCE_MS = 5 * 60_000
// /** Les gros chiffres : 30 → 1. */
// export const DECOMPTE_MS = 30_000
// /** La musique de minuit part une seconde et demie avant : son intro monte jusqu’à minuit. */
// export const MINUIT_AVANT_MS = 1_500
// /** Sans musique de minuit, la suite (les photos en boucle) vient une minute après. */
// export const SUITE_SANS_MUSIQUE_MS = 60_000
// /** L'essai : l'horloge en avant le temps d'un coup d'œil (et de charger les photos), puis le décompte. */
// export const AVANCE_ESSAI_MS = 2_000
// export const ESSAI_MS = AVANCE_ESSAI_MS + DECOMPTE_MS

// export type PhaseNouvelAn =
  // | { phase: 'rien' }
  // | { phase: 'avance'; cible: number }
  // | { phase: 'decompte'; cible: number; reste: number }
  // /** `suite` : quand la musique de minuit se tait (nul tant qu'on ne le sait pas). */
  // | { phase: 'bonneAnnee'; cible: number; suite: number | null }

// /** Le minuit qu'on attend (ou qu'on fête encore), s'il y en a un. */
// function minuitDuReveillon(maintenant: number): number | null {
  // const d = new Date(maintenant)
  // if (d.getMonth() === 11 && d.getDate() === 31) return new Date(d.getFullYear() + 1, 0, 1).getTime()
  // /* Le 1er janvier, on fête encore : « Bonne année ! » attend le MJ. */
  // if (d.getMonth() === 0 && d.getDate() === 1) return new Date(d.getFullYear(), 0, 1).getTime()
  // return null
// }

// /**
 // * La fin de la musique de minuit : la fenêtre du MJ, qui l'a décodée, la dit
 // * à tous les écrans (`finMinuit`). Sans musique, une minute.
 // */
// function suiteDe(r: ReglageNouvelAn, cible: number): number | null {
  // if (r.finMinuit?.cible === cible) return r.finMinuit.a
  // return r.musiques.minuit ? null : cible + SUITE_SANS_MUSIQUE_MS
// }

// function phaseVers(r: ReglageNouvelAn, cible: number, fenetre: number, maintenant: number): PhaseNouvelAn {
  // const avance = cible - maintenant
  // if (avance > fenetre) return { phase: 'rien' }
  // if (avance > DECOMPTE_MS) return { phase: 'avance', cible }
  // if (avance > 0) return { phase: 'decompte', cible, reste: Math.ceil(avance / 1000) }
  // /* Pas de fin d'elle-même : c'est le MJ qui ferme. */
  // if (r.ferme !== cible) return { phase: 'bonneAnnee', cible, suite: suiteDe(r, cible) }
  // return { phase: 'rien' }
// }

// export function phaseNouvelAn(r: ReglageNouvelAn, maintenant: number): PhaseNouvelAn {
  // /* L'essai passe avant tout, même case décochée : on l'a demandé. */
  // if (r.essai !== null) {
    // const p = phaseVers(r, r.essai, ESSAI_MS, maintenant)
    // if (p.phase !== 'rien') return p
  // }
  // if (!r.on) return { phase: 'rien' }
  // const cible = minuitDuReveillon(maintenant)
  // return cible === null ? { phase: 'rien' } : phaseVers(r, cible, AVANCE_MS, maintenant)
// }
