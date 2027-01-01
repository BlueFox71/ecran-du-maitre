import { BrowserWindow, app, clipboard, dialog, ipcMain, nativeImage, powerMonitor, shell } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { activeCampaignId, activeSessionId, dataRoot, getDb, isDbOpen } from '../db'
import * as lib from '../db/repos/library'
import * as places from '../db/repos/places'
import { meublesConstruits } from '../db/repos/construction'
import * as echelle from '../db/repos/echelle'
import { DIRECTIONS, faireUnPas, marcherLibrement, voiesOuvertes, type Direction } from '@shared/fleches'
import { arreterVol, enVol } from '../pionsEnVol'
import * as ouvertures from '../db/repos/ouvertures'
import * as lumieres from '../db/repos/lumieres'
import * as timeline from '../db/repos/timeline'
import * as trame from '../db/repos/trame'
import { synchroniserArborescencesBientot } from '../arborescenceTexte'
import { ecrireGuide } from '../guideEcriture'
import * as fiche from '../db/repos/ficheLieu'
import * as chars from '../db/repos/characters'
import * as players from '../db/repos/players'
import * as carnet from '../carnet'
import * as mobile from '../mobile'
import * as wow from '../wow'
import * as wowFiches from '../wowFiches'
import type { EffetFicheWow, EnvoiWow, MajFicheWow, ObjetFicheWow, Regles } from '@shared/wow'
import * as projet from '../project'
import * as annexes from '../db/repos/annexes'
import * as smEvenements from '../db/repos/smEvenements'
import * as tablesDes from '../db/repos/tablesDes'
import * as pochette from '../db/repos/pochette'
import * as importSeance from '../db/repos/importSeance'
import * as mots from '../db/repos/mots'
import * as annotations from '../db/repos/annotations'
import * as surlignage from '../db/repos/surlignage'
import * as objets from '../db/repos/objets'
import * as murs from '../db/repos/murs'
import * as planConstruit from '../planConstruit'
import * as constructionAssets from '../constructionAssets'
import type { Cadre } from '@shared/construction'
import { modifOuvertureAutorisee, murVerrouille } from '@shared/synchro'
import * as reglages from '../db/repos/reglages'
import * as rolls from '../db/repos/rolls'
import * as pions from '../db/repos/pions'
import * as display from '../display'
import * as bruitages from '../bruitages'
import * as tours from '../tours'
import * as voix from '../voix'
import * as tarot from '../db/repos/tarot'
import * as carnetChasse from '../db/repos/carnetChasse'
import * as parole from '../parole'
import type { TextePrepare } from '@shared/parole'
import type { CarnetVu, GenreCarnet, OutilIndice } from '@shared/carnetChasse'
import * as prepa from '../preparation'
import * as regieSon from '../sons'
import * as chasse from '../chasse'
import * as sons from '../db/repos/sons'
import * as passages from '../db/repos/passages'
import * as empreintesRepo from '../db/repos/empreintes'
import * as empreintes from '../empreintes'
import * as galerieUv from '../empreintesGalerie'
import { poserAuDepart } from '../passages'
import * as defaire from '../defaire'
import * as fsLib from '../library'
import { MARQUE } from '@shared/dossierDeLApp'
import * as examen from '../examen'
import * as lieuxTexte from '../lieuxTexte'
import { synchroniserPnjBientot } from '../pnjTexte'
import { mediaUrl, profilDir, vignetteUrl } from '../vault'
import { IMPORTABLE, IMAGE_EXT, VIDEO_EXT, AUDIO_EXT } from '../kinds'
import { lireCampagne, type Brut } from '@shared/reglages'
import { monnaiesActives } from '@shared/monnaies'
import { apresLeCombat, apresUnTour, type Modif } from '@shared/modifs'
import { lancerMj, noterJet } from '../jetDuPerso'
import { reinitialiser } from '../reinitialiser'
import type { AnnonceSm, ChoixReinit, DisplayState, EffetSurEntite, ImportChoix } from '@shared/types'
import type { Cible, Plage } from '@shared/surlignage'
import { estFenetreSuivie, zoomer } from '../zoom'
import { basculerModePortable, modePortable } from '../modePortable'
import type { Demarche } from '@shared/bruitages'

/** Des bonus ont vieilli tout seuls : la fiche du MJ et les téléphones relisent. */
function modifsVieillis(): void {
  display.versMj('characters:relus', null)
  mobile.broadcast()
}
import type { Ambiance } from '@shared/ambiance'
import type {
  Astre,
  ExamenFait,
  Frame,
  Item,
  ItemFilter,
  MotSecret,
  ProjectInfo,
  SlidePayload,
  PointMur,
  TextOverlay,
  Transition,
  StatsEcran
} from '@shared/types'

/**
 * Ajoute à chaque élément renvoyé les deux URL servies par le protocole jdr:// :
 * le fichier lui-même, et sa vignette quand l'examen en a gravé une. Un élément
 * sans vignette rend `poster: null` — c'est à l'interface de retomber sur
 * l'image entière, ou sur rien.
 */
function withUrl<T extends { relPath: string | null }>(
  o: T
): T & { url: string | null; poster: string | null } {
  const id = (o as { id?: number }).id
  const thumbAt = (o as { thumbAt?: string | null }).thumbAt ?? null
  return {
    ...o,
    url: mediaUrl(o.relPath),
    poster: id != null ? vignetteUrl(id, thumbAt) : null
  }
}
function withUrls(items: Item[]): (Item & { url: string | null; poster: string | null })[] {
  return items.map(withUrl)
}

