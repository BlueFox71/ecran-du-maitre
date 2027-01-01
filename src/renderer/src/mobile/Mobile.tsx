import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { PION_COULEURS, porteFranchissable } from '@shared/types'
import { Pings, usePings } from '../shared/Pings'
import { Brouillard, regardsDes, sousUnRegard } from '../shared/Brouillard'
import { BrouillardToile } from '../shared/BrouillardToile'

/**
 * L'ombre ne se redessine que quand ce qu'elle montre change : ses entrées
 * (le calque, les yeux, gardés d'un pas à l'autre) ne bougent qu'une dizaine
 * de fois par seconde, alors que la page, elle, se redessine à chaque image
 * de la marche.
 */
const OmbreFigee = memo(Brouillard)
/** La même ombre peinte dans un canvas : Safari y est rapide, pas sur les masques SVG. */
const OmbreToile = memo(BrouillardToile)
import { Visage } from '../shared/Visage'
import { Piece } from '../shared/Piece'
import { AppareilSurPlan, imageOutil } from '../shared/outilsChasse'
import { PORTEE_RAMASSER_M, type AppareilPose, type OutilChasse, type OutilObjet, type OutilTelephone } from '@shared/chasse'
import type { ParoleTelephone } from '@shared/parole'
import { EtiquettePlace, ObjetsDuPion, rangPlace, type PlacePortee, type AppareilAPortee, type EmpreinteEclairee } from './Outils'
import { Carnet, type CarnetTel } from './Carnet'
import { D20 } from '../shared/D20'
import { DeAuDoigt, DeJete } from '../shared/DeAuDoigt'
import type { Roulant } from '@shared/lancer'
import { ChoixDecor } from '../shared/ChoixDecor'
import { preparerMatiere } from '../shared/matieres'
import { lireDecor } from '@shared/decorDes'
import { barrieres, distanceAuSegment, RAYON_PION, seCroisent, type Pt } from '@shared/murs'
import { tailleDuNom } from '@shared/pieces'
import { CAP, DIRECTIONS, faireUnPas, marcherLibrement, VECTEUR, voiesOuvertes, type Direction, type Terrain } from '@shared/fleches'
import { creerGlisseur, departDuPas } from '../shared/glisser'
import { RosesFleches } from '../shared/RosesFleches'
import { useMarcheLibre } from '../shared/marcheLibre'
import { bordsOuverture, DEVANT_LA_PORTE } from '@shared/ouvertures'
import { eclairees, faisceauxUv, orientationSvg } from '@shared/empreintes'
import { DE_SEUL, FACES_DES, modificateur, naturel, nomDuJet, SANS_CARAC, signe, type Naturel } from '@shared/jet'
import {
  depense,
  exigenceTenue,
  prochainCran,
  type Exigence,
  type ReglePreparation
} from '@shared/preparation'
import type { CadreCarre, CalqueBrouillard, MobilePing, Ouverture, PointMur, StatsEcran } from '@shared/types'
import { porteConnue } from '@shared/types'
import { Breches } from '../shared/Breches'
import { imageDuGroupe, imageDuJoueur } from './imageStats'
import { heureLocale } from '@shared/heure'
import { ditPlaces, ditSac, EPSILON_SAC, sacPlein } from '@shared/sac'
import { sommeBonus, type BonusDuPerso, type LigneBonus } from '@shared/modifs'
import { ErreurCopiable } from '../shared/BoutonCopier'
import { Competences } from './Competences'

/**
 * L'application du joueur, sur son téléphone.
 *
 * Elle ne parle pas à Electron : elle est servie par le petit serveur du poste
 * du MJ, sur le réseau local, et n'a que trois choses à faire — montrer la
 * fiche, noter un dé, pousser un pion. Le jeton d'appareil, obtenu une fois en
 * scannant le QR code, dort dans le navigateur ; on ne rescanne plus.
 */

const CLE = 'ecran-du-maitre/jeton'
const CLE_APPAREIL = 'ecran-du-maitre/appareil'
const CLE_ACCUEIL = 'ecran-du-maitre/accueil'

/*
 * L'offre d'installation du navigateur, si elle vient. Chrome ne la fait
 * qu'en HTTPS : sur le réseau de la table, en HTTP, elle ne viendra
 * généralement pas, et le bandeau montre alors le geste à faire à la main.
 * On l'écoute dès le chargement, car elle arrive avant l'affichage.
 */
let offreInstallation: (Event & { prompt: () => Promise<void> }) | null = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  offreInstallation = e as Event & { prompt: () => Promise<void> }
})

/**
 * Où joindre le poste du maître du jeu.
 *
 * En production la page vient de ce serveur, et tout est relatif. En
 * développement elle vient de Vite, sur un autre port : il faut alors nommer
 * le port du serveur, sans quoi les appels partiraient chez Vite, qui n'a
 * aucune campagne à offrir.
 */
const PORT = ((): string => {
  /* Le port réglé au poste arrive dans l'adresse de renvoi ; on le garde pour
     les rechargements, qui n'ont plus la requête. */
  const vu = new URLSearchParams(location.search).get('p')
  try {
    if (vu) sessionStorage.setItem('jdr.port', vu)
    return vu ?? sessionStorage.getItem('jdr.port') ?? '7777'
  } catch {
    return vu ?? '7777'
  }
})()
export const API = location.port === PORT ? '' : `${location.protocol}//${location.hostname}:${PORT}`

interface Jauge { key: string; label: string; color: string; value: number; max: number }
/** `mod` : ce que le jet ajoute au dé. Absent d'un serveur plus ancien, on le calcule. */
export interface Carac {
  key: string
  label: string
  code: string | null
  valeur: number
  mod?: number
  /** Ses bonus et malus sur cette carac — posés par le MJ, ou d'un objet porté. */
  bonus?: LigneBonus[]
}
export interface Comp {
  key: string
  label: string
  valeur: number
  /* La fiche compétence — absents d'un serveur plus ancien. */
  image?: string | null
  description?: string | null
  /** Ce qu'elle fait en jeu, à part du récit. */
  effet?: string | null
  /** La carac du jet et son seuil ; null : elle se lit mais ne se lance pas. */
  caracKey?: string | null
  seuil?: number | null
  /** « +2 Dextérité · 3 jets » : ce que la réussite pose. */
  gain?: string | null
  /** Les utilisations par séance ; null ou absent, sans limite. */
  usages?: { max: number; restantes: number } | null
}
interface PionVu {
  id: number
  label: string
  initials: string
  color: string
  x: number
  y: number
  /** Le côté où il regarde, en degrés, zéro vers le haut. */
  rotation: number
  /** La fiche derrière le jeton, ou `null` : un pion sans personnage n'a pas d'yeux. */
  characterId: number | null
  /** Le pion d'un PNJ : pas de regard non plus. */
  pnj?: boolean
  /** Ne paraît que sous le regard d'un joueur, comme sur l'écran de la table. */
  regard?: boolean
  url: string | null
  cadre: CadreCarre | null
  mien: boolean
  /* Blessé, à terre, ou rien à signaler. */
  etat: 'blesse' | 'ko' | null
}

/** Un document que le MJ a mis dans la pochette, tel que le téléphone le reçoit. */
interface DocPoche {
  id: number
  titre: string
  genre: 'image' | 'pdf' | 'video' | 'audio' | 'doc' | 'other'
  url: string | null
  vignette: string | null
  ongletId: number | null
  /** Vrai si ce document n'est qu'à lui — c'est le sel du procédé. */
  sien: boolean
  donneA: string
  lu: boolean
  /** Il y a mis son étoile, pour le retrouver. Elle n'est qu'à lui. */
  favori: boolean
  /** À l'écran de la table : par lui, ou par un autre. Absent d'un serveur plus ancien. */
  aLEcran?: 'moi' | 'autre' | null
}

/** Un mot que le MJ lui a glissé, à lui seul. */
interface MotTel {
  id: number
  texte: string
  envoyeA: string
  lu: boolean
  /** Faux : le MJ l'a voulu silencieux. Absent d'un serveur plus ancien. */
  vibre?: boolean
}

/** Une de ses affaires, telle que le téléphone la reçoit. */
interface ObjetTel {
  placementId: number
  objetId: number
  nom: string
  /** La clé de l'endroit du corps, ou `null` : dans son sac. */
  emplacement: string | null
  /** Les endroits où cet objet peut aller. Vide : il ne se porte pas. */
  emplacements: string[]
  qte: number
  teinte: string | null
  /** Une lampe : elle s'allume et s'éteint, et n'éclaire que portée. */
  lampe?: boolean
  allumee?: boolean
  /** Les places qu'il ajoute au sac une fois porté — un sac à dos. Absent d'un serveur plus ancien. */
  bonusSac?: number
  /** Les places qu'il prend dans les poches. Absent d'un serveur plus ancien. */
  places?: number
  /** Son image, en adresse du serveur, et son cadrage carré. Absents d'un serveur plus ancien. */
  image?: string | null
  cadre?: CadreCarre | null
  /** L'outil de chasse qu'il est (appareil ou lampe UV) : sa photo prend la place de son image. */
  outil?: OutilObjet | null
}

/** Un joueur dont le pion est à côté du sien : on peut lui tendre un objet. */
interface VoisinTel {
  id: number
  nom: string
  couleur: string | null
  /** Les places libres dans ses poches ; `null`, sans limite. */
  libre: number | null
  /** Son téléphone est ouvert : il pourra répondre. */
  joignable: boolean
}

/** Un objet qu'un autre joueur lui tend. */
interface DonRecuTel {
  id: number
  de: string
  couleur: string | null
  objet: ObjetTel
}

/** Un inventaire que le MJ a ouvert à la table : le camion, la malle. */
interface InventaireTel {
  id: number
  nom: string
  /** Il est sur le plan, et son pion à côté : il disparaît quand on s'éloigne. */
  pres?: boolean
  /** C'est un meuble qu'on a fouillé : il s'ouvre dans sa fenêtre, pas dans la page Sac. */
  fouille?: boolean
  contenu: {
    placementId: number
    objetId: number
    nom: string
    qte: number
    teinte: string | null
    image?: string | null
    cadre?: CadreCarre | null
    outil?: OutilObjet | null
  }[]
}

/** Ses lampes UV en main : la page Pion les montre avec ses outils de chasse. */
function lampesUv(objets: ObjetTel[] | undefined): { placementId: number; nom: string; allumee: boolean }[] {
  return (objets ?? [])
    .filter((o) => o.outil === 'uv' && o.emplacement)
    .map((o) => ({ placementId: o.placementId, nom: o.nom, allumee: !!o.allumee }))
}

/** Où chaque objet est porté, par exemplaire. Dans les poches : absent. */
function placesPortees(etat: Pick<Etat, 'objets' | 'emplacements'>): Map<number, PlacePortee> {
  const out = new Map<number, PlacePortee>()
  for (const o of etat.objets ?? []) {
    const place = etat.emplacements?.find((e) => e.cle === o.emplacement)
    if (place) out.set(o.placementId, place)
  }
  return out
}

interface Etat {
  /** Un spectateur : il suit ce joueur en lecture seule. Absent d'un serveur plus ancien. */
  spectateur?: boolean
  campagne: string | null
  /** Une campagne WoW : l'identifiant du joueur dans l'Aventure, et le port du jeu. */
  wow?: { joueur: string; port: number } | null
  joueur: {
    id: number
    nom: string
    couleur: string | null
    /** Le décor de ses dés ; `null`, unis. Absent d'un serveur plus ancien. */
    decorDe?: string | null
  } | null
  /** Les couleurs des autres joueurs. Absent d'un serveur plus ancien. */
  couleursPrises?: { cle: string; par: string }[]
  /** La compétence qu'il montre sur l'écran de la table, par sa clé. */
  competenceMontree?: string | null
  perso: {
    id: number
    nom: string
    occupation: string | null
    age: string | null
    /** Son histoire, écrite par le MJ. Absents d'un serveur plus ancien. */
    biographie?: string | null
    lieuNaissance?: string | null
    ville?: string | null
    portrait: string | null
    cadre: CadreCarre | null
    jauges: Jauge[]
    caracs: Carac[]
    /** Tous ses bonus et malus, posés par le MJ ou venus d'un objet porté. Absent d'un serveur plus ancien. */
    bonus?: BonusDuPerso[]
    /** null : la campagne ne se sert pas des compétences. */
    comps: Comp[] | null
    /** Sa bourse, une ligne par monnaie. Absente d'un serveur plus ancien. */
    bourse?: { key: string; nom: string; abbr: string; teinte: string; image: string | null; valeur: number }[]
  } | null
  /** Les statistiques de la séance, quand le MJ les laisse emporter. Absentes sinon. */
  stats?: StatsEcran | null
  /** Ce qu'on lui a mis en main. Jamais ce qu'un autre a reçu. */
  pochette: { onglets: { id: number; nom: string; couleur?: string | null }[]; docs: DocPoche[] }
  /** Les mots du MJ, le plus récent d'abord. Absents d'un serveur plus ancien. */
  mots?: MotTel[]
  /** Le carnet des chasseurs ; null sans aucune ligne. Absent d'un serveur plus ancien. */
  carnet?: CarnetTel | null
  /** Ses affaires à lui, et les endroits du corps où les mettre. */
  objets: ObjetTel[]
  /** Les appareils de chasse posés dans le lieu affiché, que le plan dessine. */
  appareilsPoses?: AppareilPose[]
  /** Les outils de chasse qu'il porte ou qu'il a posés. Absent d'un serveur plus ancien. */
  outils?: OutilTelephone[]
  /** Ce que disent les outils qui parlent qu'il voit. Absent d'un serveur plus ancien. */
  paroles?: ParoleTelephone[]
  emplacements: { cle: string; nom: string }[]
  /** Les inventaires ouverts, où chacun pioche. Absent d'un serveur plus ancien. */
  inventaires?: InventaireTel[]
  /** Les meubles devant son pion, qu'il peut demander à fouiller. Absent d'un serveur plus ancien. */
  fouilles?: { id: number; nom: string; etat: 'possible' | 'attente' | 'refusee' }[]
  /** Les objets découverts qu'il n'a pas sous la main, par endroit. Absent d'un serveur plus ancien. */
  connus?: { ou: string; objets: Omit<InventaireTel['contenu'][number], 'objetId'>[] }[]
  /** Ce que tient son sac ; `capacite` nulle, sans limite. Absent d'un serveur plus ancien. */
  sac?: { charge: number; capacite: number | null } | null
  /** Donner à un autre joueur : les voisins, ce qu'on lui tend, ce qu'il tend. Absents d'un serveur plus ancien. */
  voisins?: VoisinTel[]
  donsRecus?: DonRecuTel[]
  donsFaits?: { id: number; placementId: number; nom: string; a: string }[]
  donIssue?: { id: number; oui: boolean; nom: string; a: string } | null
  /** Le jet de Volonté que le MJ attend de lui. Absent d'un serveur plus ancien. */
  jetAttendu?: { titre: string; caracKey: string } | null
  gele: boolean
  /** Le voile noir est à l'écran : pas de plan. Absent d'un serveur plus ancien. */
  voile?: boolean
  /** Le MJ a mis les déplacements en pause. Absent d'un serveur plus ancien. */
  pionsEnPause?: boolean
  /** Plein jour : la carte entière, sans ombre. */
  jour?: boolean
  /** Le lieu à l'écran, et la taille de son plan : le repère des murs. */
  lieu: {
    id: number
    nom: string
    plan: string | null
    w: number | null
    h: number | null
    /** La taille d'un pion, en pour cent de la largeur de la carte, comme à la table. */
    pion?: number
    /** La largeur du plan, en mètres. */
    metres?: number
  } | null
  pions: PionVu[]
  /** Il avance dès qu'une porte ou une lampe bouge : c'est le signal de relire le calque. */
  calqueRev: number
  /** À qui le tour — `null` hors combat. Les participants cachés n'y sont pas. */
  tour: TourTel | null
  /** Le pion de celui qui joue : il porte un halo sur le plan. */
  pionEnJeuId: number | null
  /** Son pion est sur un passage : « Descendre ? ». Absent d'un serveur plus ancien. */
  passage?: { id: number; question: string } | null
  /** Le MJ a invité à préparer son personnage. Absent d'un serveur plus ancien. */
  preparation?: PrepaTel | null
}

/** La préparation du personnage, telle que le téléphone la reçoit. */
interface PrepaTel {
  /** L'instant où le MJ l'a ouverte : une nouvelle invitation repart de zéro. */
  depuis: string | null
  regle: ReglePreparation
  /** Combien de compétences au plus ; null : autant qu'on veut. */
  limite: number | null
  caracs: { key: string; code: string; nom: string }[]
  comps: ({ key: string } & Exigence)[]
  mien: { stats: Record<string, number>; skills: string[]; valide: boolean }
}

interface EntrantTel {
  nom: string
  color: string
  initials: string
  url: string | null
  cadre: CadreCarre | null
  fait: boolean
  mien: boolean
}

interface TourTel {
  round: number
  ordre: EntrantTel[]
  /** Celui qui joue — ou, s'il est caché, celui qui jouera juste après. */
  curseur: number
  actifCache: boolean
}

interface Convive {
  id: number
  nom: string
  couleur: string | null
  perso: string | null
  appareils: number
}

type Onglet = 'fiche' | 'comps' | 'jet' | 'pion' | 'sac' | 'poche' | 'carnet'

/** L'onglet d'une marque d'historique ; « outils » n'existe plus (les objets sont sur Pion). */
const ongletDe = (v: unknown): Onglet =>
  v === 'outils'
    ? 'pion'
    : v === 'fiche' || v === 'comps' || v === 'jet' || v === 'pion' || v === 'sac' || v === 'poche' || v === 'carnet'
      ? v
      : 'fiche'

/**
 * Le bouton retour du téléphone.
 *
 * Les onglets et les volets ne changeaient pas d'adresse : pour le navigateur
 * il n'y avait qu'une page, et « retour » quittait l'Écran au lieu de revenir
 * à l'onglet d'avant. Chaque onglet visité laisse donc une marque dans
 * l'historique, et chaque volet ouvert par-dessus (document, mot du MJ, dé,
 * objet) aussi : « retour » le referme d'abord.
 *
 * Un volet fermé par son propre bouton reprend sa marque (`history.back()`),
 * pour qu'un retour suivant ne tombe pas dans le vide.
 */
export function useRetourFerme(ouvert: boolean, fermer: () => void): void {
  const rappel = useRef(fermer)
  rappel.current = fermer
  useEffect(() => {
    if (!ouvert) return
    history.pushState({ ...(history.state ?? {}), volet: true }, '')
    let parRetour = false
    const surRetour = (): void => {
      parRetour = true
      rappel.current()
    }
    window.addEventListener('popstate', surRetour)
    return () => {
      window.removeEventListener('popstate', surRetour)
      if (!parRetour && history.state?.volet) history.back()
    }
  }, [ouvert])
}

/**
 * La vue « plan seul » : celle que l'Aventure d'un joueur WoW pose sous elle.
 * Elle tourne dans une page d'une autre adresse, où le navigateur cloisonne le
 * stockage : le jeton du téléphone lui arrive donc dans l'adresse.
 */
const PARAMS = new URLSearchParams(location.search)
const PLAN_SEUL = PARAMS.get('vue') === 'plan'
const jetonGarde = (): string | null => {
  if (PLAN_SEUL && PARAMS.get('t')) return PARAMS.get('t')
  try {
    return localStorage.getItem(CLE)
  } catch {
    return null
  }
}

/**
 * Le nom que cet appareil se donne à lui-même.
 *
 * Il survit à l'oubli du jeton : sans lui, un téléphone qui change de joueur
 * revient en inconnu et se fait ouvrir une seconde ligne, jusqu'à buter sur
 * les deux appareils alloués. Il ne donne accès à rien — c'est un repère, pas
 * un mot de passe, et le jeton reste le seul sésame.
 */
const cleAppareil = (): string | undefined => {
  try {
    const garde = localStorage.getItem(CLE_APPAREIL)
    if (garde) return garde
    const octets = new Uint8Array(16)
    crypto.getRandomValues(octets)
    const neuve = Array.from(octets, (o) => o.toString(16).padStart(2, '0')).join('')
    localStorage.setItem(CLE_APPAREIL, neuve)
    return neuve
  } catch {
    /* Navigation privée : l'appareil restera un inconnu, et le MJ déconnectera
       à la main la ligne de trop. */
    return undefined
  }
}

