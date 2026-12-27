/**
 * Les réglages — ce qu'on pose une fois et qu'on ne retouche plus.
 *
 * Deux magasins, et la distinction n'est pas un détail de rangement : elle
 * décide de ce qui part avec le dossier de la campagne quand on le copie sur
 * une clé, et de ce qui reste sur la machine du maître du jeu.
 *
 *  — **la campagne** vit dans `setting`, dans la base du projet : la manière
 *    de basculer, la portée du regard, l'unité de valeur. Prête la campagne à
 *    quelqu'un d'autre, il joue avec les mêmes règles.
 *  — **le poste** vit dans `app_setting`, sous les données de l'application :
 *    le thème, le port des portables, la taille des vignettes. Ce sont des
 *    habitudes de la personne, pas de la table.
 *
 * Ce module ne connaît ni la base ni React : il sait seulement lire une pile
 * de chaînes et en faire des valeurs sûres. Les deux procédés s'en servent,
 * si bien qu'un défaut n'est jamais écrit deux fois — et qu'un réglage jamais
 * posé se comporte exactement comme avant qu'il existe.
 */
import { decorSur } from '@shared/decorDes'
import { OUVERTURE_REGARD } from '@shared/types'
import { LARGEUR_DEFAUT } from '@shared/ouvertures'
import type { Transition } from '@shared/types'
import { lireSm, SM_DEFAUT, type ReglageSm } from '@shared/santeMentale'
import { lireMonnaies, monnaiesParDefaut, type ReglageMonnaies } from '@shared/monnaies'
import type { Regles } from '@shared/wow'

/** Ce que montre le voile noir : le noir et son sceau, ou la brume hantée. */
export type FondVoile = 'noir' | 'fantomes'

/** Les fonds au choix, tels qu'on les nomme au MJ. */
export const FONDS_VOILE: { id: FondVoile; nom: string }[] = [
  { id: 'noir', nom: 'Défaut' },
  { id: 'fantomes', nom: 'Hanté' }
]

/** Ce que la base rend : des chaînes, et rien d'autre. */
export type Brut = Record<string, string>

/* ============================================================
   La campagne
   ============================================================ */

export interface ReglagesCampagne {
  /** Fondu, volet, par le noir : la bascule armée en arrivant. */
  basculeMode: Transition
  /** Le temps que dure l'enchaînement, en millisecondes. */
  basculeMs: number
  /** L'écran de sortie choisi, ou `null` pour « le secondaire, au hasard ». */
  sortieEcran: number | null
  /** Ce que les joueurs voient quand le voile noir est posé. */
  voileFond: FondVoile
  /** Portée du regard des cartes neuves, en part de largeur ; `null`, sans limite. */
  mursPortee: number | null
  /** De combien de degrés s'ouvre le regard d'un pion. */
  mursAngle: number
  /** Une zone éclairée reste-t-elle découverte, sur les cartes neuves ? */
  mursGarde: boolean
  /** La largeur d'usine d'une porte, en part de largeur de carte. */
  mursLargeur: number
  /** Les PNJ ont-ils, eux aussi, une colonne « fiche de compétences » ? */
  pnjFiche: boolean
  /** Les monnaies de la campagne, ou aucune — voir `@shared/monnaies`. */
  monnaies: ReglageMonnaies
  /** Les places du sac d'un personnage, avant sac à dos ; 0, sans limite. */
  sacCapacite: number
  /** L'assistant de santé mentale — voir `@shared/santeMentale`. */
  sm: ReglageSm
  /**
   * Les règles de la table — voir `@shared/wow`. `null` : jamais choisies,
   * l'écran les demande à l'ouverture (et se comporte en chasse aux fantômes).
   */
  regles: Regles | null
  /** Les bruitages de la table — voir `@shared/bruitages`. */
  bruitages: ReglageBruitages
}

export interface ReglageBruitages {
  /** Le d20 qu'un joueur lance depuis son téléphone. */
  des: boolean
  /** Une porte du lieu à l'écran qui s'ouvre ou se ferme. */
  portes: boolean
  /** Les pas d'un pion qui marche. */
  pas: boolean
  /** Leur volume, de 0 à 1, sous le volume général des sons. */
  volume: number
}

