import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'
import { cheminIcone } from './icone'
import { getPion, initialsOf, listPionsVus, pionSize } from './db/repos/pions'
import { listJoueurs, listTemplates } from './db/repos/characters'
import { getItem } from './db/repos/library'
import { getPlace } from './db/repos/places'
import { getSon } from './db/repos/sons'
import { dansLeLieu, planDe } from './db/repos/echelle'
import { mediaUrl } from './vault'
// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// import { readdirSync } from 'node:fs'
// import { campaignRoot } from './library'
// import { groupesDePhotos, musiquesDuDossier } from '@shared/photosDecompte'
import { COLLAGE_CELLS, ENCART_NEUF, jaugeSanite } from '@shared/types'
import type { FenetreChasse } from '@shared/parole'
import type {
  AudioState,
  CollageCell,
  DisplayState,
  Frame,
  Pointer,
  ScreenInfo,
  Transition,
  Encart,
  FenetreImage,
  JaugeVue,
  JoueurVu,
  SlidePayload,
  TextOverlay,
  MobilePing,
  CarteCompetence,
  DeSurTable,
  AnnonceSm
} from '@shared/types'
import type { AppareilChasse } from '@shared/chasse'

const BLACK: SlidePayload = { type: 'black' }

const state: DisplayState = {
  tour: null,
  slide: BLACK,
  slots: [BLACK, BLACK],
  liveSlot: 0,
  transition: null,
  previous: null,
  frozen: false,
  frozenView: null,
  fondVoile: 'noir',
  calqueRev: 0,
  pionLabels: true,
  pionsEnPause: false,
  horloge: { on: false, secondes: false },
  // EN COMMENTAIRE — décompte de minuit (Nouvel An)
  // nouvelAn: {
    // on: true,
    // essai: null,
    // ferme: null,
    // photos: [],
    // musiques: { decompte: null, minuit: null, apres: null },
    // finMinuit: null
  // },
  vision: 'regards',
  pionPv: false,
  encart: ENCART_NEUF,
  fenetres: [],
  joueurs: [],
  audio: {
    itemId: null,
    url: null,
    title: null,
    playing: false,
    loop: true,
    volume: 0.35,
    sonId: null,
    fondu: 2
  },
  outputDisplayId: null,
  playerOpen: false,
  qr: null,
  placeId: null,
  carteDuLieu: null,
  pions: [],
  pionSize: 6,
  focusPionId: null,
  pointer: null,
  des: [],
  annoncesSm: []
}

let playerWindow: BrowserWindow | null = null
let mjWindow: BrowserWindow | null = null

export function bindMjWindow(w: BrowserWindow): void {
  mjWindow = w
}

/* ---------------- écrans ---------------- */

export function listScreens(): ScreenInfo[] {
  const primary = screen.getPrimaryDisplay()
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: d.label || `Écran ${i + 1}`,
    // On annonce la résolution physique : c'est celle que l'utilisateur reconnaît.
    width: Math.round(d.size.width * d.scaleFactor),
    height: Math.round(d.size.height * d.scaleFactor),
    primary: d.id === primary.id,
    scaleFactor: d.scaleFactor
  }))
}

/** Écran de diffusion : celui choisi, sinon le premier écran secondaire, sinon le principal. */
function targetDisplay(): Electron.Display {
  const all = screen.getAllDisplays()
  if (state.outputDisplayId != null) {
    const found = all.find((d) => d.id === state.outputDisplayId)
    if (found) return found
  }
  const primary = screen.getPrimaryDisplay()
  return all.find((d) => d.id !== primary.id) ?? primary
}

/**
 * Les proportions de l'écran des joueurs. Les pions y sont posés en fractions
 * de ce cadre, pas de la carte (voir `pionVersCarte` dans Slide.tsx) : qui
 * veut les situer sur le plan doit les connaître.
 */
export function ratioEcran(): number {
  const { width, height } = targetDisplay().size
  return width > 0 && height > 0 ? width / height : 16 / 9
}

export function setOutput(displayId: number | null): DisplayState {
  state.outputDisplayId = displayId
  if (playerWindow && !playerWindow.isDestroyed()) {
    const d = targetDisplay()
    playerWindow.setFullScreen(false)
    playerWindow.setBounds(d.bounds)
    playerWindow.setFullScreen(true)
  }
  broadcast()
  return state
}

/* ---------------- fenêtre joueurs ---------------- */

function playerUrl(): { url?: string; file?: string } {
  if (process.env.ELECTRON_RENDERER_URL) {
    return { url: `${process.env.ELECTRON_RENDERER_URL}/player.html` }
  }
  return { file: join(__dirname, '../renderer/player.html') }
}