export function Mobile(): JSX.Element {
  const [jeton, setJeton] = useState<string | null>(jetonGarde)
  const [etat, setEtat] = useState<Etat | null>(null)
  /**
   * Le navigateur a refusé de vibrer. Chrome n'obéit qu'à une page qu'on a
   * touchée au moins une fois depuis son ouverture ; un iPhone, jamais. On le
   * dit, et l'écran tremble à la place.
   */
  const [vibreBloque, setVibreBloque] = useState(false)
  const vibrer = (motif: number[]): void => {
    let ok = false
    try {
      ok = !!navigator.vibrate?.(motif)
    } catch {
      ok = false
    }
    if (ok) return
    const corps = document.body
    corps.classList.remove('m-frisson')
    void corps.offsetWidth
    corps.classList.add('m-frisson')
    const total = motif.reduce((a, b) => a + b, 0)
    setTimeout(() => corps.classList.remove('m-frisson'), Math.max(400, Math.min(2500, total)))
    if (typeof navigator.vibrate === 'function') setVibreBloque(true)
  }
  /* Le premier toucher lève l'interdit : le bandeau s'en va. */
  useEffect(() => {
    if (!vibreBloque) return
    const leve = (): void => setVibreBloque(false)
    document.addEventListener('pointerdown', leve, { once: true })
    return () => document.removeEventListener('pointerdown', leve)
  }, [vibreBloque])
  /*
   * Un mot du MJ se sent dans la main : le téléphone vibre une fois par mot
   * qui arrive, et non à chaque état poussé tant qu'il n'est pas lu — sauf
   * si le MJ l'a voulu silencieux, auquel cas seul le bandeau le dit.
   */
  const motsSentis = useRef<Set<number>>(new Set())
  useEffect(() => {
    const neufs = (etat?.mots ?? []).filter((m) => !m.lu && !motsSentis.current.has(m.id))
    if (!neufs.length) return
    neufs.forEach((m) => motsSentis.current.add(m.id))
    if (neufs.some((m) => m.vibre !== false)) vibrer([180, 90, 180])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat?.mots])
  const [convives, setConvives] = useState<Convive[] | null>(null)
  const [ferme, setFerme] = useState(false)
  /* Arrivé sans le code du QR (ou avec un mauvais) : on le lui demande. */
  const [demandeCode, setDemandeCode] = useState<'vide' | 'faux' | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [onglet, setOngletBrut] = useState<Onglet>(
    () => ongletDe(history.state?.onglet)
  )
  /* Changer d'onglet laisse une marque ; le premier, posé à l'arrivée, la remplace. */
  const ongletVu = useRef(onglet)
  ongletVu.current = onglet
  const setOnglet = useCallback((o: Onglet, remplacer = false): void => {
    if (o === ongletVu.current && !remplacer) return
    if (remplacer) history.replaceState({ onglet: o }, '')
    else history.pushState({ onglet: o }, '')
    ongletVu.current = o
    setOngletBrut(o)
  }, [])
  useEffect(() => {
    if (!history.state?.onglet) history.replaceState({ onglet }, '')
    const surRetour = (e: PopStateEvent): void => {
      const o = ongletDe(e.state?.onglet)
      setOngletBrut(o)
    }
    window.addEventListener('popstate', surRetour)
    return () => window.removeEventListener('popstate', surRetour)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  /* La préparation refermée par le joueur, notée par son ouverture : une
     nouvelle invitation du MJ la rouvre d'elle-même. */
  const [prepaRangee, setPrepaRangee] = useState<string | null>(null)
  /* Les ondes de toute la table, la sienne comprise : on montre un point, on
     le voit partir. */
  const ondes = usePings()
  const onde = ondes.ajouter

  const invitation = new URLSearchParams(location.search).get('i')

  /** Premier contact : soit l'appareil est connu, soit on demande qui il est. */
  const frapper = useCallback(async (): Promise<void> => {
    const q = new URLSearchParams()
    if (jeton) q.set('t', jeton)
    if (invitation) q.set('i', invitation)
    try {
      const r = await fetch(`${API}/api/table?${q}`)
      const d = await r.json()
      if (r.ok && d.appaire) {
        setEtat(d.etat)
        setConvives(null)
        return
      }
      if (r.ok) {
        setConvives(d.joueurs)
        setFerme(false)
        return
      }
      /* Un jeton refusé : le MJ a coupé cet appareil. On repart de zéro. */
      if (r.status === 401 && jeton) {
        try {
          localStorage.removeItem(CLE)
        } catch {
          /* navigation privée : on oublie de toute façon en fermant */
        }
        setJeton(null)
        return
      }
      if (d.erreur === 'code' || d.erreur === 'code-faux') {
        setDemandeCode(d.erreur === 'code' ? 'vide' : 'faux')
        setErreur(null)
        return
      }
      setFerme(true)
      setErreur(d.erreur === 'ferme' ? null : (d.erreur ?? null))
    } catch {
      setErreur('Le poste du maître du jeu ne répond pas. Vérifie le Wi-Fi.')
    }
  }, [jeton, invitation])

  useEffect(() => {
    void frapper()
  }, [frapper])

  /*
   * Le flux d'état. Le PC pousse tout ce qui change — une perte de points de
   * vie, un lieu qui bascule, un pion qu'un autre déplace. On se rebranche
   * seul : un téléphone qui dort coupe sa connexion sans prévenir.
   */
  useEffect(() => {
    if (!jeton || !etat) return
    let vivant = true
    let source: EventSource | null = null
    let reprise: ReturnType<typeof setTimeout> | null = null

    const brancher = (): void => {
      if (!vivant) return
      /* `v=2` : on sait recevoir les seules rubriques qui changent — un pas
         de pion ne fait plus voyager la pochette entière. */
      source = new EventSource(`${API}/api/stream?t=${encodeURIComponent(jeton)}&v=2`)
      source.addEventListener('state', (e) => setEtat(JSON.parse((e as MessageEvent).data)))
      source.addEventListener('patch', (e) => {
        const { set, del } = JSON.parse((e as MessageEvent).data) as {
          set: Partial<Etat>
          del: (keyof Etat)[]
        }
        setEtat((avant) => {
          if (!avant) return avant
          const apres = { ...avant, ...set }
          for (const k of del) delete apres[k]
          return apres
        })
      })
      source.addEventListener('ping', (e) => onde(JSON.parse((e as MessageEvent).data)))
      /* Un bruitage du MJ se sent dans la main. Android obéit ; Safari, sur
         iPhone, n'a pas `vibrate` — et rien ne doit casser pour autant. */
      source.addEventListener('vibre', (e) => {
        try {
          const motif = JSON.parse((e as MessageEvent).data)
          if (Array.isArray(motif)) vibrer(motif)
        } catch {
          /* Un motif illisible ne vibre pas, voilà tout. */
        }
      })
      source.onerror = () => {
        source?.close()
        if (vivant) reprise = setTimeout(brancher, 2500)
      }
    }
    brancher()

    /* Revenir sur l'application après l'avoir quittée doit la remettre à jour
       tout de suite, sans attendre la reconnexion du flux. */
    const reveil = (): void => {
      if (document.visibilityState === 'visible') void frapper()
    }
    document.addEventListener('visibilitychange', reveil)

    return () => {
      vivant = false
      if (reprise) clearTimeout(reprise)
      source?.close()
      document.removeEventListener('visibilitychange', reveil)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jeton, etat !== null])

  const appairer = async (playerId: number, spectateur = false): Promise<void> => {
    setErreur(null)
    const r = await fetch(`${API}/api/pair?i=${encodeURIComponent(invitation ?? '')}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerId, appareil: cleAppareil(), spectateur })
    })
    const d = await r.json()
    if (!r.ok) return setErreur(d.erreur)
    try {
      localStorage.setItem(CLE, d.token)
    } catch {
      /* navigation privée : l'appairage tiendra le temps de l'onglet */
    }
    setJeton(d.token)
    setEtat(d.etat)
    setConvives(null)
    setOnglet(d.etat?.perso ? 'fiche' : 'pion', true)
  }

  /* ---------------- les écrans ---------------- */

  /* Le plan seul, sous l'Aventure : rien d'autre que le plan et les pions. */
  if (PLAN_SEUL && etat && jeton) {
    return (
      <div className="m-plan-seul">
        <Plan etat={etat} jeton={jeton} ondes={ondes.pings} />
      </div>
    )
  }
  /* Une campagne WoW : le joueur part dans son Aventure, posée sur ce plan. */
  if (etat?.wow && !etat.spectateur && jeton && !PLAN_SEUL) {
    const fond = location.origin + location.pathname + '?vue=plan&t=' + encodeURIComponent(jeton)
    const url =
      location.protocol + '//' + location.hostname + ':' + etat.wow.port +
      '/Application/Arbre-de-talents.html?joueur=' + encodeURIComponent(etat.wow.joueur) +
      '&fond=' + encodeURIComponent(fond)
    location.replace(url)
    return (
      <div className="m-vide">
        <IconeApp />
        <p>Ouverture de ton Aventure…</p>
      </div>
    )
  }

  if (etat?.preparation && etat.perso && !etat.spectateur && prepaRangee !== etat.preparation.depuis) {
    const depuis = etat.preparation.depuis
    return (
      <Preparation
        key={depuis ?? ''}
        prepa={etat.preparation}
        nom={etat.perso.nom}
        joueur={etat.joueur?.nom ?? null}
        jeton={jeton!}
        onRanger={() => setPrepaRangee(depuis)}
      />
    )
  }

  if (etat) {
    return (
      <>
        {vibreBloque ? (
          <div className="m-vibre-bloque" role="status">
            Touche l’écran une fois : ton téléphone pourra vibrer quand le MJ le voudra.
          </div>
        ) : null}
        <Table
        etat={etat}
        jeton={jeton!}
        ondes={ondes.pings}
        onglet={onglet}
        setOnglet={setOnglet}
        onPreparer={etat.preparation && etat.perso && !etat.spectateur ? () => setPrepaRangee(null) : null}
        onOublier={() => {
          /* On prévient le poste du MJ : sans cela sa ligne resterait en base,
             et l'appareil se compterait deux fois au prochain appairage. On ne
             l'attend pas pour rendre la main — la clé d'appareil rattrapera un
             réseau qui aurait coupé. */
          void fetch(`${API}/api/oublier?t=${encodeURIComponent(jeton!)}`, {
            method: 'POST'
          }).catch(() => undefined)
          try {
            localStorage.removeItem(CLE)
          } catch {
            /* rien à oublier */
          }
          setJeton(null)
          setEtat(null)
          setConvives(null)
        }}
      />
      </>
    )
  }

  if (convives) {
    return (
      <QuiEtesVous
        convives={convives}
        erreur={erreur}
        onChoix={(id, spectateur) => void appairer(id, spectateur)}
      />
    )
  }

  if (demandeCode) {
    return (
      <div className="m-vide">
        <IconeApp />
        <form
          className="m-code"
          onSubmit={(e) => {
            e.preventDefault()
            const code = new FormData(e.currentTarget).get('code')?.toString().trim().toLowerCase()
            if (!code) return
            /* Le code va dans l'adresse, comme s'il venait du QR : un
               rechargement le garde, et l'appairage le relit de là. */
            const q = new URLSearchParams(location.search)
            q.set('i', code)
            location.search = q.toString()
          }}
        >
          <p>
            {demandeCode === 'faux'
              ? 'Ce code ne correspond pas. Vérifie-le auprès du maître du jeu.'
              : 'Entre le code d’invitation que le maître du jeu voit dans l’onglet Portables.'}
          </p>
          <input
            name="code"
            className="m-code-champ"
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="code d’invitation"
            maxLength={32}
          />
          <button className="m-btn" type="submit">
            Rejoindre
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="m-vide">
      <IconeApp />
      {ferme ? (
        <p>
          Le maître du jeu n’a pas ouvert l’accès. Demande-lui d’afficher le QR&nbsp;code depuis
          le&nbsp;Paravent, puis scanne-le de nouveau.
        </p>
      ) : (
        erreur ? <ErreurCopiable message={erreur} className="m-attente-erreur" /> : <p>Connexion…</p>
      )}
      <button className="m-btn" onClick={() => void frapper()}>
        Réessayer
      </button>
    </div>
  )
}

/* ============================================================
   Qui êtes-vous
   ============================================================ */

/**
 * « Mets-moi sur ton écran d'accueil » : proposé à l'ouverture, tant que la
 * page tourne dans le navigateur.
 *
 * Aucun navigateur ne laisse une page s'installer d'elle-même sur un réseau
 * local en HTTP : on montre donc le geste — le bouton Partager sur un iPhone
 * ou un iPad, le menu ⋮ ailleurs. Si le navigateur offre quand même
 * l'installation, un bouton la déclenche.
 *
 * « Plus tard » vaut pour cette visite ; « Ne plus proposer » pour toujours.
 * Ouverte depuis l'écran d'accueil, la page ne propose plus rien.
 */
function PoserSurAccueil(): JSX.Element | null {
  const [vu, setVu] = useState(() => {
    const installee =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true
    if (installee) return true
    try {
      return (
        localStorage.getItem(CLE_ACCUEIL) === 'non' || sessionStorage.getItem(CLE_ACCUEIL) === 'plus-tard'
      )
    } catch {
      return false
    }
  })
  if (vu) return null

  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const fermer = (pourToujours: boolean): void => {
    try {
      if (pourToujours) localStorage.setItem(CLE_ACCUEIL, 'non')
      else sessionStorage.setItem(CLE_ACCUEIL, 'plus-tard')
    } catch {
      /* navigation privée : il reviendra, tant pis */
    }
    setVu(true)
  }

  return (
    <div className="m-poser">
      <img src="/portable/icone-180.png" alt="" />
      <div className="m-poser-dit">
        <b>Garde l’Écran sur ton écran d’accueil</b>
        {offreInstallation ? (
          <span>Il s’ouvrira comme une application, sans la barre du navigateur.</span>
        ) : ios ? (
          <span>
            Touche <b>Partager</b> <i aria-hidden="true">⬆︎</i>, puis <b>Sur l’écran d’accueil</b>.
          </span>
        ) : (
          <span>
            Touche le menu <b>⋮</b> du navigateur, puis <b>Ajouter à l’écran d’accueil</b>.
          </span>
        )}
        <span className="m-poser-actes">
          {offreInstallation ? (
            <button
              className="oui"
              onClick={() => {
                void offreInstallation?.prompt()
                offreInstallation = null
                fermer(false)
              }}
            >
              Ajouter
            </button>
          ) : null}
          <button onClick={() => fermer(false)}>Plus tard</button>
          <button onClick={() => fermer(true)}>Ne plus proposer</button>
        </span>
      </div>
    </div>
  )
}

function QuiEtesVous({
  convives,
  erreur,
  onChoix
}: {
  convives: Convive[]
  erreur: string | null
  onChoix: (id: number, spectateur: boolean) => void
}): JSX.Element {
  /* Spectateur : on choisit ensuite qui suivre, en lecture seule. Il ne prend
     pas de place au joueur — pas de « 2/2 » qui tienne. */
  const [spectateur, setSpectateur] = useState(false)
  return (
    <div className="m-accueil">
      <div className="m-marque">
        <IconeApp taille={84} />
        <span>{spectateur ? 'Qui veux-tu suivre ?' : 'Quel joueur êtes-vous ?'}</span>
      </div>

      <PoserSurAccueil />

      {erreur ? <ErreurCopiable message={erreur} /> : null}

      <div className="m-choix">
        {convives.map((c) => {
          const plein = !spectateur && c.appareils >= 2
          return (
            <button
              key={c.id}
              className="m-joueur"
              disabled={plein}
              style={teinte(c.couleur)}
              onClick={() => onChoix(c.id, spectateur)}
            >
              <span className="m-pastille" />
              <span className="m-qui">
                <span className="m-nom">{c.nom}</span>
                <span className="m-perso">{c.perso ?? 'sans personnage'}</span>
              </span>
              {plein ? <span className="m-plein">2/2</span> : null}
            </button>
          )
        })}
        {spectateur ? (
          <button className="m-joueur m-spectateur" onClick={() => setSpectateur(false)}>
            <span className="m-pastille" />
            <span className="m-qui">
              <span className="m-nom">‹ Retour</span>
              <span className="m-perso">je suis un joueur</span>
            </span>
          </button>
        ) : (
          <button className="m-joueur m-spectateur" onClick={() => setSpectateur(true)}>
            <span className="m-pastille" />
            <span className="m-qui">
              <span className="m-nom">Spectateur</span>
              <span className="m-perso">suivre un joueur, sans jouer</span>
            </span>
          </button>
        )}
      </div>

      <p className="m-note">
        {spectateur
          ? 'Tu verras tout ce que ce joueur voit — fiche, plan, sac, pochette — sans rien pouvoir toucher.'
          : 'Ce téléphone s’en souviendra : tu n’auras plus à scanner. Deux appareils au plus par joueur.'}
      </p>
    </div>
  )
}

/* ============================================================
   La table — fiche, jet, pion
   ============================================================ */

/**
 * Sa préférence à lui : garder le laiton de l'application plutôt que la couleur
 * de son pion. Propre à ce téléphone ; non par défaut. Partagée entre la case
 * de la fiche et la table, qui la lisent toutes deux.
 */
const CLE_COULEUR_DISTINCTE = 'ecran-du-maitre/couleur-distincte'
const abonnesCouleurDistincte = new Set<() => void>()

const litCouleurDistincte = (): boolean => {
  try {
    return localStorage.getItem(CLE_COULEUR_DISTINCTE) === 'oui'
  } catch {
    return false
  }
}
let couleurDistincte = litCouleurDistincte()

const reglerCouleurDistincte = (v: boolean): void => {
  couleurDistincte = v
  try {
    localStorage.setItem(CLE_COULEUR_DISTINCTE, v ? 'oui' : 'non')
  } catch {
    /* navigation privée : le réglage tiendra le temps de l'onglet */
  }
  abonnesCouleurDistincte.forEach((f) => f())
}

const useCouleurDistincte = (): boolean =>
  useSyncExternalStore(
    (f) => {
      abonnesCouleurDistincte.add(f)
      return () => abonnesCouleurDistincte.delete(f)
    },
    () => couleurDistincte
  )

/**
 * La couleur de son pion devient celle de son téléphone : le laiton de
 * l'interface (`--brass` et ses nuances) prend sa teinte. Posée sur la racine
 * du document, pour que les feuilles ouvertes par-dessus la suivent aussi.
 * Sans couleur choisie — ou s'il a coché « couleur distincte de
 * l'application » —, le laiton d'origine reste.
 */
function useCouleurDuJoueur(couleur: string | null): void {
  const distincte = useCouleurDistincte()
  useEffect(() => {
    const r = document.documentElement.style
    const noms = ['--brass', '--brass-ink', '--brass-wash', '--brass-line', '--label']
    if (distincte || !couleur || couleur === 'neutral' || couleur === 'brass') {
      noms.forEach((n) => r.removeProperty(n))
      return
    }
    r.setProperty('--brass', `var(--${couleur})`)
    /* L'encre, plus claire, se lit sur le fond sombre ; le trait, plus sombre, borde. */
    r.setProperty('--brass-ink', `color-mix(in srgb, var(--${couleur}) 60%, white)`)
    r.setProperty('--brass-wash', `var(--${couleur}-wash)`)
    r.setProperty('--brass-line', `color-mix(in srgb, var(--${couleur}) 50%, black)`)
    r.setProperty('--label', `color-mix(in srgb, var(--${couleur}) 65%, var(--text-faint))`)
    return () => noms.forEach((n) => r.removeProperty(n))
  }, [couleur, distincte])
}

function Table({
  etat,
  jeton,
  ondes,
  onglet,
  setOnglet,
  onPreparer,
  onOublier
}: {
  etat: Etat
  jeton: string
  ondes: MobilePing[]
  onglet: Onglet
  setOnglet: (o: Onglet, remplacer?: boolean) => void
  /** La préparation est ouverte mais rangée : de quoi y revenir. */
  onPreparer: (() => void) | null
  onOublier: () => void
}): JSX.Element {
  useCouleurDuJoueur(etat.joueur?.couleur ?? null)
  const mots = etat.mots ?? []
  const [motOuvert, setMotOuvert] = useState<number | null>(null)
  const mot = mots.find((m) => m.id === motOuvert) ?? null

  /* Le meuble fouillé qu'on regarde. Il s'ouvre tout seul, quelle que soit la
     page, quand le MJ dit oui à une demande qui attendait. */
  const [fouille, setFouille] = useState<number | null>(null)
  const fouillesEnAttente = useRef<Set<number>>(new Set())
  useEffect(() => {
    const trouve = (etat.inventaires ?? []).find((i) => i.fouille && fouillesEnAttente.current.has(i.id))
    if (trouve) {
      setFouille(trouve.id)
      navigator.vibrate?.(80)
    }
    fouillesEnAttente.current = new Set((etat.fouilles ?? []).filter((f) => f.etat === 'attente').map((f) => f.id))
  }, [etat.fouilles, etat.inventaires])
  useRetourFerme(!!mot, () => setMotOuvert(null))
  /* Le plus ancien qui attend : s'il y en a plusieurs, on les lit dans l'ordre. */
  const enAttente = mots.filter((m) => !m.lu)
  const ouvrirMot = (m: MotTel): void => {
    setMotOuvert(m.id)
    if (!m.lu) {
      void fetch(`${API}/api/mot/lu?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: m.id })
      }).catch(() => undefined)
    }
  }
  /* Le carnet des chasseurs : seulement si la campagne en a un, et si ce
     téléphone tient un personnage — c'est à lui que vont les marques. */
  const avecCarnet = !!etat.carnet && etat.carnet.moi != null
  useEffect(() => {
    if (onglet === 'carnet' && !avecCarnet) setOnglet('fiche', true)
  }, [onglet, avecCarnet, setOnglet])
  /* Les compétences : seulement si la campagne s'en sert (`comps` absent sinon). */
  const avecComps = !!etat.perso?.comps
  useEffect(() => {
    if (onglet === 'comps' && !avecComps) setOnglet('fiche', true)
  }, [onglet, avecComps, setOnglet])
  const marquerCarnet = async (elementId: number, voulu: 'entoure' | 'barre' | null): Promise<string | null> => {
    try {
      const r = await fetch(`${API}/api/carnet?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ elementId, etat: voulu })
      })
      if (r.ok) return null
      return ((await r.json().catch(() => null)) as { erreur?: string } | null)?.erreur ?? 'La marque n’est pas passée.'
    } catch {
      return 'Le poste du MJ ne répond pas.'
    }
  }
  return (
    <div className="m-app">
      <header className="m-tete" style={teinte(etat.joueur?.couleur ?? null)}>
        <span className="m-pastille" />
        <span className="m-qui">
          <span className="m-nom">{etat.perso?.nom ?? etat.joueur?.nom ?? '…'}</span>
          <span className="m-perso">{etat.perso ? etat.joueur?.nom : 'sans personnage'}</span>
        </span>
        <button className="m-sortir" onClick={onOublier}>
          changer
        </button>
      </header>
      {etat.spectateur ? (
        <p className="m-spectateur-bande" role="status">
          Spectateur · lecture seule
        </p>
      ) : null}

      {etat.tour ? <BandeauTour tour={etat.tour} /> : null}
      {/* Le bandeau ne dit rien du contenu : le voisin peut voir l'écran. */}
      {enAttente.length ? (
        <button className="m-mot-rappel" onClick={() => ouvrirMot(enAttente[enAttente.length - 1])}>
          <span className="ic" aria-hidden="true">✉</span>
          {enAttente.length > 1
            ? `Le MJ t’a passé ${enAttente.length} mots`
            : 'Le MJ t’a passé un mot'}
          <span className="lire">lire ›</span>
        </button>
      ) : null}
      {/* Le MJ attend son jet de Volonté : l'invite mène à l'onglet Jet, la
          bonne carac déjà choisie. Sur l'onglet Jet, c'est l'encart qui le dit. */}
      {etat.jetAttendu && !etat.spectateur && onglet !== 'jet' ? (
        <button className="m-prp-rappel m-jet-attendu" onClick={() => setOnglet('jet')}>
          <span className="m-ja-texte">
            <b>Jet de {nomCaracAttendue(etat)} attendu</b> — {etat.jetAttendu.titre}
          </span>
          <span aria-hidden="true">›</span>
        </button>
      ) : null}
      {onPreparer ? (
        <button className="m-prp-rappel" onClick={onPreparer}>
          {etat.preparation?.mien.valide
            ? 'Personnage validé · le retoucher'
            : 'Le MJ t’invite à préparer ton personnage'}
          <span aria-hidden="true">›</span>
        </button>
      ) : null}
      {/* Pas sur le pion : là, chaque ligne de hauteur revient au plan. */}
      {onglet !== 'pion' ? <PoserSurAccueil /> : null}

      <main className="m-corps">
        {onglet === 'fiche' && <Fiche etat={etat} jeton={jeton} />}
        {onglet === 'comps' && <MesCompetences etat={etat} jeton={jeton} />}
        {onglet === 'jet' && !etat.spectateur && <Jet etat={etat} jeton={jeton} />}
        {onglet === 'pion' && <Plan etat={etat} jeton={jeton} ondes={ondes} onSac={() => setOnglet('sac')} onFouille={setFouille} />}
        {onglet === 'sac' && <Sac etat={etat} jeton={jeton} />}
        {onglet === 'poche' && <Poche etat={etat} jeton={jeton} onMot={ouvrirMot} />}
        {onglet === 'carnet' && avecCarnet && etat.carnet ? (
          <Carnet carnet={etat.carnet} lectureSeule={!!etat.spectateur} onMarquer={marquerCarnet} />
        ) : null}
      </main>

      {!etat.spectateur && etat.donsRecus?.length ? (
        <DonRecu key={etat.donsRecus[0].id} don={etat.donsRecus[0]} jeton={jeton} />
      ) : null}
      {fouille !== null && !etat.spectateur ? (
        <MeubleFouille
          key={fouille}
          inv={(etat.inventaires ?? []).find((i) => i.id === fouille) ?? null}
          jeton={jeton}
          onClose={() => setFouille(null)}
        />
      ) : null}
      {!etat.spectateur ? <IssueDuDon issue={etat.donIssue ?? null} /> : null}
      {mot ? <LireMot mot={mot} onClose={() => setMotOuvert(null)} /> : null}

      <nav className="m-onglets" role="tablist">
        {/* Un spectateur ne jette pas de dés : pas d'onglet Jet. */}
        {(etat.spectateur
          ? (['fiche', 'comps', 'pion', 'sac', 'poche', 'carnet'] as Onglet[])
          : (['fiche', 'comps', 'jet', 'pion', 'sac', 'poche', 'carnet'] as Onglet[])
        )
          .filter((o) => (o !== 'carnet' || avecCarnet) && (o !== 'comps' || avecComps))
          .map((o) => (
          <button key={o} role="tab" aria-selected={onglet === o} onClick={() => setOnglet(o)}>
            <span className="m-ic" aria-hidden="true">
              {{ fiche: '▤', comps: '★', jet: '⬢', pion: '◉', sac: '▦', poche: '✉', carnet: '✎' }[o]}
            </span>
            {{ fiche: 'Fiche', comps: 'Compétences', jet: 'Jet', pion: 'Pion', sac: 'Sac', poche: 'Pochette', carnet: 'Carnet' }[o]}
            {/* Un point, pas un compte : à la table on veut savoir qu'il s'est
                passé quelque chose, pas combien de fois. */}
            {o === 'poche' && (etat.pochette.docs.some((d) => !d.lu) || enAttente.length > 0) ? (
              <span className="m-neuf" aria-label="du nouveau" />
            ) : null}
            {/* Un inventaire ouvert : il y a de quoi piocher dans le Sac. */}
            {o === 'sac' && (etat.inventaires ?? []).length > 0 ? (
              <span className="m-neuf" aria-label="un inventaire est ouvert" />
            ) : null}
          </button>
        ))}
      </nav>
    </div>
  )
}

/* ============================================================
   Préparer son personnage
   ============================================================ */

/**
 * Avant la séance, le joueur répartit ses points : une ligne par
 * caractéristique, − et +, sa valeur et son modificateur qui bougent sous son
 * pouce. Chaque geste part au poste du MJ — qui le suit, et peut le montrer à
 * toute la table ; rien n'est écrit sur la fiche avant « Valider ».
 *
 * Le compte se fait ici et au serveur avec la même règle (`shared/preparation`) :
 * un « + » grisé l'est parce que le serveur refuserait.
 */
function Preparation({
  prepa,
  nom,
  joueur,
  jeton,
  onRanger
}: {
  prepa: PrepaTel
  nom: string
  /** Le prénom de celui qui tient le téléphone. */
  joueur: string | null
  jeton: string
  onRanger: () => void
}): JSX.Element {
  const { regle, limite } = prepa
  /* Le téléphone tient son brouillon : l'état qui revient du PC le
     rattraperait en plein geste. On ne reprend celui du PC qu'à l'ouverture. */
  const [stats, setStats] = useState<Record<string, number>>(() => ({ ...prepa.mien.stats }))
  const [skills, setSkills] = useState<string[]>(() => [...prepa.mien.skills])
  const [vue, setVue] = useState<'caracs' | 'comps'>('caracs')
  const [fini, setFini] = useState(prepa.mien.valide)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)

  const reste = regle.points - depense(stats, regle)
  /* Une compétence prise sort du compte si on retire le point qui l'ouvrait :
     elle ne part pas au PC, et revient si le point revient. */
  const tenuesDe = (st: Record<string, number>, sk: string[]): string[] =>
    sk.filter((k) => {
      const c = prepa.comps.find((x) => x.key === k)
      return !!c && exigenceTenue(c, st)
    })
  const tenues = tenuesDe(stats, skills)

  const envoyer = (st: Record<string, number>, sk: string[], valider = false): Promise<Response> =>
    fetch(`${API}/api/preparation?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stats: st, skills: tenuesDe(st, sk), valider })
    })

  /* Chaque geste part au PC, regroupés : cinq « + » d'affilée font un envoi. */
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null)
  const poser = (st: Record<string, number>, sk: string[]): void => {
    setStats(st)
    setSkills(sk)
    if (minuteur.current) clearTimeout(minuteur.current)
    minuteur.current = setTimeout(() => void envoyer(st, sk).catch(() => undefined), 150)
  }
  useEffect(
    () => () => {
      if (minuteur.current) clearTimeout(minuteur.current)
    },
    []
  )

  const valider = async (): Promise<void> => {
    if (minuteur.current) clearTimeout(minuteur.current)
    setEnvoi(true)
    setErreur(null)
    try {
      const r = await envoyer(stats, skills, true)
      if (!r.ok) return setErreur(((await r.json()) as { erreur?: string }).erreur ?? 'Refusé.')
      setFini(true)
    } catch {
      setErreur('Le PC du MJ ne répond pas.')
    } finally {
      setEnvoi(false)
    }
  }

  if (fini) {
    return (
      <div className="m-prp">
        <div className="m-prp-fin">
          <span className="m-eyebrow m-prp-ok">Écrit sur ta fiche</span>
          <h1 className="m-prp-titre">{nom} est prêt·e</h1>
          <p className="m-note m-gauche">
            Le MJ voit ta répartition. Tant qu’il n’a pas clos la préparation, tu peux encore la
            retoucher.
          </p>
          <div className="m-prp-bilan">
            {prepa.caracs.map((c) => {
              const v = stats[c.key] ?? regle.depart
              const m = modificateur(v)
              return (
                <div key={c.key}>
                  <b>{v}</b>
                  <b className={m > 0 ? 'plus' : m < 0 ? 'moins' : ''}>{signe(m)}</b>
                  <span className="m-prp-code">{c.code}</span>
                  {c.nom !== c.code ? <span className="m-prp-nom">{c.nom}</span> : null}
                </div>
              )
            })}
          </div>
          {regle.competences && prepa.comps.length ? (
            <div>
              <span className="m-eyebrow">Compétences</span>
              <p className="m-prp-comps">
                {tenues.map((k) => prepa.comps.find((c) => c.key === k)?.nom).join(' · ') ||
                  'aucune'}
              </p>
            </div>
          ) : null}
        </div>
        <div className="m-prp-pied">
          <button className="m-btn" onClick={() => setFini(false)}>
            Retoucher
          </button>
          <button className="m-btn" onClick={onRanger}>
            Revenir à ma fiche
          </button>
        </div>
      </div>
    )
  }

  const avecComps = regle.competences && prepa.comps.length > 0
  return (
    <div className="m-prp">
      <div className="m-prp-tete">
        <div className="m-prp-haut">
          <span className="m-eyebrow">Avant la séance · demandé par le MJ</span>
          <button className="m-prp-ranger" onClick={onRanger}>
            plus tard
          </button>
        </div>
        <h1 className="m-prp-titre">{nom}</h1>
        {joueur ? <span className="m-prp-joueur">joué par {joueur}</span> : null}
        <div className="m-prp-reste">
          <span>Points à répartir</span>
          <span className={reste === 0 ? 'zero' : ''}>
            <b>{reste}</b> / {regle.points}
          </span>
        </div>
        <div className="m-prp-jauge">
          <i
            style={{
              width: `${Math.min(100, ((regle.points - reste) / Math.max(1, regle.points)) * 100)}%`
            }}
          />
        </div>
      </div>

      {avecComps ? (
        <div className="m-prp-vues" role="tablist">
          <button role="tab" aria-selected={vue === 'caracs'} onClick={() => setVue('caracs')}>
            Caractéristiques
          </button>
          <button role="tab" aria-selected={vue === 'comps'} onClick={() => setVue('comps')}>
            Compétences · {tenues.length}
            {limite != null ? `/${limite}` : ''}
          </button>
        </div>
      ) : null}

      <div className="m-prp-corps">
        {vue === 'caracs' || !avecComps ? (
          prepa.caracs.map((c) => {
            const v = stats[c.key] ?? regle.depart
            const m = modificateur(v)
            const suivant = prochainCran(v, regle)
            const part = (v - regle.depart) / Math.max(1, regle.plafond - regle.depart)
            return (
              <div key={c.key} className="m-prp-ligne">
                <b className="m-prp-code">{c.code}</b>
                <span className="m-prp-nomb">
                  <span>{c.nom !== c.code ? c.nom : ''}</span>
                  <span className="m-prp-barre">
                    <i style={{ width: `${part * 100}%` }} />
                  </span>
                </span>
                <button
                  aria-label={`Retirer un point en ${c.nom}`}
                  disabled={v <= regle.depart}
                  onClick={() => poser({ ...stats, [c.key]: v - 1 }, skills)}
                >
                  −
                </button>
                <b className="m-prp-val">{v}</b>
                <button
                  className="plus"
                  aria-label={`Ajouter un point en ${c.nom}`}
                  disabled={suivant === null || reste < suivant}
                  onClick={() => poser({ ...stats, [c.key]: v + 1 }, skills)}
                >
                  +
                </button>
                <span className="m-prp-mod">
                  <b className={m > 0 ? 'plus' : m < 0 ? 'moins' : ''}>{signe(m)}</b>
                  <small>
                    {suivant === null ? 'max' : `+1 = ${suivant} pt${suivant > 1 ? 's' : ''}`}
                  </small>
                </span>
              </div>
            )
          })
        ) : (
          <>
            <p className="m-note m-gauche">
              {limite != null ? `${limite} au choix. ` : ''}Celles qui demandent une
              caractéristique s’ouvrent dès que tu l’atteins.
            </p>
            {prepa.comps.map((c) => {
              const ok = exigenceTenue(c, stats)
              const pris = tenues.includes(c.key)
              const plein = limite != null && tenues.length >= limite && !pris
              const manque = c.statKey && c.min != null ? c.min - (stats[c.statKey] ?? 0) : 0
              const sans = skills.filter((k) => k !== c.key)
              return (
                <button
                  key={c.key}
                  className={`m-prp-comp${pris ? ' pris' : ''}`}
                  aria-pressed={pris}
                  disabled={!ok || plein}
                  onClick={() => poser(stats, pris ? sans : [...sans, c.key])}
                >
                  <span className="m-prp-coche">{pris ? '✓' : ''}</span>
                  <span className="m-prp-cnom">
                    <span>{c.nom}</span>
                    {c.texte ? (
                      <small className={ok ? '' : 'manque'}>
                        {c.texte}
                        {ok ? '' : ` · il te manque ${manque}`}
                      </small>
                    ) : null}
                  </span>
                </button>
              )
            })}
          </>
        )}
      </div>

      <div className="m-prp-pied">
        {erreur ? <ErreurCopiable message={erreur} className="m-prp-erreur" /> : null}
        {/* Tous les points posés, ni plus ni moins : la fiche ne part pas à moitié faite. */}
        {reste > 0 ? (
          <p className="m-prp-avert">
            Pose encore {reste} point{reste > 1 ? 's' : ''} pour valider.
          </p>
        ) : null}
        <button
          className="m-btn m-prp-valider"
          disabled={envoi || reste !== 0}
          onClick={() => void valider()}
        >
          Valider mon personnage
        </button>
      </div>
    </div>
  )
}