export const CAMPAGNE_DEFAUT: ReglagesCampagne = {
  basculeMode: 'fondu',
  basculeMs: 800,
  sortieEcran: null,
  voileFond: 'noir',
  /* Sans limite : c'est ce que faisait l'application avant que la portée
     existe, et une campagne déjà commencée ne doit pas changer de regard. */
  mursPortee: null,
  mursAngle: OUVERTURE_REGARD,
  mursGarde: false,
  mursLargeur: LARGEUR_DEFAUT,
  /* Masquée : un PNJ n'a pas de feuille remplie à la main, d'ordinaire. */
  pnjFiche: false,
  /* Une campagne neuve n'a pas d'argent : le MJ l'active s'il en veut. */
  monnaies: monnaiesParDefaut(null, false),
  /* Sans limite : une campagne déjà commencée ne voit pas ses sacs se fermer
     tant que le MJ n'a rien réglé. */
  sacCapacite: 0,
  sm: SM_DEFAUT,
  regles: null,
  bruitages: { des: true, portes: true, pas: true, volume: 0.6 }
}

export function lireCampagne(b: Brut): ReglagesCampagne {
  const mode = b['bascule.mode']
  return {
    basculeMode:
      mode === 'volet' || mode === 'noir' || mode === 'fondu' ? mode : CAMPAGNE_DEFAUT.basculeMode,
    basculeMs: nombre(b, 'bascule.ms', CAMPAGNE_DEFAUT.basculeMs, 0, 5000),
    sortieEcran: entierOuRien(b['sortie.ecran']),
    voileFond: FONDS_VOILE.find((f) => f.id === b['voile.fond'])?.id ?? CAMPAGNE_DEFAUT.voileFond,
    mursPortee: b['murs.portee'] ? borne(Number(b['murs.portee']), 0.02, 1.5) : null,
    mursAngle: nombre(b, 'murs.angle', CAMPAGNE_DEFAUT.mursAngle, 15, 360),
    mursGarde: oui(b, 'murs.garde', CAMPAGNE_DEFAUT.mursGarde),
    mursLargeur: nombre(b, 'murs.largeur', CAMPAGNE_DEFAUT.mursLargeur, 0.005, 0.5),
    pnjFiche: oui(b, 'pnj.fiche', CAMPAGNE_DEFAUT.pnjFiche),
    /* Jamais réglées, elles prennent le nom de l'ancienne unité de valeur des
       objets : c'est dans cette monnaie que leurs prix ont été repris. */
    monnaies: lireMonnaies(b['monnaies'], b['objets.unite']),
    sacCapacite: Math.round(nombre(b, 'sac.capacite', CAMPAGNE_DEFAUT.sacCapacite, 0, 999)),
    sm: lireSm(b['sm']),
    regles: b['regles'] === 'wow' || b['regles'] === 'fantomes' ? b['regles'] : null,
    bruitages: {
      des: oui(b, 'bruitages.des', CAMPAGNE_DEFAUT.bruitages.des),
      portes: oui(b, 'bruitages.portes', CAMPAGNE_DEFAUT.bruitages.portes),
      pas: oui(b, 'bruitages.pas', CAMPAGNE_DEFAUT.bruitages.pas),
      volume: nombre(b, 'bruitages.volume', CAMPAGNE_DEFAUT.bruitages.volume, 0, 1)
    }
  }
}

/* ============================================================
   Le poste
   ============================================================ */

export type Theme = 'sombre' | 'clair'

export interface ReglagesPoste {
  theme: Theme
  /** Rouvrir la dernière campagne au démarrage, ou montrer l'accueil. */
  rouvrir: boolean
  /** La taille des vignettes de la bibliothèque, en pixels. */
  vignette: number
  /** Le port du serveur des portables. */
  port: number
  /** L'adresse annoncée quand ce poste en a plusieurs ; vide, on la choisit. */
  adresse: string | null
  /** Combien d'appareils un même joueur peut appairer. */
  appareils: number
  /** La loupe du texte dans l'Éditeur : 1, la taille d'usine. */
  editeurZoom: number
  /** Le profil du maître du jeu : c'est lui qui s'assoit à la table de l'écran d'attente. */
  mjPrenom: string
  mjNom: string
  /**
   * Son image : `avatar:<id>`, l'une de celles que l'application fournit, ou
   * `jdr://profil/…`, un fichier pris sur le disque et gardé sur le poste.
   * `null`, un dé.
   */
  mjImage: string | null
  /** La couleur de son dé, au jet de dés MJ : « #d8a94a », l'or, par défaut. */
  mjDe: string
  /** Son décor, « nuit/celeste/or » — voir `@shared/decorDes` ; `null`, il est uni. */
  mjDeDecor: string | null
  /** Les entrées de « Matière » masquées dans le rail (menu Affichage). */
  railMasques: MatiereRail[]
  /** Le dossier « Application » du jeu World of Warcraft ; null, on le cherche. */
  wowDossier: string | null
}