export function openPlayer(): DisplayState {
  if (playerWindow && !playerWindow.isDestroyed()) {
    playerWindow.show()
    playerWindow.focus()
    state.playerOpen = true
    broadcast()
    return state
  }

  const d = targetDisplay()
  playerWindow = new BrowserWindow({
    x: d.bounds.x,
    y: d.bounds.y,
    width: d.bounds.width,
    height: d.bounds.height,
    frame: false,
    fullscreen: true,
    backgroundColor: '#040708',
    autoHideMenuBar: true,
    title: 'Écran joueurs',
    icon: cheminIcone(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      backgroundThrottling: false
    }
  })

  playerWindow.setMenuBarVisibility(false)
  // Le curseur n'a rien à faire sur l'écran des joueurs.
  playerWindow.webContents.on('did-finish-load', () => {
    playerWindow?.webContents.insertCSS('*{cursor:none !important}')
    broadcast()
  })
  playerWindow.on('closed', () => {
    playerWindow = null
    state.playerOpen = false
    broadcast()
  })

  const target = playerUrl()
  if (target.url) playerWindow.loadURL(target.url)
  else playerWindow.loadFile(target.file!)

  state.playerOpen = true
  return state
}

export function closePlayer(): DisplayState {
  if (playerWindow && !playerWindow.isDestroyed()) playerWindow.close()
  playerWindow = null
  state.playerOpen = false
  broadcast()
  return state
}

export function togglePlayer(): DisplayState {
  return state.playerOpen ? closePlayer() : openPlayer()
}

/* ---------------- diffusion ---------------- */

export function getState(): DisplayState {
  return state
}

/** L'emplacement libre : celui qui n'est pas à l'antenne. */
const idle = (): 0 | 1 => (state.liveSlot === 0 ? 1 : 0)

function sync(): void {
  state.slide = state.slots[state.liveSlot]
}

/**
 * Les textes posés sur un emplacement lui survivent : ils décrivent l'écran
 * qu'on compose, pas l'image qui s'y trouve à cet instant. On feuillette les
 * cartes, les cartouches restent ; seul « Supprimer » les enlève.
 */
function garderTextes(neuf: SlidePayload, avant: SlidePayload): SlidePayload {
  return avant.texts?.length ? { ...neuf, texts: avant.texts } : neuf
}

/**
 * La carte du lieu, sous l'apparence qu'il montre : la nuit, l'incendie.
 *
 * Seule l'adresse de l'image change. `itemId` reste celui de la carte, et
 * c'est lui qui dit aux écrans où poser pions, murs et brouillard — une autre
 * apparence n'est pas une autre image, c'est la même pièce sous un autre jour.
 */
function habiller(slide: SlidePayload, placeId: number | null): SlidePayload {
  if (slide.type !== 'image') return slide
  const plan = placeId != null ? getPlace(planDe(placeId)) : null
  const montree =
    plan && plan.mapItemId === slide.itemId
      ? plan.apparences.find((a) => a.id === plan.apparenceId)
      : undefined
  const url = montree ? mediaUrl(getItem(montree.itemId)?.relPath ?? null) : null
  if (montree && url) return { ...slide, url, apparence: montree.id }
  if (slide.apparence == null) return slide
  /* Elle portait une apparence qui n'a plus cours : la carte revient. */
  const carte = mediaUrl(getItem(slide.itemId)?.relPath ?? null)
  const { apparence: _, ...nue } = slide
  return carte ? { ...nue, url: carte } : nue
}

/** Une apparence choisie, retirée, renommée : les deux emplacements la suivent. */
export function rehabiller(): DisplayState {
  for (const i of [0, 1] as const) state.slots[i] = habiller(state.slots[i], state.placeId)
  if (!state.frozen) sync()
  broadcast()
  return state
}

/** Envoie tout de suite à l'écran, sans passer par la préparation. */
export function show(slide: SlidePayload): DisplayState {
  if (state.frozen) return state
  /* D'une présentation à l'autre, on garde en mémoire ce qui était là avant
     la première : c'est là qu'« Arrêter » doit ramener. */
  const enchaine = ECRANS_A_PART.has(slide.type) && ECRANS_A_PART.has(state.slide.type)
  if (slide.type !== 'black' && !enchaine) state.previous = state.slide
  state.slots[state.liveSlot] = garderTextes(
    habiller(slide, state.placeId),
    state.slots[state.liveSlot]
  )
  sync()
  broadcast()
  return state
}

/**
 * Les écrans qu'on pose par-dessus la partie et qu'on retire ensuite : la
 * présentation d'un joueur, l'attente d'avant séance. Les arrêter rend ce
 * qui était là avant le premier d'entre eux.
 */
const ECRANS_A_PART = new Set<SlidePayload['type']>(['presentation', 'attente', 'preparation', 'statistiques'])

/** Retire la présentation d'un joueur ou l'attente : l'écran revient à ce qu'il montrait avant. */
export function arreterPresentation(): DisplayState {
  if (state.frozen || !ECRANS_A_PART.has(state.slide.type)) return state
  state.slots[state.liveSlot] = state.previous ?? BLACK
  state.previous = null
  sync()
  broadcast()
  return state
}