/* ---------------- les tours ---------------- */

/**
 * À qui le tour, sous l'en-tête, quel que soit l'onglet ouvert.
 *
 * Quand c'est le sien, la bande se fait dorée et le téléphone vibre une fois :
 * on a souvent le nez ailleurs quand son tour arrive. Sinon, une ligne
 * discrète dit qui joue et combien passent avant lui ; un toucher déplie
 * l'ordre entier.
 */
function BandeauTour({ tour }: { tour: TourTel }): JSX.Element {
  const [ouvert, setOuvert] = useState(false)
  const n = tour.ordre.length
  const enJeu = tour.actifCache ? null : tour.ordre[tour.curseur]
  const moi = tour.ordre.findIndex((e) => e.mien)
  const aMoi = enJeu?.mien ?? false
  /* Combien de tours avant le sien. Un caché qui joue n'est pas dans
     l'ordre : le curseur montre déjà celui d'après, d'où le un de plus. */
  const dans = moi < 0 || aMoi ? null : ((moi - tour.curseur + n) % n) + (tour.actifCache ? 1 : 0)

  const cle = `${tour.round}-${tour.curseur}`
  useEffect(() => {
    if (aMoi) navigator.vibrate?.([120, 60, 120])
  }, [aMoi, cle])

  return (
    <div className={`m-tour${aMoi ? ' m-tour-moi' : ''}`}>
      <button className="m-tour-ligne" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert}>
        <span className="m-tour-round">Round {tour.round}</span>
        <span className="m-tour-qui">
          {aMoi
            ? 'C’est ton tour'
            : `Au tour de ${enJeu ? enJeu.nom : 'quelqu’un d’autre'}`}
        </span>
        {dans != null ? (
          <span className="m-tour-dans">{dans === 1 ? 'toi juste après' : `toi dans ${dans}`}</span>
        ) : null}
        <span className="m-tour-fleche" aria-hidden="true">
          {ouvert ? '▴' : '▾'}
        </span>
      </button>
      {ouvert ? (
        <ol className="m-tour-ordre">
          {tour.ordre.map((e, i) => (
            <li
              key={i}
              className={`${!tour.actifCache && i === tour.curseur ? 'actif' : ''}${
                e.fait ? ' fait' : ''
              }`}
            >
              <span className="m-tour-rond" style={teinte(e.color)}>
                {e.url ? <Visage url={API + e.url} cadre={e.cadre} /> : e.initials}
              </span>
              {e.nom}
              {e.mien ? <em> (toi)</em> : null}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  )
}

/* ---------------- la fiche ---------------- */

function Fiche({ etat, jeton }: { etat: Etat; jeton: string }): JSX.Element {
  const p = etat.perso
  const [refus, setRefus] = useState<string | null>(null)
  const distincte = useCouleurDistincte()
  /* Sa biographie, ouverte par-dessus la fiche ; le bouton retour la referme. */
  const [bio, setBio] = useState(false)
  useRetourFerme(bio, () => setBio(false))

  const changerCouleur = async (cle: string): Promise<void> => {
    setRefus(null)
    const r = await fetch(`${API}/api/couleur?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ couleur: cle })
    })
    if (!r.ok) setRefus((await r.json()).erreur)
  }

  if (!p) {
    return (
      <div className="m-vue">
        <p className="m-note">
          Aucun personnage ne t’est attribué. Le maître du jeu t’en donnera un depuis
          «&nbsp;Fiches&nbsp;».
        </p>
      </div>
    )
  }

  return (
    <div className="m-vue">
      <div className="m-identite" style={teinte(etat.joueur?.couleur ?? null)}>
        <span className="m-portrait">
          {p.portrait ? (
            <Visage url={API + p.portrait} cadre={p.cadre} />
          ) : (
            initiales(p.nom)
          )}
        </span>
        <span>
          <h2>{p.nom}</h2>
          <span className="m-occ">
            {[p.occupation, p.age ? `${p.age} ans` : null].filter(Boolean).join(', ') || '—'}
          </span>
        </span>
      </div>

      {/* Son histoire : un bouton sous son nom, la lecture par-dessus la fiche. */}
      {p.biographie?.trim() || p.lieuNaissance || p.ville ? (
        <button className="m-bio-bouton" onClick={() => setBio(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 4.5h9.5L19 9v10.5H5z" />
            <path d="M14.5 4.5V9H19M8 12.5h8M8 15.5h8M8 18.5h5" />
          </svg>
          Voir votre biographie
        </button>
      ) : null}
      {bio ? (
        <div className="m-bio-fond" onClick={() => setBio(false)}>
          <article className="m-bio" onClick={(e) => e.stopPropagation()} aria-label={`Biographie de ${p.nom}`}>
            <header className="m-bio-tete">
              <span>
                <span className="m-eyebrow">Biographie</span>
                <h2>{p.nom}</h2>
                {p.lieuNaissance || p.ville ? (
                  <span className="m-bio-origine">
                    {[p.lieuNaissance ? `Né·e à ${p.lieuNaissance}` : null, p.ville ? `vit à ${p.ville}` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                ) : null}
              </span>
              <button className="m-bio-fermer" onClick={() => setBio(false)} aria-label="Fermer">
                ✕
              </button>
            </header>
            <div className="m-bio-texte">
              {p.biographie?.trim() || <em>Le maître du jeu n’a pas encore écrit ton histoire.</em>}
            </div>
          </article>
        </div>
      ) : null}

      {p.jauges.length > 0 && (
        <div className="m-jauges">
          {p.jauges.map((g) => (
            <div className="m-jauge" key={g.key}>
              <span className="m-jn">{g.label}</span>
              <span className="m-jv">
                {g.value} / {g.max}
              </span>
              <span className="m-piste">
                <i
                  className={`g-${g.color}`}
                  style={{ width: `${g.max ? Math.round((g.value / g.max) * 100) : 0}%` }}
                />
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Ses bonus et malus d'abord : c'est ce qui change d'une scène à
          l'autre, et ce qu'il doit annoncer en lançant. */}
      {p.bonus && p.bonus.length > 0 ? (
        <section>
          <span className="m-eyebrow">Bonus et malus</span>
          <ul className="m-effets">
            {p.bonus.map((b, i) => (
              <li key={i} className={b.valeur > 0 ? 'plus' : 'moins'}>
                <b className="m-ef-val">{signe(b.valeur)}</b>
                <span className="m-ef-texte">
                  <span className="m-ef-raison">
                    {b.raison}
                    {b.source === 'objet' ? <i className="m-ef-objet">objet</i> : null}
                  </span>
                  <span className="m-ef-detail">
                    {b.cible} · {b.duree}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <span className="m-eyebrow">Caractéristiques</span>
        <div className="m-caracs">
          {p.caracs.map((c) => {
            /* Le modificateur, et ce que ses bonus et malus y ajoutent : la
               tuile dit ce qu'un jet sur cette carac ajoutera vraiment. */
            const plus = sommeBonus(c.bonus ?? [])
            return (
              <div className="m-cc" key={c.key} title={c.label}>
                <b>{c.valeur}</b>
                <em className={plus > 0 ? 'm-cc-plus' : plus < 0 ? 'm-cc-moins' : undefined}>
                  {signe(modDe(c) + plus)}
                </em>
                <span>{c.code ?? abrege(c.label)}</span>
              </div>
            )
          })}
        </div>
      </section>

      {p.bourse && p.bourse.length > 0 ? (
        <section>
          <span className="m-eyebrow">Ma bourse</span>
          <div className="m-comps">
            {p.bourse.map((m) => (
              <div className="m-cp m-sou" key={m.key}>
                <Piece teinte={m.teinte} url={m.image ? API + m.image : null} taille={22} />
                <span>{m.nom}</span>
                <span className="m-pts" />
                <b>{m.valeur.toLocaleString('fr-FR')}</b>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <span className="m-eyebrow">Ma couleur</span>
        <div className="m-teintes">
          {PION_COULEURS.map((c) => {
            const prise = etat.couleursPrises?.find((x) => x.cle === c.key)
            return (
              <button
                key={c.key}
                className={`m-tt${prise ? ' prise' : ''}`}
                style={{ ['--p' as string]: c.hex }}
                aria-pressed={etat.joueur?.couleur === c.key}
                aria-label={prise ? `${c.name}, prise par ${prise.par}` : c.name}
                title={prise ? `${c.name} — prise par ${prise.par}` : c.name}
                disabled={!!prise}
                onClick={() => void changerCouleur(c.key)}
              />
            )
          })}
        </div>
        {refus ? <ErreurCopiable message={refus} /> : null}
        <p className="m-note m-gauche">
          Celle de ton pion à l’écran et de ton nom dans le journal du maître du jeu.
        </p>
        <label className="m-case">
          <input
            type="checkbox"
            checked={distincte}
            onChange={(e) => reglerCouleurDistincte(e.target.checked)}
          />
          <span>
            Couleur distincte de l’application
            <small>Le téléphone garde son laiton ; seul ton pion prend ta couleur.</small>
          </span>
        </label>
      </section>
    </div>
  )
}

/* ---------------- ses dés ---------------- */

/**
 * Le décor de ses dés, dans une feuille ouverte par le pinceau de l'onglet
 * « Jet ». Les sept dés restent en vue pendant qu'il choisit dessous.
 */
function MesDes({ etat, jeton, onClose }: { etat: Etat; jeton: string; onClose: () => void }): JSX.Element {
  /* Son décor se montre dès le toucher, sans attendre l'aller-retour ; un refus le rend. */
  const [decor, setDecor] = useState(etat.joueur?.decorDe ?? null)
  const [refusDecor, setRefusDecor] = useState<string | null>(null)
  useEffect(() => setDecor(etat.joueur?.decorDe ?? null), [etat.joueur?.decorDe])
  const changerDecor = async (d: string | null): Promise<void> => {
    setRefusDecor(null)
    setDecor(d)
    try {
      const r = await fetch(`${API}/api/decor?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decor: d })
      })
      if (!r.ok) throw new Error((await r.json()).erreur)
    } catch (e) {
      setDecor(etat.joueur?.decorDe ?? null)
      setRefusDecor((e instanceof Error && !(e instanceof TypeError) && e.message) || 'Le maître du jeu ne répond pas.')
    }
  }

  return createPortal(
    <div className="m-bio-fond" onClick={onClose}>
      <article
        className="m-bio m-dd"
        style={teinte(etat.joueur?.couleur ?? null)}
        role="dialog"
        aria-modal="true"
        aria-labelledby="m-dd-titre"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="m-bio-tete">
          <span>
            <h2 id="m-dd-titre">Mes dés</h2>
            <span className="m-bio-origine">Leur couleur est celle de ton pion, à choisir sur ta fiche.</span>
          </span>
          <button className="m-bio-fermer" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </header>
        <div className="m-mes-des">
          {FACES_DES.map((f) => (
            <figure key={f}>
              <D20 faces={f} valeur={f} decor={decor} finesse="petite" vitrine />
              <figcaption>d{f}</figcaption>
            </figure>
          ))}
        </div>
        <div className="m-dd-choix">
          {refusDecor ? <ErreurCopiable message={refusDecor} /> : null}
          <ChoixDecor decor={decor} onChoisir={(d) => void changerDecor(d)} />
        </div>
      </article>
    </div>,
    document.body
  )
}

/* ---------------- ses compétences ---------------- */

function MesCompetences({ etat, jeton }: { etat: Etat; jeton: string }): JSX.Element {
  const p = etat.perso
  return (
    <div className="m-vue m-vue-cpt">
      <section>
        <span className="m-eyebrow">Compétences</span>
        {!p?.comps?.length ? (
          <p className="m-note m-gauche">Aucune compétence prise.</p>
        ) : (
          <Competences
            comps={p.comps}
            caracs={p.caracs}
            jeton={jeton}
            couleur={etat.joueur?.couleur ?? null}
            decor={etat.joueur?.decorDe}
            montree={etat.competenceMontree ?? null}
            spectateur={!!etat.spectateur}
          />
        )}
      </section>
    </div>
  )
}

/* ---------------- son sac, et ce qu'il porte ---------------- */

/**
 * Ce qu'il a sur lui, et où il le met.
 *
 * Sur un téléphone, pas de poupée : une liste suffit, et elle se lit d'un
 * pouce. Chaque affaire porte l'endroit du corps où elle est ; on le tapote,
 * on choisit ailleurs — ou « dans le sac », qui n'occupe rien.
 *
 * **Il ne range que ses affaires.** Le serveur le revérifie de son côté : un
 * téléphone ne déshabille pas le voisin, et ce n'est pas l'interface qui en
 * décide.
 */