export function registerIpc(): void {
  const on = <A extends unknown[], R>(channel: string, fn: (...args: A) => R): void => {
    /* Ce qu'un échange de préparation écrit en base devient un pas de Ctrl+Z. */
    ipcMain.handle(channel, (_e, ...args) => {
      /* Ce qui touche un lieu — murs, portes, terrain, image, échelle, un pas
         défait — fait relire leurs plans aux outils de chasse : avant le geste
         (il recalcule souvent lui-même), et après. */
      const lieuTouche = /^(construction|murs|ouvertures|places|defaire|seance):/.test(channel)
      if (lieuTouche) chasse.plansChanges()
      const r = defaire.envelopper(channel, () => fn(...(args as A)))
      if (lieuTouche) chasse.plansChanges()
      /* Un lieu retouché (ou défait) : son fichier texte suit. */
      /* Les murs aussi : une coupe fait naître un lieu (voir recalerPieces). */
      if (/^(places|defaire|timeline|fiche|murs):/.test(channel)) lieuxTexte.synchroniserBientot()
      /* Un PNJ retouché, ou la fiche de campagne : son fichier suit. */
      if (/^(characters|templates|sheet|defaire|project):/.test(channel)) synchroniserPnjBientot()
      /* L'arborescence aussi, qui nomme lieux, moments et PNJ dans son fichier. */
      if (/^(trame|places|defaire|timeline|characters):/.test(channel)) synchroniserArborescencesBientot()
      return r
    })
  }

  /** Les étages dont les pièces attendent la fin d'un geste pour se recaler. */
  const piecesEnAttente = new Set<number>()

  /* ---------------- défaire, refaire ---------------- */

  /* Après un pas rejoué, l'écran des joueurs relit ce qui a pu bouger sous
     lui : les murs d'un lieu, les fiches des joueurs. */
  const apresPas = (libelle: string | null): string | null => {
    if (libelle) {
      display.refreshJoueurs()
      /* Des pions rendus — ceux qu'une réinitialisation avait retirés — reviennent à l'écran. */
      display.refreshPions()
      display.calqueABouge()
      /* Une apparence rendue ou reprise : la carte à l'écran la suit. */
      display.rehabiller()
      /* Un onglet de la Pochette rendu : les téléphones le retrouvent. */
      mobile.broadcast()
      /* Une zone de chasse défaite : les appareils relisent le plan. */
      chasse.plansChanges()
      chasse.recalculer()
    }
    return libelle
  }
  on('defaire:defaire', () => apresPas(defaire.defaire()))
  on('defaire:refaire', () => apresPas(defaire.refaire()))
  on('defaire:etat', () => defaire.etat())
  on('defaire:ouvrirGroupe', () => defaire.ouvrirGroupe())
  on('defaire:fermerGroupe', () => {
    /* Les pièces attendaient la fin du geste : on les recale avant de le
       fermer, et sous un canal suivi, pour que le recalage en fasse partie. */
    const enAttente = [...piecesEnAttente]
    piecesEnAttente.clear()
    for (const id of enAttente) defaire.envelopper('murs:recaler', () => piecesSuivent(id))
    defaire.fermerGroupe()
  })

  /* ---------------- application ---------------- */

  on('app:info', () => ({
    version: app.getVersion(),
    dataRoot: dataRoot(),
    campaign: isDbOpen()
      ? getDb().prepare(`SELECT id, name, system FROM campaign WHERE id = ?`).get(activeCampaignId())
      : null
  }))
  /* Le panneau d'émojis du système (Windows + point) : il écrit dans le
     champ qui a la main, comme si on l'avait ouvert au clavier. */
  on('app:emojis', () => app.showEmojiPanel())
  /* Secondes sans souris ni clavier, sur tout le PC et pas notre seule fenêtre. */
  on('app:inactif', () => powerMonitor.getSystemIdleTime())

  /* La Spirit Box : les voix de Windows, et le texte du MJ prononcé en WAV
     (hors ligne). Pas de pas de Ctrl+Z : rien n'est écrit en base. */
  ipcMain.handle('spirit:voix', () => voix.voixInstallees())
  ipcMain.handle('spirit:parler', (_e, texte: string, nomVoix: string | null, debit: number) =>
    voix.parler(texte, nomVoix, debit)
  )
  /* Les outils qui parlent, en jeu : ce que le MJ leur fait dire ou écrire,
     où il fait glisser la goutte, ce qu'il montre à la table. Le jeu, pas la
     préparation : rien de tout ceci ne se défait d'un Ctrl+Z. */
  ipcMain.handle('parole:dire', (_e, objetId: number, texte: string) => parole.dire(objetId, texte))
  ipcMain.handle('parole:ecrire', (_e, objetId: number, t: TextePrepare) => parole.ecrire(objetId, t))
  ipcMain.handle('parole:viser', (_e, objetId: number, caseId: string) => parole.viser(objetId, caseId))
  ipcMain.handle('parole:montrer', (_e, f: { sorte: 'livre' | 'planche'; objetId: number } | null) => parole.montrer(f))
  ipcMain.handle('parole:tarot', (_e, arcane: string, texte: string) => parole.tirerTarot(arcane, texte))
  ipcMain.handle('parole:retirerTarot', () => parole.retirerTarot())
  ipcMain.handle('parole:table', () => parole.fenetreDeLaTable())
  ipcMain.handle('parole:pages', (_e, objetId: number) => parole.pagesDe(objetId))

  /*
   * Le portrait du MJ, pris n'importe où sur le disque. Il suit le maître du
   * jeu d'une campagne à l'autre, comme le reste de son profil : on en garde
   * une copie sous les données de l'application, servie en `jdr://profil/`.
   * Le nom porte l'heure, pour qu'aucun écran ne garde l'ancienne en cache.
   */
  on('profil:portraitMj', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const res = await dialog.showOpenDialog(win, {
      title: 'Ton portrait de MJ',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: IMAGE_EXT }]
    })
    const source = res.canceled ? null : res.filePaths[0]
    if (!source) return null
    const dossier = profilDir()
    if (existsSync(dossier))
      for (const f of readdirSync(dossier)) rmSync(join(dossier, f), { force: true })
    else mkdirSync(dossier, { recursive: true })
    const nom = `portrait-${Date.now()}${extname(source).toLowerCase()}`
    copyFileSync(source, join(dossier, nom))
    return `jdr://profil/${nom}`
  })
  on('app:openDataFolder', () => shell.openPath(dataRoot()))

  /**
   * Les gestes de la barre de menus qui ne regardent pas la campagne.
   *
   * Ils appartiennent à la fenêtre, pas à l'interface : couper, coller,
   * recharger et le zoom sont des ordres du navigateur, et le renderer n'a
   * pas le droit de se les donner à lui-même. Le menu natif d'Electron les
   * tient toujours pour le clavier ; celui-ci est pour la souris.
   */
  on('app:commande', (nom: string) => {
    const w = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const wc = w?.webContents
    if (!wc) return
    switch (nom) {
      case 'annuler': wc.undo(); break
      case 'retablir': wc.redo(); break
      case 'couper': wc.cut(); break
      case 'copier': wc.copy(); break
      case 'coller': wc.paste(); break
      case 'recharger': wc.reload(); break
      case 'outils': wc.toggleDevTools(); break
      // La fenêtre du MJ ajuste son zoom à l'écran : on règle la préférence, pas le zoom brut.
      case 'zoomPlus': if (estFenetreSuivie(w)) zoomer('plus'); else wc.setZoomLevel(Math.min(4, wc.getZoomLevel() + 0.5)); break
      case 'zoomMoins': if (estFenetreSuivie(w)) zoomer('moins'); else wc.setZoomLevel(Math.max(-4, wc.getZoomLevel() - 0.5)); break
      case 'zoomNormal': if (estFenetreSuivie(w)) zoomer('normal'); else wc.setZoomLevel(0); break
      case 'quitter': app.quit(); break
    }
  })

  // Menu Mode développeur : la fenêtre du MJ à la taille du portable. Null une fois installé : pas de menu.
  on('app:modePortable', () => (app.isPackaged ? null : modePortable()))
  on('app:basculerModePortable', () => basculerModePortable())

  /* ---------------- les réglages ---------------- */

  /*
   * Deux magasins, deux canaux. Chaque geste rend la pile entière plutôt que
   * la ligne qu'on vient d'écrire : c'est l'idiome de la maison, et l'interface
   * n'a alors jamais à recoudre un objet qu'elle tient en mémoire.
   */
  on('reglages:campagne', () => reglages.tous())
  on('reglages:poserCampagne', (cle: string, valeur: string | null) => {
    const brut = reglages.poser(cle, valeur)
    const lus = lireCampagne(brut)
    /* Quelques réglages ne se contentent pas d'être écrits : ils font bouger
       quelque chose tout de suite, sinon il faudrait rouvrir la campagne. */
    if (cle === 'sortie.ecran') display.setOutput(lus.sortieEcran)
    if (cle === 'voile.fond') display.setFondVoile(lus.voileFond)
    if (cle === 'murs.angle') display.calqueABouge()
    /* Les téléphones lisent la bourse dans ces monnaies, et le fond de leur sac. */
    if (cle === 'monnaies' || cle === 'sac.capacite') mobile.broadcast()
    return brut
  })
  on('reglages:poste', () => carnet.reglagesPoste())
  on('reglages:poserPoste', async (cle: string, valeur: string | null) => {
    const brut = carnet.poserReglagePoste(cle, valeur)
    /* Changer de port ou d'adresse, c'est déménager le serveur : on le
       referme et on le rouvre, les téléphones appairés se retrouvent seuls. */
    if (cle === 'portable.port' || cle === 'portable.adresse') await mobile.reconfigurer()
    return brut
  })

  /* ---------------- World of Warcraft : le pont avec l'Aventure ---------------- */

  /* Rien de tout cela n'écrit dans la base : le jeu tient ses propres fiches,
     dans son dossier de données. */
  on('wow:etat', () => wow.etat())
  on('wow:demarrer', () => wow.demarrer())
  on('wow:table', () => wow.table())
  on('wow:envoyer', (ids: string[], quoi: EnvoiWow) => wow.envoyer(ids, quoi))
  on('wow:qr', (url: string) => wow.qr(url))
  /* L'adresse d'une page du jeu, que l'Écran montre dans sa fenêtre. */
  on('wow:adresse', (page: string) => {
    if (!['Arbre-de-talents.html', 'Editeur-de-cartes.html'].includes(page)) return null
    return wow.adresseLocale(page)
  })
  on('wow:fenetreJoueur', (joueur: string) => wow.fenetreJoueur(joueur))
  on('wow:simulateur', (publier: boolean) => wow.simulateur(!!publier))
  on('wow:quetes', () => wow.quetesPreparees())
  /* Les personnages créés dans l'Aventure, à associer à un joueur de l'Écran. */
  on('wow:aAssocier', () => wowFiches.aAssocier())
  on('wow:associer', (characterId: number, choix: { playerId?: number | null; nouveau?: string | null }) =>
    wowFiches.associer(characterId, choix)
  )
  /* La fiche d'un personnage WoW : son joueur de l'Aventure, et les effets que le MJ y pose ou retire. */
  on('wow:joueurDe', (characterId: number) => wowFiches.joueurDe(characterId))
  on('wow:effetFiche', (characterId: number, effet: EffetFicheWow) => wow.effetFiche(characterId, effet))
  /* Le niveau d'un personnage WoW : la fiche de l'Écran le décide, son Aventure suit. */
  on('wow:niveau', (characterId: number, niveau: number) => {
    const c = wowFiches.poserNiveau(characterId, niveau)
    if (c?.data.niveauWow) wow.pousserFiche(characterId, { niveau: c.data.niveauWow })
    return c
  })
  /* Armure, défense, initiative, résistances : réglées sur la fiche, l'Aventure suit. */
  on('wow:combat', (characterId: number, totaux: Record<string, number>) => {
    const propres = Object.fromEntries(
      Object.entries(totaux ?? {}).filter(([p, v]) => /^total\.(resist\.\w+|armure|defense|initiative)$/.test(p) && Number.isFinite(Number(v)))
    )
    const c = wowFiches.poserCombat(characterId, propres)
    if (c && Object.keys(propres).length) wow.pousserFiche(characterId, { totaux: propres })
    return c
  })
  on('wow:chercherObjets', (texte: string) => wow.chercherObjets(String(texte ?? '')))
  on('wow:objetFiche', (characterId: number, envoi: ObjetFicheWow) => wow.objetFiche(characterId, envoi))
  on('wow:ouvrirDonnees', async () => {
    await shell.openPath(wow.dossier())
    return true
  })
  on('wow:choisirDossier', async () => {
    const win = BrowserWindow.getFocusedWindow()
    const options = {
      title: 'Le dossier des données du jeu World of Warcraft (Sauvegardes, Images)',
      properties: ['openDirectory' as const, 'createDirectory' as const]
    }
    const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    const d = r.canceled ? null : r.filePaths[0]
    if (!d) return { ok: false, message: null }
    if (!wow.estDossierDonnees(d)) {
      /* Un dossier neuf devient un dossier de données vide : le jeu y écrira. */
      mkdirSync(join(d, 'Sauvegardes'), { recursive: true })
      mkdirSync(join(d, 'Images'), { recursive: true })
    }
    carnet.poserReglagePoste('wow.dossier', d)
    /* Le serveur passe sur ces données tout de suite. */
    await wow.demarrer()
    return { ok: true, message: null }
  })

  /* ---------------- l'examen des médias ---------------- */

  /* Ce que la fenêtre des paramètres montre du graveur, et le geste qui le
     relance en entier. */
  on('examen:etat', () => examen.etat())
  on('examen:tout', () => examen.toutRegraver())

  /* Trois canaux pour le graveur, et personne d'autre ne les appelle : voir
     `main/examen.ts` et `renderer/src/examen/main.ts`. */
  on('examen:suivant', () => examen.suivant())
  on('examen:fait', (f: ExamenFait) => examen.fait(f))
  on('examen:fini', () => examen.fini())

  /* ---------------- projets ---------------- */

  on('project:current', () => projet.currentProject())
  on('project:recents', () => carnet.recents())
  on('project:new', (regles?: Regles) => projet.promptNew(regles))
  on('project:open', () => projet.promptOpen())
  on('project:openPath', (dir: string): ProjectInfo | null =>
    dir === projet.currentDir() ? projet.currentProject() : projet.switchTo(dir)
  )

  on('project:update', (patch: { name?: string; system?: string | null }) =>
    projet.updateCampaign(patch)
  )
  on('project:reveal', () => {
    const dir = projet.currentDir()
    if (dir) void shell.openPath(dir)
  })
  on('project:forget', (dir: string) => carnet.forget(dir))

  /* ---------------- dossier de campagne ---------------- */

  on('library:root', () => fsLib.rootState())
  on('library:rescan', () => {
    fsLib.scan()
    return fsLib.rootState()
  })
  on('library:openRoot', () => fsLib.openFolderInExplorer(''))

  /* ---------------- dossiers ---------------- */

  on('folders:tree', () => {
    const { tree, orphans } = lib.folderTree()
    const decorate = (nodes: typeof tree): any =>
      nodes.map((n) => ({ ...n, items: withUrls(n.items), children: decorate(n.children) }))
    return { tree: decorate(tree), orphans: withUrls(orphans) }
  })
  on('folders:create', (parentRel: string, name: string) => fsLib.createFolder(parentRel, name))
  on('folders:assurer', (rel: string, icone: string | null) => fsLib.assurerDossier(rel, icone))
  on('folders:rename', (rel: string, name: string) => fsLib.renameEntry(rel, name))
  on('folders:move', (rel: string, destRel: string) => fsLib.moveEntry(rel, destRel))
  on('folders:trash', (rel: string) => fsLib.trashEntry(rel))
  on('folders:decor', (rel: string, icon: string | null, color: string | null) =>
    fsLib.setFolderDecor(rel, icon, color)
  )
  on('folders:reveal', (rel: string) => fsLib.openFolderInExplorer(rel))

  /**
   * Choisir un dossier de rangement dans l'explorateur, à l'intérieur de la
   * campagne. Hors de la campagne, le fichier ne serait plus suivi : on refuse
   * plutôt que de créer un document orphelin.
   */
  on('folders:choose', async (title?: string) => {
    const racine = fsLib.campaignRoot()
    if (!racine) return { rel: null, erreur: 'Aucun dossier de campagne lié.' }

    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const res = await dialog.showOpenDialog(win, {
      title: title ?? 'Où ranger ce document ?',
      defaultPath: racine,
      properties: ['openDirectory', 'createDirectory'],
      buttonLabel: 'Ranger ici'
    })
    const abs = res.canceled ? null : res.filePaths[0]
    if (!abs) return { rel: null, erreur: null }
    if (!fsLib.insideRoot(abs))
      return { rel: null, erreur: 'Ce dossier est hors de la campagne : le fichier ne serait pas suivi.' }
    return { rel: fsLib.relOf(abs), erreur: null }
  })

  /* ---------------- éléments ---------------- */

  on('items:list', (filter: ItemFilter) => withUrls(lib.listItems(filter ?? {})))
  on('items:get', (id: number) => {
    const it = lib.getItem(id)
    return it ? withUrl(it) : null
  })
  on('items:update', (id: number, patch: any) => {
    const it = lib.updateItem(id, patch)
    return it ? withUrl(it) : null
  })
  on('items:move', (rel: string, destRel: string) => fsLib.moveEntry(rel, destRel))
  on('items:rename', (rel: string, name: string) => fsLib.renameEntry(rel, name))
  on('items:trash', (rel: string) => fsLib.trashEntry(rel))
  on('items:reveal', (rel: string) => fsLib.revealEntry(rel))
  /* shell.openPath ouvre aussi bien un fichier qu'un dossier : avec le logiciel
     que Windows lui associe, et seulement dans le dossier de campagne. */
  on('items:openWith', (rel: string) => fsLib.openFolderInExplorer(rel))
  /* La page d'un PDF dont on tire sa vignette. Le dépôt efface la signature de
     l'examen ; c'est planifier() qui remet le graveur au travail. */
  on('items:thumbPage', (id: number, page: number) => {
    const it = lib.changerPageVignette(id, page)
    examen.planifier()
    return it ? withUrl(it) : null
  })

  /** Un document neuf, c'est un vrai fichier .html posé dans le dossier. */
  on('items:createDoc', (folderRel: string, title: string) => {
    const rel = fsLib.createDoc(folderRel, title)
    const it = lib.itemByPath(rel)
    return it ? withUrl(it) : null
  })

  /** Sélecteur de fichiers : la sélection est copiée dans le dossier choisi. */
  on('items:import', async (folderRel: string) => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const res = await dialog.showOpenDialog(win, {
      title: 'Copier des fichiers dans la campagne',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Tous les médias', extensions: IMPORTABLE },
        { name: 'Images', extensions: IMAGE_EXT },
        { name: 'Vidéos', extensions: VIDEO_EXT },
        { name: 'Sons', extensions: AUDIO_EXT },
        { name: 'Tous les fichiers', extensions: ['*'] }
      ]
    })
    if (res.canceled) return []
    const made = fsLib.importInto(folderRel ?? '', res.filePaths)
    return withUrls(made.map((r) => lib.itemByPath(r)).filter(Boolean) as Item[])
  })

  /** Une image collée (Ctrl+V) : elle devient un fichier PNG de la bibliothèque. */
  on('items:collerImage', (folderRel: string, nom: string, octets: Uint8Array, ext: string) => {
    const propre = /^\.(png|jpe?g|gif|webp|bmp)$/i.test(ext) ? ext.toLowerCase() : '.png'
    const rel = fsLib.importerOctets(folderRel ?? '', nom, propre, Buffer.from(octets))
    const it = lib.itemByPath(rel)
    return it ? withUrl(it) : null
  })

  /* ---------------- lieux ---------------- */

  on('places:list', () => places.listPlaces())
  on('places:ofSession', (sessionId: number) => places.listPlaces(sessionId))
  on('places:duplicate', (id: number) => places.duplicatePlace(id))
  on('places:get', (id: number) => places.getPlace(id))
  on('places:remove', (id: number) => places.removePlace(id))
  on('places:move', (id: number, parentId: number | null, beforeId: number | null) =>
    places.movePlace(id, parentId, beforeId)
  )
  on('places:etage', (id: number, tier: 'niveau' | 'lieu') => places.changerEtage(id, tier))
  /* Le lieu à l'écran suit sa carte : l'image affichée, et celle sur laquelle
     les écrans acceptent de poser les pions (`carteDuLieu`). */
  const carteChangee = (id: number, ancienne: number, neuve: number, continuer = false): void => {
    const slide = slideOf(neuve)
    if (slide) display.carteRemplacee(id, ancienne, slide, continuer)
  }
  /* Un lieu bâti se modifie dans la construction : son image n'est qu'un tirage de
     sa construction, la retoucher ici la ferait diverger de ses murs. */
  const refuserSiConstruit = (id: number): void => {
    if (places.getPlace(id)?.construit) throw new Error('Ce plan se modifie avec « Modifier la construction »')
  }
  on('places:upsert', (input: any) => {
    if (input?.id && input.mapItemId !== undefined) {
      const cur = places.getPlace(input.id)
      if (cur?.construit && input.mapItemId !== cur.mapItemId) refuserSiConstruit(input.id)
    }
    const p = places.upsertPlace(input)
    /* Seule la carte compte ici : une description tapée ne rediffuse rien. */
    if (p.id === display.getState().placeId && p.mapItemId !== display.getState().carteDuLieu)
      display.refreshPions()
    return p
  })
  on('places:rogner', (id: number, cadre: { x: number; y: number; w: number; h: number }) => {
    refuserSiConstruit(id)
    const p = places.getPlace(id)
    const item = p?.mapItemId ? lib.getItem(p.mapItemId) : null
    if (!p || !item?.relPath) throw new Error('Ce lieu n’a pas d’image à rogner')
    const rel = fsLib.rognerImage(item.relPath, cadre)
    const neuf = lib.itemByPath(rel)
    if (!neuf) throw new Error('L’image rognée n’a pas été retrouvée')
    places.recalerApresRognage(id, item.id, neuf.id, cadre)
    carteChangee(id, item.id, neuf.id)
    return places.getPlace(id)
  })
  /* Caler l'image sous les murs : elle ne change pas, ce sont les murs, les
     pions, les lampes et les repères qui se recalent — le même calcul qu'un
     rognage, sans nouvelle image. */
  on('places:caler', (id: number, cadre: { x: number; y: number; w: number; h: number }) => {
    refuserSiConstruit(id)
    const p = places.getPlace(id)
    if (!p?.mapItemId) throw new Error('Ce lieu n’a pas d’image à caler')
    places.recalerApresRognage(id, p.mapItemId, p.mapItemId, cadre)
    return places.getPlace(id)
  })
  /* Caler en tournant : l'interface a dessiné l'image telle qu'on l'a
     redressée — une copie, l'originale ne bouge pas. Le lieu la prend, et ce
     qui est posé se recale comme après un rognage : ça ne fait que
     s'agrandir, la rotation est déjà dans l'image. */
  on(
    'places:calerTourne',
    (id: number, octets: Uint8Array, jpeg: boolean, cadre: { x: number; y: number; w: number; h: number }) => {
      refuserSiConstruit(id)
      const p = places.getPlace(id)
      const item = p?.mapItemId ? lib.getItem(p.mapItemId) : null
      if (!p || !item?.relPath) throw new Error('Ce lieu n’a pas d’image à caler')
      const rel = fsLib.copieTournee(item.relPath, octets, jpeg)
      const neuf = lib.itemByPath(rel)
      if (!neuf) throw new Error('L’image tournée n’a pas été retrouvée')
      places.recalerApresRognage(id, item.id, neuf.id, cadre)
      carteChangee(id, item.id, neuf.id)
      return places.getPlace(id)
    }
  )
  /* Remplacer l'image d'un plan sans déformer ce qui est posé dessus : les
     pièces découpées et les niveaux qui la partagent suivent. */
  on('places:remplacerCarte', (id: number, nouvelle: number) => {
    refuserSiConstruit(id)
    const p = places.getPlace(id)
    if (!p) throw new Error('Lieu introuvable')
    const ancienne = p.mapItemId
    if (ancienne === nouvelle) return { place: p, pieces: 0 }
    /* Le niveau d'un bâtiment qui reçoit son image cesse d'être un morceau du
       plan d'en bas. */
    if (p.tier === 'niveau' && p.zone) places.setZone(id, null)
    const suivent = places
      .listPlaces()
      .filter((q) => q.parentId === id && q.zone && ancienne != null && q.mapItemId === ancienne).length
    if (ancienne == null) places.upsertPlace({ id, name: p.name, mapItemId: nouvelle })
    else
      places.recalerApresRognage(
        id,
        ancienne,
        nouvelle,
        places.cadrePourRemplacer(lib.getItem(ancienne), lib.getItem(nouvelle))
      )
    if (ancienne != null) carteChangee(id, ancienne, nouvelle)
    else display.refreshPions()
    return { place: places.getPlace(id), pieces: suivent }
  })
  on('places:zone', (id: number, zone: PointMur[] | null, ancre?: PointMur | null) =>
    places.setZone(id, zone, ancre)
  )
  on('places:regardPortee', (id: number, portee: number | null) =>
    places.setRegardPortee(id, portee)
  )
  on('places:lumGarde', (id: number, garde: boolean) => places.setLumGarde(id, garde))
  /* La case des paramètres : toutes les cartes de la campagne, et la table
     se redessine aussitôt. Rend le nombre de cartes qui ont changé. */
  on('places:lumGardePartout', (garde: boolean) => {
    const n = places.setLumGardePartout(garde)
    if (n) display.calqueABouge()
    return n
  })
  on('places:pieceUnique', (id: number, unique: boolean) => places.setPieceUnique(id, unique))
  on('places:epingleArrivees', (id: number, oui: boolean) => places.setEpingleArrivees(id, oui))
  /* Le nom d'une pièce sur le plan des joueurs : leurs écrans relisent le calque. */
  on('places:nomMontre', (id: number, oui: boolean) => {
    const p = places.setNomMontre(id, oui)
    display.calqueABouge()
    return p
  })
  on('places:nomVertical', (id: number, oui: boolean) => {
    const p = places.setNomVertical(id, oui)
    display.calqueABouge()
    return p
  })
  /* Le soleil ou la lune change ce que les joueurs voient : on le leur dit. */
  on('places:astre', (id: number, astre: Astre | null) => {
    const p = places.setAstre(id, astre)
    display.calqueABouge()
    return p
  })
  /* La teinte et le temps de la carte se voient chez les joueurs : on le leur dit. */
  on('places:ambiance', (id: number, a: Ambiance | null) => {
    const r = places.setAmbiance(id, a)
    display.calqueABouge()
    return r
  })
  on('places:lireAmbiance', (id: number) => places.ambianceDe(id))
  /* Le ciel d'un espace tombe sur tous ses lieux, celui à l'écran compris. */
  on('places:cielEspace', (id: number, astre: Astre | null) => {
    const p = places.setCiel(id, astre)
    display.calqueABouge()
    return p
  })
  on('places:ciel', (id: number) => places.cielDe(id))
  on('places:nord', (id: number, nord: number) => {
    const c = places.setNord(id, nord)
    display.calqueABouge()
    return c
  })
  on('places:ouvLargeur', (id: number, largeur: number | null) =>
    places.setOuvLargeur(id, largeur)
  )
  on('places:seen', (id: number, seen: boolean) => places.setSeen(id, seen))
  /* Les apparences de la carte : l'écran suit tout de suite, au direct comme
     en préparation, et les téléphones avec lui. */
  on('places:ajouterApparence', (placeId: number, itemId: number, nom: string) => {
    refuserSiConstruit(placeId)
    return places.ajouterApparence(placeId, itemId, nom)
  })
  on('places:attacherImage', (placeId: number, itemId: number) => places.attacherImage(placeId, itemId))
  on('places:detacherImage', (placeId: number, itemId: number) => places.detacherImage(placeId, itemId))
  on('places:renommerApparence', (id: number, nom: string) => places.renommerApparence(id, nom))
  on('places:retirerApparence', (id: number) => {
    places.retirerApparence(id)
    display.rehabiller()
  })
  on('places:choisirApparence', (placeId: number, apparenceId: number | null) => {
    const p = places.choisirApparence(placeId, apparenceId)
    display.rehabiller()
    return p
  })

  /* ---------------- annotations d'un lieu ---------------- */
  /* Aucun de ces canaux ne touche `display` : c'est ce qui garantit que les
     annotations ne peuvent pas partir vers la fenêtre des joueurs. */

  on('annotations:of', (placeId: number | null) => annotations.listAnnotations(placeId))
  on('annotations:counts', () => annotations.annotationCounts())
  on('annotations:add', (input: any) => annotations.addAnnotation(input))
  on('annotations:update', (id: number, patch: any) => annotations.updateAnnotation(id, patch))
  on('annotations:move', (id: number, x: number, y: number) =>
    annotations.moveAnnotation(id, x, y)
  )
  on('annotations:remove', (id: number) => annotations.removeAnnotation(id))

  /* ---------------- surligneur du Paravent ---------------- */
  /* Pas de `display` non plus : le surlignage reste au MJ. Suivi par le défaire. */

  on('surlignage:liste', () => surlignage.listSurlignages())
  on('surlignage:remplacer', (changes: { cible: Cible; plages: Plage[] }[]) => surlignage.remplacer(changes))
  on('surlignage:effacer', (cibles: Cible[]) => surlignage.effacer(cibles))

  /* ---------------- la réserve d'objets ---------------- */
  /* Même isolement que les annotations : aucun de ces canaux n'écrit dans
     `display` — ils ne font qu'avancer le compteur du calque. Ce que le MJ sait
     d'un objet ne part donc pas vers la fenêtre des joueurs ; seul un objet
     trouvé et posé sur le plan s'y montre, par son nom. */

  /* Ce que le MJ range ou donne, les téléphones le voient : un joueur qui
     reçoit un objet doit le trouver dans son sac sans rien toucher. */
  const remue = <T>(v: T, chasseRelue = false): T => {
    /* Un inventaire passé à la Pochette y montre ce qu'il tient : ce qui vient
       d'y entrer ou d'en sortir y entre ou en sort aussi. */
    if (pochette.suivreInventaires()) display.versMj('pochette:changee', null)
    /* Un outil de chasse donné, rangé, éteint : ce qu'il lit change. Sans
       diffusion de plus — les téléphones sont prévenus juste après. */
    if (!chasseRelue) chasse.recalculer(false)
    mobile.broadcast()
    return v
  }
  /* Ce qui change de main peut être une lampe, ou un objet trouvé qu'on pose
     sur le plan : l'écran des joueurs relit son calque. On ne pousse qu'un
     compteur ; le calque ne laisse passer, d'un objet, que le nom et la place
     des exemplaires trouvés (`objets.objetsVus`). */
  const eclaireAutrement = <T>(v: T): T => {
    /* Les outils de chasse d'abord : un appareil posé part avec ce calque. */
    chasse.recalculer(false)
    display.calqueABouge()
    return remue(v, true)
  }

  on('objets:list', () => ({
    objets: objets.listObjets(),
    familles: objets.listFamilles(),
    unite: objets.uniteValeur(),
    inventaires: objets.listInventaires()
  }))
  on('objets:add', (input: { nom: string; familleId?: number | null }) => remue(objets.addObjet(input)))
  on('objets:update', (id: number, patch: any) => eclaireAutrement(objets.updateObjet(id, patch)))
  /* Les textes du tarot, carte par carte, pour la séance. */
  on('tarot:liste', () => tarot.textesTarot())
  on('tarot:ajouter', (arcane: string, texte: string) => tarot.ajouterTexteTarot(arcane, texte))
  on('tarot:modifier', (id: number, texte: string) => tarot.modifierTexteTarot(id, texte))
  on('tarot:retirer', (id: number) => tarot.retirerTexteTarot(id))

  /* ---------------- le carnet des chasseurs ----------------
     Les lignes se règlent ici, et se défont au Ctrl+Z ; les marques, elles,
     arrivent des téléphones (voir mobile.ts). */
  const carnetApres = (): CarnetVu => {
    mobile.carnetChange()
    return carnetChasse.vu()
  }
  on('carnetChasse:etat', () => carnetChasse.vu())
  on('carnetChasse:ajouter', (genre: GenreCarnet, nom: string) => {
    carnetChasse.ajouterElement(genre, nom)
    return carnetApres()
  })
  on('carnetChasse:renommer', (id: number, nom: string) => {
    carnetChasse.renommerElement(id, nom)
    return carnetApres()
  })
  on('carnetChasse:retirer', (id: number) => {
    carnetChasse.retirerElement(id)
    return carnetApres()
  })
  on('carnetChasse:ordonner', (genre: GenreCarnet, ids: number[]) => {
    carnetChasse.ordonner(genre, ids)
    return carnetApres()
  })
  /* Le grimoire du MJ : rien n'en part vers les téléphones, donc pas de diffusion. */
  on('carnetChasse:grimoire', () => carnetChasse.grimoire())
  on('carnetChasse:outil', (indiceId: number, outil: OutilIndice | null) => {
    carnetChasse.poserOutil(indiceId, outil)
    return carnetChasse.grimoire()
  })
  on('carnetChasse:lier', (entiteId: number, indiceId: number, oui: boolean) => {
    carnetChasse.lier(entiteId, indiceId, oui)
    return carnetChasse.grimoire()
  })
  on('carnetChasse:comportement', (entiteId: number, texte: string) => {
    carnetChasse.poserComportement(entiteId, texte)
    return carnetChasse.grimoire()
  })
  on('carnetChasse:choisir', (entiteIds: number[]) => {
    carnetChasse.choisir(Array.isArray(entiteIds) ? entiteIds.map(Number) : [])
    return carnetChasse.grimoire()
  })
  on('objets:copy', (id: number) => eclaireAutrement(objets.copyObjet(id)))
  on('objets:remove', (id: number) => eclaireAutrement(objets.removeObjet(id)))
  on('objets:poser', (input: any) => eclaireAutrement(objets.poser(input)))
  on('objets:placement', (id: number, patch: any) => eclaireAutrement(objets.majPlacement(id, patch)))
  on(
    'objets:situer',
    (id: number, pos: { x: number; y: number } | null, placeId?: number, enJeu?: boolean) =>
      eclaireAutrement(objets.situer(id, pos, placeId, !!enJeu))
  )
  on('objets:reprendre', (id: number) => eclaireAutrement(objets.reprendre(id)))
  /* La corbeille, et le retour de chaque exemplaire à son emplacement initial. */
  on('objets:jeter', (id: number) => eclaireAutrement(objets.jeter(id)))
  on('objets:ranger', (ids: number[]) => eclaireAutrement(objets.ranger(ids)))
  on('objets:fixerInitial', (id: number) => objets.fixerInitial(id))
  on('objets:changerInitial', (id: number, cible: any) => objets.changerInitial(id, cible))
  on('objets:supprimerJetes', (ids: number[]) => objets.supprimerJetes(ids))
  on('objets:viderCorbeille', () => objets.viderCorbeille())
  /* Équiper : poser un objet sur quelqu'un, à un endroit du corps. Ce canal ne
     touche pas `display` non plus — l'équipement d'un personnage reste chez le
     MJ tant que personne n'a décidé de le montrer. */
  on('objets:equiper', (input: { characterId: number; emplacement: string; objetId: number | null }) =>
    eclaireAutrement(objets.equiper(input))
  )
  on('objets:desequiper', (placementId: number) => eclaireAutrement(objets.desequiper(placementId)))
  on('objets:porter', (placementId: number, emplacement: string | null) =>
    eclaireAutrement(objets.porter(placementId, emplacement))
  )
  /* Allumer ou éteindre sa lampe de poche, sans la ranger. */
  on('objets:allumer', (placementId: number, allumee: boolean) =>
    eclaireAutrement(objets.allumer(placementId, allumee))
  )
  /* Faire passer un exemplaire d'une main à l'autre, ou dans une pièce. */
  on('objets:donner', (placementId: number, cible: any, qte?: number) =>
    eclaireAutrement(objets.donner(placementId, cible, qte))
  )
  /* Les inventaires partagés : ce qu'on y range, ouvre ou ferme, les
     téléphones le voient tout de suite. */
  on('objets:inventaireAdd', (nom: string) => objets.addInventaire(nom))
  /* Importer depuis une séance précédente : des copies, dans la séance
     ouverte. La Pochette et les téléphones l'apprennent aussitôt. */
  on('seance:importSource', (srcId: number) => importSeance.sourceImport(srcId))
  on('seance:importer', (srcId: number, choix: ImportChoix) => {
    const bilan = importSeance.importer(srcId, activeSessionId(), choix)
    display.versMj('pochette:changee', null)
    return remue(bilan)
  })
  /* Les meubles des plans de la séance, leur nom et leur place : où garer un inventaire. */
  ipcMain.handle('objets:meublesDuPlan', () => {
    const assets = new Map(constructionAssets.tousLesAssets().map((a) => [a.id, a]))
    const vus = new Set<string>()
    return places.listPlaces().flatMap((l) =>
      meublesConstruits(l.id).flatMap((m) => {
        if (vus.has(m.id)) return []
        vus.add(m.id)
        const a = assets.get(m.assetId)
        return [
          {
            id: m.id,
            nom: a?.nom ?? 'Meuble',
            lieu: l.name,
            mapItemId: l.mapItemId,
            x: m.x,
            y: m.y,
            asset: a ? { source: a.source, fichier: a.fichier } : null
          }
        ]
      })
    )
  })
  on('objets:inventaireUpdate', (
    id: number,
    patch: { nom?: string; ouvert?: boolean; enPochette?: boolean; meubleId?: string | null; aFouiller?: boolean }
  ) =>
    remue(objets.updateInventaire(id, patch))
  )
  on('objets:inventaireRemove', (id: number) => {
    const ensuite = pochette.oublierInventaire(id)
    objets.removeInventaire(id)
    ensuite()
    display.versMj('pochette:changee', null)
    return remue(undefined)
  })
  on('objets:remplir', (inventaireId: number, objetIds: number[]) =>
    remue(objets.remplir(inventaireId, objetIds))
  )
  on('objets:remettre', (placementId: number, inventaireId: number, qte?: number) =>
    remue(objets.remettre(placementId, inventaireId, qte))
  )
  on('objets:unite', (unite: string) => objets.setUniteValeur(unite))
  on('objets:familleAdd', (input: any) => objets.addFamille(input))
  on('objets:familleUpdate', (id: number, patch: any) => objets.updateFamille(id, patch))
  on('objets:familleRemove', (id: number) => objets.removeFamille(id))

  /* ---------------- murs invisibles d'un lieu ---------------- */
  /* Même isolement que les annotations, et pour la même raison : aucun de ces
     canaux ne touche `display`, donc un mur ne peut pas partir vers l'écran
     des joueurs. */

  on('murs:of', (placeId: number | null) => murs.listMurs(placeId))
  on('murs:counts', () => murs.murCounts())
  /* Le calque d'un lieu d'un seul coup : la fenetre des joueurs le redemande a
     chaque changement de scene, et quatre allers-retours pour une image, c'est
     trois de trop. */
  on('murs:calque', (placeId: number | null) => murs.calqueDe(placeId))
  /* Après chaque geste sur un mur, les pièces de l'étage suivent — dans le
     même échange, donc dans le même pas de Ctrl+Z. L'interface relit les
     lieux, et dit qui une coupe vient de faire naître. */
  const piecesSuivent = (placeId: number | null | undefined): void => {
    if (placeId == null) return
    /* Au milieu d'un geste en plusieurs appels, les murs sont à moitié posés :
       on attend qu'il se ferme. */
    if (defaire.enGroupe()) {
      piecesEnAttente.add(placeId)
      return
    }
    const { touche, suites } = murs.recalerPieces(placeId)
    if (!touche) return
    for (const w of BrowserWindow.getAllWindows())
      if (!w.isDestroyed()) w.webContents.send('places:recales', { placeId, suites })
  }
  on('murs:add', (input: any) => {
    const m = murs.addMur(input)
    piecesSuivent(m?.placeId)
    /* Un mur étouffe l'EMF et cache sa lecture : le MJ entend la différence. */
    chasse.recalculer(false)
    return m
  })
  /* Ce qui vient de la construction ne se retouche que dans la construction : sinon le
     prochain enregistrement l'écraserait sans prévenir. */
  const VERROU = 'Ce mur vient de la construction du plan : il se modifie avec « Modifier la construction »'
  on('murs:update', (id: number, patch: any) => {
    const cur = murs.getMur(id)
    if (cur && murVerrouille(cur)) throw new Error(VERROU)
    const m = murs.updateMur(id, patch)
    if (patch && ('pts' in patch || 'nature' in patch)) piecesSuivent(m?.placeId)
    chasse.recalculer(false)
    /* Tirer ou ouvrir un rideau change ce que les joueurs voient : on le leur
       dit. Déplacer un trait, non — le tracé ne regarde que le MJ, et un
       calque rediffusé à chaque point d'une polyligne ferait clignoter la
       table pour rien. */
    if (patch && 'ouvert' in patch) display.calqueABouge()
    return m
  })
  on('murs:remove', (id: number) => {
    const cur = murs.getMur(id)
    if (cur && murVerrouille(cur)) throw new Error(VERROU)
    const placeId = cur?.placeId
    murs.removeMur(id)
    piecesSuivent(placeId)
    chasse.recalculer(false)
  })

  /* ---------------- la construction des lieux ---------------- */
  on('construction:creer', (nom: string, parentId: number | null) => planConstruit.creer(nom, parentId))
  on('construction:construire', (placeId: number) => planConstruit.construire(placeId))
  on('construction:ajouterNiveau', (placeId: number) => planConstruit.ajouterNiveau(placeId))
  on('construction:de', (placeId: number) => planConstruit.de(placeId))
  on('construction:mesures', (placeId: number, m: planConstruit.Mesures) => {
    const r = planConstruit.peindreMesures(placeId, m)
    /* Les plans gardés en mémoire portent l'ancienne construction. */
    chasse.plansChanges()
    chasse.recalculer()
    return r
  })
  on('construction:assets', () => constructionAssets.tousLesAssets())
  on('construction:importer', (meta: any, png: Uint8Array) => constructionAssets.importer(meta, png))
  on('construction:retirerAsset', (id: string) => constructionAssets.retirer(id))
  on(
    'construction:enregistrer',
    (placeId: number, c: unknown, png: Uint8Array, cadre?: Cadre | null, breches?: unknown) => {
      const r = planConstruit.enregistrer(placeId, c, png, cadre, breches)
      /* Sans agrandissement, le plan garde ses proportions : l'écran continue,
         cadrage compris (un meuble déplacé en séance ne dézoome pas la table). */
      if (r.ancienne) carteChangee(placeId, r.ancienne, r.neuve, !cadre)
      else if (placeId === display.getState().placeId) display.refreshPions()
      piecesSuivent(placeId)
      /* Les calques EMF et température ont pu être repeints, ailleurs qu'à l'écran aussi. */
      chasse.recalculer()
      return r.place
    }
  )

  on('ouvertures:of', (placeId: number | null) => ouvertures.listOuvertures(placeId))
  on('ouvertures:add', (input: any) => {
    const o = ouvertures.addOuverture(input)
    chasse.recalculer(false)
    return o
  })
  on('ouvertures:update', (id: number, patch: any) => {
    const cur = ouvertures.getOuverture(id)
    if (cur && !modifOuvertureAutorisee(cur, patch ?? {}))
      throw new Error('Cette ouverture vient de la construction du plan : on l’y déplace, ici on l’ouvre ou on la verrouille')
    const o = ouvertures.updateOuverture(id, patch)
    bruitages.porteABouge(cur, o)
    /* Une porte ouverte laisse passer le son des EMF, et leur lecture. */
    chasse.recalculer(false)
    /* Ouvrir une porte change ce que les joueurs voient : on le leur dit. */
    display.calqueABouge()
    mobile.revoirDemandesPorte()
    return o
  })
  on('ouvertures:remove', (id: number) => {
    if (ouvertures.getOuverture(id)?.constructionId)
      throw new Error('Cette ouverture vient de la construction du plan : elle s’efface avec « Modifier la construction »')
    ouvertures.removeOuverture(id)
    chasse.recalculer(false)
    mobile.revoirDemandesPorte()
  })
  on('ouvertures:fermerPortes', (placeId: number) => {
    const n = ouvertures.fermerLesPortes(placeId)
    chasse.recalculer(false)
    display.calqueABouge()
    mobile.revoirDemandesPorte()
    return n
  })

  on('lumieres:of', (placeId: number | null) => lumieres.listLumieres(placeId))
  /* Une lampe posée ou retirée en pleine partie — une bougie qu'on allume, une
     lanterne qu'on emporte — doit se voir tout de suite chez les joueurs. */
  on('lumieres:add', (input: any) => {
    const l = lumieres.addLumiere(input)
    display.calqueABouge()
    return l
  })
  on('lumieres:update', (id: number, patch: any) => {
    const l = lumieres.updateLumiere(id, patch)
    display.calqueABouge()
    return l
  })
  on('lumieres:remove', (id: number) => {
    const r = lumieres.removeLumiere(id)
    display.calqueABouge()
    return r
  })

  /* ---------------- sons : la sonothèque et les sons posés ---------------- */

  /* Ce qui s'écrit en base se prépare, et se défait d'un Ctrl+Z. */
  on('sons:list', () => sons.listSons())
  on('sons:add', (input: any) => sons.addSon(input ?? {}))
  /* Plusieurs fichiers d'un coup : un son chacun, sa nature devinée à la durée. */
  on('sons:addPlusieurs', (itemIds: number[], planche?: string) =>
    itemIds.map((id) => sons.addSon({ itemIds: [id], planche })).filter(Boolean)
  )
  on('sons:update', (id: number, patch: any) => sons.updateSon(id, patch ?? {}))
  on('sons:fichiers', (id: number, itemIds: number[]) => sons.setFichiersSon(id, itemIds))
  on('sons:remove', (id: number | number[]) => sons.removeSon(id))
  on('sons:ordonner', (ids: number[]) => sons.ordonnerSons(ids))
  on('sons:planche', (avant: string, apres: string) => sons.renommerPlanche(avant, apres))
  on('sons:nomsDesFichiers', (ids?: number[]) => sons.nomsDesFichiers(ids))
  on('sons:usages', () => sons.zonesParSon())
  on('sons:zones', (placeId: number | null) => sons.listZones(placeId))
  on('sons:zoneAdd', (input: any) => {
    const z = sons.addZone(input)
    if (z) regieSon.zoneChangee(z.id)
    return z
  })
  on('sons:zoneUpdate', (id: number, patch: any) => {
    const z = sons.updateZone(id, patch ?? {})
    regieSon.zoneChangee(id)
    return z
  })
  /* Le point de départ d'un plan et ses passages vers les autres plans. */
  on('passages:of', (placeId: number | null) => passages.listPoints(placeId))
  on('passages:add', (input: any) => passages.addPoint(input))
  on('passages:update', (id: number, patch: any) => passages.updatePoint(id, patch ?? {}))
  on('passages:remove', (id: number) => passages.removePoint(id))
  on('empreintes:of', (placeId: number | null) => empreintesRepo.listEmpreintes(placeId))
  on('empreintes:add', (input: any) => {
    const e = empreintesRepo.addEmpreinte(input)
    empreintes.apresEdition()
    return e
  })
  on('empreintes:update', (id: number, patch: any) => {
    const e = empreintesRepo.updateEmpreinte(id, patch ?? {})
    empreintes.apresEdition()
    return e
  })
  on('empreintes:remove', (id: number) => {
    empreintesRepo.removeEmpreinte(id)
    empreintes.apresEdition()
  })
  on('pions:auDepart', (placeId: number, characterIds: number[]) => {
    poserAuDepart(placeId, characterIds)
    return display.refreshPions()
  })
  on('sons:zoneRemove', (id: number) => {
    sons.removeZone(id)
    regieSon.zoneChangee(id)
  })

  /* La régie du son : rien ne s'écrit, tout se joue. */
  ipcMain.handle('regieSon:etat', () => regieSon.etat())
  ipcMain.handle('regieSon:jouer', (_e, sonId: number, unCoup?: boolean) => regieSon.jouer(sonId, { unCoup: !!unCoup }))
  ipcMain.handle('regieSon:ambiance', (_e, sonId: number | null) => regieSon.ambiance(sonId))
  ipcMain.handle('regieSon:nappe', (_e, sonId: number) => regieSon.ajouterNappe(sonId))
  ipcMain.handle('regieSon:reglerNappe', (_e, sonId: number, patch: any) =>
    regieSon.reglerNappe(sonId, patch ?? {})
  )
  ipcMain.handle('regieSon:retirerNappe', (_e, sonId: number) => regieSon.retirerNappe(sonId))
  ipcMain.handle('regieSon:regler', (_e, patch: any) => regieSon.regler(patch ?? {}))
  ipcMain.handle('regieSon:silence', () => regieSon.silence())
  ipcMain.handle('regieSon:feuVert', (_e, zoneId: number) => regieSon.feuVert(zoneId))
  ipcMain.handle('regieSon:jouerZone', (_e, zoneId: number) => regieSon.jouerZone(zoneId))
  ipcMain.handle('regieSon:rearmer', (_e, zoneId: number) => regieSon.rearmer(zoneId))
  ipcMain.handle('regieSon:toutRearmer', () => regieSon.toutRearmer())
  ipcMain.handle('regieSon:vibrer', (_e, motif: any) => regieSon.vibrerTous(motif))
  regieSon.brancher()

  /* Les outils de chasse : le MJ voit tous les appareils, et peut en prendre le contrôle. */
  ipcMain.handle('chasse:etat', () => chasse.appareils())
  ipcMain.handle('chasse:controler', (_e, placementId: number, valeur: number | null) =>
    chasse.controler(Number(placementId), valeur == null ? null : Number(valeur))
  )
  chasse.brancher()

  /* Les empreintes UV : le MJ juge ce que la lampe a trouvé. */
  ipcMain.handle('empreintes:attentes', () => empreintes.attentes())
  ipcMain.handle('empreintes:seance', () => empreintes.deLaSeance())
  ipcMain.handle('empreintes:duLieu', (_e, placeId: number | null) => empreintes.duLieu(placeId))
  ipcMain.handle('empreintes:galerie', () => galerieUv.galerie())
  on('empreintes:adopter', (fichier: string) => galerieUv.adopter(String(fichier)))
  on('empreintes:lampe', () => eclaireAutrement(empreintes.creerLampe()))
  on('empreintes:numero', (id: number) => empreintes.numero(Number(id)))
  /* La photo d'une empreinte, dessinée par le Paravent : écrite dans la
     bibliothèque, puis donnée à toute la table dans la pochette. */
  on('empreintes:transposer', (id: number, octets: Uint8Array) => {
    const n = empreintes.numero(Number(id))
    if (!n) return null
    const e = empreintesRepo.getEmpreinte(Number(id))
    if (!e) return { photo: n.photo, deja: true }
    const deja = empreintesRepo.photoMontree(e.id)
    /* La même photo qu'avant (séance rejouée, document retiré) : on remontre
       son fichier au lieu d'en écrire un second. */
    const ancien = empreintesRepo.imageTransposee(e.id)
    const avant = ancien == null ? null : lib.getItem(ancien)
    const rel =
      avant?.relPath && fsLib.memeContenu(avant.relPath, octets)
        ? avant.relPath
        : fsLib.ecrireImageDeLApp(galerieUv.DOSSIER_EMPREINTES, `Photo n°${n.photo} — ${n.piece}`, octets)
    const item = lib.itemByPath(rel)
    if (!item) throw new Error('La photo enregistrée n’a pas été retrouvée')
    empreintes.transposerItem(e.id, item.id)
    mobile.broadcast()
    display.versMj('pochette:changee', null)
    return { photo: n.photo, deja }
  })
  on('empreintes:juger', (id: number, etat: any) => empreintes.juger(Number(id), etat))
  empreintes.brancher()

  /* ---------------- chronologie ---------------- */

  /* La séance « Référence dev — … » est un banc d'essai pour le mode dev :
     l'application installée ne la montre pas, et n'y reste pas si elle
     était la séance en cours à la fermeture du dev. */
  const estReferenceDev = (s: { label: string }): boolean => s.label.startsWith('Référence dev')
  on('timeline:sessions', () =>
    app.isPackaged ? timeline.listSessions().filter((s) => !estReferenceDev(s)) : timeline.listSessions()
  )
  on('timeline:currentSession', () => {
    const c = timeline.currentSession()
    if (!app.isPackaged || !c || !estReferenceDev(c)) return c
    const vraie = timeline.listSessions().filter((s) => !estReferenceDev(s)).pop()
    if (!vraie) return c
    timeline.setActiveSession(vraie.id)
    entrerDansLaSeance(vraie.id)
    return timeline.currentSession()
  })
  /* Entrer dans une séance, c'est y faire entrer les joueurs : chacun y reçoit
     son état de la séance d'avant, et l'écran comme les téléphones changent de
     fiche avec le MJ. */
  const entrerDansLaSeance = (id: number): void => {
    chars.preparerSeance(id)
    /* Les inventaires ne tiennent pas la même chose d'une séance à l'autre. */
    if (pochette.suivreInventaires()) display.versMj('pochette:changee', null)
    /* Un combat ne passe pas d'une séance à l'autre. */
    tours.fin()
    /* Les outils de chasse de l'autre séance ne sont plus ceux-ci. */
    chasse.recalculer(false)
    display.refreshJoueurs()
    mobile.broadcast()
    /* Le mode d'emploi pour qui écrit la séance en fichiers. */
    ecrireGuide(id)
  }
  on('timeline:createSession', (label: string, date?: string) => {
    const s = timeline.createSession(label, date)
    entrerDansLaSeance(s.id)
    return s
  })
  on('timeline:setActiveSession', (id: number) => {
    timeline.setActiveSession(id)
    entrerDansLaSeance(id)
  })
  /* Dupliquer une séance : d'abord le dossier sur le disque — c'est le long,
     et la fenêtre suit sa progression —, puis la base, en une transaction. */
  ipcMain.handle(
    'timeline:dupliquerSeance',
    async (e, srcId: number, label: string, dossier: string | null, nomDossier: string, suite = false) => {
      const dire = (etape: string, fait: number, total: number): void => {
        if (!e.sender.isDestroyed()) e.sender.send('timeline:progression', { etape, fait, total })
      }
      let rel: string | null = null
      let jumeaux = new Map<number, number>()
      if (dossier) {
        const copie = await fsLib.copierDossier(dossier, nomDossier || label, (fait, total) =>
          dire('fichiers', fait, total)
        )
        rel = copie.rel
        jumeaux = copie.jumeaux
      }
      dire('seance', 0, 1)
      let s: ReturnType<typeof timeline.dupliquerSeance>
      try {
        s = timeline.dupliquerSeance(srcId, label, rel, jumeaux, suite)
      } catch (err) {
        /* La base a tout annulé : le dossier recopié (et son double dans le
           dossier de l'app) part à la corbeille, pour ne pas laisser d'orphelin. */
        if (rel)
          for (const r of [`${MARQUE}/${rel}`, rel])
            if (existsSync(fsLib.absOf(r))) await fsLib.trashEntry(r).catch(() => undefined)
        throw err
      }
      entrerDansLaSeance(s.id)
      dire('seance', 1, 1)
      return s
    }
  )
  on('timeline:updateSession', (id: number, patch: any) => {
    const r = timeline.updateSession(id, patch)
    /* Renommée, ou rangée dans un autre dossier : son guide suit. */
    ecrireGuide(id)
    return r
  })
  /* Déplacer une séance change qui est « d'avant » : le hors-jeu peut en
     dépendre, l'écran et les téléphones relisent leurs joueurs. */
  on('timeline:placerSeance', (id: number, refId: number, sens: 'avant' | 'apres') => {
    const r = timeline.placerSeance(id, refId, sens)
    display.refreshJoueurs()
    mobile.broadcast()
    return r
  })
  on('timeline:deleteSession', (id: number) => {
    const r = timeline.deleteSession(id)
    /* Supprimer la séance en cours fait entrer dans la suivante. */
    if (r.ok) entrerDansLaSeance(activeSessionId())
    return r
  })
  on('timeline:beats', (sessionId?: number) =>
    timeline.listBeats(sessionId).map((b) => ({ ...b, items: withUrls(b.items) }))
  )
  on('timeline:upsertBeat', (input: any) => {
    let b = timeline.upsertBeat(input)
    /* Le titre fait foi : le fichier du texte le suit. */
    if (input.id && timeline.alignerNomsDesTextes(b.id))
      b = timeline.listBeats(b.sessionId).find((x) => x.id === b.id) ?? b
    return { ...b, items: withUrls(b.items) }
  })
  /* Le moment emporte son texte : sans quoi « Relire le dossier » le ferait
     renaître. Corbeille de Windows, comme partout. */
  on('timeline:removeBeat', async (id: number) => {
    const textes = timeline.textesPropres(id)
    timeline.removeBeat(id)
    for (const rel of textes) await fsLib.jeterTexte(rel)
  })
  on('timeline:reorderBeats', (ids: number[]) => timeline.reorderBeats(ids))
  on('timeline:attach', (beatId: number, itemId: number) => timeline.attachToBeat(beatId, itemId))
  on('timeline:detach', (beatId: number, itemId: number) => timeline.detachFromBeat(beatId, itemId))
  on('timeline:adopterTextes', () => {
    const n = timeline.adopterTextesDeMoments()
    timeline.alignerNomsDesTextes()
    return n
  })
  on('timeline:setPnjs', (beatId: number, ids: number[]) => timeline.setBeatPnjs(beatId, ids))
  on('timeline:setPresenterJoueurs', (beatId: number, on: boolean) =>
    timeline.setBeatPresenterJoueurs(beatId, on)
  )

  /* ---------------- la trame de la séance ---------------- */

  /* Le MJ seul la voit : rien ici ne part vers l'écran ni les portables. */
  on('trame:lire', () => trame.lireTrame())
  on('trame:creer', (input: any) => trame.creerCarte(input))
  on('trame:maj', (id: number, patch: any) => trame.majCarte(id, patch))
  on('trame:cocher', (id: number, fait: boolean) => trame.cocher(id, fait))
  on('trame:toutDecocher', () => trame.toutDecocher())
  on('trame:supprimer', (id: number) => trame.supprimerCarte(id))
  on('trame:relier', (de: number, a: number) => trame.relier(de, a))
  on('trame:majLien', (id: number, mot: string) => trame.majLien(id, mot))
  on('trame:supprimerLien', (id: number) => trame.supprimerLien(id))

  /* ---------------- la fiche d'un lieu ---------------- */

  /* Scénarios, découvertes, déclencheurs, PNJ du lieu : pour le MJ seul. */
  on('fiche:lire', (placeId: number) => fiche.lireFiche(placeId))
  on('fiche:ajouterScenario', (placeId: number, titre?: string) =>
    fiche.ajouterScenario(placeId, titre)
  )
  on('fiche:majScenario', (id: number, patch: any) => fiche.majScenario(id, patch))
  on('fiche:supprimerScenario', (id: number) => fiche.supprimerScenario(id))
  on('fiche:ordonnerScenarios', (placeId: number, ids: number[]) =>
    fiche.ordonnerScenarios(placeId, ids)
  )
  on('fiche:ajouterCarte', (placeId: number, c: any) => fiche.ajouterCarte(placeId, c))
  on('fiche:majCarte', (id: number, c: any) => fiche.majCarte(id, c))
  on('fiche:cocherCarte', (id: number, fait: boolean) => fiche.cocherCarte(id, fait))
  on('fiche:cocherScenario', (id: number, fait: boolean) => fiche.cocherScenario(id, fait))
  on('fiche:situer', (genre: 'carte' | 'scenario', id: number, pos: { x: number; y: number } | null) =>
    fiche.situerArticle(genre, id, pos)
  )
  on('fiche:supprimerCarte', (id: number) => fiche.supprimerCarte(id))
  on('fiche:ajouterPnj', (placeId: number, characterId: number) =>
    fiche.ajouterPnj(placeId, characterId)
  )
  on('fiche:retirerPnj', (placeId: number, characterId: number) =>
    fiche.retirerPnj(placeId, characterId)
  )

  /* ---------------- documents annexes ---------------- */

  on('annexes:list', () => annexes.listAnnexes().map(withUrl))
  on('annexes:add', (itemId: number) => annexes.addAnnexe(itemId).map(withUrl))
  on('annexes:remove', (itemId: number) => annexes.removeAnnexe(itemId).map(withUrl))
  on('annexes:reorder', (itemIds: number[]) => annexes.reorderAnnexes(itemIds).map(withUrl))

  /* ---------------- santé mentale : les événements ---------------- */

  on('sm:evenements', (sessionId: number) => smEvenements.listEvenements(sessionId))
  on('sm:ecrire', (e: Parameters<typeof smEvenements.ecrireEvenement>[0]) => smEvenements.ecrireEvenement(e))
  on('sm:effacer', (id: number) => smEvenements.effacerEvenement(id))
  on('sm:ranger', (sessionId: number, ids: number[]) => smEvenements.rangerEvenements(sessionId, ids))
  on('sm:dupliquer', (id: number, versSessionId: number) => smEvenements.dupliquerEvenement(id, versSessionId))
  on('sm:semer', () => smEvenements.semerEvenements())

  /* ---------------- les tables de dés ---------------- */

  on('tablesDes:listTypes', () => tablesDes.listTypes())
  on('tablesDes:ecrireType', (t: Parameters<typeof tablesDes.ecrireType>[0]) => tablesDes.ecrireType(t))
  on('tablesDes:effacerType', (id: number) => tablesDes.effacerType(id))
  on('tablesDes:rangerTypes', (ids: number[]) => tablesDes.rangerTypes(ids))
  on('tablesDes:usagesType', (id: number) => tablesDes.usagesType(id))
  on('tablesDes:contenu', (sessionId: number) => tablesDes.contenu(sessionId))
  on('tablesDes:ecrireGroupe', (g: Parameters<typeof tablesDes.ecrireGroupe>[0]) => tablesDes.ecrireGroupe(g))
  on('tablesDes:effacerGroupe', (id: number) => tablesDes.effacerGroupe(id))
  on('tablesDes:rangerGroupes', (sessionId: number, ids: number[]) => tablesDes.rangerGroupes(sessionId, ids))
  on('tablesDes:ecrireTable', (t: Parameters<typeof tablesDes.ecrireTable>[0]) => tablesDes.ecrireTable(t))
  on('tablesDes:effacerTable', (id: number) => tablesDes.effacerTable(id))
  on('tablesDes:rangerTables', (groupeId: number, ids: number[]) => tablesDes.rangerTables(groupeId, ids))
  on('tablesDes:copierTable', (id: number, versSessionId: number) => tablesDes.copierTable(id, versSessionId))
  on('tablesDes:tirer', (tableId: number, sansRepetition: boolean) => tablesDes.tirer(tableId, sansRepetition))
  on('tablesDes:tirages', (sessionId: number) => tablesDes.tirages(sessionId))
  on('tablesDes:effacerTirages', (sessionId: number) => tablesDes.effacerTirages(sessionId))

  /* ---------------- la pochette ---------------- */

  /* Tout ce qui touche la pochette la repousse aux téléphones : elle n'a
     d'intérêt que vue depuis l'autre bout de la table, et un document remis
     que personne ne voit arriver n'est pas remis. */
  const poche = (): { onglets: any[]; docs: any[] } => ({
    onglets: pochette.listOnglets(),
    docs: pochette.listPochette().map((d) => ({ ...d, item: withUrl(d.item) }))
  })
  const pocheEtPousse = (): { onglets: any[]; docs: any[] } => {
    mobile.broadcast()
    return poche()
  }

  on('pochette:list', () => poche())
  on('pochette:add', (itemId: number, playerId: number | null, ongletId: number | null) => {
    pochette.addDoc(itemId, playerId, ongletId)
    return pocheEtPousse()
  })
  on('pochette:remove', (id: number) => {
    pochette.removeDoc(id)
    return pocheEtPousse()
  })
  on('pochette:setPlayer', (id: number, playerId: number | null) => {
    pochette.setDocPlayer(id, playerId)
    return pocheEtPousse()
  })
  on('pochette:setVisible', (id: number, visible: boolean) => {
    pochette.setDocVisible(id, visible)
    return pocheEtPousse()
  })
  on('pochette:setParDefaut', (id: number, on: boolean) => {
    pochette.setDocParDefaut(id, on)
    return pocheEtPousse()
  })
  on('pochette:setOnglet', (id: number, ongletId: number | null) => {
    pochette.setDocOnglet(id, ongletId)
    return pocheEtPousse()
  })
  on('pochette:createOnglet', (name: string) => {
    pochette.createOnglet(name)
    return pocheEtPousse()
  })
  on('pochette:renameOnglet', (id: number, name: string) => {
    pochette.renameOnglet(id, name)
    return pocheEtPousse()
  })
  on('pochette:couleurOnglet', (id: number, couleur: string | null) => {
    pochette.setCouleurOnglet(id, couleur)
    return pocheEtPousse()
  })
  on('pochette:removeOnglet', (id: number) => {
    pochette.removeOnglet(id)
    return pocheEtPousse()
  })
  on('pochette:reorderDocs', (ids: number[]) => {
    pochette.reorderDocs(ids)
    return pocheEtPousse()
  })
  on('pochette:reorderOnglets', (ids: number[]) => {
    pochette.reorderOnglets(ids)
    return pocheEtPousse()
  })

  /* ---------------- les mots secrets ---------------- */

  /* Comme la pochette : chaque geste repousse aux téléphones et rend la liste
     entière. Un mot qui part sans que le téléphone l'apprenne n'est pas parti. */
  const motsEtPousse = (): MotSecret[] => {
    mobile.broadcast()
    return mots.listMots()
  }
  on('mots:list', () => mots.listMots())
  on(
    'mots:ecrire',
    (playerIds: number[], texte: string, beatId: number | null, envoyer: boolean, vibre: boolean) => {
      mots.ecrire(playerIds, texte, beatId, envoyer, vibre !== false)
      if (envoyer && texte.trim()) wow.motsVersAventure(playerIds.map((playerId) => ({ playerId, texte: texte.trim() })))
      return motsEtPousse()
    }
  )
  /* Un mot se manie par lot : tous ses exemplaires d'un seul geste. */
  on('mots:reecrire', (lot: string, texte: string, playerIds: number[], vibre: boolean) => {
    mots.reecrire(lot, texte, playerIds, vibre !== false)
    return mots.listMots()
  })
  on('mots:envoyer', (lot: string) => {
    /* Avant l'envoi : le lot gardé, ses destinataires et son texte, pour l'Aventure. */
    const partants = mots
      .listMots()
      .filter((m) => m.lot === lot && !m.envoyeA)
      .map((m) => ({ playerId: m.playerId, texte: m.texte }))
    mots.envoyer(lot)
    wow.motsVersAventure(partants)
    return motsEtPousse()
  })
  on('mots:effacer', (lot: string) => {
    mots.effacer(lot)
    return motsEtPousse()
  })

  /* ---------------- fiches ---------------- */

  on('templates:list', () => chars.listTemplates())
  on('templates:upsert', (input: any) => chars.upsertTemplate(input))
  on('templates:remove', (id: number) => chars.removeTemplate(id))
  on('templates:blankData', (templateId: number) => {
    const t = chars.listTemplates().find((x) => x.id === templateId)
    return t ? chars.blankData(t.spec) : null
  })

  /* ---------------- le portable des joueurs ---------------- */

  on('mobile:info', () => mobile.info())
  /* Les statistiques révélées, laissées aux joueurs pour qu'ils en fassent une image. */
  on('mobile:partagerStats', (stats: StatsEcran | null) => mobile.partagerStats(stats))
  on('mobile:statsPartagees', () => mobile.statsSontPartagees())
  on('mobile:open', () => mobile.open())
  on('mobile:closeInvite', () => mobile.closeInvite())
  on('mobile:show', (on2: boolean) => mobile.showOnPlayers(on2))
  on('mobile:portes', () => mobile.demandesDePorte())
  on('mobile:repondrePorte', (playerId: number, ouvrir: boolean) =>
    mobile.repondrePorte(playerId, !!ouvrir)
  )
  /* « Fouiller le comptoir » : les demandes qui attendent, et la réponse. */
  on('mobile:fouilles', () => mobile.demandesDeFouille())
  on('mobile:repondreFouille', (characterId: number, inventaireId: number, oui: boolean) =>
    mobile.repondreFouille(characterId, inventaireId, !!oui)
  )
  on('mobile:revoke', (id: number) => {
    mobile.revokeDevice(id)
    return mobile.info()
  })
  on('mobile:revokeAll', () => {
    mobile.revokeAllDevices()
    return mobile.info()
  })

  /* ---------------- la fiche de la campagne ---------------- */

  on('sheet:get', () => chars.campaignSheet())
  on('sheet:save', (input: { name: string; spec: any }) => {
    const t = chars.saveCampaignSheet(input)
    mobile.broadcast()
    return t
  })

  /* Le catalogue et les modèles appartiennent à l'application : ils traversent
     les campagnes, c'est leur raison d'être. */

  on('catalogue:list', () => carnet.listCatalogue())
  on('catalogue:add', (input: any) => carnet.addCatalogueEntry(input))
  on('catalogue:remove', (uid: string) => carnet.removeCatalogueEntry(uid))

  on('models:list', () => carnet.listModels())
  on('models:save', (input: { name: string; spec: any }) => carnet.saveModel(input.name, input.spec))
  on('models:remove', (uid: string) => carnet.removeModel(uid))

  /* ---------------- joueurs ---------------- */

  /* Le carnet appartient à l'application, les inscriptions à la campagne.
     Une personne créée ici entre dans les deux : on ne demande jamais deux
     fois le même nom. Après chaque geste, l'écran des joueurs est relu — le
     nom et la couleur d'un pion en dépendent. */

  on('players:carnet', () => carnet.listCarnet())
  on('players:masquer', (uid: string, masque: boolean) => carnet.setCarnetMasque(uid, masque))
  on('players:list', () => players.listPlayers())

  on('players:create', (name: string) => {
    const p = carnet.createCarnetPlayer(name)
    const inscrit = players.enrollPlayer(p.uid, p.name, p.color)
    display.refreshJoueurs()
    return inscrit
  })

  on('players:enroll', (uid: string) => {
    const p = carnet.listCarnet().find((x) => x.uid === uid)
    if (!p) throw new Error('Ce joueur n’est plus au carnet.')
    const inscrit = players.enrollPlayer(p.uid, p.name, p.color)
    display.refreshJoueurs()
    return inscrit
  })

  /** Renommer ou recolorier vaut partout : le carnet suit la campagne. */
  on('players:update', (id: number, patch: { name?: string; color?: string | null }) => {
    const p = players.updatePlayer(id, patch)
    if (p) carnet.updateCarnetPlayer(p.uid, { name: p.name, color: p.color })
    display.refreshJoueurs()
    return p
  })

  on('players:setCharacter', (id: number, characterId: number | null) => {
    const p = players.setPlayerCharacter(id, characterId)
    display.refreshJoueurs()
    return p
  })

  on('players:remove', (id: number) => {
    players.removePlayer(id)
    display.refreshJoueurs()
  })

  on('players:deleteFromCarnet', (uid: string) => carnet.deleteCarnetPlayer(uid))
  on('players:renameCarnet', (uid: string, name: string) =>
    carnet.updateCarnetPlayer(uid, { name })
  )

  /* ---------------- personnages ---------------- */

  on('characters:list', () => chars.listCharacters())
  on('characters:pnjOf', (sessionId: number) => chars.listPnjDe(sessionId))
  on('characters:duplicate', (id: number) => chars.duplicatePnj(id))
  on('characters:horsJeu', (id: number, horsJeu: boolean) => {
    const c = chars.setHorsJeu(id, horsJeu)
    display.refreshJoueurs()
    return c
  })
  on('characters:present', (id: number, present: boolean) => {
    const c = chars.setPresent(id, present)
    /* L'absent quitte l'encart de l'écran joueurs sur-le-champ. */
    display.refreshJoueurs()
    return c
  })
  on('characters:get', (id: number) => chars.getCharacter(id))
  on('characters:upsert', (input: any) => {
    const avant = input?.id ? chars.getCharacter(input.id) : null
    const c = chars.upsertCharacter(input)
    display.refreshJoueurs()
    /* Un personnage WoW : son identité part dans sa fiche de l'Aventure. */
    if (avant) {
      const maj: MajFicheWow = {}
      if (c.sexe !== avant.sexe) maj.sexe = wowFiches.sexeAventure(c.sexe)
      if (c.age !== avant.age) maj.age = c.age ?? ''
      if (c.biographie !== avant.biographie) maj.histoire = c.biographie ?? ''
      if (Object.keys(maj).length) wow.pousserFiche(c.id, maj)
    }
    return c
  })
  /* Le butin ne bouge que chez le MJ : ni l'écran ni les téléphones n'en
     reçoivent quoi que ce soit, donc rien à rafraîchir de leur côté. */
  on('characters:setButin', (id: number, lignes: any[]) => chars.setButin(id, lignes))
  /* L'état d'un PNJ sur son pion : il part à l'écran avec les pions. */
  /* Sa démarche : ses pions la prennent, et la table l'entend au prochain pas. */
  on('characters:demarche', (id: number, pas: Demarche) => {
    const c = chars.setPas(id, pas)
    display.refreshPions()
    return c
  })
  on('characters:etatVisible', (id: number, on: boolean) => {
    const c = chars.setEtatVisible(id, on)
    display.refreshPions()
    return c
  })
  on('characters:remove', (id: number) => {
    chars.removeCharacter(id)
    display.refreshJoueurs()
  })
  on('characters:adjust', (id: number, key: string, delta: number, reason?: string, maxDelta?: number) => {
    /* Un point de vie perdu doit se voir à l'écran dans la seconde. */
    const r = chars.adjustGauge(id, key, delta, reason, maxDelta ?? 0)
    display.refreshJoueurs()
    /* Un personnage WoW : la fiche de l'Aventure suit (PV, ressource). */
    if ((delta !== 0 || (maxDelta ?? 0) !== 0) && (key === 'pv' || key === 'ressource')) {
      const g = r.character.data.gauges[key]
      const v = g?.value
      /* Le maximum aussi, quand le MJ l'a changé : sinon l'Aventure garde le sien et le renvoie. */
      const max = (maxDelta ?? 0) !== 0 ? g?.max : undefined
      if (v !== undefined)
        wow.pousserFiche(id, key === 'pv' ? { pv: v, pvMax: max } : { res: v, resMax: max })
    }
    /* Un PNJ qui montre son état le change sur son pion. */
    if (r.character.kind === 'pnj' && r.character.etatVisible) display.refreshPions()
    return r
  })
  /* Tout ce qui se lit sur un téléphone doit y changer en même temps qu'ici. */
  on('characters:pickSkill', (id: number, key: string, on2: boolean) => {
    const c = chars.pickSkill(id, key, on2)
    mobile.broadcast()
    return c
  })
  on('characters:setSkill', (id: number, key: string, v: number) => {
    const c = chars.setSkill(id, key, v)
    mobile.broadcast()
    return c
  })
  /* Ses bonus et malus : le téléphone les montre sur chaque carac. */
  on('characters:setModifs', (id: number, modifs: Modif[]) => {
    const c = chars.setModifs(id, modifs)
    mobile.broadcast()
    return c
  })
  /* Ce que des objets lui font : au MJ seul, rien ne part vers les téléphones. */
  on('characters:setEffetsObjets', (id: number, effets: EffetSurEntite[]) => chars.setEffetsObjets(id, effets))
  on('characters:copierEffetsObjets', (effets: EffetSurEntite[], cibles: number[]) =>
    chars.copierEffetsObjets(effets, cibles)
  )
  /* Les mêmes, posés par le jeu (malus de palier, nausée) : hors du Ctrl+Z, voir `CANAUX_HORS`. */
  on('characters:setModifsJeu', (id: number, modifs: Modif[]) => {
    const c = chars.setModifs(id, modifs)
    mobile.broadcast()
    return c
  })
  on('characters:setStat', (id: number, key: string, v: number) => {
    const avant = chars.getCharacter(id)?.data.stats[key]
    const c = chars.setStat(id, key, v)
    mobile.broadcast()
    /* Un personnage WoW : la caractéristique part dans sa fiche de l'Aventure. */
    if (avant !== undefined && avant !== v) wow.pousserFiche(id, { car: { [key]: v }, ecarts: { [key]: v - avant } })
    return c
  })
  on('characters:setState', (id: number, key: string, on2: boolean) => chars.setState(id, key, on2))
  on('characters:log', (id: number) => chars.characterLog(id))
  /* Suivi par le Ctrl+Z : un journal vidé par mégarde revient. */
  on('characters:viderJournal', (id: number) => chars.viderJournal(id))
  /* La bourse : le téléphone du joueur la lit, il doit la voir bouger. */
  on('characters:bourse', (id: number, ecarts: Record<string, number>, reason?: string | null) => {
    const r = chars.bougerBourse(id, ecarts, monnaiesActives(lireCampagne(reglages.tous()).monnaies), reason)
    mobile.broadcast()
    /* Un personnage WoW : ses pièces partent dans sa bourse de l'Aventure. */
    if (['po', 'pa', 'pc'].some((k) => ecarts[k])) wow.pousserFiche(id, { argent: wowFiches.argentDe(r.character) })
    return r
  })

  /* ---------------- jets ---------------- */

  on('rolls:list', (limit?: number, sessionOnly?: boolean) =>
    rolls.listRolls(limit ?? 300, sessionOnly !== false)
  )
  on('rolls:roll', (req: any) => rolls.addRoll(req))
  /* Un jet saisi pour un personnage : le serveur refait le compte — carac,
     bonus et malus — comme pour un téléphone, et use ce qui s'use. */
  on('rolls:record', (req: any) => {
    const perso = req?.characterId != null && (req.caracKey || req.caracKey === null) ? chars.getCharacter(req.characterId) : null
    if (!perso) return rolls.recordRoll(req)
    const fait = noterJet(perso, req.caracKey === null ? null : String(req.caracKey), Number(req.die), undefined, req.faces)
    if (!fait) return rolls.recordRoll(req)
    if (fait.use) mobile.broadcast()
    return fait.roll
  })
  on('rolls:formula', (formula: string, label?: string) => rolls.rollFormula(formula, label))
  /* Le jet du MJ, au Paravent : au journal, hors statistiques, et rien vers
     l'écran ni les téléphones. */
  on('rolls:mj', (faces: number, characterId: number | null, caracKey: string | null) =>
    lancerMj(Number(faces), characterId ?? null, caracKey ?? null)
  )
  on('rolls:stats', () => rolls.rollStats())
  /* Un jet de compétence retiré rend son utilisation : les téléphones relisent. */
  on('rolls:trash', (id: number) => {
    rolls.trashRoll(id)
    mobile.broadcast()
  })
  on('rolls:restore', (id: number) => {
    rolls.restoreRoll(id)
    mobile.broadcast()
  })
  /* Le MJ rend une utilisation sans toucher au jet : le téléphone dégrise le bouton. */
  on('rolls:rendreUsage', (characterId: number, skillKey: string) => {
    const max = chars.campaignSheet().spec.skills.find((sk) => sk.key === skillKey)?.usagesParSeance
    if (!max || max <= 0) return false
    const rendu = rolls.rendreUsage(Number(characterId), String(skillKey), max)
    if (rendu) mobile.broadcast()
    return rendu
  })
  on('rolls:trashList', () => rolls.listTrash())
  on('rolls:emptyTrash', () => rolls.emptyTrash())
  on('rolls:clear', () => {
    rolls.clearSessionRolls()
    mobile.broadcast()
  })

  /* Remettre la séance à son départ : suivi par le défaire, un Ctrl+Z la rend. */
  on('seance:reinitialiser', (choix: ChoixReinit) => {
    const r = reinitialiser(choix)
    if (r.pions) display.refreshPions()
    /* Portes refermées, empreintes recachées, mémoire du brouillard oubliée :
       chaque écran relit son calque. Une apparence de lieu suit aussi. */
    if (choix.lieux || choix.nomsPieces || choix.portes || choix.empreintes || choix.objets) {
      display.calqueABouge()
      display.rehabiller()
    }
    if (choix.carnet) display.versMj('carnetChasse:change', null)
    if (choix.pochette) display.versMj('pochette:changee', null)
    /* La régie relit : demandes de feu vert et temps morts repartent aussi de zéro. */
    if (choix.sons) regieSon.toutRearmer()
    chasse.recalculer(false)
    display.refreshJoueurs()
    display.versMj('characters:relus', null)
    if (pochette.suivreInventaires()) display.versMj('pochette:changee', null)
    mobile.broadcast()
    return r
  })
  /* Les statistiques en image : l'interface capture sa page morceau par morceau
     (une zone de la fenêtre, en pixels CSS), assemble, puis fait enregistrer. */
  ipcMain.handle(
    'app:capturerZone',
    async (e, zone: { x: number; y: number; width: number; height: number }) => {
      const z = e.sender.getZoomFactor()
      const img = await e.sender.capturePage({
        x: Math.round(zone.x * z),
        y: Math.round(zone.y * z),
        width: Math.max(1, Math.round(zone.width * z)),
        height: Math.max(1, Math.round(zone.height * z))
      })
      /* Les octets du PNG, pas une data URL : pas de base64 à fabriquer ni à relire. */
      return img.toPNG()
    }
  )
  on('rolls:exportImage', async (png: Uint8Array) => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const session = timeline.currentSession()
    const safe = session.label.replace(/[^\p{L}\p{N}\-_ ]/gu, '').trim() || 'seance'
    const res = await dialog.showSaveDialog(win, {
      title: 'Exporter les statistiques en image',
      defaultPath: join(app.getPath('documents'), `statistiques-${safe}.png`),
      filters: [{ name: 'Image PNG', extensions: ['png'] }]
    })
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, Buffer.from(png))
    return res.filePath
  })
  /* Les statistiques dans le presse-papiers : on les colle ensuite dans un message. */
  on('rolls:copierImage', (png: Uint8Array) => {
    clipboard.writeImage(nativeImage.createFromBuffer(Buffer.from(png)))
    return true
  })
  on('rolls:exportCsv', async () => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const session = timeline.currentSession()
    const safe = session.label.replace(/[^\p{L}\p{N}\-_ ]/gu, '').trim() || 'seance'
    const res = await dialog.showSaveDialog(win, {
      title: 'Exporter les jets',
      defaultPath: join(app.getPath('documents'), `jets-${safe}.csv`),
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (res.canceled || !res.filePath) return null
    writeFileSync(res.filePath, rolls.rollsCsv(), 'utf8')
    return res.filePath
  })

  /* ---------------- tours ---------------- */

  /* Rien n'est écrit en base : les tours vivent en mémoire, le temps d'un
     combat. D'où `ipcMain.handle` tout court, sans pas de Ctrl+Z. */
  ipcMain.handle('tours:etat', () => tours.etat())
  ipcMain.handle('tours:candidats', () => tours.candidats())
  ipcMain.handle('tours:ouvrir', () => tours.ouvrir())
  ipcMain.handle('tours:carac', (_e, key: string | null) => tours.choisirCarac(key))
  ipcMain.handle('tours:saisir', (_e, cle: string, patch) => tours.saisir(cle, patch))
  ipcMain.handle('tours:ajouter', (_e, cle: string) => tours.ajouter(cle))
  ipcMain.handle('tours:retirer', (_e, cle: string) => tours.retirer(cle))
  ipcMain.handle('tours:commencer', () => tours.commencer())
  ipcMain.handle('tours:annuler', () => tours.annuler())
  /* Un round de plus : ce qui se comptait en tours en perd un. */
  ipcMain.handle('tours:suivant', () => {
    const avant = tours.etat()?.round
    const t = tours.suivant()
    if (t && avant != null && t.round > avant && chars.vieillirModifs(apresUnTour)) modifsVieillis()
    return t
  })
  ipcMain.handle('tours:precedent', () => tours.precedent())
  ipcMain.handle('tours:retarder', () => tours.retarder())
  ipcMain.handle('tours:main', (_e, cle: string) => tours.donnerMain(cle))
  ipcMain.handle('tours:deplacer', (_e, cle: string, vers: number) => tours.deplacer(cle, vers))
  ipcMain.handle('tours:fin', () => {
    const t = tours.fin()
    if (chars.vieillirModifs(apresLeCombat)) modifsVieillis()
    return t
  })

  /* ---------------- préparation des personnages ---------------- */

  ipcMain.handle('prepa:etat', () => prepa.etat())
  ipcMain.handle('prepa:ouvrir', () => prepa.ouvrir())
  ipcMain.handle('prepa:clore', () => prepa.clore())
  ipcMain.handle('prepa:montrer', (_e, on: boolean) => prepa.montrer(on))

  /* ---------------- régie ---------------- */

  on('display:state', () => display.getState())
  on('display:screens', () => display.listScreens())
  on('display:show', (slide: SlidePayload) => display.show(slide))
  /** Ce qu'un élément devient à l'écran. Le son n'est pas une diapositive. */
  const slideOf = (itemId: number): SlidePayload | null => {
    const it = lib.getItem(itemId)
    if (!it) return null
    const url = mediaUrl(it.relPath)
    if (it.kind === 'image' && url) return { type: 'image', itemId, url, title: it.title }
    if (it.kind === 'video' && url) return { type: 'video', itemId, url, title: it.title, loop: true }
    if (it.kind === 'doc') return { type: 'text', title: it.title, html: it.body ?? '' }
    return null
  }

  const asAudio = (itemId: number, playing: boolean): boolean => {
    const it = lib.getItem(itemId)
    const url = mediaUrl(it?.relPath ?? null)
    if (!it || it.kind !== 'audio' || !url) return false
    /* Un fichier nu, pas un son de la sonothèque : il ne garde pas le nom du précédent. */
    display.setAudio({ itemId, url, title: it.title, playing, sonId: null, fondu: 2 })
    return true
  }

  /**
   * Une image montrée aux joueurs s'ouvre **en fenêtre sur le direct**, d'où
   * qu'on la montre : le plan reste dessous, et on la referme sans rien perdre.
   * Il n'y a plus de choix « à la place du direct ». Une vidéo ou un texte,
   * qui ne tiennent pas en fenêtre, prennent l'écran.
   */
  const montrerImage = (itemId: number): DisplayState | null =>
    lib.getItem(itemId)?.kind === 'image' ? display.ouvrirFenetre(itemId) : null

  on('display:showItem', (itemId: number) => {
    if (asAudio(itemId, true)) return display.getState()
    const fenetre = montrerImage(itemId)
    if (fenetre) return fenetre
    const slide = slideOf(itemId)
    return slide ? display.show(slide) : display.getState()
  })

  /** Le Paravent n'a qu'un visuel : ce qu'on montre part tout de suite, dans la manière choisie. */
  on('display:directItem', (itemId: number, ms?: number, mode?: Transition) => {
    if (asAudio(itemId, true)) return display.getState()
    const fenetre = montrerImage(itemId)
    if (fenetre) return fenetre
    const slide = slideOf(itemId)
    return slide ? display.passerEnDirect(slide, undefined, ms ?? 800, mode ?? 'fondu') : display.getState()
  })

  /* ---- collages : plusieurs images sur le même écran ---- */

  /* Écrire dans une case : sa légende sous l'image, ou son texte si elle n'en
     porte pas. La temporisation de la frappe est côté régie. */
  on('display:cellCaption', (index: number, caption: string) =>
    display.ecrireCase(index, { caption })
  )
  on('display:cellText', (index: number, texte: string, color?: string) =>
    display.ecrireCase(index, { texte, color })
  )
  on('display:frame', (cell: number | null, frame: Frame) => display.frameImage(cell, frame)
  )
  on('display:prepareCell', (index: number, itemId: number | null) => {
    if (itemId == null) return display.prepareCell(index, null)
    const it = lib.getItem(itemId)
    const url = mediaUrl(it?.relPath ?? null)
    if (!it || it.kind !== 'image' || !url) return display.getState()
    return display.prepareCell(index, { kind: 'image', itemId: it.id, url, title: it.title })
  })
  on('display:texts', (texts: TextOverlay[]) => display.setTexts(texts))
  on('display:blackout', () => display.blackout())
  on('display:arreterPresentation', () => display.arreterPresentation())
  on('display:freeze', (on2: boolean) => display.setFrozen(on2))
  on('display:pionsEnPause', (on2: boolean) => display.setPionsEnPause(on2 === true))
  on('display:pionLabels', (on2: boolean) => display.setPionLabels(on2))
  on('display:vision', (v: 'regards' | 'jour') => display.setVision(v))
  on('display:pionPv', (on2: boolean) => display.setPionPv(on2))
  // EN COMMENTAIRE — décompte de minuit (Nouvel An)
  // on(
    // 'display:nouvelAn',
    // (patch: {
      // on?: boolean
      // essai?: number | null
      // ferme?: number | null
      // finMinuit?: { cible: number; a: number } | null
    // }) =>
    // display.setNouvelAn(patch)
  // )
  on('display:horloge', (patch: { on?: boolean; secondes?: boolean }) => display.setHorloge(patch))
  on('display:encart', (patch: any) => display.setEncart(patch))
  on('display:fenetre', (itemId: number, grande?: boolean) =>
    display.ouvrirFenetre(itemId, !!grande)
  )
  on('display:reglerFenetre', (itemId: number, patch: any) => display.reglerFenetre(itemId, patch))
  on('display:fermerFenetre', (itemId?: number) => display.fermerFenetre(itemId))
  on('display:retirerDe', (id?: number) => display.retirerDe(id))
  on('display:retirerCompetence', (id?: number) => display.retirerCompetence(id == null ? undefined : { id }))
  on('sm:jetsAttendus', (liste: { characterId: number; titre: string; caracKey: string }[]) =>
    mobile.poserJetsAttendus(liste)
  )
  on('display:annoncerSm', (a: Omit<AnnonceSm, 'id'>) => display.annoncerSm(a))
  on('display:retirerAnnonceSm', (id?: number) => display.retirerAnnonceSm(id))
  on('display:setOutput', (id: number | null) => display.setOutput(id))
  on('display:openPlayer', () => display.openPlayer())
  on('display:closePlayer', () => display.closePlayer())
  on('display:togglePlayer', () => display.togglePlayer())
  on('display:audio', (patch: any) => display.setAudio(patch))

  /* ---------------- lieu en scène, pions, pointeur ---------------- */

  /**
   * Afficher un lieu en direct : sa carte part aux joueurs dans la manière
   * choisie, ses pions avec elle — jamais sur la carte du lieu précédent. Son
   * ambiance est chargée **en pause** : on la lance quand la scène commence.
   * Un lieu sans plan prend la scène sans toucher à l'image.
   */
  on('display:directPlace', (placeId: number, ms?: number, mode?: Transition) => {
    const p = places.getPlace(placeId)
    if (!p) return display.getState()
    const slide = p.mapItemId ? slideOf(p.mapItemId) : null
    if (slide) display.passerEnDirect(slide, placeId, ms ?? 800, mode ?? 'fondu')
    else display.setPlace(placeId)
    if (p.ambienceItemId) asAudio(p.ambienceItemId, false)
    return display.getState()
  })

  /** Bascule immédiate, sans préparation : le lieu prend effet tout de suite. */
  on('display:setPlace', (placeId: number | null) => {
    display.setPlace(placeId)
    if (placeId != null) {
      const p = places.getPlace(placeId)
      if (p?.mapItemId) {
        const slide = slideOf(p.mapItemId)
        if (slide) display.show(slide)
      }
      if (p?.ambienceItemId) asAudio(p.ambienceItemId, false)
    }
    return display.getState()
  })

  /** Qui se tient où : les joueurs posés, lieu par lieu, pour la liste des lieux. */
  on('pions:presence', () => pions.pionsParLieu())
  /** Les pions d'un lieu quelconque : la régie prépare un lieu qui n'est pas encore en scène. */
  on('pions:of', (placeId: number | null) => ({
    pions: pions.listPions(placeId),
    size: pions.pionSize(placeId)
  }))
  on('pions:add', (input: any) => {
    pions.addPion(input)
    return display.refreshPions()
  })
  on('pions:move', (id: number, x: number, y: number) => {
    /* Lâché à la souris en plein pas : le glissement s'arrête, sinon ses
       dernières positions écraseraient la pose choisie. */
    arreterVol(id)
    pions.movePion(id, x, y)
    return display.refreshPions()
  })
  /* Les trois gestes du pion. Chacun rend l'état de diffusion : un pion qu'on
     cache doit en sortir tout de suite, pas au prochain rafraîchissement. */
  on('pions:rotate', (id: number, deg: number) => {
    pions.tournerPion(id, deg)
    return display.refreshPions()
  })
  on('pions:layer', (id: number, ou: 'devant' | 'derriere') => {
    pions.calquePion(id, ou)
    return display.refreshPions()
  })
  /* Faire une fiche à un pion nommé. Le gabarit est celui de la campagne :
     une seule fiche pour tout le monde, PNJ compris. */
  on('pions:promote', (id: number) => {
    const tpl = chars.campaignSheet()
    pions.promouvoirPion(id, tpl.id)
    display.refreshJoueurs()
    return display.refreshPions()
  })
  on('pions:hide', (id: number, cache: boolean) => {
    pions.cacherPion(id, cache)
    return display.refreshPions()
  })
  on('pions:anonyme', (id: number, anonyme: boolean) => {
    pions.anonymiserPion(id, anonyme)
    return display.refreshPions()
  })
  /* Un pas aux flèches : droit devant, arrêté au contact, calculé ici où vivent
     les murs. Le pion glisse jusqu'à sa pose en 250 ms, par cinq positions
     rangées de suite : la table le voit marcher, pas sauter. Un appui en plein
     glissement part de la CIBLE du pas en cours, jamais de la position
     intermédiaire — sinon les pas raccourciraient. Rend la pose finale en
     fractions d'écran, pour que le pupitre se recale. */
  on('pions:pas', (id: number, d: Direction, traverse: boolean) => {
    /* Une direction inconnue ne fait rien — et surtout n'interrompt pas le
       pas en cours. */
    if (!DIRECTIONS.includes(d)) return null
    const p = pions.getPion(id)
    if (!p) return null
    const vol = arreterVol(id)
    const depart = vol?.cible ?? p
    const t = mobile.terrainDuLieu(p.placeId, !!traverse)
    const { w, h } = t.cadre
    const de = mobile.pionVersPlan(p.placeId, depart)
    const { pose, cap } = faireUnPas(t, { x: de.x * w, y: de.y * h }, d)
    const arrive = mobile.planVersPionDuLieu(p.placeId, { x: pose.x / w, y: pose.y / h })
    pions.tournerPion(id, cap)
    const de0 = { x: p.x, y: p.y }
    let i = 0
    const battre = (): void => {
      i++
      const k = i / 5
      const fin = i >= 5
      pions.movePion(
        id,
        fin ? arrive.x : de0.x + (arrive.x - de0.x) * k,
        fin ? arrive.y : de0.y + (arrive.y - de0.y) * k
      )
      mobile.pendantUnPas(() => display.refreshPions())
      if (fin || !pions.getPion(id)) arreterVol(id)
    }
    enVol.set(id, { cible: { x: arrive.x, y: arrive.y }, timer: setInterval(battre, 50) })
    mobile.pendantUnPas(() => display.refreshPions())
    return { x: arrive.x, y: arrive.y, rotation: cap }
  })
  /* Un battement de déplacement libre : le MJ pousse le disque, le pion avance
     de ce que le temps écoulé permet, et longe les murs qu'il touche. Rien ne
     tourne ici entre deux battements : le disque lâché, le pion est arrêté. */
  on('pions:libre', (id: number, pousse: { x: number; y: number }, dt: number, traverse: boolean) => {
    if (![pousse?.x, pousse?.y, dt].every(Number.isFinite)) return
    const p = pions.getPion(id)
    if (!p) return
    arreterVol(id)
    const t = mobile.terrainDuLieu(p.placeId, !!traverse)
    const { w, h } = t.cadre
    const de = mobile.pionVersPlan(p.placeId, p)
    const { pose, cap } = marcherLibrement(t, { x: de.x * w, y: de.y * h }, pousse, Math.min(0.15, Math.max(0, dt)))
    const arrive = mobile.planVersPionDuLieu(p.placeId, { x: pose.x / w, y: pose.y / h })
    pions.tournerPion(id, cap)
    pions.movePion(id, arrive.x, arrive.y)
    mobile.pendantUnPas(() => display.refreshPions())
  })
  /* Quelles flèches sont libres d'où le pion se tient (ou va se tenir, s'il
     glisse) : les autres sont grisées. */
  on('pions:voies', (id: number, traverse: boolean) => {
    const p = pions.getPion(id)
    if (!p) return null
    const t = mobile.terrainDuLieu(p.placeId, !!traverse)
    const de = mobile.pionVersPlan(p.placeId, enVol.get(id)?.cible ?? p)
    return voiesOuvertes(t, { x: de.x * t.cadre.w, y: de.y * t.cadre.h })
  })
  /* Le pion qui ne paraît que sous un regard : la table le filtre elle-même. */
  on('pions:demarche', (id: number, pas: Demarche) => {
    pions.setPas(id, pas)
    return display.refreshPions()
  })
  on('pions:regard', (id: number, on: boolean) => {
    pions.setRegard(id, on)
    return display.refreshPions()
  })
  on('pions:remove', (id: number) => {
    pions.removePion(id)
    return display.refreshPions()
  })
  on('pions:clear', (placeId: number) => {
    const n = pions.clearPions(placeId)
    display.refreshPions()
    return n
  })
  /* La caméra de la table : elle vit dans l'état de diffusion, pas dans le
     cadrage de la diapositive — voir `focusPionId`. */
  on('pions:focus', (id: number | null) => display.setFocusPion(id))
  on('pions:size', (placeId: number, size: number) => {
    pions.setPionSize(placeId, size)
    return display.refreshPions()
  })
  /* L'échelle d'un plan : la lire, la fixer au trait, et dire si les pions la
     suivent. Chaque changement rediffuse la taille des pions. */
  on('places:echelle', (placeId: number) => mobile.avecPionCarte(placeId, echelle.echelleDe(placeId)))
  on('places:etalonner', (placeId: number, metres: number | null) => {
    const e = echelle.etalonner(placeId, metres)
    display.refreshPions()
    return mobile.avecPionCarte(placeId, e)
  })
  on('pions:main', (placeId: number, main: boolean) => {
    const e = echelle.poserPionMain(placeId, main)
    display.refreshPions()
    return mobile.avecPionCarte(placeId, e)
  })

  /** Le pointeur : flux léger, sans rediffuser tout l'état. */
  ipcMain.on('display:pointer', (_e, p: { x: number; y: number } | null) => display.setPointer(p))
}