/** Pose une image dans une case du collage à l'écran, ou la vide. Le Paravent n'a plus qu'un visuel : le direct. */
export function prepareCell(index: number, cell: CollageCell | null): DisplayState {
  const cur = state.slots[state.liveSlot]
  if (cur.type !== 'collage') {
    state.slots[state.liveSlot] = garderTextes(
      !cell
        ? { type: 'black' }
        : cell.kind === 'image'
          ? { type: 'image', itemId: cell.itemId, url: cell.url, title: cell.title }
          : { type: 'collage', layout: '1', cells: [cell] },
      cur
    )
  } else {
    const n = COLLAGE_CELLS[cur.layout]
    // Une case hors de la disposition n'existe pas : on ne l'invente pas.
    if (!Number.isInteger(index) || index < 0 || index >= n) return state
    const cells = Array.from({ length: n }, (_, i) => cur.cells[i] ?? null)
    cells[index] = cell
    state.slots[state.liveSlot] = { ...cur, cells }
  }
  sync()
  broadcast()
  return state
}

/**
 * Écrire dans une case du collage à l'écran : la légende sous une image,
 * ou le texte d'une case qui n'en porte pas.
 *
 * Les deux passent par la même porte parce qu'ils posent le même problème :
 * on écrit lettre à lettre, et l'écran des joueurs ne doit pas voir la phrase
 * se composer. La temporisation est du côté de la régie, comme pour les textes
 * libres ; ici on ne fait que ranger ce qui arrive.
 */
export function ecrireCase(
  index: number,
  quoi: { caption?: string } | { texte: string; color?: string }
): DisplayState {
  const cur = state.slots[state.liveSlot]
  if (cur.type !== 'collage') return state
  const n = COLLAGE_CELLS[cur.layout]
  if (!Number.isInteger(index) || index < 0 || index >= n) return state

  const cells = Array.from({ length: n }, (_, i) => cur.cells[i] ?? null)
  const c = cells[index]

  if ('texte' in quoi) {
    /* Écrire dans une case remplace ce qu'elle portait : une image et un texte
       dans la même case, ce seraient deux cases. Vider le texte vide la case.
       La couleur se garde d'une frappe à l'autre : on la choisit une fois. */
    const encre = quoi.color ?? (c?.kind === 'texte' ? c.color : undefined)
    cells[index] = quoi.texte.trim() ? { kind: 'texte', texte: quoi.texte, color: encre } : null
  } else {
    // Une légende sans image n'a rien à légender.
    if (c?.kind !== 'image') return state
    cells[index] = { ...c, caption: quoi.caption }
  }

  state.slots[state.liveSlot] = { ...cur, cells }
  sync()
  broadcast()
  return state
}

/** Recadre une image à l'écran : celle d'une case du collage, ou l'image plein écran. */
export function frameImage(cell: number | null, frame: Frame): DisplayState {
  const which = state.liveSlot
  const cur = state.slots[which]

  if (cur.type === 'collage' && cell != null) {
    const cells = [...cur.cells]
    const c = cells[cell]
    // Une case de texte n'a pas d'image à recadrer.
    if (!c || c.kind !== 'image') return state
    cells[cell] = { ...c, frame }
    state.slots[which] = { ...cur, cells }
  } else if (cur.type === 'image' || cur.type === 'video') {
    // Une vidéo se recadre comme une image : même cadre, mêmes gestes.
    state.slots[which] = { ...cur, frame }
  } else {
    return state
  }

  sync()
  broadcast()
  return state
}

/**
 * Remplace les textes de l'écran. Le Paravent envoie toujours la liste
 * entière : ajouter, modifier, déplacer et supprimer passent par le même
 * appel, et l'ordre d'empilement est celui de la liste.
 */
export function setTexts(texts: TextOverlay[]): DisplayState {
  const which = state.liveSlot
  const cur = state.slots[which]

  if (texts.length) {
    state.slots[which] = { ...cur, texts }
  } else {
    const copie = { ...cur }
    delete copie.texts
    state.slots[which] = copie
  }

  sync()
  broadcast()
  return state
}

let transitionSeq = 1

/**
 * Le Paravent n'a plus qu'un visuel : le direct. Montrer une image ou un lieu,
 * c'est l'envoyer tout de suite aux joueurs, dans la manière choisie.
 *
 * Les deux emplacements restent, mais pour la fenêtre joueurs seulement : il
 * lui faut l'image d'avant et celle d'après pour enchaîner en fondu. On pose la
 * nouvelle dans l'emplacement libre — **nue**, sans les textes que cet
 * emplacement portait deux bascules plus tôt — puis on bascule.
 *
 * `placeId` : le lieu qui prend la scène avec cette image (ses pions arrivent
 * en même temps qu'elle) ; `undefined` laisse le lieu en scène où il est.
 *
 * Le gel n'arrête rien ici : il tient au seuil de `broadcast`. On réarrange
 * figé, et les joueurs découvrent le tout au dégel.
 */