function Sac({ etat, jeton }: { etat: Etat; jeton: string }): JSX.Element {
  const [ouvert, setOuvert] = useState<number | null>(null)
  useRetourFerme(ouvert !== null, () => setOuvert(null))
  const [erreur, setErreur] = useState<string | null>(null)
  const [cherche, setCherche] = useState('')
  const [envoi, setEnvoi] = useState<number | null>(null)
  const inventaires = etat.inventaires ?? []
  const connus = etat.connus ?? []

  /** Prendre dans un inventaire, ou y remettre. L'état revient par le flux. */
  const geste = async (
    route: 'prendre' | 'remettre',
    corps: { placementId: number; inventaireId?: number }
  ): Promise<void> => {
    setOuvert(null)
    setErreur(null)
    setEnvoi(corps.placementId)
    try {
      const r = await fetch(`${API}/api/${route}?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(corps)
      })
      if (!r.ok)
        setErreur(
          (await r.json().catch(() => ({}))).erreur ??
            (route === 'prendre' ? 'Impossible de le prendre.' : 'Impossible de le remettre.')
        )
    } catch {
      setErreur('Le maître du jeu ne répond pas.')
    } finally {
      setEnvoi(null)
    }
  }

  const objets = etat.objets
  const portes = objets.filter((o) => o.emplacement)
  const ailleurs = portes.filter((o) => rangPlace(o.emplacement) === 2)
  const sac = objets.filter((o) => !o.emplacement)
  const nomDe = (cle: string | null): string =>
    etat.emplacements.find((e) => e.cle === cle)?.nom ?? 'Dans mes poches'

  /*
   * Un sac à dos qui arrive dans le sac — pris dans un inventaire, tendu par
   * le MJ — ouvre aussitôt le choix : il ne sert à rien tant qu'on ne le porte
   * pas. Ceux qui y étaient déjà à l'ouverture de l'onglet ne s'imposent pas.
   */
  const dejaVus = useRef<Set<number> | null>(null)
  useEffect(() => {
    const ids = new Set(objets.map((o) => o.placementId))
    const avant = dejaVus.current
    dejaVus.current = ids
    if (!avant || ouvert !== null) return
    const nouveau = objets.find(
      (o) => !avant.has(o.placementId) && !o.emplacement && (o.bonusSac ?? 0) > 0
    )
    if (nouveau) setOuvert(nouveau.placementId)
  }, [objets, ouvert])

  /** Ranger : sur le corps, ou dans le sac. L'état revient par le flux. */
  const ranger = async (placementId: number, emplacement: string | null): Promise<void> => {
    setOuvert(null)
    setErreur(null)
    const r = await fetch(`${API}/api/equiper?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ placementId, emplacement })
    })
    if (!r.ok) setErreur((await r.json().catch(() => ({}))).erreur ?? 'Impossible de le ranger.')
  }

  /** Le poser par terre, sous son pion : il quitte ses affaires, chacun peut le ramasser. */
  const poser = async (placementId: number): Promise<void> => {
    setOuvert(null)
    setErreur(null)
    try {
      const r = await fetch(`${API}/api/poser?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ placementId })
      })
      if (!r.ok) {
        const erreur = (await r.json().catch(() => ({}))).erreur ?? 'Impossible de le poser.'
        setErreur(erreur === 'gele' ? 'L’écran est figé : rien ne part.' : erreur)
      }
    } catch {
      setErreur('Le maître du jeu ne répond pas.')
    }
  }

  /** Tendre un objet au joueur d'à côté, ou se raviser. L'objet reste ici jusqu'à son oui. */
  const tendre = async (route: 'donner' | 'donner/annuler', corps: object): Promise<void> => {
    setOuvert(null)
    setErreur(null)
    const e = await envoyerDon(jeton, route, corps)
    if (e) setErreur(e)
  }
  const voisins = etat.spectateur ? [] : (etat.voisins ?? [])
  const tendus = etat.donsFaits ?? []

  /** Allumer ou éteindre sa lampe, sans la ranger. L'état revient par le flux. */
  const allumer = async (placementId: number, allumee: boolean): Promise<void> => {
    setErreur(null)
    const r = await fetch(`${API}/api/allumer?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ placementId, allumee })
    })
    if (!r.ok) setErreur((await r.json().catch(() => ({}))).erreur ?? 'Impossible de l’allumer.')
  }

  if (!etat.perso) {
    return (
      <div className="m-vue">
        <p className="m-note">Aucun personnage ne t’est attribué : rien à porter pour l’instant.</p>
      </div>
    )
  }

  /**
   * Une affaire en vignette : son image, son nom, et le geste qu'elle propose.
   * Sans image, ses initiales sur la teinte de sa famille — on la reconnaît
   * encore d'un coup d'œil.
   */
  const carte = (
    genre: 'porte' | 'sac' | 'inv' | 'connu',
    o: { placementId: number; nom: string; qte: number; teinte: string | null; image?: string | null; cadre?: CadreCarre | null; outil?: OutilObjet | null },
    place: PlacePortee | null,
    action: JSX.Element | null,
    ouvrir?: () => void
  ): JSX.Element => (
    <div key={o.placementId} className={`m-carte m-c-${genre}`} style={teinte(o.teinte)}>
      {/* Où il est porté, en tête : on lit la main avant l'objet. */}
      {place ? <EtiquettePlace place={place} /> : null}
      <button className="m-carte-img" onClick={ouvrir} disabled={!ouvrir} tabIndex={ouvrir ? 0 : -1}>
        {o.outil ? (
          /* La photo d'un appareil est en hauteur : on la montre entière, pas recadrée en carré. */
          <img className="m-carte-outil" src={imageOutil(o.outil)} alt={o.nom} draggable={false} />
        ) : o.image ? (
          <Visage url={API + o.image} cadre={o.cadre} alt={o.nom} />
        ) : (
          <span className="m-carte-init">{initiales(o.nom)}</span>
        )}
        {o.qte > 1 ? <b className="m-carte-qte">×{o.qte}</b> : null}
      </button>
      <span className="m-carte-nom">{o.nom}</span>
      {action}
    </div>
  )

  /* Une lampe en main : le bouton l'allume ou l'éteint, l'image ouvre la
     feuille pour la ranger. Dans le sac, elle n'éclaire pas : pas
     d'interrupteur, on la range comme le reste. */
  const ligne = (o: ObjetTel): JSX.Element =>
    carte(
      o.emplacement ? 'porte' : 'sac',
      o,
      o.emplacement ? { cle: o.emplacement, nom: nomDe(o.emplacement) } : null,
      o.lampe && o.emplacement ? (
        <button
          className={`m-carte-action m-lampe-bouton${o.allumee ? ' on' : ''}`}
          aria-pressed={!!o.allumee}
          onClick={() => void allumer(o.placementId, !o.allumee)}
        >
          {o.allumee ? 'Allumée' : 'Éteinte'}
        </button>
      ) : (
        <button className="m-carte-action" onClick={() => setOuvert(o.placementId)}>
          {o.emplacement ? 'Ranger' : 'Équiper'}
        </button>
      ),
      () => setOuvert(o.placementId)
    )

  const enChoix = objets.find((o) => o.placementId === ouvert) ?? null
  /* On ne lui propose que les endroits où cette chose-là peut aller — une épée
     dans l'une ou l'autre main, pas sur la tête. Un objet dont le MJ n'a rien
     dit peut se mettre n'importe où : mieux vaut le laisser faire que de lui
     présenter une liste vide. */
  const possibles =
    enChoix && (enChoix.emplacements ?? []).length
      ? etat.emplacements.filter((e) => (enChoix.emplacements ?? []).includes(e.cle))
      : etat.emplacements
  /* Ce qu'un autre objet occupe déjà : on le dit plutôt que de le cacher —
     choisir cette place-là déplacera l'autre, autant le savoir avant. */
  const occupant = (cle: string): ObjetTel | undefined =>
    objets.find((o) => o.emplacement === cle && o.placementId !== enChoix?.placementId)
  /* Un sac à dos dans le sac : on propose de le porter d'un geste, à la
     première place libre qui lui convient — à défaut, la première tout court. */
  const bonusEnChoix = enChoix && !enChoix.emplacement ? enChoix.bonusSac ?? 0 : 0
  const ouPorter = bonusEnChoix > 0 ? possibles.find((e) => !occupant(e.cle)) ?? possibles[0] ?? null : null

  return (
    <div className="m-vue m-vue-sac">
      {erreur ? <ErreurCopiable message={erreur} /> : null}

      {voisins.length ? (
        <p className="m-voisins">
          Tu es à proximité de{' '}
          {voisins.map((v, i) => (
            <span key={v.id}>
              {i === 0 ? '' : i === voisins.length - 1 ? ' et ' : ', '}
              <b style={teinte(v.couleur)}>{v.nom}</b>
            </span>
          ))}
          .
        </p>
      ) : null}
      {tendus.map((d) => (
        <div key={d.id} className="m-don-attente" role="status">
          <span>
            Tu tends <b>{d.nom}</b> à <b>{d.a}</b>… À {d.a} d’accepter.
          </span>
          <button onClick={() => void tendre('donner/annuler', { id: d.id })}>Annuler</button>
        </div>
      ))}

      <h2 className="m-titre m-t-porte">Ce que je porte</h2>
      {/* La main gauche, la main droite, puis le reste : toujours à la même
          place, tenue ou libre. On voit d'un coup d'œil ce qu'on a dans
          laquelle — ce qui compte quand il faut ouvrir une porte, tenir une
          lampe ou se défendre. */}
      <div className="m-grille">
        {(['main-g', 'main-d'] as const).map((cle) => {
          const tenus = portes.filter((o) => o.emplacement === cle)
          return tenus.length ? (
            tenus.map(ligne)
          ) : (
            <div
              key={cle}
              className={`m-carte m-c-porte m-carte-vide m-main-libre ${cle}`}
              role="note"
              aria-label={`${nomDe(cle)} : rien`}
            >
              <EtiquettePlace place={{ cle, nom: nomDe(cle) }} />
              <span className="m-carte-img">
                {/* Le dos de la main (🤚), pas la paume. */}
                <span className="m-main-ic" aria-hidden="true">
                  🤚
                </span>
              </span>
              <span className="m-carte-nom">Rien en main</span>
            </div>
          )
        })}
        {ailleurs.map(ligne)}
      </div>

      <h2 className="m-titre m-t-sac">
        Dans mes poches
        {etat.sac && etat.sac.capacite !== null ? (
          <span className={`m-sac-compte${sacPlein(etat.sac) ? ' plein' : ''}`}>{ditSac(etat.sac)}</span>
        ) : null}
      </h2>
      {sac.length === 0 ? (
        <div className="m-grille">
          <div className="m-carte m-c-sac m-carte-vide" role="note" aria-label="Poches vides">
            <span className="m-carte-img" />
          </div>
        </div>
      ) : (
        <div className="m-grille">{sac.map(ligne)}</div>
      )}

      {objets.length === 0 && inventaires.length === 0 ? (
        <p className="m-note">
          Le maître du jeu ne t’a rien donné. Ce qu’il te tendra apparaîtra ici tout seul.
        </p>
      ) : null}

      {/* Les inventaires que le MJ a ouverts : on y pioche, l'objet tombe dans
          le sac. Fermés, ils disparaissent d'ici. Eux seuls défilent : ce
          qu'on porte et le sac restent sous les yeux. */}
      {inventaires.length || connus.length ? (
      <div className="m-sac-invs">
      {inventaires.map((inv) => {
        const mot = cherche.trim().toLowerCase()
        const liste = inv.contenu.filter((c) => !mot || c.nom.toLowerCase().includes(mot))
        return (
          <section key={inv.id} className="m-inv">
            <h2 className="m-inv-titre">{inv.nom}</h2>
            {inv.contenu.length > 6 ? (
              <input
                className="m-inv-cherche"
                type="search"
                value={cherche}
                onChange={(e) => setCherche(e.target.value)}
                placeholder={`Chercher dans ${inv.nom}…`}
                aria-label={`Chercher dans ${inv.nom}`}
              />
            ) : null}
            {liste.length === 0 ? (
              <p className="m-note">{inv.contenu.length ? 'Rien ne correspond.' : 'Plus rien dedans.'}</p>
            ) : (
              <div className="m-grille">
                {liste.map((c) =>
                  carte(
                    'inv',
                    c,
                    null,
                    <button
                      className="m-carte-action"
                      disabled={envoi === c.placementId}
                      onClick={() => void geste('prendre', { placementId: c.placementId })}
                    >
                      Prendre
                    </button>
                  )
                )}
              </div>
            )}
          </section>
        )
      })}
      {/* Ce qu'on a découvert et laissé ailleurs : rien à y prendre d'ici, mais
          on ne l'oublie pas. */}
      {connus.length ? (
        <section className="m-inv m-connus">
          <h2 className="m-inv-titre">À ne pas oublier</h2>
          {connus.map((g) => (
            <div key={g.ou} className="m-connus-ou">
              <h3>{g.ou}</h3>
              <div className="m-grille">{g.objets.map((o) => carte('connu', o, null, null))}</div>
            </div>
          ))}
        </section>
      ) : null}
      </div>
      ) : null}

      {/* La fenêtre du choix, au milieu de l'écran. Rendue dans le corps du
          document, hors de la page qui défile : rien autour ne la rogne. */}
      {enChoix ? createPortal(
        <div className="m-feuille-fond" onClick={() => setOuvert(null)}>
          <div className="m-feuille" onClick={(e) => e.stopPropagation()}>
            <div className="m-f-tete">
              <b>{enChoix.nom}</b>
              <span>où le porter ?</span>
            </div>
            {ouPorter ? (
              <button
                className="m-f-porter"
                onClick={() => void ranger(enChoix.placementId, ouPorter.cle)}
              >
                Le porter — {ouPorter.nom.toLowerCase()}
                <i>
                  +{ditPlaces(bonusEnChoix)} place{bonusEnChoix > 1 ? 's' : ''} dans mes poches
                  {occupant(ouPorter.cle) ? ` · remplace ${occupant(ouPorter.cle)!.nom}` : ''}
                </i>
              </button>
            ) : null}
            {/* L'en-tête reste, la liste défile sous le doigt. */}
            <div className="m-f-defile">
              <div className="m-f-choix">
                {possibles.map((e) => {
                  const pris = occupant(e.cle)
                  return (
                    <button
                      key={e.cle}
                      className={enChoix.emplacement === e.cle ? 'on' : ''}
                      onClick={() => void ranger(enChoix.placementId, e.cle)}
                    >
                      {e.nom}
                      {enChoix.emplacement === e.cle ? <i>il est ici</i> : pris ? <i>{pris.nom}</i> : null}
                    </button>
                  )
                })}
                {/* Le poser par terre, sous son pion : un autre pourra le ramasser. */}
                <button className="m-f-poser" onClick={() => void poser(enChoix.placementId)}>
                  Poser par terre
                  <i>sous ton pion</i>
                </button>
              </div>
              <button
                className={`m-f-remettre m-f-sac m-c-sac${enChoix.emplacement === null ? ' on' : ''}`}
                onClick={() => void ranger(enChoix.placementId, null)}
              >
                Dans mes poches
                <i>{enChoix.emplacement === null ? 'il est ici' : 'ne rien occuper'}</i>
              </button>
              {/* Le tendre à un joueur d'à côté : il devra dire oui. */}
              {voisins.map((v) => {
                const place =
                  v.libre === null || (enChoix.bonusSac ?? 0) > 0 || (enChoix.places ?? 0) <= v.libre + EPSILON_SAC
                const deja = tendus.some((d) => d.placementId === enChoix.placementId && d.a === v.nom)
                return (
                  <button
                    key={v.id}
                    className="m-f-remettre m-f-donner"
                    style={teinte(v.couleur)}
                    disabled={!place || !v.joignable || deja}
                    onClick={() => void tendre('donner', { placementId: enChoix.placementId, a: v.id })}
                  >
                    Donner à {v.nom}
                    {deja ? (
                      <i>en attente</i>
                    ) : !place ? (
                      <i>poches pleines</i>
                    ) : !v.joignable ? (
                      <i>non connecté</i>
                    ) : enChoix.qte > 1 ? (
                      <i>un seul</i>
                    ) : null}
                  </button>
                )
              })}
              {/* Le rendre : il quitte le sac et retourne dans l'inventaire. */}
              {inventaires.map((inv) => (
                <button
                  key={inv.id}
                  className="m-f-remettre m-f-inv m-c-inv"
                  onClick={() => void geste('remettre', { placementId: enChoix.placementId, inventaireId: inv.id })}
                >
                  Remettre dans {inv.nom}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      ) : null}
    </div>
  )
}

/* ---------------- donner à un autre joueur ---------------- */

/** Envoie un geste de don ; rend le refus à montrer, ou `null`. */
async function envoyerDon(jeton: string, route: string, corps: object): Promise<string | null> {
  try {
    const r = await fetch(`${API}/api/${route}?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corps)
    })
    if (r.ok) return null
    return ((await r.json().catch(() => ({}))) as { erreur?: string }).erreur ?? 'Ça n’est pas passé.'
  } catch {
    return 'Le maître du jeu ne répond pas.'
  }
}

/**
 * Un joueur d'à côté lui tend un objet : par-dessus toutes les pages, jusqu'à
 * sa réponse. Toucher à côté ne répond pas — un oui ou un non, rien d'autre.
 */
function DonRecu({ don, jeton }: { don: DonRecuTel; jeton: string }): JSX.Element {
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  useEffect(() => {
    navigator.vibrate?.([120, 60, 120])
  }, [])
  const repondre = async (oui: boolean): Promise<void> => {
    if (envoi) return
    setEnvoi(true)
    setErreur(await envoyerDon(jeton, 'donner/repondre', { id: don.id, oui }))
    setEnvoi(false)
  }
  const o = don.objet
  return createPortal(
    <div className="m-feuille-fond m-don-fond">
      <div className="m-feuille m-don" role="alertdialog" aria-labelledby="m-don-titre">
        <p id="m-don-titre">
          <b style={teinte(don.couleur)}>{don.de}</b> te tend un objet
        </p>
        <span className="m-don-img" style={teinte(o.teinte)}>
          {o.outil ? (
            <img className="m-carte-outil" src={imageOutil(o.outil)} alt="" draggable={false} />
          ) : o.image ? (
            <Visage url={API + o.image} cadre={o.cadre} alt="" />
          ) : (
            <span className="m-carte-init">{initiales(o.nom)}</span>
          )}
        </span>
        <b className="m-don-nom">{o.nom}</b>
        {erreur ? <p className="m-don-erreur" role="alert">{erreur}</p> : null}
        <div className="m-don-choix">
          <button disabled={envoi} onClick={() => void repondre(false)}>
            Non merci
          </button>
          <button className="oui" disabled={envoi} onClick={() => void repondre(true)}>
            Prendre
            <i>dans mes poches</i>
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

/**
 * Le meuble qu'on vient de fouiller : ce qu'il contient, ou rien. Le MJ a dit
 * oui, la fenêtre s'ouvre toute seule ; on prend un objet après l'autre. Elle se
 * referme si le pion s'éloigne.
 */
function MeubleFouille({
  inv,
  jeton,
  onClose
}: {
  inv: InventaireTel | null
  jeton: string
  onClose: () => void
}): JSX.Element | null {
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState<number | null>(null)
  useRetourFerme(true, onClose)
  const parti = !inv
  useEffect(() => {
    if (parti) onClose()
  }, [parti])
  if (!inv) return null
  const prendre = async (placementId: number): Promise<void> => {
    setEnvoi(placementId)
    setErreur(await envoyerDon(jeton, 'prendre', { placementId }))
    setEnvoi(null)
  }
  return createPortal(
    <div className="m-feuille-fond" onClick={onClose}>
      <div
        className="m-feuille m-fouille"
        role="dialog"
        aria-modal="true"
        aria-labelledby="m-fouille-titre"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="m-f-tete">
          <b id="m-fouille-titre">{inv.nom}</b>
          <span>{inv.contenu.length ? 'Voici ce que tu trouves' : 'Tu fouilles…'}</span>
        </div>
        {inv.contenu.length ? (
          <div className="m-f-defile m-grille">
            {inv.contenu.map((o) => (
              <div key={o.placementId} className="m-carte m-c-inv" style={teinte(o.teinte)}>
                <span className="m-carte-img">
                  {o.outil ? (
                    <img className="m-carte-outil" src={imageOutil(o.outil)} alt="" draggable={false} />
                  ) : o.image ? (
                    <Visage url={API + o.image} cadre={o.cadre} alt="" />
                  ) : (
                    <span className="m-carte-init">{initiales(o.nom)}</span>
                  )}
                  {o.qte > 1 ? <b className="m-carte-qte">×{o.qte}</b> : null}
                </span>
                <span className="m-carte-nom">{o.nom}</span>
                <button
                  className="m-carte-action"
                  disabled={envoi !== null}
                  onClick={() => void prendre(o.placementId)}
                >
                  Prendre
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="m-fouille-vide">Il n’y a rien.</p>
        )}
        {erreur ? <p className="m-don-erreur" role="alert">{erreur}</p> : null}
        <button className="m-btn" onClick={onClose}>
          Fermer
        </button>
      </div>
    </div>,
    document.body
  )
}

/** La réponse de l'autre, dite quelques secondes à celui qui tendait l'objet. */
function IssueDuDon({
  issue
}: {
  issue: { id: number; oui: boolean; nom: string; a: string } | null
}): JSX.Element | null {
  const [dite, setDite] = useState<typeof issue>(null)
  /* Celle qui était déjà là à l'ouverture de la page a été dite. */
  const vue = useRef(issue?.id ?? 0)
  useEffect(() => {
    if (!issue || issue.id === vue.current) return
    vue.current = issue.id
    setDite(issue)
  }, [issue?.id])
  useEffect(() => {
    if (!dite) return
    const t = setTimeout(() => setDite(null), 5000)
    return () => clearTimeout(t)
  }, [dite])
  if (!dite) return null
  return (
    <div className={`m-don-issue${dite.oui ? ' oui' : ''}`} role="status">
      {dite.oui ? `${dite.a} a pris ${dite.nom}.` : `${dite.a} n’a pas voulu de ${dite.nom}. Tu le gardes.`}
    </div>
  )
}

/* ---------------- la pochette ---------------- */

/**
 * Ce que le maître du jeu lui a mis en main.
 *
 * Les onglets ne s'affichent que si **ce joueur-là** a de quoi en remplir plus
 * d'un : un rangement vide pour lui ne serait qu'un bouton qui ne mène nulle
 * part. Un document tapoté s'ouvre par-dessus tout le reste — une lettre se
 * lit, elle ne se consulte pas du coin de l'œil.
 */
function Poche({
  etat,
  jeton,
  onMot
}: {
  etat: Etat
  jeton: string
  onMot: (m: MotTel) => void
}): JSX.Element {
  const { onglets } = etat.pochette
  /* L'étoile répond sous le doigt : on montre ce qu'il a voulu tant que le
     poste ne l'a pas confirmé. */
  const [voulus, setVoulus] = useState<Record<number, boolean>>({})
  const [erreurFavori, setErreurFavori] = useState<string | null>(null)
  const docs = etat.pochette.docs.map((d) => (d.id in voulus ? { ...d, favori: voulus[d.id] } : d))
  const mots = etat.mots ?? []
  const [rang, setRang] = useState<number | 'tout' | 'favoris'>('tout')
  const [ouvert, setOuvert] = useState<number | null>(null)

  /* Les onglets où il a quelque chose, dans l'ordre du MJ. */
  const siens = onglets.filter((o) => docs.some((d) => d.ongletId === o.id))
  const range = siens.length > 1
  const aFavoris = docs.some((d) => d.favori)
  const bande = range || aFavoris

  /* Le rangement ouvert peut se vider sous ses yeux — le MJ reprend le dernier
     document qu'il contenait. On retombe alors sur la pile entière. */
  useEffect(() => {
    if (rang === 'tout') return
    if (rang === 'favoris' ? !aFavoris : !siens.some((o) => o.id === rang)) setRang('tout')
  }, [siens, rang, aFavoris])

  const dans = (d: DocPoche, r: number | 'tout' | 'favoris'): boolean =>
    r === 'tout' || (r === 'favoris' ? d.favori : d.ongletId === r)
  const vus = docs.filter((d) => dans(d, rang))
  const doc = docs.find((d) => d.id === ouvert) ?? null
  useRetourFerme(!!doc, () => setOuvert(null))
  /* Ce qu'on feuillette d'un glissement, dans l'ordre de la liste : les images
     et les vidéos du rangement ouvert. Un PDF s'ouvre ailleurs, il n'en est pas. */
  const feuilletables = vus.filter((d) => d.genre !== 'pdf')

  /**
   * « Je l'ai ouvert. »
   *
   * On le dit une fois, à l'ouverture, et sans attendre la réponse : le MJ
   * verra sa pastille se remplir, et si le message se perd le joueur n'en
   * saura rien — ce n'est pas lui que cela regarde.
   */
  const marquerLu = (d: DocPoche): void => {
    if (d.lu) return
    void fetch(`${API}/api/pochette/lu?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: d.id })
    }).catch(() => undefined)
  }

  /** Mettre ou retirer son étoile. Un refus la remet comme elle était, et le dit. */
  const basculerFavori = async (d: DocPoche): Promise<void> => {
    if (d.id in voulus) return
    const favori = !d.favori
    setVoulus((v) => ({ ...v, [d.id]: favori }))
    setErreurFavori(null)
    try {
      const r = await fetch(`${API}/api/pochette/favori?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: d.id, favori })
      })
      if (!r.ok) {
        setErreurFavori(((await r.json().catch(() => ({}))) as { erreur?: string }).erreur ?? 'Refusé.')
        oublierVoulu(d.id)
      }
    } catch {
      setErreurFavori('Le maître du jeu ne répond pas.')
      oublierVoulu(d.id)
    }
  }
  const oublierVoulu = (id: number): void => setVoulus(({ [id]: _, ...reste }) => reste)
  /* Le poste a confirmé, ou le document est parti : son état à lui suffit. */
  useEffect(() => {
    const reste = Object.entries(voulus).filter(([id, f]) =>
      etat.pochette.docs.some((d) => d.id === Number(id) && d.favori !== f)
    )
    if (reste.length !== Object.keys(voulus).length) setVoulus(Object.fromEntries(reste))
  }, [etat.pochette.docs, voulus])

  const ouvre = (d: DocPoche): void => {
    setOuvert(d.id)
    marquerLu(d)
  }

  return (
    <div className="m-vue">
      {/* Les mots du MJ d'abord : ils sont à lui seul, et on les relit. */}
      {mots.length ? (
        <>
          <span className="m-eyebrow">Les mots du MJ</span>
          <div className="m-mots">
            {mots.map((m) => (
              <button key={m.id} className={`m-mot${m.lu ? '' : ' neuf'}`} onClick={() => onMot(m)}>
                <span className="ic" aria-hidden="true">✉</span>
                {/* Lu, il montre son début ; pas lu, rien : on ne le lit pas par-dessus l'épaule. */}
                <span className="t">{m.lu ? m.texte : 'Un mot à ouvrir'}</span>
                {!m.lu ? <span className="point" /> : null}
                <span className="h">{heureLocale(m.envoyeA)}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      <span className="m-eyebrow">
        La pochette — {docs.length} document{docs.length > 1 ? 's' : ''}
      </span>

      {bande ? (
        <div className="m-rangs" role="tablist" aria-label="Rangements">
          {(
            [
              { id: 'tout', nom: 'Tout' },
              ...(aFavoris ? [{ id: 'favoris', nom: '★ Favoris' }] : [])
            ] as {
              id: number | 'tout' | 'favoris'
              nom: string
              couleur?: string | null
            }[]
          )
            .concat(
              (range ? siens : []).map((o) => ({ id: o.id, nom: o.nom, couleur: o.couleur }))
            )
            .map((o) => (
              <button
                key={String(o.id)}
                className={o.couleur ? 'm-rang colorie' : 'm-rang'}
                /* La couleur que le MJ a donnée à l'onglet teint l'onglet entier. */
                style={o.couleur ? { ['--onglet' as string]: o.couleur } : undefined}
                role="tab"
                aria-selected={rang === o.id}
                onClick={() => setRang(o.id)}
              >
                {o.nom}
                {docs.some((d) => dans(d, o.id) && !d.lu) ? (
                  <span className="pt" />
                ) : null}
              </button>
            ))}
        </div>
      ) : null}

      {erreurFavori ? (
        <p className="m-note" role="alert">
          {erreurFavori}
        </p>
      ) : null}

      <div className="m-poche">
        {vus.length === 0 ? (
          <p className="m-note">
            Le maître du jeu n’a encore rien mis dans la pochette. Ce qu’il y déposera s’affichera
            ici.
          </p>
        ) : null}
        {vus.map((d) => {
          /*
           * Un PDF s'ouvre dans le lecteur du navigateur, et non dans une
           * fenêtre de l'application : il y gagne le plein écran, le zoom, la
           * recherche dans le texte, et sur un iPhone il s'affiche enfin —
           * Safari ne rend pas un PDF dans un cadre, mais très bien dans un
           * onglet à lui.
           *
           * C'est un vrai lien, pas un bouton qui appellerait `window.open` :
           * un lien n'est jamais pris pour une fenêtre intruse et bloqué.
           */
          const Cadre = d.genre === 'pdf' ? 'a' : 'button'
          const propres =
            d.genre === 'pdf'
              ? {
                  href: `${API}${d.url ?? ''}#navpanes=0`,
                  target: '_blank',
                  rel: 'noreferrer',
                  onClick: () => marquerLu(d)
                }
              : { onClick: () => ouvre(d) }
          return (
          <div key={d.id} className="m-doc-case">
          <Cadre className="m-doc" {...propres}>
            <span className="vig">
              {d.vignette ? (
                <img src={API + d.vignette} alt="" draggable={false} />
              ) : (
                <span className="sans" aria-hidden="true">
                  {d.genre === 'pdf' ? '▤' : '◻'}
                </span>
              )}
              {d.genre === 'video' ? <span className="lire-film">▶</span> : null}
              {d.genre !== 'image' ? (
                <span className="nature">
                  {natureDite(d.genre)}
                  {/* Il quitte l'application : autant le dire d'un signe. */}
                  {d.genre === 'pdf' ? <i aria-hidden="true">↗</i> : null}
                </span>
              ) : null}
            </span>
            <span className="dit">
              <span className="t">{d.titre}</span>
              <span className="sous">
                {d.sien ? (
                  <span className="sien">pour toi seul</span>
                ) : (
                  <span>toute la table</span>
                )}
                {range && (rang === 'tout' || rang === 'favoris') ? (
                  <span className="rang-dit">
                    {onglets.find((o) => o.id === d.ongletId)?.nom ?? ''}
                  </span>
                ) : null}
                {!d.lu ? <span className="point" /> : null}
              </span>
            </span>
          </Cadre>
          {/* À côté de la carte, pas dedans : un bouton ne se met pas dans un lien. */}
          <Etoile doc={d} lectureSeule={!!etat.spectateur} onBasculer={basculerFavori} />
          </div>
          )
        })}
      </div>

      {doc ? (
        <Lire
          jeton={jeton}
          lectureSeule={!!etat.spectateur}
          doc={doc}
          suite={feuilletables}
          onAller={ouvre}
          onFavori={basculerFavori}
          onClose={() => setOuvert(null)}
        />
      ) : null}
    </div>
  )
}