/** Les entrées de « Matière » que le menu Affichage peut masquer dans le rail. */
export const MATIERES_RAIL = [
  { id: 'preparation', nom: 'Préparation de la séance' },
  { id: 'lib', nom: 'Bibliothèque' },
  { id: 'sons', nom: 'Sons' }
] as const
export type MatiereRail = (typeof MATIERES_RAIL)[number]['id']

/** Le dé du MJ, tant qu'il n'a pas choisi : l'or. */
export const DE_MJ_OR = '#d8a94a'

export const POSTE_DEFAUT: ReglagesPoste = {
  mjDe: DE_MJ_OR,
  mjDeDecor: null,
  theme: 'sombre',
  rouvrir: true,
  vignette: 154,
  port: 7777,
  adresse: null,
  appareils: 2,
  editeurZoom: 1,
  mjPrenom: '',
  mjNom: '',
  mjImage: null,
  railMasques: [],
  wowDossier: null
}

/** Les bornes de la loupe du texte : en deçà on ne lit plus, au-delà une ligne ne tient plus. */
export const ZOOM_MIN = 0.7
export const ZOOM_MAX = 2.5

export function lirePoste(b: Brut): ReglagesPoste {
  return {
    theme: b['theme'] === 'clair' ? 'clair' : 'sombre',
    rouvrir: oui(b, 'demarrage.rouvrir', POSTE_DEFAUT.rouvrir),
    vignette: nombre(b, 'biblio.vignette', POSTE_DEFAUT.vignette, 90, 340),
    port: Math.round(nombre(b, 'portable.port', POSTE_DEFAUT.port, 1024, 65535)),
    adresse: b['portable.adresse']?.trim() || null,
    appareils: Math.round(nombre(b, 'portable.appareils', POSTE_DEFAUT.appareils, 1, 8)),
    editeurZoom: nombre(b, 'editeur.zoom', POSTE_DEFAUT.editeurZoom, ZOOM_MIN, ZOOM_MAX),
    mjPrenom: b['mj.prenom']?.trim() ?? '',
    mjNom: b['mj.nom']?.trim() ?? '',
    mjImage: /^(avatar:[a-z-]+|jdr:\/\/profil\/.+)$/.test(b['mj.image'] ?? '') ? b['mj.image'] : null,
    mjDe: /^#[0-9a-f]{6}$/i.test(b['mj.de'] ?? '') ? b['mj.de']!.toLowerCase() : DE_MJ_OR,
    mjDeDecor: decorSur(b['mj.de.decor']),
    railMasques: (b['rail.masques'] ?? '')
      .split(',')
      .filter((x): x is MatiereRail => MATIERES_RAIL.some((m) => m.id === x)),
    wowDossier: b['wow.dossier']?.trim() || null
  }
}

/** Le nom que le MJ porte à l'écran : prénom et nom, ou « Le MJ » s'il n'a rien dit. */
export function nomDuMj(p: Pick<ReglagesPoste, 'mjPrenom' | 'mjNom'>): string {
  return [p.mjPrenom, p.mjNom].filter(Boolean).join(' ') || 'Le MJ'
}

/* ============================================================
   Lire une chaîne sans jamais rendre une valeur folle
   ============================================================ */

const borne = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n))

function nombre(b: Brut, cle: string, defaut: number, min: number, max: number): number {
  const n = Number(b[cle])
  return b[cle] !== undefined && Number.isFinite(n) ? borne(n, min, max) : defaut
}

function oui(b: Brut, cle: string, defaut: boolean): boolean {
  const v = b[cle]
  if (v === undefined) return defaut
  return v === '1' || v === 'oui' || v === 'true'
}

function entierOuRien(v: string | undefined): number | null {
  if (!v) return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n) : null
}

/** Ce qu'on écrit en base pour un oui ou un non. */
export const enChaine = (v: boolean | number | string | null): string | null =>
  v === null ? null : typeof v === 'boolean' ? (v ? '1' : '0') : String(v)