export function passerEnDirect(
  slide: SlidePayload,
  placeId: number | null | undefined,
  ms: number,
  mode: Transition
): DisplayState {
  const lieu = placeId === undefined ? state.placeId : placeId
  if (!ECRANS_A_PART.has(state.slide.type)) state.previous = state.slide
  state.slots[idle()] = habiller(slide, lieu)
  state.liveSlot = idle()
  state.transition = { id: transitionSeq++, ms, mode }
  sync()
  if (placeId !== undefined && placeId !== state.placeId) {
    state.placeId = placeId
    refreshPions()
    return state
  }
  broadcast()
  return state
}

export function blackout(): DisplayState {
  if (state.frozen) return state
  if (state.slide.type === 'black') {
    state.slots[state.liveSlot] = state.previous ?? BLACK
    state.previous = null
  } else {
    state.previous = state.slide
    state.slots[state.liveSlot] = BLACK
  }
  sync()
  broadcast()
  return state
}


/**
 * Gèle l'écran joueurs. Le gel ne se contente pas de refuser trois gestes :
 * il **ferme la porte de sortie**. On garde sous la main ce que les joueurs
 * voyaient à cet instant, pour que le moniteur du rail continue de dire vrai.
 */
export function setFrozen(on: boolean): DisplayState {
  state.frozen = on
  state.frozenView = on
    ? {
        slide: state.slide,
        pions: state.pions,
        pionSize: state.pionSize,
        focusPionId: state.focusPionId,
        fondVoile: state.fondVoile
      }
    : null
  broadcast()
  return state
}

/** Ombre des regards, ou plein jour : ce que la table voit d'une carte à murs. */
export function setVision(v: 'regards' | 'jour'): DisplayState {
  state.vision = v === 'jour' ? 'jour' : 'regards'
  broadcast()
  return state
}

/** Le nom du joueur sous son pion : à la table, tout le monde ne le connaît pas. */
export function setPionLabels(on: boolean): DisplayState {
  state.pionLabels = on
  broadcast()
  return state
}

/** Arrêter, ou rendre, les déplacements des joueurs depuis leurs téléphones. */
export function setPionsEnPause(on: boolean): DisplayState {
  state.pionsEnPause = on
  broadcast()
  return state
}

/** Le fond du voile noir, tel que la campagne le règle. */
export function setFondVoile(fond: DisplayState['fondVoile']): DisplayState {
  state.fondVoile = fond
  broadcast()
  return state
}

/** L'heure en haut à droite de l'écran des joueurs, et le choix des secondes. */
export function setHorloge(patch: Partial<DisplayState['horloge']>): DisplayState {
  state.horloge = { ...state.horloge, ...patch }
  broadcast()
  return state
}

// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// type DossierDuDecompte = Pick<DisplayState['nouvelAn'], 'photos' | 'musiques'>
// const DOSSIER_VIDE: DossierDuDecompte = { photos: [], musiques: { decompte: null, minuit: null, apres: null } }

// /**
 // * Le dossier « Décompte » à la racine de la campagne : ses photos rangées par
 // * numéro, ses deux musiques (`photosDecompte.ts`). Pas de dossier, rien.
 // */
// function lireDossierDuDecompte(): DossierDuDecompte {
  // const racine = campaignRoot()
  // if (!racine) return DOSSIER_VIDE
  // try {
    // const dossier = readdirSync(racine, { withFileTypes: true }).find(
      // (e) => e.isDirectory() && e.name.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase() === 'decompte'
    // )
    // if (!dossier) return DOSSIER_VIDE
    // const noms = readdirSync(join(racine, dossier.name))
    // const url = (nom: string | null): string | null => (nom ? mediaUrl(`${dossier.name}/${nom}`) : null)
    // const musiques = musiquesDuDossier(noms)
    // return {
      // photos: groupesDePhotos(noms).map((g) => g.map((nom) => url(nom)!)),
      // musiques: { decompte: url(musiques.decompte), minuit: url(musiques.minuit), apres: url(musiques.apres) }
    // }
  // } catch {
    // return DOSSIER_VIDE
  // }
// }

// /** Relit le dossier du décompte : à l'ouverture de la campagne. */
// export function relireDossierDuDecompte(): void {
  // state.nouvelAn = { ...state.nouvelAn, ...lireDossierDuDecompte() }
  // broadcast()
// }

// /** Le décompte du Nouvel An : la case, l'essai, la « Bonne année » fermée. */
// export function setNouvelAn(
  // patch: Partial<Omit<DisplayState['nouvelAn'], keyof DossierDuDecompte>>
// ): DisplayState {
  // state.nouvelAn = { ...state.nouvelAn, ...patch }
  // /* Un essai relit le dossier : une photo ajoutée se voit sans relancer. */
  // if (patch.essai != null) state.nouvelAn = { ...state.nouvelAn, ...lireDossierDuDecompte() }
  // broadcast()
  // return state