/** L'étoile d'un document. Un spectateur la voit, sans pouvoir y toucher. */
function Etoile({
  doc,
  lectureSeule,
  onBasculer
}: {
  doc: DocPoche
  lectureSeule: boolean
  onBasculer: (d: DocPoche) => Promise<void>
}): JSX.Element | null {
  if (lectureSeule)
    return doc.favori ? (
      <span className="m-etoile on" role="img" aria-label="Favori">
        ★
      </span>
    ) : null
  return (
    <button
      className={doc.favori ? 'm-etoile on' : 'm-etoile'}
      aria-pressed={doc.favori}
      aria-label={`Favori : ${doc.titre}`}
      onClick={() => void onBasculer(doc)}
    >
      <span aria-hidden="true">{doc.favori ? '★' : '☆'}</span>
    </button>
  )
}

/**
 * Les statistiques de la séance, que le MJ a laissées emporter : une image du
 * groupe, et une de soi. L'image se fait sur le téléphone, puis se partage
 * (feuille de partage du téléphone, quand le navigateur l'offre) ou
 * s'enregistre — un appui long sur l'aperçu marche partout.
 */
function StatsAEmporter({
  stats,
  persoId,
  campagne
}: {
  stats: StatsEcran
  persoId: number | null
  campagne: string | null
}): JSX.Element {
  const [enCours, setEnCours] = useState<'groupe' | 'moi' | null>(null)
  const [apercu, setApercu] = useState<{ url: string; fichier: File } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const fermer = useCallback(() => {
    setApercu((a) => {
      if (a) URL.revokeObjectURL(a.url)
      return null
    })
  }, [])
  useRetourFerme(!!apercu, fermer)
  const moi = persoId != null && stats.joueurs.some((j) => j.id === persoId)

  const faire = async (quoi: 'groupe' | 'moi'): Promise<void> => {
    if (enCours) return
    setEnCours(quoi)
    setErreur(null)
    try {
      const blob =
        quoi === 'groupe'
          ? await imageDuGroupe(stats, campagne)
          : persoId != null
            ? await imageDuJoueur(stats, persoId, campagne)
            : null
      if (!blob) return
      const base = (quoi === 'groupe' ? 'statistiques-groupe' : 'mes-statistiques') +
        (stats.seance ? '-' + stats.seance.toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') : '')
      const fichier = new File([blob], `${base}.png`, { type: 'image/png' })
      setApercu({ url: URL.createObjectURL(blob), fichier })
    } catch (e) {
      console.error('[statistiques] image', e)
      setErreur('L’image n’a pas pu être faite.')
    } finally {
      setEnCours(null)
    }
  }

  /* La feuille de partage du téléphone, quand le navigateur la prête : elle
     enregistre dans les photos ou envoie dans une discussion d'un geste. */
  const peutPartager =
    !!apercu && typeof navigator.canShare === 'function' && navigator.canShare({ files: [apercu.fichier] })
  const partager = async (): Promise<void> => {
    if (!apercu) return
    try {
      await navigator.share({ files: [apercu.fichier] })
    } catch {
      /* Annulé : rien à dire. */
    }
  }

  return (
    <section className="m-stats">
      <span className="m-eyebrow">Statistiques de la séance</span>
      <p className="m-note">Le maître du jeu te laisse les garder en image.</p>
      <div className="m-stats-boutons">
        <button className="m-stats-btn" disabled={!!enCours} onClick={() => void faire('groupe')}>
          {enCours === 'groupe' ? 'Image en cours…' : 'Image du groupe'}
        </button>
        {moi ? (
          <button className="m-stats-btn" disabled={!!enCours} onClick={() => void faire('moi')}>
            {enCours === 'moi' ? 'Image en cours…' : 'Mes statistiques'}
          </button>
        ) : null}
      </div>
      {erreur ? <ErreurCopiable message={erreur} /> : null}

      {apercu
        ? createPortal(
            <div className="m-lire">
              <div className="m-lire-tete">
                <span className="t">{apercu.fichier.name}</span>
                <button className="m-lire-fermer" onClick={fermer} aria-label="Fermer">
                  <span aria-hidden="true">✕</span> Fermer
                </button>
              </div>
              <div className="m-lire-corps m-stats-apercu">
                <img src={apercu.url} alt="Statistiques de la séance" />
              </div>
              <div className="m-lire-pied m-stats-pied">
                {peutPartager ? (
                  <button className="m-stats-btn plein" onClick={() => void partager()}>
                    Partager ou enregistrer
                  </button>
                ) : null}
                <a className="m-stats-btn" href={apercu.url} download={apercu.fichier.name}>
                  Télécharger
                </a>
                <span className="dit">Ou appuie longuement sur l’image pour l’enregistrer.</span>
              </div>
            </div>,
            document.body
          )
        : null}
    </section>
  )
}

/**
 * Un mot du MJ, déplié par-dessus tout le reste — le même cadre qu'un
 * document, du texte au lieu d'une image.
 */
function LireMot({ mot, onClose }: { mot: MotTel; onClose: () => void }): JSX.Element {
  return createPortal(
    <div className="m-lire">
      <div className="m-lire-tete">
        <span className="t">Un mot du MJ</span>
        {/* Un vrai bouton, rouge, avec sa croix : le petit mot gris d'avant ne
            se voyait pas, et on restait coincé dans l'aperçu. */}
        <button className="m-lire-fermer" onClick={onClose} aria-label="Fermer">
          <span aria-hidden="true">✕</span> Fermer
        </button>
      </div>
      <div className="m-lire-corps m-mot-corps">
        <p>{mot.texte}</p>
      </div>
      <div className="m-lire-pied">
        <span className="dit">Envoyé à {heureLocale(mot.envoyeA)} — garde-le pour toi.</span>
      </div>
    </div>,
    document.body
  )
}

/**
 * Un document déplié, par-dessus tout le reste.
 *
 * Une image se déroule sur toute la largeur et se pince pour agrandir — le
 * geste attendu sur une feuille tenue en main. Une vidéo apporte le lecteur du
 * téléphone, avec ses propres gestes : on ne lui superpose rien.
 *
 * Un PDF ne passe plus par ici : sa carte est un lien, et il s'ouvre dans le
 * lecteur du navigateur.
 */
function Lire({
  jeton,
  lectureSeule,
  doc,
  suite,
  onAller,
  onFavori,
  onClose
}: {
  jeton: string
  /** Un spectateur regarde ; il ne montre rien à la table. */
  lectureSeule: boolean
  doc: DocPoche
  /** Les documents qu'on feuillette d'ici, dans l'ordre de la liste. */
  suite: DocPoche[]
  onAller: (d: DocPoche) => void
  onFavori: (d: DocPoche) => Promise<void>
  onClose: () => void
}): JSX.Element {
  const i = suite.findIndex((d) => d.id === doc.id)
  const avant = i > 0 ? suite[i - 1] : null
  const apres = i >= 0 && i < suite.length - 1 ? suite[i + 1] : null
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  useEffect(() => setErreur(null), [doc.id])
  const montree = doc.aLEcran === 'moi'
  /* Tendre l'image à toute la table, ou la reprendre. */
  const montrer = async (): Promise<void> => {
    if (envoi) return
    setEnvoi(true)
    setErreur(null)
    try {
      const r = await fetch(
        `${API}/api/pochette/${montree ? 'retirer' : 'montrer'}?t=${encodeURIComponent(jeton)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: doc.id })
        }
      )
      if (!r.ok) setErreur(((await r.json().catch(() => ({}))) as { erreur?: string }).erreur ?? 'Refusé.')
    } catch {
      setErreur('Le maître du jeu ne répond pas.')
    } finally {
      setEnvoi(false)
    }
  }
  /* Glisser vers la gauche montre la suivante, comme on tourne une page. */
  const glisse = (sens: -1 | 1): void => {
    const d = sens > 0 ? apres : avant
    if (d) onAller(d)
  }
  /* Posé sur `body`, hors de la zone qui défile : sur iPad, Safari enfermait
     l'aperçu dans le cadre défilant de la page (son propre plan, sous la
     barre du haut), et l'en-tête avec son bouton « Fermer » n'apparaissait
     pas — on restait coincé sur l'image. */
  return createPortal(
    <div className="m-lire">
      <div className="m-lire-tete">
        <span className="t">{doc.titre}</span>
        {suite.length > 1 && i >= 0 ? (
          <span className="m-lire-rang">
            {i + 1} / {suite.length}
          </span>
        ) : null}
        <Etoile doc={doc} lectureSeule={lectureSeule} onBasculer={onFavori} />
        {/* Un vrai bouton, rouge, avec sa croix : le petit mot gris d'avant ne
            se voyait pas, et on restait coincé dans l'aperçu. */}
        <button className="m-lire-fermer" onClick={onClose} aria-label="Fermer">
          <span aria-hidden="true">✕</span> Fermer
        </button>
      </div>
      <div className="m-lire-corps m-lire-doc">
        {/* `API` est vide en production — la page vient du même serveur — et
            nomme le poste du MJ en développement, où elle vient de Vite. Sans
            lui, l'aperçu partait chercher le fichier chez Vite, qui n'en a
            aucun : c'est ce qui cassait les vignettes. */}
        {doc.genre === 'video' ? (
          <video src={API + (doc.url ?? '')} controls playsInline />
        ) : (
          <ImagePincee key={doc.id} src={API + (doc.url ?? '')} alt={doc.titre} onGlisse={glisse} />
        )}
      </div>
      {doc.genre === 'image' && !lectureSeule ? (
        <div className="m-lire-montrer">
          {erreur ? <p role="alert">{erreur}</p> : null}
          <button
            className={montree ? 'on' : undefined}
            disabled={envoi || doc.aLEcran === 'autre'}
            onClick={() => void montrer()}
          >
            {montree
              ? 'Retirer de l’écran'
              : doc.aLEcran === 'autre'
                ? 'Déjà à l’écran'
                : 'Montrer à l’écran'}
          </button>
        </div>
      ) : null}
      <div className="m-lire-pied">
        {suite.length > 1 ? (
          <button
            className="m-lire-fleche"
            disabled={!avant}
            onClick={() => glisse(-1)}
            aria-label="Précédent"
          >
            ‹
          </button>
        ) : null}
        <span className="dit">
          {doc.sien ? 'Le maître du jeu ne l’a donné qu’à toi.' : 'Toute la table a ce document.'}
        </span>
        {suite.length > 1 ? (
          <button
            className="m-lire-fleche"
            disabled={!apres}
            onClick={() => glisse(1)}
            aria-label="Suivant"
          >
            ›
          </button>
        ) : null}
      </div>
    </div>,
    document.body
  )
}

/**
 * Une image qu'on pince pour l'agrandir, qu'on fait glisser une fois agrandie,
 * et qu'un double toucher agrandit ou remet d'aplomb.
 *
 * Le navigateur ne zoome pas pour nous : la page interdit le zoom
 * (`user-scalable=no`), sans quoi le pincement sur la carte du pion agrandirait
 * toute l'application. L'image fait donc son zoom elle-même.
 */
function ImagePincee({
  src,
  alt,
  onGlisse
}: {
  src: string
  alt: string
  /** Un glissement franc, l'image entière à l'écran : −1 vers la précédente, 1 vers la suivante. */
  onGlisse?: (sens: -1 | 1) => void
}): JSX.Element {
  const cadre = useRef<HTMLDivElement>(null)
  const [vue, setVue] = useState({ s: 1, x: 0, y: 0 })
  const doigts = useRef(new Map<number, { x: number; y: number }>())
  const depart = useRef<{
    vue: { s: number; x: number; y: number }
    milieu: { x: number; y: number }
    ecart: number
  } | null>(null)
  const dernierToucher = useRef<{ t: number; x: number; y: number } | null>(null)
  const bouge = useRef(false)
  /* Le geste a-t-il eu deux doigts à un moment ? Un pincement n'est pas un glissement. */
  const pince = useRef(false)

  /* Le contenu ne quitte jamais le cadre : agrandi, ses bords restent dehors. */
  const borner = (s: number, x: number, y: number): { s: number; x: number; y: number } => {
    const b = cadre.current?.getBoundingClientRect()
    const S = Math.min(6, Math.max(1, s))
    if (!b || S === 1) return { s: 1, x: 0, y: 0 }
    return {
      s: S,
      x: Math.min(0, Math.max(b.width - b.width * S, x)),
      y: Math.min(0, Math.max(b.height - b.height * S, y))
    }
  }

  const local = (e: React.PointerEvent): { x: number; y: number } => {
    const b = cadre.current!.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top }
  }

  /* On repart de l'état présent à chaque doigt posé ou levé : passer de deux
     doigts à un ne fait pas sauter l'image. */
  const reprendre = (v: { s: number; x: number; y: number }): void => {
    const pts = [...doigts.current.values()]
    if (pts.length === 0) {
      depart.current = null
      return
    }
    const milieu =
      pts.length > 1
        ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
        : pts[0]
    const ecart = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0
    depart.current = { vue: v, milieu, ecart }
  }

  return (
    <div
      ref={cadre}
      className="m-pince"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        doigts.current.set(e.pointerId, local(e))
        bouge.current = doigts.current.size > 1
        if (doigts.current.size === 1) pince.current = false
        if (doigts.current.size > 1) pince.current = true
        reprendre(vue)
      }}
      onPointerMove={(e) => {
        if (!doigts.current.has(e.pointerId) || !depart.current) return
        doigts.current.set(e.pointerId, local(e))
        const pts = [...doigts.current.values()]
        const d = depart.current
        if (pts.length > 1) {
          const milieu = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
          const ecart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
          const s = (d.vue.s * ecart) / Math.max(1, d.ecart)
          /* Le point de l'image qui était sous les doigts y reste. */
          const cx = (d.milieu.x - d.vue.x) / d.vue.s
          const cy = (d.milieu.y - d.vue.y) / d.vue.s
          setVue(borner(s, milieu.x - cx * s, milieu.y - cy * s))
          bouge.current = true
        } else {
          const dx = pts[0].x - d.milieu.x
          const dy = pts[0].y - d.milieu.y
          if (Math.hypot(dx, dy) > 8) bouge.current = true
          if (d.vue.s > 1) setVue(borner(d.vue.s, d.vue.x + dx, d.vue.y + dy))
        }
      }}
      onPointerUp={(e) => {
        const p = local(e)
        /* Un glissement franc, à l'horizontale, sur l'image entière : on
           change de photo. Agrandie, le même geste la déplace. */
        const d0 = depart.current
        if (onGlisse && d0 && vue.s === 1 && !pince.current && doigts.current.size === 1) {
          const dx = p.x - d0.milieu.x
          const dy = p.y - d0.milieu.y
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            doigts.current.delete(e.pointerId)
            reprendre(vue)
            onGlisse(dx < 0 ? 1 : -1)
            return
          }
        }
        doigts.current.delete(e.pointerId)
        if (doigts.current.size === 0 && !bouge.current) {
          /* Deux touchers rapprochés : on agrandit là où l'on a touché, ou
             l'on revient à l'image entière. */
          const avant = dernierToucher.current
          const t = performance.now()
          if (avant && t - avant.t < 320 && Math.hypot(p.x - avant.x, p.y - avant.y) < 30) {
            dernierToucher.current = null
            const v =
              vue.s > 1
                ? borner(1, 0, 0)
                : borner(2.5, p.x - ((p.x - vue.x) / vue.s) * 2.5, p.y - ((p.y - vue.y) / vue.s) * 2.5)
            setVue(v)
            reprendre(v)
            return
          }
          dernierToucher.current = { t, x: p.x, y: p.y }
        }
        reprendre(vue)
      }}
      onPointerCancel={(e) => {
        doigts.current.delete(e.pointerId)
        reprendre(vue)
      }}
    >
      <div
        className="m-pince-contenu"
        style={{ transform: `translate(${vue.x}px, ${vue.y}px) scale(${vue.s})` }}
      >
        <img src={src} alt={alt} draggable={false} />
      </div>
    </div>
  )
}

function natureDite(genre: string): string {
  return { pdf: 'pdf', video: 'vidéo', audio: 'son', doc: 'texte' }[genre] ?? genre
}

/* ---------------- le jet ---------------- */

/** Le modificateur de la carac seul, tel que la fiche le lit. */
const modDe = (c: Carac): number => c.mod ?? modificateur(c.valeur)
/** Ce que le jet ajoute au dé : le modificateur, plus ses bonus et malus. */
export const bonusDe = (c: Carac): number => modDe(c) + sommeBonus(c.bonus ?? [])

/** Un jet envoyé, tel que le serveur l'a compté. */
export interface JetFait {
  n: number
  /** Son numéro au journal du MJ : sans lui (serveur plus ancien), il ne se retire pas. */
  id?: number
  /** Son heure au journal ; à défaut, celle du téléphone au moment de l'envoi. */
  at: string
  carac: string
  /** Le dé lancé, quand ce n'est pas le d20. */
  faces?: number
  de: number
  bonus: number
  lignes: LigneBonus[]
  total: number
  naturel: Naturel
}

/*
 * Ses derniers jets de la soirée. Hors du composant : changer d'onglet ne doit
 * pas les effacer, le joueur revient vérifier ce qu'il a annoncé. Une page
 * rechargée repart à vide — c'est le journal du MJ qui fait foi.
 */
let mesJets: JetFait[] = []

/** Un jet fait ailleurs que dans l'onglet (une compétence) : il rejoint « Mes jets ». */
export function noterMonJet(f: Omit<JetFait, 'n'>): JetFait {
  const fait = { ...f, n: (mesJets[0]?.n ?? 0) + 1 }
  mesJets = [fait, ...mesJets].slice(0, 8)
  return fait
}

/** « 14 +3 = », à lire devant le total ; rien pour un dé seul, qui n'additionne rien. */
const calculDe = (f: JetFait): string => (f.carac === DE_SEUL ? '' : `${f.de} ${signe(f.bonus)} = `)

const NATUREL_DIT: Record<'critique' | 'maladresse', string> = {
  critique: '20 naturel',
  maladresse: '1 naturel'
}

/** « Volonté » : la carac que le MJ attend, telle que la fiche la nomme. */
function nomCaracAttendue(etat: Etat): string {
  const k = etat.jetAttendu?.caracKey
  const c = etat.perso?.caracs.find((x) => x.key === k)
  return c?.label ?? 'Volonté'
}

/** Comment il jette : le dé de l'application, ou le sien, recopié. Retenu d'une soirée à l'autre. */
type ModeJet = 'lancer' | 'saisir'
const CLE_MODE_JET = 'ecran-du-maitre/mode-jet'
const modeJetGarde = (): ModeJet => {
  try {
    return localStorage.getItem(CLE_MODE_JET) === 'saisir' ? 'saisir' : 'lancer'
  } catch {
    return 'lancer'
  }
}

function Jet({ etat, jeton }: { etat: Etat; jeton: string }): JSX.Element {
  const caracs = etat.perso?.caracs ?? []
  const attendu = etat.jetAttendu ?? null
  const [faces, setFaces] = useState(20)
  /* La pierre du dé choisi se peint d'avance : au lancer, elle est prête. */
  const decor = etat.joueur?.decorDe
  useEffect(() => preparerMatiere(faces, lireDecor(decor)), [faces, decor])
  /* `null` : à choisir. Rien n'est coché d'avance, ni gardé d'un jet au suivant :
     on lançait sur la caractéristique d'avant sans y penser. */
  const [cle, setCle] = useState<string | null>(
    attendu && caracs.some((c) => c.key === attendu.caracKey) ? attendu.caracKey : null
  )
  /* Un jet attendu qui arrive pendant qu'on est là : la bonne carac se choisit seule. */
  const attenduCle = attendu ? `${attendu.caracKey}|${attendu.titre}` : ''
  useEffect(() => {
    if (attendu && caracs.some((c) => c.key === attendu.caracKey)) {
      setCle(attendu.caracKey)
      setFaces(20)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attenduCle])
  const [de, setDe] = useState<number | null>(null)
  const [envoi, setEnvoi] = useState<'non' | 'encours' | 'fait'>('non')
  const [erreur, setErreur] = useState<string | null>(null)
  const [faits, setFaits] = useState<JetFait[]>(mesJets)
  /* Retirer se fait en deux touchers : le premier demande, le second retire.
     Un jet effacé d'un pouce maladroit ne reviendrait pas tout seul. */
  const [aRetirer, setARetirer] = useState<number | null>(null)
  const delaiRetrait = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (delaiRetrait.current && clearTimeout(delaiRetrait.current)), [])
  /* Le d20 lancé par l'application, déplié par-dessus l'onglet le temps qu'il tombe. */
  const [lance, setLance] = useState<JetFait | null>(null)
  const [mode, setMode] = useState<ModeJet>(modeJetGarde)
  const changerMode = (m: ModeJet): void => {
    setMode(m)
    setErreur(null)
    try {
      localStorage.setItem(CLE_MODE_JET, m)
    } catch {
      /* Sans stockage, le choix tient le temps de l'onglet. */
    }
  }
  /* D'où le dé part, et avec quel élan. Il roule avant même la réponse. */
  const [jete, setJete] = useState<Roulant | null>(null)
  const jeterSeul = useRef<(() => void) | null>(null)
  const fermerLance = (): void => {
    setLance(null)
    setJete(null)
  }
  useRetourFerme(!!lance, fermerLance)
  /* Le décor de ses dés, derrière le pinceau ; le bouton retour le referme. */
  const [enDecor, setEnDecor] = useState(false)
  useRetourFerme(enDecor, () => setEnDecor(false))
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => void (minuteur.current && clearTimeout(minuteur.current)), [])
  useEffect(() => {
    if (cle !== null && cle !== SANS_CARAC && !caracs.some((c) => c.key === cle)) setCle(null)
  }, [caracs, cle])

  const carac = caracs.find((c) => c.key === cle) ?? null
  /* « Dé seul » : le d20 nu, sans carac ni bonus. */
  const deSeul = cle === SANS_CARAC
  const aChoisir = !carac && !deSeul
  const bonus = carac ? bonusDe(carac) : 0
  const nat = de === null ? null : naturel(de, faces)

  /**
   * Envoyer vide la valeur du dé et la caractéristique, à redire à chaque jet ;
   * le dé choisi, lui, reste. La
   * confirmation prend la place du bouton, le temps de se lire — mise
   * au-dessus, elle décalerait l'écran sous le pouce.
   */
  /**
   * « Lancer le dé » ne tire rien ici : le poste du MJ tire le d20, le note et
   * le fait tomber sur l'écran de la table ; le téléphone anime le chiffre
   * qu'on lui rend. Ainsi le dé de la table et celui de la main sont le même.
   */
  const envoyer = async (jet?: Roulant): Promise<void> => {
    const lancer = !!jet
    if ((!carac && !deSeul) || (!lancer && de === null)) return
    setEnvoi('encours')
    setErreur(null)
    setJete(jet ?? null)
    let r: Response
    try {
      r = await fetch(`${API}/api/roll?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ caracKey: carac?.key ?? null, faces, ...(lancer ? { lancer: true } : { de }) })
      })
    } catch {
      /* Le Wi-Fi a lâché : sans cela, le bouton restait bloqué sur « Envoi… ». */
      setEnvoi('non')
      setJete(null)
      return setErreur('Le maître du jeu ne répond pas.')
    }
    if (!r.ok) {
      setEnvoi('non')
      setJete(null)
      return setErreur((await r.json()).erreur)
    }
    /* Le compte du serveur fait foi ; un serveur plus ancien ne rend que le total. */
    const rep = (await r.json()) as Partial<JetFait> & { total: number }
    const valeur = rep.de ?? de ?? 0
    const fait: JetFait = {
      n: (mesJets[0]?.n ?? 0) + 1,
      id: rep.id,
      at: rep.at ?? new Date().toISOString(),
      carac: carac ? (carac.code ?? abrege(carac.label)) : DE_SEUL,
      faces,
      de: valeur,
      bonus: rep.bonus ?? bonus,
      lignes: rep.lignes ?? carac?.bonus ?? [],
      total: rep.total,
      naturel: rep.naturel ?? naturel(valeur, faces)
    }
    if (lancer) setLance(fait)
    /* Le voile n'est pas encore tombé : la page dirait le résultat avant le dé. */
    if (lancer) await new Promise((ok) => setTimeout(ok, 400))
    mesJets = [fait, ...mesJets].slice(0, 8)
    setFaits(mesJets)
    setDe(null)
    setCle(null)
    setEnvoi('fait')
    if (minuteur.current) clearTimeout(minuteur.current)
    minuteur.current = setTimeout(() => setEnvoi('non'), 2600)
  }

  /**
   * Retirer un jet : il quitte le journal du MJ (sa corbeille, d'où le MJ peut
   * le rappeler) et cette liste. Premier toucher : on demande ; le second,
   * dans les trois secondes, retire.
   */
  const retirer = async (f: JetFait): Promise<void> => {
    if (f.id == null) return
    if (delaiRetrait.current) clearTimeout(delaiRetrait.current)
    if (aRetirer !== f.n) {
      setARetirer(f.n)
      delaiRetrait.current = setTimeout(() => setARetirer(null), 3000)
      return
    }
    setARetirer(null)
    setErreur(null)
    try {
      const r = await fetch(`${API}/api/roll/supprimer?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: f.id })
      })
      /* Déjà parti du journal (le MJ l'a retiré) : il quitte aussi la liste. */
      if (!r.ok && r.status !== 404) {
        setErreur((await r.json().catch(() => ({}))).erreur ?? 'Impossible de retirer ce jet.')
        return
      }
      mesJets = mesJets.filter((x) => x.n !== f.n)
      setFaits(mesJets)
    } catch {
      setErreur('Le maître du jeu ne répond pas.')
    }
  }

  if (!etat.perso) {
    return (
      <div className="m-vue">
        <p className="m-note">Aucun personnage ne t’est attribué : rien à jeter pour l’instant.</p>
      </div>
    )
  }

  return (
    <div className="m-vue m-vue-jet">
      {attendu ? (
        <div className="m-ja-encart" role="status">
          <b>Le MJ attend ton jet de {nomCaracAttendue(etat)}</b>
          <span>{attendu.titre} — lance ton d20 ou saisis ton dé.</span>
          {(cle !== attendu.caracKey || faces !== 20) && caracs.some((c) => c.key === attendu.caracKey) ? (
            <button className="m-ja-choisir" onClick={() => {
                setCle(attendu.caracKey)
                setFaces(20)
                setDe(null)
              }}
            >
              Choisir {nomCaracAttendue(etat)}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="m-jet-modes" role="tablist" aria-label="Façon de jeter">
        <button role="tab" aria-selected={mode === 'lancer'} onClick={() => changerMode('lancer')}>
          Lancer le dé
        </button>
        <button role="tab" aria-selected={mode === 'saisir'} onClick={() => changerMode('saisir')}>
          Saisir mon dé
        </button>
      </div>
      <section>
        <div className="m-jet-tete">
          <span className="m-eyebrow">Quel dé</span>
          {mode === 'lancer' && etat.joueur?.decorDe !== undefined && !etat.spectateur ? (
            <button className="m-pinceau" onClick={() => setEnDecor(true)} aria-label="Décorer mes dés" title="Décorer mes dés">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.5 3.5c-3.6 1.2-8 5.2-10.6 9l2.6 2.6c3.8-2.6 6.8-7 8-11.6z" />
                <path d="M9.4 13.2c-2.6-.3-4.3 1.2-4.5 3.4-.1 1.6-.8 2.5-1.9 3 3 1.4 7.6.9 8.7-2.1.4-1.2.1-2.2-.5-3" />
              </svg>
            </button>
          ) : null}
        </div>
        <div className="m-surquoi">
          {FACES_DES.map((f) => (
            <button
              key={f}
              className="m-sq"
              aria-pressed={f === faces}
              onClick={() => {
                setFaces(f)
                setDe(null)
              }}
            >
              d{f}
            </button>
          ))}
        </div>
      </section>

      <section className={aChoisir ? 'm-a-choisir' : undefined}>
        <span className="m-eyebrow">Sur quelle caractéristique</span>
        <div className="m-surquoi">
          {caracs.map((c) => (
            <button
              key={c.key}
              className="m-sq"
              aria-pressed={c.key === cle}
              onClick={() => setCle(c.key)}
            >
              {c.code ?? abrege(c.label)} <b>{signe(bonusDe(c))}</b>
            </button>
          ))}
          <button className="m-sq" aria-pressed={deSeul} onClick={() => setCle(SANS_CARAC)}>
            {DE_SEUL}
          </button>
        </div>
        {/* D'où vient le chiffre du bouton, dès qu'il n'est plus la carac seule. */}
        {carac?.bonus?.length ? (
          <ul className="m-bonus">
            <li>
              <span>{carac.label}</span>
              <b>{signe(modDe(carac))}</b>
            </li>
            {carac.bonus.map((l, i) => (
              <li key={i} className={l.valeur > 0 ? 'plus' : 'moins'}>
                <span>{l.raison}</span>
                <b>{signe(l.valeur)}</b>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {mode === 'lancer' ? (
        <>
          <DeAuDoigt
            className="m-tapis"
            faces={faces}
            decor={decor}
            couleur={teinte(etat.joueur?.couleur ?? null)}
            inactif={aChoisir || envoi === 'encours'}
            dit={aChoisir ? 'Choisis d’abord une caractéristique' : 'Attrape le dé et lance-le'}
            parti={!!jete}
            seul={jeterSeul}
            onLancer={(jet) => void envoyer(jet)}
          />

          <button
            className="m-btn m-btn-brass m-lancer-bouton"
            disabled={aChoisir || envoi === 'encours'}
            onClick={() => jeterSeul.current?.()}
          >
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <polygon points="50,3 93,27 93,73 50,97 7,73 7,27" />
              <polygon points="50,22 78,68 22,68" />
            </svg>
            {aChoisir ? 'Choisis une caractéristique' : `Lancer le d${faces}`}
          </button>
        </>
      ) : (
        <>
          <section>
            <span className="m-eyebrow">La valeur de ton dé</span>
            {faces === 100 ? (
              /* Cent cases ne tiennent pas sous le pouce : la valeur se tape. */
              <input
                className="m-de-cent"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                placeholder="1 à 100"
                aria-label="Valeur du dé, de 1 à 100"
                value={de ?? ''}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  setDe(Number.isInteger(v) && v >= 1 && v <= 100 ? v : null)
                }}
              />
            ) : (
            <div className="m-des" role="radiogroup" aria-label="Valeur du dé">
              {Array.from({ length: faces }, (_, i) => i + 1).map((v) => (
                <button
                  key={v}
                  className="m-de"
                  role="radio"
                  aria-checked={v === de}
                  onClick={() => setDe(v === de ? null : v)}
                >
                  {v}
                </button>
              ))}
            </div>
            )}
          </section>

          <div className="m-somme">
            {de === null ? (
              <span className="m-pt">choisis la valeur annoncée</span>
            ) : aChoisir ? (
              <span className="m-pt">choisis une caractéristique</span>
            ) : (
              <>
                {deSeul ? null : `${de} ${signe(bonus)} = `}
                <b>{de + bonus}</b>
                {nat ? <span className={`m-nat m-nat-${nat}`}>{NATUREL_DIT[nat]}</span> : null}
              </>
            )}
          </div>

          {/* Le bouton et la confirmation occupent la même place : rien ne bouge
              sous le pouce entre l'envoi et le jet suivant. */}
          {envoi === 'fait' ? (
            <p className={`m-envoye${faits[0]?.naturel ? ` m-envoye-${faits[0].naturel}` : ''}`} role="status">
              {faits[0]
                ? `Envoyé : ${nomDuJet(faits[0].carac, faits[0].faces)} ${calculDe(faits[0])}${faits[0].total}${
                    faits[0].naturel ? ` · ${NATUREL_DIT[faits[0].naturel]}` : ''
                  }`
                : 'Jet envoyé au maître du jeu.'}
            </p>
          ) : (
            <button
              className="m-btn m-btn-brass m-envoyer"
              disabled={de === null || aChoisir || envoi === 'encours'}
              onClick={() => void envoyer()}
            >
              {envoi === 'encours' ? 'Envoi…' : 'Envoyer au maître du jeu'}
            </button>
          )}
        </>
      )}

      {erreur ? <ErreurCopiable message={erreur} /> : null}

      {jete ? (
        <DeLance
          fait={lance}
          jet={jete}
          faces={faces}
          couleur={etat.joueur?.couleur ?? null}
          decor={etat.joueur?.decorDe}
          onClose={fermerLance} />
      ) : null}

      {enDecor ? <MesDes etat={etat} jeton={jeton} onClose={() => setEnDecor(false)} /> : null}

      {etat.stats ? (
        <StatsAEmporter stats={etat.stats} persoId={etat.perso?.id ?? null} campagne={etat.campagne} />
      ) : null}

      {faits.length ? (
        <section className="m-mesjets">
          <span className="m-eyebrow">Mes jets</span>
          <ol>
            {faits.map((f) => (
              <li key={f.n} className={f.naturel ? `m-nat-${f.naturel}` : undefined}>
                <time className="m-mj-heure">{heureLocale(f.at)}</time>
                <span>{nomDuJet(f.carac, f.faces)}</span>
                <span className="m-mj-calc">
                  {f.carac === DE_SEUL ? null : `${f.de} ${signe(f.bonus)}`}
                </span>
                <b>{f.total}</b>
                {f.naturel ? <em>{NATUREL_DIT[f.naturel]}</em> : null}
                {f.id != null && !etat.spectateur ? (
                  <button
                    className={`m-mj-retirer${aRetirer === f.n ? ' armer' : ''}`}
                    onClick={() => void retirer(f)}
                    aria-label={aRetirer === f.n ? 'Confirmer : retirer ce jet' : 'Retirer ce jet'}
                  >
                    {aRetirer === f.n ? 'Retirer ?' : '✕'}
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  )
}

/**
 * Le d20 qui tombe dans la main du joueur, au moment où il tombe sur l'écran
 * de la table. Une fois posé, le calcul ; un toucher referme.
 */
function DeLance({
  fait,
  jet,
  faces,
  couleur,
  decor,
  onClose
}: {
  /** `null` : il roule déjà, le poste n'a pas encore répondu. */
  fait: JetFait | null
  /** Il part du tapis, avec cet élan. */
  jet: Roulant
  faces: number
  /** La couleur du joueur : le dé la prend. */
  couleur: string | null
  decor?: string | null
  onClose: () => void
}): JSX.Element {
  const [pose, setPose] = useState(false)
  return (
    <button
      className="m-lancer"
      style={teinte(couleur)}
      onClick={() => pose && onClose()}
      aria-label="Fermer le dé"
    >
      <DeJete jet={jet} faces={faces} valeur={fait?.de ?? null} decor={decor} onPose={() => setPose(true)} />
      <span className={`m-lancer-calc${pose ? ' vu' : ''}`}>
        {fait ? (
          <>
            {nomDuJet(fait.carac, fait.faces)} · {calculDe(fait)}
            <b>{fait.total}</b>
            {fait.naturel ? (
              <span className={`m-nat m-nat-${fait.naturel}`}>{NATUREL_DIT[fait.naturel]}</span>
            ) : null}
          </>
        ) : null}
      </span>
      <span className={`m-lancer-dit${pose ? ' vu' : ''}`}>Aussi sur l’écran de la table · touche pour fermer</span>
    </button>
  )
}

/* ---------------- le pion ---------------- */

/**
 * La taille d'un pion, en pour cent de la largeur de la carte, quand le poste
 * ne l'a pas dite : celle d'usine, comme à la construction du plan.
 */
const PION_DEFAUT_POURCENT = 6

/**
 * Le quart de tour le plus rapide, en degrés par seconde. Le pion pivote vers
 * l'angle que l'anneau montre au lieu d'y sauter : une demi-rotation par
 * seconde, de quoi voir le cône de vue balayer la pièce et s'arrêter sur la
 * porte qu'on surveillait.
 */
const PIVOT = 180

/** Ramène un angle dans (-180, 180] : le cap ne s'enroule jamais. */
const tour = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180

/** Vingt pas par seconde au poste du MJ : son écran ne va pas plus vite. */
const CADENCE_MS = 50

/**
 * Le temps pendant lequel le pouce garde la main.
 *
 * Après un geste, l'état qui revient du poste raconte le pas d'avant : s'en
 * saisir ferait reculer le pion d'un message à chaque pas. On attend donc que
 * la main soit retombée pour redevenir d'accord avec la table.
 */
const MENE_MS = 550

/** Tous les combien l'ombre suit le pion qui marche, en millisecondes. */
const OMBRE_MS = 90
/** Combien de temps une empreinte reste dans la carte de la lampe UV une fois hors du faisceau, en millisecondes. */
const GARDE_EMPREINTE_MS = 15_000
/** Un plan ou ses murs qui n'arrivent pas : on redemande au bout de ce temps, en millisecondes. */
const REESSAI_MS = 1500

/**
 * Safari (et tout navigateur d'iPhone ou d'iPad, qui en est un) calcule le
 * flou de l'ombre sur le processeur, sur toute la carte : chaque pas en
 * devient lent. Là, l'ombre se passe de flou — bords nets, marche fluide.
 *
 * Un grand écran aussi (un PC, une tablette) : le flou SVG s'y peint à la
 * taille de l'écran, et Chrome de bureau tombait sous 40 images par seconde
 * pendant la marche (contre 180 pour le canvas, plafonné à 900 px). Le pion
 * suivait la souris avec un temps de retard.
 */
const OMBRE_SANS_FLOU = ((): boolean => {
  const ua = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const safari = /AppleWebKit/.test(ua) && !/Chrome|Chromium|Android/.test(ua)
  const grandEcran = Math.min(screen.width, screen.height) >= 700
  return ios || safari || grandEcran
})()

/** En deçà, un portrait ne se lit plus : le pion devient un point de couleur. */
const PION_LISIBLE_PX = 26
/** Un point plus petit ne se verrait plus du tout. */
const PION_POINT_MIN_PX = 9

function Plan({
  etat,
  jeton,
  ondes,
  onSac,
  onFouille
}: {
  etat: Etat
  jeton: string
  ondes: MobilePing[]
  /** Ouvrir la page Sac : l’inventaire à côté du pion s’y trouve. Absent : pas de page Sac ici. */
  onSac?: () => void
  /** Rouvrir un meuble déjà fouillé. */
  onFouille?: (inventaireId: number) => void
}): JSX.Element {
  const [refus, setRefus] = useState<string | null>(null)
  const [calqueRecu, setCalqueRecu] = useState<(CalqueBrouillard & { placeId: number }) | null>(null)
  /* Le PNJ regardé qu'on agrandit d'un toucher ; le bouton retour le referme. */
  const [zoomPnj, setZoomPnj] = useState<{ url: string; nom: string; par: string[] } | null>(null)
  useRetourFerme(!!zoomPnj, () => setZoomPnj(null))
  const cadre = useRef<HTMLDivElement>(null)
  /* La largeur du plan à l'écran du téléphone : la taille des pions s'y mesure. */
  const [largeurPlan, setLargeurPlan] = useState(0)
  useEffect(() => {
    const el = cadre.current
    if (!el) return
    const ro = new ResizeObserver(() => setLargeurPlan(el.offsetWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [!!etat.lieu, etat.gele])
  /*
   * Le pion, à la même échelle qu'à la table. Trop petit pour un portrait
   * lisible, il devient un point de sa couleur : un visage de quelques
   * pixels ne se reconnaît pas, une couleur si.
   */
  const pionPx = etat.lieu?.pion && largeurPlan ? (etat.lieu.pion / 100) * largeurPlan : 40
  const enPoint = pionPx < PION_LISIBLE_PX
  const pionDiam = Math.max(PION_POINT_MIN_PX, Math.min(40, pionPx))
  /*
   * Le zoom aux doigts. La page interdit celui du navigateur (il agrandirait
   * toute l'application) : le plan zoome lui-même. Deux doigts pincent,
   * un doigt fait glisser la carte agrandie ; une tape reste une tape.
   * `x`, `y` : le décalage du contenu, en pixels du cadre.
   */
  const zoom = useRef<HTMLDivElement>(null)
  const [vue, setVue] = useState({ s: 1, x: 0, y: 0 })
  const vueRef = useRef(vue)
  vueRef.current = vue
  const doigts = useRef(new Map<number, { x: number; y: number }>())
  const departZoom = useRef<{
    vue: { s: number; x: number; y: number }
    milieu: { x: number; y: number }
    ecart: number
  } | null>(null)
  const aBouge = useRef(false)
  /* Un autre lieu : on repart de la carte entière. */
  useEffect(() => setVue({ s: 1, x: 0, y: 0 }), [etat.lieu?.id])
  /* La dernière tape : deux coups rapprochés au même endroit font un ping. */
  const tape = useRef<{ t: number; x: number; y: number }>({ t: 0, x: 0, y: 0 })

  const procheInv = (etat.inventaires ?? []).filter((i) => i.pres && !i.fouille)
  const dejaFouilles = (etat.inventaires ?? []).filter((i) => i.pres && i.fouille)
  const lieuId = etat.lieu?.id ?? null
  const mien = etat.pions.find((p) => p.mien) ?? null
  /* Son pion ne bouge plus : écran figé, ou déplacements mis en pause par le MJ. */
  const immobile = etat.gele || !!etat.pionsEnPause

  /*
   * La taille du plan — celle que le graveur a mesurée, sinon celle que
   * l'image avoue en arrivant. C'est le repère dans lequel les murs sont
   * écrits : sans elle, l'ombre tomberait à côté de la carte.
   */
  /*
   * Le plan à l'écran. Le suivant se charge en coulisse : tant qu'il n'est pas
   * là, l'ancien reste, avec ses dimensions et ses murs, donc avec son ombre.
   * Un meuble déplacé en séance fait un plan neuf, que le poste n'a pas
   * toujours fini de mesurer : l'ombre s'en allait, et la carte entière se
   * montrait le temps du chargement.
   */
  const planVoulu = etat.lieu?.plan ?? null
  const [planVu, setPlanVu] = useState<{ lieuId: number | null; src: string; w: number; h: number } | null>(null)
  useEffect(() => {
    if (!planVoulu) {
      setPlanVu(null)
      return
    }
    let vivant = true
    let encore: ReturnType<typeof setTimeout> | undefined
    const charger = (): void => {
      const im = new Image()
      im.onload = () => {
        if (vivant) setPlanVu({ lieuId, src: planVoulu, w: im.naturalWidth, h: im.naturalHeight })
      }
      im.onerror = () => {
        if (vivant) encore = setTimeout(charger, REESSAI_MS)
      }
      im.src = API + planVoulu
    }
    charger()
    return () => {
      vivant = false
      clearTimeout(encore)
    }
  }, [lieuId, planVoulu])
  /* Le même lieu, mais son plan neuf n'est pas encore arrivé. */
  const redessine = !!planVu && planVu.lieuId === lieuId && planVu.src !== planVoulu
  const mesure = useRef<{ w: number; h: number } | null>(null)
  if (!redessine) {
    const l = etat.lieu
    const ici = planVu?.lieuId === lieuId ? planVu : null
    const w = l?.w && l?.h ? l.w : ici?.w
    const h = l?.w && l?.h ? l.h : ici?.h
    if (!w || !h) mesure.current = null
    else if (mesure.current?.w !== w || mesure.current?.h !== h) mesure.current = { w, h }
  }
  const nat = mesure.current

  /*
   * Le calque d'ombre, relu quand on change de lieu ou qu'une porte s'ouvre.
   * Il ne voyage pas dans le flux : il pèse, et il ne change pas vingt fois
   * par seconde. C'est exactement ce que fait la fenêtre des joueurs.
   */
  useEffect(() => {
    if (lieuId == null || etat.gele) {
      setCalqueRecu(null)
      return
    }
    let vivant = true
    let encore: ReturnType<typeof setTimeout> | undefined
    const lire = async (): Promise<void> => {
      try {
        const r = await fetch(`${API}/api/calque?t=${encodeURIComponent(jeton)}`)
        const c = r.ok ? await r.json() : null
        if (!vivant) return
        if (c && c.placeId === lieuId) {
          setCalqueRecu(c)
          return
        }
      } catch {
        /* Le poste ne répond pas : on redemande. */
      }
      /* Sans réponse, le calque d'avant sert encore ; et sans calque du tout,
         la carte reste couverte — jamais nue. */
      if (vivant) encore = setTimeout(() => void lire(), REESSAI_MS)
    }
    void lire()
    return () => {
      vivant = false
      clearTimeout(encore)
    }
  }, [lieuId, etat.calqueRev, etat.gele, jeton])
  /* Les murs changent avec le plan, pas avant lui. Et ceux d'un autre lieu ne valent rien ici. */
  const calqueTenu = useRef<CalqueBrouillard | null>(null)
  if (!redessine) calqueTenu.current = calqueRecu?.placeId === lieuId ? calqueRecu : null
  const calque = calqueTenu.current
  /* De quoi dessiner l'ombre, ou la carte reste couverte. */
  const couvert = !!planVoulu && (!nat || !calque || planVu?.lieuId !== lieuId)

  /*
   * Où en est son pion, ici et maintenant.
   *
   * Le pouce ne peut pas attendre le réseau : on avance d'abord sur le
   * téléphone, on prévient le poste ensuite. C'est la seule façon d'avoir une
   * ombre qui colle au doigt sur le Wi-Fi de la maison.
   */
  const [pose, setPose] = useState({ x: 0.5, y: 0.5, cap: 0 })
  const poseRef = useRef(pose)
  const geste = useRef(0)
  /* L'angle que la rose (ou le pas) réclame ; `null` quand on y est. */
  const capVise = useRef<number | null>(null)
  const aEnvoyer = useRef(false)
  /*
   * Les points par où le pion est passé depuis le dernier envoi. Le poste les
   * vérifie un à un : sans eux, il ne voyait que la corde entre deux envois,
   * qui coupe l'angle du chambranle — il refusait le pas, et le pion revenait
   * en arrière devant la porte.
   */
  const chemin = useRef<[number, number][]>([])
  /* Un seul envoi à la fois : sur le Wi-Fi, deux requêtes se doublent, et le
     poste rejouait un pas ancien par-dessus un plus récent. */
  const enVol = useRef(false)

  /* Ce que dit la table, quand la main est retombée. */
  useEffect(() => {
    if (!mien) return
    if (Date.now() - geste.current < MENE_MS) return
    const q = poseRef.current
    if (q.x === mien.x && q.y === mien.y && q.cap === mien.rotation) return
    poseRef.current = { x: mien.x, y: mien.y, cap: mien.rotation }
    setPose(poseRef.current)
  }, [mien?.id, mien?.x, mien?.y, mien?.rotation, !!mien])

  /** Les barrières du pas, dans le repère de la carte. */
  const barrieresPas = useMemo(() => {
    if (!calque?.murs.length || !nat) return null
    const enPx = (q: PointMur): Pt => ({ x: q[0] * nat.w, y: q[1] * nat.h })
    return barrieres(calque.murs, 'pas', enPx, calque.ouvertures)
  }, [calque, nat])

  /** Ce qui empêche de tendre le bras : le pas, sans les meubles bas (on ramasse par-dessus une table). */
  const barrieresBras = useMemo(() => {
    if (!calque?.murs.length || !nat) return null
    const enPx = (q: PointMur): Pt => ({ x: q[0] * nat.w, y: q[1] * nat.h })
    return barrieres(
      calque.murs.filter((m) => m.nature !== 'obstacle-bas'),
      'pas',
      enPx,
      calque.ouvertures
    )
  }, [calque, nat])

  /*
   * Les portes du lieu, dans le même repère. Dessinées **sous** l'ombre, elles
   * n'apparaissent que là où le personnage voit ; et quand le pas bute, c'est
   * ici qu'on cherche si c'est une porte qui le retient — sinon le joueur
   * sondait les murs à l'aveugle sans jamais savoir qu'il y avait un seuil.
   */
  const portes = useMemo(() => {
    if (!calque || !nat) return []
    const murs = new Map(calque.murs.map((m) => [m.id, m]))
    const out: { o: Ouverture; a: Pt; b: Pt }[] = []
    for (const o of calque.ouvertures) {
      const m = porteConnue(o) ? murs.get(o.murId) : undefined
      if (!m) continue
      const { a, b } = bordsOuverture(m, o)
      out.push({ o, a: { x: a[0] * nat.w, y: a[1] * nat.h }, b: { x: b[0] * nat.w, y: b[1] * nat.h } })
    }
    return out
  }, [calque, nat])

  const pousser = async (q: { x: number; y: number; cap: number }): Promise<void> => {
    const passe = chemin.current
    chemin.current = []
    enVol.current = true
    try {
      const r = await fetch(`${API}/api/pion?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...q, chemin: passe })
      })
      if (!r.ok) {
        const d = await r.json()
        setRefus(d.erreur === 'gele' ? 'L’écran est figé : ton pion ne bouge plus.' : d.erreur)
      } else {
        /* Lire la réponse, même sans rien en faire : non lue, le navigateur la
           garde en mémoire, et à dix pas par seconde la page grossit sans fin. */
        await r.text()
        setRefus(null)
      }
    } catch {
      /* Le réseau a hoqueté : le prochain envoi repartira de la position du moment. */
    } finally {
      enVol.current = false
    }
  }

  /*
   * Le terrain d'un pas : les murs, les portes, le cadre et la longueur d'un
   * pas, en pixels de la carte — les mêmes valeurs qu'au poste (marge 2, rayon
   * du pion), pour que le pas fait ici passe tel quel la vérification là-bas.
   * Sans taille connue, un carré de mille.
   */
  const terrain = useMemo<Terrain>(() => {
    const w = nat?.w ?? 1000
    const h = nat?.h ?? 1000
    return {
      murs: barrieresPas,
      portes: portes.map((p) => ({ a: p.a, b: p.b })),
      cadre: { w, h },
      longueur: ((etat.lieu?.pion || PION_DEFAUT_POURCENT) / 100) * w,
      marge: 2,
      rayon: Math.max(w, h) * RAYON_PION
    }
  }, [barrieresPas, portes, nat?.w, nat?.h, etat.lieu?.pion])
  const terrainRef = useRef(terrain)
  /* Le sens du dernier pas de marche, pour savoir si un appui vire. */
  const dernierSens = useRef<Direction | null>(null)
  terrainRef.current = terrain

  /*
   * Le glissement d'un pas : chaque image pose le pion un peu plus loin, et
   * le point qu'il quitte rejoint le chemin que le poste rejouera. Le
   * battement redessine et envoie à son rythme ; `geste` tient la table à
   * distance tant que le pion glisse.
   */
  const glisseur = useMemo(
    () =>
      creerGlisseur((p) => {
        const { w, h } = terrainRef.current.cadre
        const q = poseRef.current
        const x = p.x / w
        const y = p.y / h
        if (x === q.x && y === q.y) return
        if (chemin.current.length < 240) chemin.current.push([q.x, q.y])
        poseRef.current = { x, y, cap: q.cap }
        geste.current = Date.now()
        aEnvoyer.current = true
      }),
    []
  )

  /*
   * Les flèches de marche grisées, et la porte verrouillée qui en est la
   * cause. Pendant un glissement, on part de là où le pas va se poser — pas
   * de la position animée, sans quoi les flèches clignoteraient.
   */
  const voies = useMemo(() => {
    const t = terrain
    const de = glisseur.cible() ?? { x: pose.x * t.cadre.w, y: pose.y * t.cadre.h }
    const ouvertes = voiesOuvertes(t, de)
    const fermees: Partial<Record<Direction, boolean>> = {}
    let verrou = false
    for (const d of DIRECTIONS) {
      if (ouvertes[d]) continue
      fermees[d] = true
      const v = VECTEUR[d]
      const loin = { x: de.x + v.x * t.longueur, y: de.y + v.y * t.longueur }
      /* Jamais son nom : c'est une note du MJ, et le joueur n'y voit qu'une
         porte. Fermée sans plus, le bouton « Ouvrir la porte » parle déjà :
         on ne double pas. */
      if (portes.some((p) => p.o.verrouillee && !porteFranchissable(p.o) && seCroisent(de, loin, p.a, p.b)))
        verrou = true
    }
    return { fermees, verrou }
  }, [pose, terrain, portes, glisseur])

  /* Ce qui retient le pas, dit en clair, tant qu'une porte verrouillée barre
     une flèche. Le poste, lui, est prévenu par la proximité du pion. */
  const bute =
    !mien || etat.gele || etat.spectateur
      ? null
      : etat.pionsEnPause
        ? 'Déplacements en pause'
        : voies.verrou
          ? 'Porte verrouillée : le maître du jeu est prévenu.'
          : null

  /*
   * Le battement : le pivot vers le cap visé, le dessin et l'envoi.
   *
   * Le pas se glisse à part (le glisseur) ; ici, on amène le regard à son
   * cap sans dépasser PIVOT degrés par seconde, on redessine et l'on prévient
   * le poste à la cadence de son écran.
   */
  useEffect(() => {
    if (!mien || immobile) return
    let vivant = true
    let image = 0
    let avant = performance.now()
    let envoi = 0

    let affiche = poseRef.current

    const battre = (now: number): void => {
      if (!vivant) return
      image = requestAnimationFrame(battre)
      /* Le temps écoulé depuis l'image d'avant, borné : au-delà, c'est une
         pause (onglet caché), pas une image lente. */
      const dt = Math.min(0.15, (now - avant) / 1000)
      avant = now

      /*
       * Le pivot : on avance vers l'angle visé du plus court côté, sans
       * jamais dépasser PIVOT degrés par seconde. Arrivé, on pose l'angle
       * exact et on oublie la consigne — sans quoi le pion se croirait
       * toujours en train de tourner et la table n'aurait plus jamais le droit
       * de dire où il est.
       */
      const but = capVise.current
      if (but != null) {
        const q = poseRef.current
        const ecart = tour(but - q.cap)
        const marge = PIVOT * dt
        if (Math.abs(ecart) <= marge) {
          capVise.current = null
          if (q.cap !== but) {
            poseRef.current = { ...q, cap: but }
            geste.current = Date.now()
            aEnvoyer.current = true
          }
        } else {
          poseRef.current = { ...q, cap: tour(q.cap + Math.sign(ecart) * marge) }
          geste.current = Date.now()
          aEnvoyer.current = true
        }
      }

      /*
       * On ne **redessine** que vingt fois par seconde.
       *
       * Ce n'est pas une économie de confort : chaque affichage recalcule
       * l'ombre, c'est-à-dire un rayon vers chaque bout de mur puis le
       * balayage de la carte case par case. Soixante fois par seconde, un
       * téléphone y laisse la main ; vingt fois, c'est la cadence de l'écran
       * de la table, et l'œil n'y voit pas de différence.
       */
      if (now - envoi < CADENCE_MS) return
      envoi = now
      if (affiche !== poseRef.current) {
        affiche = poseRef.current
        setPose(affiche)
      }
      if (aEnvoyer.current && !enVol.current) {
        aEnvoyer.current = false
        void pousser(poseRef.current)
      }
    }
    image = requestAnimationFrame(battre)
    return () => {
      vivant = false
      cancelAnimationFrame(image)
      /* Figé, ou plus de pion : le pas en cours s'arrête où il en est. */
      glisseur.arreter()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!mien, immobile, jeton, glisseur])

  /* La pause tombe en plein pas : ce que le poste n'a pas reçu n'aura pas lieu.
     Le pion revient où la table le voit, et rien ne repart tout seul après. */
  useEffect(() => {
    setRefus(null)
    if (!etat.pionsEnPause || !mien) return
    chemin.current = []
    capVise.current = null
    aEnvoyer.current = false
    geste.current = 0
    poseRef.current = { x: mien.x, y: mien.y, cap: mien.rotation }
    setPose(poseRef.current)
  }, [!!etat.pionsEnPause])

  /* ---- le pupitre : une rose pour marcher, une pour se tourner ---- */

  /*
   * Un pas. Pendant un glissement, il se CALCULE depuis là où le précédent va
   * se poser — des appuis rapides s'enchaînent sans se raccourcir — mais il
   * GLISSE depuis où le pion est vraiment : repartir de la cible le ferait
   * sauter en avant d'un coup. Le pion regarde où il va ; le pivot l'y amène.
   */
  const marcher = (d: Direction): void => {
    if (!mien || immobile) return
    const t = terrainRef.current
    const q = poseRef.current
    const ici = { x: q.x * t.cadre.w, y: q.y * t.cadre.h }
    const de = glisseur.cible() ?? ici
    const { pose: vers, cap } = faireUnPas(t, de, d)
    capVise.current = cap
    geste.current = Date.now()
    if (Math.hypot(vers.x - de.x, vers.y - de.y) < 1) return
    /* Virer en plein pas : on passe par la cible du pas en cours, sinon la
       corde couperait le coin et le poste butterait sur le chambranle. Le
       point quitté (la position animée) rejoint le chemin, et la pose repart
       de la cible : l'image suivante poussera donc `de`, pas `ici` une 2e fois. */
    const enCours = glisseur.cible() !== null
    const { depart, passages } = departDuPas(ici, de, enCours, dernierSens.current === d)
    dernierSens.current = d
    for (const p of passages) if (chemin.current.length < 240) chemin.current.push([p.x / t.cadre.w, p.y / t.cadre.h])
    if (passages.length) poseRef.current = { x: depart.x / t.cadre.w, y: depart.y / t.cadre.h, cap: q.cap }
    glisseur.aller(depart, vers)
  }

  /*
   * Le déplacement libre : à chaque image, le pion avance là où le disque est
   * poussé, et le point qu'il quitte rejoint le chemin que le poste rejouera.
   * Un pas de flèche encore en route s'arrête où il en est.
   */
  const pousserLibre = useMarcheLibre((v, dt) => {
    if (!mien || immobile) return
    glisseur.arreter()
    dernierSens.current = null
    const t = terrainRef.current
    const q = poseRef.current
    const { w, h } = t.cadre
    const { pose: vers, cap } = marcherLibrement(t, { x: q.x * w, y: q.y * h }, v, dt)
    capVise.current = cap
    geste.current = Date.now()
    const x = vers.x / w
    const y = vers.y / h
    if (Math.hypot(vers.x - q.x * w, vers.y - q.y * h) < 1e-6) return
    if (chemin.current.length < 240) chemin.current.push([q.x, q.y])
    poseRef.current = { x, y, cap: q.cap }
    aEnvoyer.current = true
  })

  /* Se tourner sur place : le pivot amène le regard au cap montré. */
  const tourner = (d: Direction): void => {
    if (!mien || immobile) return
    capVise.current = CAP[d]
    geste.current = Date.now()
  }

  /**
   * Montrer un point du doigt. Deux tapes plutôt qu'une : une tape isolée est
   * trop facile à donner en posant le pouce sur l'écran, et l'onde partirait
   * pour rien au milieu d'une scène.
   */
  const montrer = async (x: number, y: number): Promise<void> => {
    const r = await fetch(`${API}/api/ping?t=${encodeURIComponent(jeton)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ x, y })
    })
    if (!r.ok) {
      const d = await r.json()
      setRefus(d.erreur === 'gele' ? 'L’écran est figé : rien ne part.' : d.erreur)
    } else setRefus(null)
  }

  /** Ramasser un appareil à portée ; le refus du serveur se lit en clair sous le plan. */
  const ramasserAppareil = async (placementId: number): Promise<void> => {
    setRefus(null)
    try {
      const r = await fetch(`${API}/api/ramasser?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ placementId })
      })
      if (!r.ok) {
        const erreur = (await r.json().catch(() => ({}))).erreur ?? 'Impossible de le ramasser.'
        setRefus(erreur === 'gele' ? 'L’écran est figé : rien ne part.' : erreur)
      }
    } catch {
      setRefus('Le serveur ne répond pas.')
    }
  }

  /*
   * La porte devant son pion, celle que le bouton ouvre ou referme. Jugée un
   * peu en deçà de ce que le poste accepte, pour qu'il ne refuse pas au bord.
   * Verrouillée, elle n'a pas de bouton : c'est le MJ qui la cède.
   */
  const porteProche = useMemo((): Ouverture | null => {
    if (!mien || !nat || etat.spectateur || etat.gele || !portes.length) return null
    const p = { x: pose.x * nat.w, y: pose.y * nat.h }
    const portee = Math.max(nat.w, nat.h) * DEVANT_LA_PORTE * 0.93
    let meilleure: { o: Ouverture; d: number } | null = null
    for (const { o, a, b } of portes) {
      const d = distanceAuSegment(p, a, b)
      if (d <= portee && (!meilleure || d < meilleure.d)) meilleure = { o, d }
    }
    return meilleure && !meilleure.o.verrouillee ? meilleure.o : null
  }, [mien?.id, nat, etat.spectateur, etat.gele, portes, pose.x, pose.y])

  const [porteEnVol, setPorteEnVol] = useState(false)
  const basculerPorte = async (o: Ouverture): Promise<void> => {
    setRefus(null)
    setPorteEnVol(true)
    try {
      const r = await fetch(`${API}/api/porte?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ouvertureId: o.id, ouvrir: !o.ouverte })
      })
      if (!r.ok) {
        const erreur = (await r.json().catch(() => ({}))).erreur ?? 'La porte ne bouge pas.'
        setRefus(erreur === 'gele' ? 'L’écran est figé : rien ne bouge.' : erreur)
      }
    } catch {
      setRefus('Le serveur ne répond pas.')
    } finally {
      setPorteEnVol(false)
    }
  }

  /* « Fouiller le comptoir » : la demande part au MJ, sa réponse revient par le flux. */
  const [fouilleEnVol, setFouilleEnVol] = useState(false)
  const demanderFouille = async (inventaireId: number): Promise<void> => {
    setFouilleEnVol(true)
    const e = await envoyerDon(jeton, 'fouiller', { inventaireId })
    setRefus(e === 'gele' ? 'L’écran est figé : rien ne bouge.' : e)
    setFouilleEnVol(false)
  }

  /* « Descendre ? » : oui, il passe sur l'autre plan ; non, la question se
     referme jusqu'à ce qu'il revienne sur le passage. */
  const [passageEnVol, setPassageEnVol] = useState(false)
  const repondrePassage = async (id: number, oui: boolean): Promise<void> => {
    setRefus(null)
    setPassageEnVol(true)
    try {
      const r = await fetch(`${API}/api/passage?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, oui })
      })
      if (!r.ok) {
        const erreur = (await r.json().catch(() => ({}))).erreur ?? 'Le passage ne s’ouvre pas.'
        setRefus(erreur === 'gele' ? 'L’écran est figé : rien ne bouge.' : erreur)
      }
    } catch {
      setRefus('Le serveur ne répond pas.')
    } finally {
      setPassageEnVol(false)
    }
  }

  /* Le contenu ne quitte jamais le cadre : agrandi, ses bords restent dehors. */
  const bornerZoom = (s: number, x: number, y: number): { s: number; x: number; y: number } => {
    const el = cadre.current
    const S = Math.min(6, Math.max(1, s))
    if (!el || S <= 1.02) return { s: 1, x: 0, y: 0 }
    const w = el.clientWidth
    const h = el.clientHeight
    return { s: S, x: Math.min(0, Math.max(w - w * S, x)), y: Math.min(0, Math.max(h - h * S, y)) }
  }
  const localPlan = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const b = cadre.current!.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top }
  }
  /* On repart de l'état présent à chaque doigt posé ou levé : passer de deux
     doigts à un ne fait pas sauter la carte. */
  const reprendreZoom = (v: { s: number; x: number; y: number }): void => {
    const pts = [...doigts.current.values()]
    if (!pts.length) {
      departZoom.current = null
      return
    }
    const milieu = pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0]
    const ecart = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0
    departZoom.current = { vue: v, milieu, ecart }
  }

  /* Agrandi, le cadre suit son pion : il ne sort pas de l'écran en marchant. */
  useEffect(() => {
    const v = vueRef.current
    const el = cadre.current
    if (v.s <= 1 || !el || !mien || doigts.current.size) return
    const w = el.clientWidth
    const h = el.clientHeight
    const px = pose.x * w * v.s + v.x
    const py = pose.y * h * v.s + v.y
    const marge = 0.22
    let x = v.x
    let y = v.y
    if (px < w * marge) x += w * marge - px
    else if (px > w * (1 - marge)) x -= px - w * (1 - marge)
    if (py < h * marge) y += h * marge - py
    else if (py > h * (1 - marge)) y -= py - h * (1 - marge)
    if (x !== v.x || y !== v.y) setVue(bornerZoom(v.s, x, y))
  }, [pose.x, pose.y])

  /* Le bouton « Mon pion » : la carte agrandie, centrée sur lui (au moins ×3). */
  const zoomerSurMonPion = (): void => {
    const el = cadre.current
    if (!el || !mien) return
    const w = el.clientWidth
    const h = el.clientHeight
    const s = Math.max(3, vueRef.current.s)
    setVue(bornerZoom(s, w / 2 - pose.x * w * s, h / 2 - pose.y * h * s))
  }

  const tapoter = (e: { clientX: number; clientY: number }): void => {
    /* Le contenu, agrandi ou non : son rectangle à l'écran dit où l'on a tapé sur la carte. */
    const b = zoom.current?.getBoundingClientRect()
    if (!b) return
    const x = (e.clientX - b.left) / b.width
    const y = (e.clientY - b.top) / b.height
    const now = Date.now()
    const t = tape.current
    /* Deux tapes en moins de 400 ms, à moins de 5 % l'une de l'autre. */
    if (now - t.t < 400 && Math.abs(x - t.x) < 0.05 && Math.abs(y - t.y) < 0.05) {
      tape.current = { t: 0, x: 0, y: 0 }
      void montrer(x, y)
      return
    }
    tape.current = { t: now, x, y }
  }

  /*
   * La position que l'ombre suit. Calculer ce que voit le personnage (les
   * murs, les cônes, le flou) est ce qui coûte le plus à chaque pas : on le
   * refait une dizaine de fois par seconde, pas à chaque image. Le pion, lui,
   * reste fluide ; à l'arrêt, l'ombre le rattrape aussitôt.
   */
  const [poseOmbre, setPoseOmbre] = useState(pose)
  const derniereOmbre = useRef(0)
  useEffect(() => {
    const reste = OMBRE_MS - (performance.now() - derniereOmbre.current)
    if (reste <= 0) {
      derniereOmbre.current = performance.now()
      setPoseOmbre(pose)
      return
    }
    const t = setTimeout(() => {
      derniereOmbre.current = performance.now()
      setPoseOmbre(pose)
    }, reste)
    return () => clearTimeout(t)
  }, [pose.x, pose.y, pose.cap])

  /*
   * Les yeux de la table : un pion de personnage, et lui seul. Le sien regarde
   * depuis là où son pouce l'a mis, pas depuis le dernier message reçu —
   * sinon l'ombre traînerait d'un demi-pas derrière lui.
   *
   * On les mémorise : c'est cette liste qui déclenche le calcul de l'ombre, et
   * une nouvelle à chaque dessin la ferait recalculer pour un pouce qui remue
   * dans son disque.
   */
  /* Le poste renvoie l'état à chaque pas, avec une liste de pions neuve même
     quand rien n'a bougé : on ne refait les yeux (et donc l'ombre) que si
     une position a vraiment changé. */
  const signatureYeux = etat.pions
    .filter((p) => p.characterId != null && !p.pnj)
    .map((p) => (p.mien ? `m${p.characterId}` : `${p.characterId}:${p.x}:${p.y}:${p.rotation}`))
    .join('|')
  const yeux = useMemo(
    () =>
      etat.pions
        .filter((p) => p.characterId != null && !p.pnj)
        .map((p) =>
          p.mien
            ? { x: poseOmbre.x, y: poseOmbre.y, cap: poseOmbre.cap, characterId: p.characterId as number }
            : { x: p.x, y: p.y, cap: p.rotation, characterId: p.characterId as number }
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [signatureYeux, poseOmbre.x, poseOmbre.y, poseOmbre.cap]
  )

  /*
   * Ce qui est posé à portée de main — un appareil ou n'importe quel objet
   * découvert : tout près du pion (un peu en deçà de ce que le poste accepte,
   * pour qu'il ne refuse pas au bord) et sans mur entre eux. Pas besoin de le
   * voir : à tâtons dans le noir, on le prend aussi. Le plan ne montre que les
   * objets découverts : un objet caché n'arrive jamais jusqu'ici.
   */
  const aPortee = useMemo((): AppareilAPortee[] => {
    if (!mien || !nat || etat.spectateur || !calque?.objets?.length) return []
    const pa = { x: pose.x * nat.w, y: pose.y * nat.h }
    /* La portée en mètres, ramenée aux pixels du plan (30 m de large d'un serveur plus ancien). */
    const limite = (0.93 * PORTEE_RAMASSER_M * nat.w) / (etat.lieu?.metres || 30)
    return calque.objets
      .filter((o) => {
      if (o.outil && !etat.appareilsPoses?.some((a) => a.placementId === o.id)) return false
      const pb = { x: o.x * nat.w, y: o.y * nat.h }
      if (Math.hypot(pb.x - pa.x, pb.y - pa.y) > limite) return false
      return !barrieresBras?.some((m) => seCroisent(pa, pb, m.a, m.b))
      })
      .map((o) => ({ id: o.id, nom: o.nom, outil: o.outil, image: o.image ?? null, cadre: o.cadre ?? null }))
  }, [mien?.id, nat, calque, etat.appareilsPoses, etat.spectateur, etat.lieu?.metres, pose.x, pose.y, barrieresBras])
  /*
   * Les faisceaux des lampes UV allumées — la sienne ou celle d'un autre
   * joueur —, qui suivent le pion à mesure qu'il bouge. Ils se dessinent en
   * violet (la teinte d'une lampe dans l'ombre est trop discrète, et Safari
   * ne la montre pas), et les empreintes révélées n'apparaissent que dedans.
   */
  const lampes = useMemo(() => (calque && nat ? faisceauxUv(calque, yeux, nat.w, nat.h) : []), [calque, yeux, nat])
  const faisceaux = useMemo(() => lampes.map((f) => f.pts.map((q) => `${q.x},${q.y}`).join(' ')), [lampes])
  /*
   * Les empreintes révélées que **sa** lampe éclaire, la plus proche d'abord :
   * elles se montrent dans la carte de la lampe. Un bout éclairé suffit, comme
   * sur le plan : le faisceau est étroit, et n'en garder que le centre la
   * faisait disparaître au moindre pas.
   */
  const sousMaLampe = useMemo((): number[] => {
    const moi = mien?.characterId
    if (moi == null || !nat || !calque?.empreintes?.length) return []
    const points = calque.empreintes.flatMap((e) => {
      const r = Math.max(e.taille, 0.02) * 0.4
      const autour = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({
        id: e.id,
        x: e.x + r * Math.cos((k * Math.PI) / 4),
        y: e.y + (r * Math.sin((k * Math.PI) / 4) * nat.w) / nat.h
      }))
      return [{ id: e.id, x: e.x, y: e.y }, ...autour]
    })
    const vues = eclairees(
      points,
      lampes.filter((f) => f.characterId === moi),
      nat.w,
      nat.h
    )
    const loin = (e: { x: number; y: number }): number =>
      Math.hypot((e.x - poseOmbre.x) * nat.w, (e.y - poseOmbre.y) * nat.h)
    return calque.empreintes
      .filter((e) => vues.has(e.id))
      .sort((a, b) => loin(a) - loin(b))
      .map((e) => e.id)
  }, [lampes, calque, nat, mien?.characterId, poseOmbre.x, poseOmbre.y])
  /* La dernière vue reste un moment dans la carte, le temps de la regarder. */
  const [gardees, setGardees] = useState<number[]>([])
  const cleSousMaLampe = sousMaLampe.join(',')
  useEffect(() => {
    if (sousMaLampe.length) {
      setGardees(sousMaLampe)
      return
    }
    const fin = setTimeout(() => setGardees([]), GARDE_EMPREINTE_MS)
    return () => clearTimeout(fin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleSousMaLampe])
  /* Lampe éteinte ou autre lieu : plus rien à regarder. */
  const maLampe = lampesUv(etat.objets).some((l) => l.allumee)
  useEffect(() => setGardees([]), [lieuId, maLampe])
  const empreintesUv = (sousMaLampe.length ? sousMaLampe : gardees).flatMap((id): EmpreinteEclairee[] => {
    /* Relue dans le calque : recachée ou passée de floue à nette, la carte suit. */
    const e = calque?.empreintes?.find((x) => x.id === id)
    return e ? [{ id, url: API + e.url, flou: e.flou, miroir: e.miroir, passee: !sousMaLampe.length }] : []
  })
  const clipUv = useId()

  /* Les pions « au regard » hors de tout champ de vision : on ne les dessine
     pas, comme sur l'écran de la table. Sans calque, on ne peut pas savoir —
     on les tait plutôt que de les trahir. */
  const horsDeVue = useMemo(() => {
    const auRegard = etat.pions.filter((p) => p.regard)
    if (!auRegard.length || etat.jour) return new Set<number>()
    if (!calque || !nat) return new Set(auRegard.map((p) => p.id))
    const regards = regardsDes(calque, yeux, nat.w, nat.h)
    return new Set(
      auRegard.filter((p) => !sousUnRegard(regards, p.x * nat.w, p.y * nat.h)).map((p) => p.id)
    )
  }, [etat.pions, etat.jour, calque, nat, yeux])

  /*
   * Les PNJ qu'un joueur regarde : ceux qui tombent dans le champ de vision
   * d'au moins un personnage de la table — le même calcul que l'ombre (murs,
   * portée, lampes). Pour chacun, qui le regarde. Ils se montrent en bas de
   * la page, avec leur image : on voit qui l'on a devant soi.
   */
  const regardes = useMemo(() => {
    if (!calque || !nat) return []
    /* Tout pion qui n'est pas un joueur : un PNJ, ou un pion sans fiche (une silhouette). */
    const pnj = etat.pions.filter((p) => (p.pnj || p.characterId == null) && !horsDeVue.has(p.id))
    if (!pnj.length) return []
    const parOeil = yeux.map((o) => ({
      o,
      nom: etat.pions.find((p) => p.characterId === o.characterId && !p.pnj)?.label ?? '',
      zones: regardsDes(calque, [o], nat.w, nat.h)
    }))
    return pnj
      .map((p) => ({
        p,
        par: parOeil.filter((x) => sousUnRegard(x.zones, p.x * nat.w, p.y * nat.h)).map((x) => x.nom)
      }))
      .filter((x) => x.par.length)
  }, [etat.pions, calque, nat, yeux, horsDeVue])

  if (etat.gele || !etat.lieu) {
    return (
      <div className="m-vue">
        <p className="m-note">
          {etat.gele
            ? 'L’écran est figé par le maître du jeu. Ton pion reprendra sa liberté quand il le dégèlera.'
            : etat.voile
              ? 'L’écran est noir. Le plan reviendra en même temps que lui.'
              : 'Aucun lieu n’est à l’écran pour l’instant.'}
        </p>
        <ObjetsDuPion outils={etat.outils ?? []} lampesUv={lampesUv(etat.objets)} places={placesPortees(etat)} jeton={jeton} api={API} />
      </div>
    )
  }

  return (
    <div className="m-vue m-vue-pion">
      {/* À la tablette en paysage, deux colonnes : le plan à gauche, les
          objets et le disque à droite. Au téléphone, ces deux boîtes
          s'effacent (`display: contents`) et tout se suit. */}
      <div className="m-pion-plan">
      <section className="m-lieu-courant">
        <div>
          <span className="m-eyebrow">Lieu courant</span>
          <div className="m-lieu-nom">{etat.lieu.nom}</div>
        </div>
        {/* Approcher la carte de son pion d'un geste, sans pincer ni chercher. */}
        {mien ? (
          <button className="m-zoom-pion" onClick={zoomerSurMonPion} title="Agrandir la carte autour de ton pion">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4.5 4.5M11 8.5v5M8.5 11h5" />
            </svg>
            Mon pion
          </button>
        ) : null}
      </section>

      <div
        className="m-plan"
        ref={cadre}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          doigts.current.set(e.pointerId, localPlan(e))
          aBouge.current = doigts.current.size > 1
          reprendreZoom(vueRef.current)
        }}
        onPointerMove={(e) => {
          if (!doigts.current.has(e.pointerId) || !departZoom.current) return
          doigts.current.set(e.pointerId, localPlan(e))
          const pts = [...doigts.current.values()]
          const d = departZoom.current
          if (pts.length > 1) {
            const milieu = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
            const ecart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
            const s = (d.vue.s * ecart) / Math.max(1, d.ecart)
            /* Le point de la carte qui était sous les doigts y reste. */
            const cx = (d.milieu.x - d.vue.x) / d.vue.s
            const cy = (d.milieu.y - d.vue.y) / d.vue.s
            setVue(bornerZoom(s, milieu.x - cx * s, milieu.y - cy * s))
            aBouge.current = true
          } else {
            const dx = pts[0].x - d.milieu.x
            const dy = pts[0].y - d.milieu.y
            if (Math.hypot(dx, dy) > 8) aBouge.current = true
            if (d.vue.s > 1 && aBouge.current) setVue(bornerZoom(d.vue.s, d.vue.x + dx, d.vue.y + dy))
          }
        }}
        onPointerUp={(e) => {
          doigts.current.delete(e.pointerId)
          /* Une tape franche, sans glisser ni pincer : un point montré à la table. */
          if (doigts.current.size === 0 && !aBouge.current && !etat.spectateur) tapoter(e)
          reprendreZoom(vueRef.current)
        }}
        onPointerCancel={(e) => {
          doigts.current.delete(e.pointerId)
          reprendreZoom(vueRef.current)
        }}
        style={{
          aspectRatio: nat ? `${nat.w} / ${nat.h}` : '16 / 10',
          ['--ratio' as string]: nat ? nat.w / nat.h : 1.6
        }}
      >
        {vue.s > 1 ? (
          <button
            className="m-plan-entier"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => setVue({ s: 1, x: 0, y: 0 })}
          >
            Carte entière
          </button>
        ) : null}
        <div
          className="m-plan-zoom"
          ref={zoom}
          /* `--k` défait l'agrandissement sur les pions : la carte grossit, eux
             gardent leur taille à l'écran — ils rétrécissent sur la carte. */
          style={
            vue.s > 1
              ? { transform: `translate(${vue.x}px, ${vue.y}px) scale(${vue.s})`, ['--k' as string]: 1 / vue.s }
              : undefined
          }
        >
        {/* La carte se lit maintenant au lieu de s'effacer : l'ombre ne laisse
            voir que ce que son personnage voit, alors il peut la regarder. */}
        {planVu && !couvert ? (
          <img className="m-plan-fond" src={API + planVu.src} alt="" draggable={false} />
        ) : null}
        {/* Les murs abattus : le plan redessiné là où ils étaient, sous l'ombre. */}
        {calque && nat ? <Breches ouvertures={calque.ouvertures} w={nat.w} h={nat.h} prefixe={API} /> : null}
        {portes.length && nat ? (
          <svg
            className="m-portes"
            viewBox={`0 0 ${nat.w} ${nat.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {portes.map(({ o, a, b }) => {
              /* Le viewBox est en pixels de la carte : le trait se règle sur elle. */
              const trait = Math.max(nat.w, nat.h) * 0.007
              const ouverte = porteFranchissable(o)
              return (
                <line
                  key={o.id}
                  className={ouverte ? 'ouverte' : o.verrouillee ? 'verrou' : 'fermee'}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  strokeWidth={trait}
                  strokeDasharray={ouverte ? `${trait} ${trait * 1.6}` : undefined}
                />
              )
            })}
          </svg>
        ) : null}
        {/* Les objets trouvés, posés sur le plan : sous l'ombre, comme à l'écran
            de la table — ce qu'on ne voit pas d'ici reste dans le noir. */}
        {calque?.objets?.length && nat ? (
          <svg
            className="m-objets"
            viewBox={`0 0 ${nat.w} ${nat.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {calque.objets.map((o) => {
              const r = Math.max(nat.w, nat.h) * 0.008
              /* Un appareil : dessiné en HTML par-dessus (voir plus bas). */
              if (o.outil) return null
              return (
                <g key={o.id} transform={`translate(${o.x * nat.w} ${o.y * nat.h})`}>
                  {/* Son image s'il en a une (en HTML, plus bas) ; sinon le losange. */}
                  {o.image ? null : <path d={`M0 ${-r}L${r} 0L0 ${r}L${-r} 0Z`} strokeWidth={r * 0.25} />}
                  <text
                    y={o.image ? r * 2.9 : r * 1.4}
                    textAnchor="middle"
                    dominantBaseline="hanging"
                    fontSize={r * 1.6}
                    strokeWidth={r * 0.4}
                  >
                    {o.qte > 1 ? `${o.nom} ×${o.qte}` : o.nom}
                  </text>
                </g>
              )
            })}
          </svg>
        ) : null}
        {/*
          * Les images des objets et les appareils, en HTML posé sur la carte
          * plutôt que dans le SVG : Safari (iPad, iPhone) n'affiche pas un
          * `foreignObject` dès que la page a des calques d'affichage ou un
          * zoom — les objets posés disparaissaient du plan. Toujours sous
          * l'ombre : ce qu'on ne voit pas d'ici reste dans le noir.
          */}
        {calque?.objets?.length && nat && largeurPlan ? (
          <div className="m-objets-html" aria-hidden="true">
            {calque.objets.map((o) => {
              /* Les tailles du SVG, en pixels du plan, ramenées à l'écran. */
              const px = largeurPlan / nat.w
              const r = Math.max(nat.w, nat.h) * 0.008 * px
              const ou = { left: `${o.x * 100}%`, top: `${o.y * 100}%` }
              if (o.outil) {
                const a = etat.appareilsPoses?.find((x) => x.placementId === o.id)
                return (
                  <div key={o.id} className="m-objet-pose" style={ou}>
                    <AppareilSurPlan
                      outil={o.outil}
                      valeur={a?.valeur ?? 0}
                      allume={a?.allume ?? false}
                      taille={r * 6}
                      couleur={o.couleur}
                    />
                  </div>
                )
              }
              if (!o.image) return null
              return (
                <div key={o.id} className="m-objet-pose" style={{ ...ou, width: r * 5.2, height: r * 5.2 }}>
                  <div className="m-objet-img">
                    <Visage url={API + o.image} cadre={o.cadre ?? null} />
                  </div>
                </div>
              )
            })}
          </div>
        ) : null}
        {calque?.murs.length && nat && !etat.jour ? (
          <div className="m-ombre">
            {OMBRE_SANS_FLOU ? (
              <OmbreToile calque={calque} yeux={yeux} w={nat.w} h={nat.h} />
            ) : (
              <OmbreFigee calque={calque} yeux={yeux} w={nat.w} h={nat.h} />
            )}
          </div>
        ) : null}
        {/* Le cône des lampes UV allumées, par-dessus l'ombre. */}
        {faisceaux.length && nat ? (
          <svg
            className="m-objets m-faisceaux-uv"
            viewBox={`0 0 ${nat.w} ${nat.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {faisceaux.map((pts, i) => (
              <polygon key={i} points={pts} />
            ))}
          </svg>
        ) : null}
        {/* Les empreintes UV révélées, dans le faisceau des lampes UV seulement. */}
        {faisceaux.length && calque?.empreintes?.length && nat ? (
          <svg
            className="m-objets m-empreintes"
            viewBox={`0 0 ${nat.w} ${nat.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <clipPath id={clipUv}>
                {faisceaux.map((pts, i) => (
                  <polygon key={i} points={pts} />
                ))}
              </clipPath>
            </defs>
            <g clipPath={`url(#${clipUv})`}>
              {calque.empreintes.map((e) => {
                const c = Math.max(e.taille * nat.w, nat.w * 0.02)
                return (
                  <image
                    key={e.id}
                    className={`m-empreinte${e.flou ? ' flou' : ''}`}
                    href={API + e.url}
                    x={e.x * nat.w - c / 2}
                    y={e.y * nat.h - c / 2}
                    width={c}
                    height={c}
                    transform={orientationSvg(e, e.x * nat.w, e.y * nat.h)}
                    preserveAspectRatio="xMidYMid meet"
                  />
                )
              })}
            </g>
          </svg>
        ) : null}
        {/* Le nom des pièces que le MJ montre : par-dessus l'ombre, comme à
            l'écran de la table — il a choisi de le dire. */}
        {calque?.pieces?.length && nat ? (
          <svg
            className="m-objets m-pieces"
            viewBox={`0 0 ${nat.w} ${nat.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {calque.pieces.map((p) => {
              const r = Math.max(nat.w, nat.h) * 0.008
              /* Le nom tient dans sa pièce : un couloir l'écrit plus petit. */
              const taille = p.l && p.h ? tailleDuNom(p.nom, !!p.vertical, p.l * nat.w, p.h * nat.h, r * 2.2) : r * 2.2
              return (
                <text
                  key={p.id}
                  x={p.x * nat.w}
                  y={p.y * nat.h}
                  transform={p.vertical ? `rotate(-90 ${p.x * nat.w} ${p.y * nat.h})` : undefined}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={taille}
                  strokeWidth={taille * 0.23}
                >
                  {p.nom}
                </text>
              )
            })}
          </svg>
        ) : null}
        <Pings pings={ondes} />
        {bute ? (
          <p className="m-bute" role="status">
            {bute}
          </p>
        ) : null}
        {etat.pions.filter((p) => !horsDeVue.has(p.id)).map((p) => {
          const q = p.mien ? pose : { x: p.x, y: p.y, cap: p.rotation }
          return (
            <div
              key={p.id}
              className={`m-pion c-${p.color}${p.mien ? ' m-mien' : ''}${
                p.etat ? ` ${p.etat}` : ''
              }${p.id === etat.pionEnJeuId ? ' m-en-jeu' : ''}${enPoint ? ' m-point' : ''}`}
              style={{
                left: `${q.x * 100}%`,
                top: `${q.y * 100}%`,
                ['--cap' as string]: `${q.cap}deg`,
                ['--d' as string]: `${pionDiam}px`
              }}
              title={p.etat ? `${p.label} — ${p.etat === 'ko' ? 'inconscient' : 'blessé'}` : p.label}
            >
              {enPoint ? null : p.url ? <Visage url={API + p.url} cadre={p.cadre} /> : p.initials}
              {/* Le nez dit de quel côté il regarde. Le sien le porte toujours,
                  les autres seulement quand ils sont tournés — comme à la table. */}
              {p.characterId != null && (p.mien || q.cap) ? <span className="m-nez" /> : null}
            </div>
          )
        })}
        </div>
        {couvert || redessine ? (
          <div className={`m-plan-attente${couvert ? ' couvre' : ''}`} role="status">
            <span className="m-plan-roue" aria-hidden="true" />
            {couvert ? 'Le plan arrive…' : 'Le plan se redessine…'}
          </div>
        ) : null}
        {/* Hors de l'agrandissement : le bouton garde sa taille sous le pouce. */}
        {porteProche ? (
          <button
            className="m-porte-btn"
            disabled={porteEnVol}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={() => void basculerPorte(porteProche)}
          >
            {porteProche.ouverte ? 'Fermer la porte' : 'Ouvrir la porte'}
          </button>
        ) : null}
        {etat.passage && mien && !etat.spectateur && !immobile ? (
          <div
            className="m-passage"
            role="alertdialog"
            aria-label={etat.passage.question}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            <span>{etat.passage.question}</span>
            <button disabled={passageEnVol} onClick={() => void repondrePassage(etat.passage!.id, true)}>
              Oui
            </button>
            <button className="non" disabled={passageEnVol} onClick={() => void repondrePassage(etat.passage!.id, false)}>
              Non
            </button>
          </div>
        ) : null}
        {/* Son pion arrive près du camion : l'inventaire s'ouvre d'un toucher.
            Posé sur la carte, il ne pousse pas les flèches sous le doigt. */}
        {onSac && !etat.spectateur ? (
          <div className="m-pres" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
            {procheInv.length ? (
              <button className="m-inv-pres" onClick={onSac}>
                {procheInv.map((i) => i.nom).join(', ')} <b>Ouvrir ›</b>
              </button>
            ) : null}
            {/* Le meuble devant lui : demander à le fouiller, puis le rouvrir à volonté. */}
            {(mien ? (etat.fouilles ?? []) : []).map((f) =>
              f.etat === 'possible' ? (
                <button
                  key={f.id}
                  className="m-inv-pres a-fouiller"
                  disabled={fouilleEnVol}
                  onClick={() => void demanderFouille(f.id)}
                >
                  Fouiller <b>{f.nom}</b>
                </button>
              ) : (
                <span key={f.id} className={`m-inv-pres a-fouiller ${f.etat}`} role="status">
                  {f.etat === 'attente' ? 'Le maître du jeu décide…' : 'Pas maintenant'} <b>{f.nom}</b>
                </span>
              )
            )}
            {dejaFouilles.map((i) => (
              <button key={i.id} className="m-inv-pres" onClick={() => onFouille?.(i.id)}>
                {i.nom} <b>{i.contenu.length ? 'Ouvrir ›' : 'vide ›'}</b>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {refus ? <ErreurCopiable message={refus} /> : null}
      </div>

      <div className="m-pion-cote">
      <ObjetsDuPion
        outils={etat.outils ?? []}
        lampesUv={lampesUv(etat.objets)}
        places={placesPortees(etat)}
        empreintes={empreintesUv}
        jeton={jeton}
        api={API}
        aPortee={aPortee}
        onRamasser={(id) => void ramasserAppareil(id)}
        paroles={etat.paroles ?? []}
      />

      {etat.spectateur ? (
        <p className="m-note">Spectateur : tu suis le plan, sans bouger de pion ni montrer de point.</p>
      ) : mien ? (
        <>
          <div className="m-pupitre">
            <RosesFleches
              classe="m-rf"
              /* Le joueur sur un PC : ses touches fléchées et son pavé numérique. */
              clavier
              onPas={marcher}
              onPousser={pousserLibre}
              onTourner={tourner}
              fermees={voies.fermees}
              toutGrise={!mien || immobile}
              cap={pose.cap}
            />
          </div>
        </>
      ) : (
        <p className="m-note">
          Tapote deux fois pour montrer un point. Ton pion, lui, n’est pas sur ce lieu.
        </p>
      )}

      {regardes.length ? (
        <section className="m-regardes">
          <span className="m-eyebrow">Sous vos yeux</span>
          <div className="m-regardes-liste">
            {regardes.map(({ p, par }) => (
              <div key={p.id} className={`m-regarde c-${p.color}`}>
                {p.url ? (
                  /* Un toucher agrandit l'image entière, non recadrée. */
                  <button
                    className="m-regarde-img"
                    aria-label={`Agrandir l’image de ${p.label || 'ce PNJ'}`}
                    onClick={() => setZoomPnj({ url: API + p.url, nom: p.label || 'Inconnu', par })}
                  >
                    <Visage url={API + p.url} cadre={p.cadre} alt={p.label} />
                  </button>
                ) : (
                  <span className="m-regarde-img">{p.initials}</span>
                )}
                <span className="m-regarde-texte">
                  <b>{p.label || 'Inconnu'}</b>
                  <span>regardé par {par.join(', ')}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      </div>

      {zoomPnj ? (
        <button className="m-zoom-pnj" onClick={() => setZoomPnj(null)} aria-label="Fermer l’image">
          <img src={zoomPnj.url} alt={zoomPnj.nom} />
          <span className="m-zoom-pnj-nom">
            <b>{zoomPnj.nom}</b>
            <span>regardé par {zoomPnj.par.join(', ')} · touche pour fermer</span>
          </span>
        </button>
      ) : null}
    </div>
  )
}

/* ---------------- l'icône de l'application ---------------- */

/**
 * L'écran du maître lui-même : trois volets pliés, vus de biais.
 *
 * Elle remplace le nom écrit en toutes lettres — sur un téléphone, une image
 * se reconnaît d'un coup d'œil là où un titre se lit, et le joueur n'ouvre pas
 * cette page pour savoir comment elle s'appelle. Le nom reste, pour qui écoute
 * la page plutôt que de la regarder.
 */
function IconeApp({ taille = 76 }: { taille?: number }): JSX.Element {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 512 512"
      role="img"
      aria-label="Écran du Maître"
    >
      <defs>
        <linearGradient id="ic-encre" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="512">
          <stop offset="0" stopColor="#182126" />
          <stop offset="1" stopColor="#0a1013" />
        </linearGradient>
        <linearGradient
          id="ic-laiton"
          gradientUnits="userSpaceOnUse"
          x1="88"
          y1="154"
          x2="232"
          y2="380"
        >
          <stop offset="0" stopColor="#f0d193" />
          <stop offset="1" stopColor="#c2913a" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="96" fill="url(#ic-encre)" />
      <path d="M88 142 L232 174 L232 186 L88 154 Z" fill="#f4dcae" />
      <path d="M88 154 L232 186 L232 380 L88 322 Z" fill="url(#ic-laiton)" />
      <path d="M232 174 L348 146 L348 158 L232 186 Z" fill="#a8813a" />
      <path d="M232 186 L348 158 L348 328 L232 380 Z" fill="#6d5220" />
      <path d="M348 146 L424 164 L424 176 L348 158 Z" fill="#e0c07a" />
      <path d="M348 158 L424 176 L424 360 L348 328 Z" fill="#a8813a" />
      <path d="M105 209 L215 239 L215 249 L105 218 Z" fill="#8a6a2a" opacity="0.85" />
      <path d="M105 235 L215 268 L215 278 L105 243 Z" fill="#8a6a2a" opacity="0.85" />
      <path d="M105 260 L215 297 L215 306 L105 269 Z" fill="#8a6a2a" opacity="0.85" />
    </svg>
  )
}

/* ---------------- utilitaires ---------------- */

export const teinte = (c: string | null): React.CSSProperties =>
  ({
    ['--pion-ring' as string]: `var(--${c ?? 'neutral'})`,
    ['--pion-fill' as string]: `var(--${c ?? 'neutral'}-wash)`
  }) as React.CSSProperties

function initiales(nom: string): string {
  return nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase() ?? '')
    .join('')
}

/** Un nom en clair se réduit à trois lettres quand la fiche n'a pas d'abrégé. */
const abrege = (label: string): string => label.slice(0, 3).toUpperCase()