// }

export function setPionPv(on: boolean): DisplayState {
  state.pionPv = on
  refreshJoueurs()
  return state
}

/** Ce qu'on peut régler d'une fenêtre ; `devant` la ramène au premier plan. */
export type ReglageFenetre = Partial<Pick<FenetreImage, 'x' | 'y' | 'largeur'>> & { devant?: boolean }

/**
 * Pose une image en fenêtre par-dessus le direct. Une image n'a qu'une
 * fenêtre : la redemander ramène la sienne au premier plan. Une nouvelle se
 * pose en cascade sur la précédente, à sa taille, pour ne pas la cacher tout
 * à fait.
 */
export function ouvrirFenetre(itemId: number, grande = false, par?: FenetreImage['par']): DisplayState {
  const deja = state.fenetres.find((f) => f.itemId === itemId)
  if (deja) {
    state.fenetres = [...state.fenetres.filter((f) => f !== deja), deja]
    broadcast()
    return state
  }
  const it = getItem(itemId)
  const url = mediaUrl(it?.relPath ?? null)
  if (!it || it.kind !== 'image' || !url) return state
  const ratio = it.width && it.height ? it.width / it.height : 4 / 3
  const avant = state.fenetres[state.fenetres.length - 1]
  const decale = (v: number): number => (v + 0.05 > 0.85 ? 0.3 : v + 0.05)
  /* « Grande » : celle qu'on tend à la table depuis la Pochette — au centre,
     aussi grande que l'écran le permet sans en déborder. La hauteur suit la
     largeur au ratio de l'image ; on compte sur un écran en 16/9. */
  const ecran = 16 / 9
  state.fenetres = [
    ...state.fenetres,
    grande
      ? {
          itemId,
          url,
          title: it.title,
          x: 0.5,
          y: 0.5,
          largeur: Math.round(Math.min(70, (85 * ratio) / ecran)),
          ratio,
          ...(par ? { par } : {})
        }
      : {
          itemId,
          url,
          title: it.title,
          x: avant ? decale(avant.x) : 0.5,
          y: avant ? decale(avant.y) : 0.5,
          largeur: avant?.largeur ?? 30,
          ratio
        }
  ]
  broadcast()
  return state
}

/**
 * Un joueur montre à la table une image de sa pochette. Une seule par joueur :
 * la nouvelle prend la place de celle qu'il montrait. Rend `false` si l'image
 * est déjà à l'écran, montrée par un autre — on ne la lui prend pas.
 */
export function montrerDocument(itemId: number, par: NonNullable<FenetreImage['par']>): boolean {
  const deja = state.fenetres.find((f) => f.itemId === itemId)
  if (deja) return deja.par?.playerId === par.playerId
  const it = getItem(itemId)
  if (it?.kind !== 'image' || !mediaUrl(it.relPath)) return false
  state.fenetres = state.fenetres.filter((f) => f.par?.playerId !== par.playerId)
  ouvrirFenetre(itemId, true, par)
  return true
}

/** Le joueur retire l'image qu'il montrait — jamais celles du MJ ni d'un autre. */
export function retirerDocument(playerId: number): void {
  const reste = state.fenetres.filter((f) => f.par?.playerId !== playerId)
  if (reste.length === state.fenetres.length) return
  state.fenetres = reste
  broadcast()
}

/** Déplace, retaille ou ramène devant la fenêtre d'une image. */
export function reglerFenetre(itemId: number, patch: ReglageFenetre): DisplayState {
  const f = state.fenetres.find((x) => x.itemId === itemId)
  if (!f) return state
  const { devant, ...reste } = patch
  const neuve = { ...f, ...reste }
  const autres = state.fenetres.filter((x) => x !== f)
  state.fenetres = devant
    ? [...autres, neuve]
    : state.fenetres.map((x) => (x === f ? neuve : x))
  broadcast()
  return state
}

/** Ce que les outils qui parlent montrent à la table (`parole.ts`) ; `null` : rien. */
export function setFenetreChasse(f: FenetreChasse | null): void {
  if (JSON.stringify(f ?? null) === JSON.stringify(state.fenetreChasse ?? null)) return
  state.fenetreChasse = f
  broadcast()
}

/** Ferme la fenêtre d'une image ; sans image, les ferme toutes. */
export function fermerFenetre(itemId?: number): DisplayState {
  if (!state.fenetres.length) return state
  state.fenetres = itemId === undefined ? [] : state.fenetres.filter((f) => f.itemId !== itemId)
  broadcast()
  return state
}

export function setEncart(patch: Partial<Encart>): DisplayState {
  state.encart = { ...state.encart, ...patch }
  refreshJoueurs()
  return state
}

/**
 * Relit les personnages joueurs pour l'écran. À rappeler après tout ce qui
 * touche une fiche — un point de vie perdu doit se voir tout de suite.
 *
 * Les points de vie viennent de la **première jauge du gabarit** : c'est la
 * convention des trois gabarits livrés, et elle évite d'inventer un champ
 * « c'est celle-ci la vie » que personne ne penserait à remplir.
 */
export function refreshJoueurs(): DisplayState {
  const gabarits = listTemplates()
  /* Les personnages **joueurs**, et eux seuls : un PNJ a la même fiche et le
     même pion, mais il n'a rien à faire dans l'encart de la table. */
  state.joueurs = listJoueurs().map((c): JoueurVu => {
    const spec = gabarits.find((t) => t.id === c.templateId)?.spec
    const jauges = spec?.gauges ?? []
    const vue = (g: (typeof jauges)[number] | undefined): JaugeVue | null => {
      if (!g) return null
      const j = c.data.gauges[g.key]
      return j ? { key: g.key, value: j.value, max: j.max, label: g.label } : null
    }
    /* C'est la fiche de campagne qui dit laquelle est la santé mentale ; un
       gabarit qui n'en a pas — D&D — n'affiche simplement pas de cerveau. */
    const portrait = c.portraitItemId != null ? getItem(c.portraitItemId) : null
    return {
      id: c.id,
      name: c.name,
      color: c.color,
      url: mediaUrl(portrait?.relPath ?? null),
      cadre: portrait ? c.portraitCadre : null,
      initials: initialsOf(c.name),
      pv: vue(jauges[0]),
      sm: vue(spec ? jaugeSanite(spec, jauges) : undefined)
    }
  })
  broadcast()
  return state
}

export function setAudio(patch: Partial<AudioState>): DisplayState {
  state.audio = { ...state.audio, extinction: undefined, ...patch }
  broadcast()
  return state
}


/* ---------------- lieu en scène et pions ---------------- */

/** Le lieu porte les pions : en changer, c'est changer de plateau. */
export function setPlace(placeId: number | null): DisplayState {
  state.placeId = placeId
  refreshPions()
  return state
}

/**
 * La carte d'un lieu vient de changer d'image (rognée, redressée, remplacée).
 *
 * Ses pions ont été recalés sur la nouvelle : un emplacement qui montrait
 * l'ancienne la reçoit à son tour, sans quoi les jetons tomberaient à côté —
 * et, la carte n'étant plus la même, ils ne s'y poseraient plus du tout.
 */
export function carteRemplacee(
  placeId: number,
  ancienne: number,
  neuve: SlidePayload,
  /** La même carte redessinée, aux mêmes proportions : le cadrage tient, l'écran continue. */
  continuer = false
): void {
  if (state.placeId !== placeId) return
  for (const i of [0, 1] as const) {
    const s = state.slots[i]
    if ((s.type === 'image' || s.type === 'video') && s.itemId === ancienne)
      state.slots[i] = garderTextes(
        continuer && s.type === 'image' && neuve.type === 'image'
          ? { ...neuve, ...(s.frame ? { frame: s.frame } : {}), suite: s.suite ?? s.itemId }
          : neuve,
        s
      )
  }
  if (!state.frozen) sync()
  refreshPions()
}

/**
 * Suivre un pion — ou lâcher celui qu'on suivait.
 *
 * On ne vérifie pas ici qu'il existe : le MJ le désigne depuis un jeton qu'il
 * a sous les yeux. C'est en le perdant de vue que la consigne tombe.
 */
export function setFocusPion(id: number | null): DisplayState {
  state.focusPionId = id
  broadcast()
  return state
}

/**
 * Qui veut savoir qu'un pion a bougé, ou que le lieu a changé : la régie du
 * son, qui fait partir les sons posés, et les outils de chasse, qui suivent
 * leur porteur. Des rappels plutôt que des imports — ils dépendent de
 * l'écran, pas l'inverse.
 */
const apresPions: ((placeId: number | null) => void)[] = []
export function ecouterPions(f: (placeId: number | null) => void): void {
  apresPions.push(f)
}

/**
 * Les outils de chasse, tels que le moteur les a calculés la dernière fois —
 * les appareils posés n'y sont que s'ils sont trouvés : le moteur fait ce
 * tri, comme `objetsVus`. L'écran n'en garde que ceux du lieu à l'écran ; le
 * filtre est refait à chaque changement de lieu, sans attendre le moteur.
 */
let appareils: AppareilChasse[] = []
function chasseDuLieu(): DisplayState['chasse'] {
  const ici = state.placeId
  if (ici == null) return []
  return appareils
    .filter((a) => a.ou === 'lieu' && a.placeId != null && dansLeLieu(a.placeId, ici))
    .map((a) => ({ placementId: a.placementId, outil: a.outil, valeur: a.valeur, allume: a.allume }))
}

/**
 * Le moteur des outils de chasse a recalculé : la table relit ce qu'affichent
 * les appareils posés. `diffuser = false` quand une diffusion suit de toute
 * façon (un pas de pion) : l'état change, il partira avec elle.
 */
export function chasseABouge(a: AppareilChasse[], diffuser = true): void {
  appareils = a
  state.chasse = chasseDuLieu()
  if (diffuser) broadcast()
}

/** À rappeler après toute modification de pions : l'état vit ici, pas ailleurs. */
export function refreshPions(): DisplayState {
  /* Les pions vus, et eux seuls. Un pion caché n'entre pas dans l'état de
     diffusion : ni la fenêtre joueurs ni les téléphones ne peuvent donc
     l'afficher, et le moniteur du rail continue de dire vrai. La Régie et le
     Pupitre, eux, travaillent sur `pions:of`, qui les rend tous. */
  state.pions = listPionsVus(state.placeId)
  state.pionSize = pionSize(state.placeId)
  /* Relue ici, là où passe tout changement de lieu : c'est sur elle seule
     que les écrans posent les pions et l'ombre. */
  state.carteDuLieu = state.placeId != null ? (getPlace(state.placeId)?.mapItemId ?? null) : null
  /*
   * On ne suit que ce qui est encore là. Le pion retiré, ou resté dans le lieu
   * d'avant, lâche la caméra : mieux vaut un plan large qu'un écran zoomé sur
   * un absent. Un pion seulement caché aux joueurs, lui, reste suivi — on le
   * cherche donc dans la table et non dans `state.pions`, qui ne garde que les
   * pions vus. Suivre une ombre qui approche est un plan, pas un accident.
   */
  if (state.focusPionId != null) {
    const suivi = getPion(state.focusPionId)
    if (!suivi || suivi.placeId !== state.placeId) state.focusPionId = null
  }
  for (const f of apresPions) f(state.placeId)
  state.chasse = chasseDuLieu()
  broadcast()
  return state
}

/**
 * Le pointeur ne passe pas par l'état complet : il bouge des dizaines de fois
 * par seconde, on ne va pas rediffuser toute la régie à chaque frémissement.
 */
export function setPointer(p: Pointer | null): void {
  state.pointer = p
  /* Le pointeur a son propre canal : il lui faut donc sa propre porte fermée. */
  for (const w of [mjWindow, state.frozen ? null : playerWindow]) {
    if (w && !w.isDestroyed()) w.webContents.send('display:pointer', p)
  }
}

/* ---------------- diffusion de l'état ---------------- */

/**
 * Ce qu'on prévient après chaque diffusion, en plus des fenêtres : les
 * téléphones des joueurs. C'est un abonnement plutôt qu'un appel direct —
 * `mobile` a besoin de `display`, l'inverse ferait un cercle.
 */
let apres: (() => void) | null = null
export function onBroadcast(f: () => void): void {
  apres = f
}

/**
 * Une lampe ou une porte vient de changer : l'écran des joueurs doit relire.
 *
 * On ne pousse pas le calque lui-même — on dit seulement qu'il a bougé, et
 * chaque fenêtre va le rechercher. Un entier suffit à réveiller tout le monde.
 */
export function calqueABouge(): void {
  state.calqueRev++
  for (const f of apresCalque) f()
  broadcast()
}

/** Ceux qui veulent savoir qu'une porte, une lampe ou une empreinte a bougé. */
const apresCalque: (() => void)[] = []
export function ecouterCalque(f: () => void): void {
  apresCalque.push(f)
}

/**
 * Ce qui recalcule les tours vus des joueurs. Comme `apres`, c'est un
 * abonnement : `tours` a besoin de `display`, l'inverse ferait un cercle.
 *
 * On le recalcule à chaque diffusion, et non seulement quand le MJ touche aux
 * tours : le halo suit un pion, et le pion peut changer de lieu, se cacher ou
 * disparaître sans que les tours en sachent rien.
 */
let calculTour: (() => DisplayState['tour']) | null = null
export function onCalculTour(f: () => DisplayState['tour']): void {
  calculTour = f
}

/** Un message pour la seule fenêtre du MJ — ce que les joueurs ne doivent pas recevoir. */
export function versMj(canal: string, charge: unknown): void {
  if (mjWindow && !mjWindow.isDestroyed()) mjWindow.webContents.send(canal, charge)
}

/**
 * La musique d'attente part avec l'attente, quel que soit le geste qui la
 * retire : « Arrêter l'attente », une image envoyée par-dessus, une bascule.
 * Si le MJ a lancé une autre ambiance entre-temps, on n'y touche pas.
 */
let musiqueAttente: number | null = null
function suivreMusiqueAttente(): void {
  const m = state.slide.type === 'attente' ? state.slide.musique ?? null : null
  const a = state.audio
  if (musiqueAttente != null && m !== musiqueAttente && a.sonId === musiqueAttente && a.playing)
    state.audio = { ...a, playing: false, extinction: getSon(musiqueAttente)?.fonduSortie ?? 2 }
  musiqueAttente = m
}

export function broadcast(): void {
  suivreMusiqueAttente()
  state.tour = calculTour?.() ?? null
  const payload = JSON.parse(JSON.stringify(state)) as DisplayState
  /*
   * Le gel se tient ici, au seuil, et non dans chaque fonction : c'est le seul
   * endroit qu'on ne peut pas oublier. Avant, `swap`, `blackout` et le fondu
   * se gardaient eux-mêmes, mais un pion déplacé, un lieu diffusé, un texte
   * écrit ou le pointeur passaient quand même — le gel n'en était pas un.
   */
  for (const w of [mjWindow, state.frozen ? null : playerWindow]) {
    if (w && !w.isDestroyed()) w.webContents.send('display:state', payload)
  }
  /* Les portables suivent : ils montrent le lieu réellement à l'écran, pions
     compris, et doivent donc changer en même temps que lui. */
  apres?.()
}

/**
 * Tendre le QR d'appairage aux joueurs, ou le retirer.
 *
 * Il se pose par-dessus la diapositive en cours sans la remplacer : la scène
 * reste où elle en était, et le code s'efface sans avoir rien coûté. Écran
 * gelé, il n'arrive pas — comme le reste, et c'est bien le sens du gel.
 */
export function setQr(qr: DisplayState['qr']): DisplayState {
  state.qr = qr
  broadcast()
  return state
}

/**
 * Un d20 lancé depuis un téléphone tombe au centre de l'écran de la table.
 * Plusieurs jets coup sur coup s'alignent côte à côte ; le MJ les retire.
 */
let suiteDes = 0
export function poserDe(d: Omit<DeSurTable, 'id'>): DeSurTable {
  const de = { ...d, id: ++suiteDes }
  state.des = [...state.des, de]
  broadcast()
  return de
}

/**
 * Un gain ou une perte de santé mentale, annoncé à la table comme un dé :
 * au centre de l'écran, jusqu'au « Vu » du MJ.
 */
let suiteAnnonces = 0
export function annoncerSm(a: Omit<AnnonceSm, 'id'>): AnnonceSm {
  const annonce = { ...a, id: ++suiteAnnonces }
  state.annoncesSm = [...(state.annoncesSm ?? []), annonce]
  broadcast()
  return annonce
}

/** « Vu » : retire cette annonce, ou toutes sans identifiant. */
export function retirerAnnonceSm(id?: number): DisplayState {
  state.annoncesSm = id == null ? [] : (state.annoncesSm ?? []).filter((a) => a.id !== id)
  broadcast()
  return state
}

/**
 * Un joueur montre une fiche compétence à la table. Une seule par joueur : la
 * nouvelle prend la place de celle qu'il montrait.
 */
let suiteCartes = 0
export function montrerCompetence(c: Omit<CarteCompetence, 'id'>): CarteCompetence {
  const carte = { ...c, id: ++suiteCartes }
  state.cartesCompetence = [...(state.cartesCompetence ?? []).filter((x) => x.playerId !== c.playerId), carte]
  broadcast()
  return carte
}

/** Retirer une fiche compétence de l'écran : par son numéro, par son joueur, ou toutes. */
export function retirerCompetence(par?: { id?: number; playerId?: number }): DisplayState {
  const avant = state.cartesCompetence ?? []
  state.cartesCompetence =
    par?.id != null
      ? avant.filter((x) => x.id !== par.id)
      : par?.playerId != null
        ? avant.filter((x) => x.playerId !== par.playerId)
        : []
  broadcast()
  return state
}

/** « Vu » : retire ce dé de l'écran de la table, ou tous sans identifiant. */
export function retirerDe(id?: number): DisplayState {
  state.des = id == null ? [] : state.des.filter((d) => d.id !== id)
  broadcast()
  return state
}

/**
 * Envoie une onde aux deux écrans. Comme le pointeur, elle ne traverse pas le
 * gel : ce que les joueurs voient pendant un gel est ce qu'ils voyaient avant.
 */
export function sendPing(p: MobilePing): void {
  for (const w of [mjWindow, state.frozen ? null : playerWindow]) {
    if (w && !w.isDestroyed()) w.webContents.send('display:ping', p)
  }
}

/** Rebranche la fenêtre joueurs quand l'utilisateur débranche ou rebranche un écran. */
export function watchScreens(): void {
  const relocate = (): void => {
    if (playerWindow && !playerWindow.isDestroyed()) {
      const d = targetDisplay()
      playerWindow.setFullScreen(false)
      playerWindow.setBounds(d.bounds)
      playerWindow.setFullScreen(true)
    }
    if (mjWindow && !mjWindow.isDestroyed()) mjWindow.webContents.send('display:screens', listScreens())
  }
  screen.on('display-added', relocate)
  screen.on('display-removed', relocate)
  screen.on('display-metrics-changed', relocate)
}
