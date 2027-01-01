import { contextBridge, ipcRenderer } from 'electron'
import type { FenetreChasse, ParoleObjet, Passage, TextePrepare, TexteTarot } from '@shared/parole'
import type { CarnetVu, GenreCarnet, GrimoireCarnet, OutilIndice } from '@shared/carnetChasse'
import type { Brut } from '@shared/reglages'
import type { Direction } from '@shared/fleches'
import type { Demarche, BruitageSignal } from '@shared/bruitages'
import type {
  CatalogueObjetWow,
  EffetFicheWow,
  EnvoiWow,
  JoueurWow,
  ObjetFicheWow,
  PersoAAssocier,
  QuetePreparee,
  Regles,
  ServeurWow
} from '@shared/wow'
import type { Modif } from '@shared/modifs'
import type { EvenementSm } from '@shared/santeMentale'
import type { ContenuDes, ResultatTirage, TableDes, TirageDes, TypeEffet } from '@shared/tablesDes'
import type { Cible, Plage } from '@shared/surlignage'
import type { BrecheExportee, Cadre, Construction } from '@shared/construction'
import type { AppareilChasse, OutilChasse, OutilObjet } from '@shared/chasse'
import type { AssetConstruction } from '@shared/constructionAssets'
import type { NaturePoint, PointPassage } from '@shared/passages'
import type { AlerteEmpreinte, Empreinte, EmpreinteDeSeance, EmpreinteMj, EtatEmpreinte } from '@shared/empreintes'
import type {
  JetSm,
  ChoixReinit,
  ImportBilan,
  ImportChoix,
  ImportSource,
  Annotation,
  MotifVibration,
  Son,
  SonJoue,
  SonsMj,
  ZoneSon,
  FicheDuLieu,
  LieuScenario,
  SorteCarte,
  Trame,
  TrameCarte,
  TrameLien,
  TrameType,
  Encart,
  Beat,
  ButinLigne,
  CampaignPlayer,
  CarnetPlayer,
  CatalogueEntry,
  Frame,
  CadreCarre,
  Character,
  ExamenFait,
  ExamenJob,
  CharacterData,
  CharacterKind,
  CharacterLogEntry,
  DisplayState,
  AnnonceSm,
  EchellePlan,
  EntrantTour,
  ToursMj,
  PreparationEtat,
  EffetObjet,
  EffetSurEntite,
  FolderNode,
  GlypheObjet,
  Inventaire,
  MeubleDuPlan,
  Objet,
  ObjetFamille,
  ObjetPlacement,
  PortObjet,
  GameSession,
  Item,
  ItemFilter,
  Mur,
  NatureMur,
  Pion,
  PionsDuLieu,
  CalqueBrouillard,
  Lumiere,
  NatureOuverture,
  DemandeFouille,
  DemandePorte,
  Ouverture,
  Place,
  Astre,
  CielDuLieu,
  PochetteDoc,
  PochetteOnglet,
  Pointer,
  ProjectInfo,
  RecentProject,
  Roll,
  RollRecord,
  RollRequest,
  LibraryRoot,
  MobileDevice,
  MobileInfo,
  MobileNudge,
  MobilePing,
  MobileRoll,
  MotSecret,
  ScreenInfo,
  Sexe,
  SheetModel,
  SheetTemplate,
  SlidePayload,
  TemplateSpec,
  TextOverlay,
  Transition,
  StatsEcran
} from '@shared/types'
import type { Ambiance } from '@shared/ambiance'

/**
 * Un élément tel que le voit l'interface : avec ses URL jdr:// prêtes à
 * l'emploi — le fichier, et la vignette gravée par l'examen quand il y en a une.
 */
export type UiItem = Item & { url: string | null; poster: string | null }
/** La pochette entière : ses rangements, et ce qui y est rangé. */
export type UiPochette = { onglets: PochetteOnglet[]; docs: PochetteDoc[] }
/** Ce qu'on écrit d'une découverte ou d'un déclencheur. */
export type ContenuCarte = {
  sorte?: SorteCarte
  titre?: string
  si?: string
  alors?: string
  beatId?: number | null
  objetIds?: number[]
  pnjIds?: number[]
}
export type UiFolder = Omit<FolderNode, 'items' | 'children'> & {
  items: UiItem[]
  children: UiFolder[]
}

const call = <R>(channel: string, ...args: unknown[]): Promise<R> =>
  ipcRenderer.invoke(channel, ...args) as Promise<R>

const api = {
  /** La Spirit Box : les voix de Windows, et un texte prononcé (octets d'un WAV). */
  spirit: {
    voix: () => call<{ nom: string; langue: string; genre: string }[]>('spirit:voix'),
    parler: (texte: string, voix: string | null, debit: number) =>
      call<Uint8Array>('spirit:parler', texte, voix, debit)
  },
  /**
   * Les outils qui parlent, en jeu. Chaque geste rend `null` s'il est fait,
   * sinon la raison du refus (« Elle est dans un sac. »).
   */
  parole: {
    dire: (objetId: number, texte: string) => call<string | null>('parole:dire', objetId, texte),
    ecrire: (objetId: number, t: TextePrepare) => call<string | null>('parole:ecrire', objetId, t),
    viser: (objetId: number, caseId: string) => call<string | null>('parole:viser', objetId, caseId),
    montrer: (f: { sorte: 'livre' | 'planche'; objetId: number } | null) => call<void>('parole:montrer', f),
    tarot: (arcane: string, texte: string) => call<void>('parole:tarot', arcane, texte),
    retirerTarot: () => call<void>('parole:retirerTarot'),
    table: () => call<FenetreChasse | null>('parole:table'),
    pages: (objetId: number) => call<Passage[]>('parole:pages', objetId)
  },
  app: {
    /** Ouvre le panneau d'émojis du système ; il écrit dans le champ qui a la main. */
    emojis: () => call<void>('app:emojis'),
    /** Depuis combien de secondes personne n'a touché la souris ni le clavier du PC. */
    inactif: () => call<number>('app:inactif'),
    /** Le portrait du MJ pris dans l'explorateur, copié dans la campagne ; null si on renonce. */
    portraitMj: () => call<string | null>('profil:portraitMj'),
    info: () =>
      call<{
        version: string
        dataRoot: string
        campaign: { id: number; name: string; system: string | null } | null
      }>('app:info'),
    openDataFolder: () => call<void>('app:openDataFolder'),
    /** Un geste de la barre de menus : annuler, coller, recharger, le zoom… */
    commande: (nom: string) => call<void>('app:commande', nom),
    /** Une zone de la fenêtre, en pixels CSS, capturée en PNG (ses octets). */
    capturerZone: (zone: { x: number; y: number; width: number; height: number }) =>
      call<Uint8Array>('app:capturerZone', zone),
    /** Mode développeur : la fenêtre du MJ à la taille du portable ? Null hors développement. */
    modePortable: () => call<boolean | null>('app:modePortable'),
    basculerModePortable: () => call<boolean>('app:basculerModePortable')
  },

  /**
   * Les réglages. Deux piles de chaînes — la campagne et le poste — que
   * `@shared/reglages` sait relire. Chaque geste rend la pile entière.
   */
  reglages: {
    campagne: () => call<Brut>('reglages:campagne'),
    poserCampagne: (cle: string, valeur: string | null) =>
      call<Brut>('reglages:poserCampagne', cle, valeur),
    poste: () => call<Brut>('reglages:poste'),
    poserPoste: (cle: string, valeur: string | null) =>
      call<Brut>('reglages:poserPoste', cle, valeur)
  },

  /**
   * World of Warcraft : le serveur du jeu (l'Aventure des joueurs), sa table
   * et la boîte des joueurs. Voir `main/wow.ts`.
   */
  wow: {
    etat: () => call<ServeurWow>('wow:etat'),
    demarrer: () => call<ServeurWow>('wow:demarrer'),
    table: () => call<JoueurWow[]>('wow:table'),
    envoyer: (ids: string[], quoi: EnvoiWow) => call<boolean>('wow:envoyer', ids, quoi),
    qr: (url: string) => call<string>('wow:qr', url),
    adresse: (page: 'Arbre-de-talents.html' | 'Editeur-de-cartes.html') =>
      call<string | null>('wow:adresse', page),
    fenetreJoueur: (joueur: string) => call<boolean>('wow:fenetreJoueur', joueur),
    ouvrirDonnees: () => call<boolean>('wow:ouvrirDonnees'),
    simulateur: (publier: boolean) => call<{ ok: boolean; texte: string }>('wow:simulateur', publier),
    /** Les quêtes préparées de la campagne ouverte (quetes-wow.json). */
    quetes: () => call<QuetePreparee[]>('wow:quetes'),
    /** Les personnages créés dans l'Aventure qui attendent leur joueur. */
    aAssocier: () => call<PersoAAssocier[]>('wow:aAssocier'),
    /** Le joueur de l'Aventure d'un personnage de l'Écran, s'il en a un. */
    joueurDe: (characterId: number) => call<string | null>('wow:joueurDe', characterId),
    /** Poser ou retirer un effet depuis la fiche : il part dans l'Aventure du joueur. */
    effetFiche: (characterId: number, effet: EffetFicheWow) => call<boolean>('wow:effetFiche', characterId, effet),
    /** Le niveau d'un personnage WoW, posé sur sa fiche : son Aventure suit. */
    niveau: (characterId: number, niveau: number) => call<Character | null>('wow:niveau', characterId, niveau),
    /** Armure, défense, initiative, résistances d'un personnage WoW, réglées sur sa fiche : son Aventure suit. */
    combat: (characterId: number, totaux: Record<string, number>) =>
      call<Character | null>('wow:combat', characterId, totaux),
    /** Chercher dans le catalogue d'objets du jeu, par le nom. */
    chercherObjets: (texte: string) => call<CatalogueObjetWow[]>('wow:chercherObjets', texte),
    /** Donner ou reprendre un objet depuis la fiche : reçu tout de suite, ou à sa prochaine connexion. */
    objetFiche: (characterId: number, envoi: ObjetFicheWow) =>
      call<'recu' | 'en-attente' | 'echec'>('wow:objetFiche', characterId, envoi),
    associer: (characterId: number, choix: { playerId?: number | null; nouveau?: string | null }) =>
      call<void>('wow:associer', characterId, choix),
    /** Un personnage vient d'être créé dans l'Aventure. Renvoie le désabonnement. */
    onAAssocier: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('wow:aAssocier', h)
      return (): void => void ipcRenderer.removeListener('wow:aAssocier', h)
    },
    choisirDossier: () => call<{ ok: boolean; message: string | null }>('wow:choisirDossier')
  },

  /**
   * Le projet ouvert — un dossier de campagne. Changer de projet recharge
   * l'interface : les promesses de `new`, `open` et `openPath` ne se résolvent
   * donc jamais côté appelant quand la bascule a lieu.
   */
  project: {
    current: () => call<ProjectInfo | null>('project:current'),
    recents: () => call<RecentProject[]>('project:recents'),
    create: (regles?: Regles) => call<ProjectInfo | null>('project:new', regles),
    open: () => call<ProjectInfo | null>('project:open'),
    openPath: (dir: string) => call<ProjectInfo | null>('project:openPath', dir),
    update: (patch: { name?: string; system?: string | null }) =>
      call<ProjectInfo | null>('project:update', patch),
    reveal: () => call<void>('project:reveal'),
    forget: (dir: string) => call<void>('project:forget', dir)
  },

  /** Les joueurs : le carnet de l'application, et les inscrits de la campagne. */
  players: {
    carnet: () => call<CarnetPlayer[]>('players:carnet'),
    /** Masquer quelqu'un dans le carnet, ou l'y remettre. */
    masquer: (uid: string, masque: boolean) => call<void>('players:masquer', uid, masque),
    list: () => call<CampaignPlayer[]>('players:list'),
    create: (name: string) => call<CampaignPlayer>('players:create', name),
    enroll: (uid: string) => call<CampaignPlayer>('players:enroll', uid),
    update: (id: number, patch: { name?: string; color?: string | null }) =>
      call<CampaignPlayer | null>('players:update', id, patch),
    setCharacter: (id: number, characterId: number | null) =>
      call<CampaignPlayer | null>('players:setCharacter', id, characterId),
    remove: (id: number) => call<void>('players:remove', id),
    deleteFromCarnet: (uid: string) => call<void>('players:deleteFromCarnet', uid),
    /** Renommer une personne du carnet qui n'est pas inscrite à la campagne ouverte. */
    renameCarnet: (uid: string, name: string) =>
      call<CarnetPlayer | null>('players:renameCarnet', uid, name)
  },

  /** Le dossier de campagne : c'est lui qui fait foi. */
  /**
   * L'examen des médias. Seul le graveur — la fenêtre cachée d'examen.html —
   * appelle ces trois-là : il demande du travail, rend ce qu'il a vu, et
   * prévient quand il n'y a plus rien.
   */
  examen: {
    suivant: () => call<ExamenJob | null>('examen:suivant'),
    fait: (f: ExamenFait) => call<void>('examen:fait', f),
    fini: () => call<void>('examen:fini'),
    /** Ceux-là, en revanche, sont pour la fenêtre des paramètres. */
    etat: () => call<{ actif: boolean; reste: number }>('examen:etat'),
    tout: () => call<number>('examen:tout')
  },

  library: {
    root: () => call<LibraryRoot>('library:root'),
    rescan: () => call<LibraryRoot>('library:rescan'),
    openRoot: () => call<void>('library:openRoot'),

    /** Le dossier a bougé sur le disque. Renvoie la fonction de désabonnement. */
    onChanged: (cb: (s: LibraryRoot) => void) => {
      const h = (_e: unknown, s: LibraryRoot): void => cb(s)
      ipcRenderer.on('library:changed', h)
      return (): void => {
        ipcRenderer.removeListener('library:changed', h)
      }
    }
  },

  folders: {
    tree: () => call<{ tree: UiFolder[]; orphans: UiItem[] }>('folders:tree'),
    create: (parentRel: string, name: string) => call<string>('folders:create', parentRel, name),
    /** Un dossier de l'app (`.ecran-du-maitre/…`), créé s'il manque ; rend son chemin. */
    assurer: (rel: string, icone: string | null = null) => call<string>('folders:assurer', rel, icone),
    rename: (rel: string, name: string) => call<string>('folders:rename', rel, name),
    move: (rel: string, destRel: string) => call<string>('folders:move', rel, destRel),
    trash: (rel: string) => call<void>('folders:trash', rel),
    decor: (rel: string, icon: string | null, color: string | null) =>
      call<void>('folders:decor', rel, icon, color),
    reveal: (rel: string) => call<void>('folders:reveal', rel),
    /** Choisit un dossier de rangement dans l'explorateur, au sein de la campagne. */
    choose: (title?: string) =>
      call<{ rel: string | null; erreur: string | null }>('folders:choose', title)
  },

  /** Les documents gardés sous la main pendant la séance. */
  annexes: {
    list: () => call<UiItem[]>('annexes:list'),
    add: (itemId: number) => call<UiItem[]>('annexes:add', itemId),
    remove: (itemId: number) => call<UiItem[]>('annexes:remove', itemId),
    reorder: (itemIds: number[]) => call<UiItem[]>('annexes:reorder', itemIds)
  },

  /** Les tables de dés : les types d’effets de la campagne, et les tables de chaque séance. */
  tablesDes: {
    listTypes: () => call<TypeEffet[]>('tablesDes:listTypes'),
    ecrireType: (t: Omit<TypeEffet, 'id' | 'ord'> & { id?: number }) => call<TypeEffet[]>('tablesDes:ecrireType', t),
    effacerType: (id: number) => call<TypeEffet[]>('tablesDes:effacerType', id),
    rangerTypes: (ids: number[]) => call<TypeEffet[]>('tablesDes:rangerTypes', ids),
    /** Combien d’effets citent ce type, dans toute la campagne. */
    usagesType: (id: number) => call<number>('tablesDes:usagesType', id),
    contenu: (sessionId: number) => call<ContenuDes>('tablesDes:contenu', sessionId),
    ecrireGroupe: (g: { id?: number; sessionId: number; nom: string }) => call<ContenuDes>('tablesDes:ecrireGroupe', g),
    /** Emporte ses tables. */
    effacerGroupe: (id: number) => call<ContenuDes>('tablesDes:effacerGroupe', id),
    rangerGroupes: (sessionId: number, ids: number[]) => call<ContenuDes>('tablesDes:rangerGroupes', sessionId, ids),
    ecrireTable: (t: Omit<TableDes, 'id' | 'ord' | 'sortis' | 'sessionId'> & { id?: number }) =>
      call<ContenuDes>('tablesDes:ecrireTable', t),
    effacerTable: (id: number) => call<ContenuDes>('tablesDes:effacerTable', id),
    rangerTables: (groupeId: number, ids: number[]) => call<ContenuDes>('tablesDes:rangerTables', groupeId, ids),
    /** En fin du groupe du même nom de l’autre séance, créé au besoin. */
    copierTable: (id: number, versSessionId: number) => call<void>('tablesDes:copierTable', id, versSessionId),
    /** Un jet pour le MJ seul : noté dans l’historique de la séance. */
    tirer: (tableId: number, sansRepetition: boolean) => call<ResultatTirage>('tablesDes:tirer', tableId, sansRepetition),
    tirages: (sessionId: number) => call<TirageDes[]>('tablesDes:tirages', sessionId),
    effacerTirages: (sessionId: number) => call<number>('tablesDes:effacerTirages', sessionId)
  },

  /** La santé mentale : les événements de chaque séance. */
  sm: {
    evenements: (sessionId: number) => call<EvenementSm[]>('sm:evenements', sessionId),
    /** Écrit (ou crée) un événement ; rend la liste de sa séance. */
    ecrire: (e: Omit<EvenementSm, 'id' | 'ord'> & { id?: number }) => call<EvenementSm[]>('sm:ecrire', e),
    effacer: (id: number) => call<EvenementSm[]>('sm:effacer', id),
    ranger: (sessionId: number, ids: number[]) => call<EvenementSm[]>('sm:ranger', sessionId, ids),
    /** Ajouté en fin de liste de l'autre séance. */
    dupliquer: (id: number, versSessionId: number) => call<void>('sm:dupliquer', id, versSessionId),
    /** Les événements du barème sous la séance active, si la campagne n'en a aucun. */
    semer: () => call<void>('sm:semer'),
    /** Les jets de Volonté attendus, pour que les téléphones les réclament. */
    jetsAttendus: (liste: { characterId: number; titre: string; caracKey: string }[]) =>
      call<void>('sm:jetsAttendus', liste),
    /** Un jet de personnage vient d'être noté (téléphone ou saisie du MJ). */
    onJet: (cb: (j: JetSm) => void) => {
      const h = (_: unknown, j: JetSm): void => cb(j)
      ipcRenderer.on('sm:jet', h)
      return () => void ipcRenderer.removeListener('sm:jet', h)
    }
  },

  /**
   * La pochette : ce que les joueurs ont en main sur leur téléphone.
   *
   * Chaque appel rend la pochette entière — onglets et documents. Elle tient
   * dans une poignée de lignes, et la reprendre en entier évite d'avoir à
   * recoudre un état à chaque geste.
   */
  pochette: {
    list: () => call<UiPochette>('pochette:list'),
    /** `playerId` nul : à toute la table. `ongletId` nul : dans l'onglet ouvert. */
    add: (itemId: number, playerId: number | null, ongletId: number | null) =>
      call<UiPochette>('pochette:add', itemId, playerId, ongletId),
    remove: (id: number) => call<UiPochette>('pochette:remove', id),
    setPlayer: (id: number, playerId: number | null) =>
      call<UiPochette>('pochette:setPlayer', id, playerId),
    /** Le montrer aux joueurs, ou le remettre en réserve. */
    setVisible: (id: number, visible: boolean) =>
      call<UiPochette>('pochette:setVisible', id, visible),
    /** Montré dès le départ : la réinitialisation de la séance le laisse montré. */
    setParDefaut: (id: number, on: boolean) => call<UiPochette>('pochette:setParDefaut', id, on),
    setOnglet: (id: number, ongletId: number | null) =>
      call<UiPochette>('pochette:setOnglet', id, ongletId),
    createOnglet: (name: string) => call<UiPochette>('pochette:createOnglet', name),
    renameOnglet: (id: number, name: string) => call<UiPochette>('pochette:renameOnglet', id, name),
    /** Colorier un onglet (clé d'une teinte des pions) — `null` la lui retire. */
    couleurOnglet: (id: number, couleur: string | null) =>
      call<UiPochette>('pochette:couleurOnglet', id, couleur),
    removeOnglet: (id: number) => call<UiPochette>('pochette:removeOnglet', id),
    reorderOnglets: (ids: number[]) => call<UiPochette>('pochette:reorderOnglets', ids),
    /** Ranger les documents dans cet ordre — ceux qu'on voit ; les autres gardent leur place. */
    reorderDocs: (ids: number[]) => call<UiPochette>('pochette:reorderDocs', ids),

    /** Un joueur vient d'ouvrir un document sur son téléphone. */
    onChanged: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('pochette:changee', h)
      return () => void ipcRenderer.removeListener('pochette:changee', h)
    }
  },

  /**
   * Les mots secrets : un texte pour un seul joueur, sur son téléphone.
   * Chaque appel rend la liste entière, comme la pochette.
   */
  mots: {
    list: () => call<MotSecret[]>('mots:list'),
    /** `envoyer` faux : le mot est gardé sur le moment `beatId`. `vibre` : faire vibrer le téléphone. */
    ecrire: (playerIds: number[], texte: string, beatId: number | null, envoyer: boolean, vibre: boolean) =>
      call<MotSecret[]>('mots:ecrire', playerIds, texte, beatId, envoyer, vibre),
    /** Retoucher un mot gardé — un mot parti ne se réécrit pas. Tout se joue par lot. */
    reecrire: (lot: string, texte: string, playerIds: number[], vibre: boolean) =>
      call<MotSecret[]>('mots:reecrire', lot, texte, playerIds, vibre),
    envoyer: (lot: string) => call<MotSecret[]>('mots:envoyer', lot),
    effacer: (lot: string) => call<MotSecret[]>('mots:effacer', lot),
    /** Un joueur vient d'ouvrir un mot sur son téléphone. */
    onChanged: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('mots:changes', h)
      return () => void ipcRenderer.removeListener('mots:changes', h)
    }
  },

  items: {
    list: (filter: ItemFilter = {}) => call<UiItem[]>('items:list', filter),
    get: (id: number) => call<UiItem | null>('items:get', id),
    update: (
      id: number,
      patch: Partial<Pick<Item, 'title' | 'body' | 'folderId' | 'placeId'>>
    ) => call<UiItem | null>('items:update', id, patch),
    createDoc: (folderRel: string, title: string) =>
      call<UiItem | null>('items:createDoc', folderRel, title),
    move: (rel: string, destRel: string) => call<string>('items:move', rel, destRel),
    rename: (rel: string, name: string) => call<string>('items:rename', rel, name),
    trash: (rel: string) => call<void>('items:trash', rel),
    importFiles: (folderRel = '') => call<UiItem[]>('items:import', folderRel),
    /** Une image du presse-papiers, enregistrée dans `folderRel` sous le nom `nom` (`ext` : « .png »…). */
    collerImage: (folderRel: string, nom: string, octets: Uint8Array, ext = '.png') =>
      call<UiItem | null>('items:collerImage', folderRel, nom, octets, ext),
    reveal: (relPath: string) => call<void>('items:reveal', relPath),
    /** Ouvrir le fichier avec le logiciel de Windows (Word pour un .docx…). */
    openWith: (relPath: string) => call<void>('items:openWith', relPath),
    /**
     * De quelle page d'un PDF on tire sa vignette. Elle se regrave ensuite
     * toute seule, et `library.onChanged` l'annonce.
     */
    thumbPage: (id: number, page: number) => call<UiItem | null>('items:thumbPage', id, page)
  },

  /**
   * Les tours : à qui de jouer. Tout vit en mémoire dans le processus
   * principal ; chaque geste rend l'état entier, que `onState` annonce aussi.
   */
  /**
   * La préparation des personnages : le MJ invite, les joueurs répartissent
   * leurs points sur leur téléphone. L'état vit dans le processus principal ;
   * `onEtat` l'annonce à chaque point posé, `onEcrit` quand une fiche est
   * validée — elle vient d'être écrite.
   */
  prepa: {
    etat: () => call<PreparationEtat>('prepa:etat'),
    ouvrir: () => call<PreparationEtat>('prepa:ouvrir'),
    clore: () => call<PreparationEtat>('prepa:clore'),
    montrer: (on: boolean) => call<PreparationEtat>('prepa:montrer', on),
    onEtat: (cb: (e: PreparationEtat) => void) => {
      const h = (_: unknown, e: PreparationEtat): void => cb(e)
      ipcRenderer.on('prepa:etat', h)
      return () => void ipcRenderer.removeListener('prepa:etat', h)
    },
    onEcrit: (cb: (characterId: number) => void) => {
      const h = (_: unknown, id: number): void => cb(id)
      ipcRenderer.on('prepa:ecrit', h)
      return () => void ipcRenderer.removeListener('prepa:ecrit', h)
    }
  },

  tours: {
    etat: () => call<ToursMj | null>('tours:etat'),
    candidats: () => call<EntrantTour[]>('tours:candidats'),
    ouvrir: () => call<ToursMj | null>('tours:ouvrir'),
    carac: (key: string | null) => call<ToursMj | null>('tours:carac', key),
    saisir: (cle: string, patch: Partial<Pick<EntrantTour, 'de' | 'carac' | 'montre'>>) =>
      call<ToursMj | null>('tours:saisir', cle, patch),
    ajouter: (cle: string) => call<ToursMj | null>('tours:ajouter', cle),
    retirer: (cle: string) => call<ToursMj | null>('tours:retirer', cle),
    commencer: () => call<ToursMj | null>('tours:commencer'),
    annuler: () => call<ToursMj | null>('tours:annuler'),
    suivant: () => call<ToursMj | null>('tours:suivant'),
    precedent: () => call<ToursMj | null>('tours:precedent'),
    retarder: () => call<ToursMj | null>('tours:retarder'),
    main: (cle: string) => call<ToursMj | null>('tours:main', cle),
    deplacer: (cle: string, vers: number) => call<ToursMj | null>('tours:deplacer', cle, vers),
    fin: () => call<ToursMj | null>('tours:fin'),
    onState: (cb: (t: ToursMj | null) => void) => {
      const h = (_e: unknown, t: ToursMj | null): void => cb(t)
      ipcRenderer.on('tours:state', h)
      return (): void => void ipcRenderer.removeListener('tours:state', h)
    }
  },

  /** Les pions posés sur l'écran joueurs, lieu par lieu. */
  /** Le point de départ d'un plan et ses passages vers les autres plans. */
  passages: {
    of: (placeId: number | null) => call<PointPassage[]>('passages:of', placeId),
    add: (input: { placeId: number; nature: NaturePoint; x: number; y: number }) =>
      call<PointPassage | null>('passages:add', input),
    update: (id: number, patch: Partial<Pick<PointPassage, 'x' | 'y' | 'rayon' | 'versPlaceId' | 'question'>>) =>
      call<PointPassage | null>('passages:update', id, patch),
    remove: (id: number) => call<void>('passages:remove', id)
  },
  /** Les empreintes UV cachées dans un plan. */
  empreintes: {
    of: (placeId: number | null) => call<Empreinte[]>('empreintes:of', placeId),
    add: (input: { placeId: number; x: number; y: number; imageItemId: number | null }) =>
      call<Empreinte>('empreintes:add', input),
    update: (id: number, patch: { x?: number; y?: number; rotation?: number; miroir?: boolean; imageItemId?: number | null }) =>
      call<Empreinte | null>('empreintes:update', id, patch),
    remove: (id: number) => call<void>('empreintes:remove', id),
    /** Ce que le MJ décide qu'on en voit : ne pas montrer (`cache`), flou, net. */
    juger: (id: number, etat: EtatEmpreinte) => call<void>('empreintes:juger', id, etat),
    /** Les empreintes qu'une lampe UV vient de trouver, en attente du MJ. */
    attentes: () => call<AlerteEmpreinte[]>('empreintes:attentes'),
    /** Les empreintes du plan de ce lieu, avec leur image et leur pièce, pour le volet. */
    duLieu: (placeId: number | null) => call<EmpreinteMj[]>('empreintes:duLieu', placeId),
    /** Toutes les empreintes de la séance, avec leur plan (page Outils de chasse). */
    seance: () => call<EmpreinteDeSeance[]>('empreintes:seance'),
    /** Les images d'empreintes livrées avec l'app. */
    galerie: () => call<{ fichier: string; url: string }[]>('empreintes:galerie'),
    /** Le document de la campagne pour une image de la galerie (copiée la première fois). */
    adopter: (fichier: string) => call<number | null>('empreintes:adopter', fichier),
    /** Crée la fiche « Lampe UV » dans la réserve. */
    lampe: () => call<unknown>('empreintes:lampe'),
    /** Le numéro de photo d'une empreinte (attribué la première fois) et sa pièce. */
    numero: (id: number) => call<{ photo: number; piece: string } | null>('empreintes:numero', id),
    /** Met la photo (PNG dessiné par le Paravent) dans la pochette, à toute la table. */
    transposer: (id: number, png: Uint8Array) =>
      call<{ photo: number; deja: boolean } | null>('empreintes:transposer', id, png),
    onAttente: (cb: (a: AlerteEmpreinte[]) => void) => {
      const h = (_e: unknown, a: AlerteEmpreinte[]): void => cb(a)
      ipcRenderer.on('empreintes:attente', h)
      return (): void => void ipcRenderer.removeListener('empreintes:attente', h)
    }
  },
  pions: {
    /** Poser des joueurs au point de départ du plan, rangés autour s'ils sont plusieurs. */
    auDepart: (placeId: number, characterIds: number[]) =>
      call<DisplayState>('pions:auDepart', placeId, characterIds),
    presence: () => call<Record<number, PionsDuLieu>>('pions:presence'),
    of: (placeId: number | null) =>
      call<{ pions: Pion[]; size: number }>('pions:of', placeId),
    add: (input: {
      placeId: number
      characterId?: number | null
      itemId?: number | null
      label?: string | null
      x: number
      y: number
      /** Le poser déjà caché des joueurs. */
      cache?: boolean
    }) => call<DisplayState>('pions:add', input),
    move: (id: number, x: number, y: number) => call<DisplayState>('pions:move', id, x, y),
    /** Un pas aux flèches, calculé au poste. Rend la pose en fractions d'écran. */
    pas: (id: number, d: Direction, traverse: boolean) =>
      call<{ x: number; y: number; rotation: number } | null>('pions:pas', id, d, traverse),
    /** Un battement de déplacement libre, `dt` en secondes : le poste avance le pion. */
    libre: (id: number, pousse: { x: number; y: number }, dt: number, traverse: boolean) =>
      call<void>('pions:libre', id, pousse, dt, traverse),
    /** Les flèches libres d'où le pion se tient. */
    voies: (id: number, traverse: boolean) =>
      call<Record<Direction, boolean> | null>('pions:voies', id, traverse),
    /** L'angle en degrés : c'est l'image qui tourne dans le jeton. */
    rotate: (id: number, deg: number) => call<DisplayState>('pions:rotate', id, deg),
    /** Le calque : devant tout le monde, ou derrière tout le monde. */
    layer: (id: number, ou: 'devant' | 'derriere') => call<DisplayState>('pions:layer', id, ou),
    /** Le soustraire aux joueurs, ou le leur rendre. */
    hide: (id: number, cache: boolean) => call<DisplayState>('pions:hide', id, cache),
    /** Le montrer sans son nom : les joueurs voient le jeton, pas qui c'est. */
    anonyme: (id: number, anonyme: boolean) => call<DisplayState>('pions:anonyme', id, anonyme),
    /** Ne le montrer qu'à la portée des regards des joueurs. */
    regard: (id: number, on: boolean) => call<DisplayState>('pions:regard', id, on),
    /** Sa démarche : les pas qu'on entend quand il marche. */
    demarche: (id: number, pas: Demarche) => call<DisplayState>('pions:demarche', id, pas),
    /** Lui faire une fiche : il devient un PNJ, sans bouger de la carte. */
    promote: (id: number) => call<DisplayState>('pions:promote', id),
    remove: (id: number) => call<DisplayState>('pions:remove', id),
    clear: (placeId: number) => call<number>('pions:clear', placeId),
    /** Suivre ce pion à l'écran, ou lâcher celui qu'on suivait avec `null`. */
    focus: (id: number | null) => call<DisplayState>('pions:focus', id),
    size: (placeId: number, size: number) => call<DisplayState>('pions:size', placeId, size),
    /** Les pions de ce lieu suivent-ils l'échelle, ou la taille réglée à la main ? */
    main: (placeId: number, main: boolean) => call<EchellePlan>('pions:main', placeId, main)
  },

  places: {
    list: () => call<Place[]>('places:list'),
    /** Les lieux d'une autre séance, pour en reprendre un. */
    ofSession: (sessionId: number) => call<Place[]>('places:ofSession', sessionId),
    /** Copie un lieu et tout ce qu'il tient dans la séance en cours ; rend l'id de la copie. */
    duplicate: (id: number) => call<number>('places:duplicate', id),
    get: (id: number) => call<Place | null>('places:get', id),
    /** Une autre apparence de la carte : la nuit, l'incendie. Rend le lieu qui porte le plan. */
    ajouterApparence: (placeId: number, itemId: number, nom: string) =>
      call<Place | null>('places:ajouterApparence', placeId, itemId, nom),
    /** Une image ou une vidéo à montrer dans ce lieu ; elle peut servir à d'autres. */
    attacherImage: (placeId: number, itemId: number) =>
      call<void>('places:attacherImage', placeId, itemId),
    detacherImage: (placeId: number, itemId: number) =>
      call<void>('places:detacherImage', placeId, itemId),
    renommerApparence: (id: number, nom: string) => call<void>('places:renommerApparence', id, nom),
    retirerApparence: (id: number) => call<void>('places:retirerApparence', id),
    /** L'apparence montrée ; `null`, la carte elle-même. */
    choisirApparence: (placeId: number, apparenceId: number | null) =>
      call<Place | null>('places:choisirApparence', placeId, apparenceId),
    upsert: (input: Partial<Place> & { name: string }) => call<Place>('places:upsert', input),
    /**
     * Changer l'image d'un plan sans déformer murs, portes, lumières, pions et
     * repères : ils gardent leur forme, centrés sur la nouvelle image.
     */
    remplacerCarte: (id: number, nouvelle: number) =>
      call<{ place: Place | null; pieces: number }>('places:remplacerCarte', id, nouvelle),
    remove: (id: number) => call<void>('places:remove', id),
    /**
     * Ranger un lieu ailleurs, ou le remuer parmi ses freres. `beforeId` dit
     * devant qui il se pose ; `null`, il va au bout. La liste entiere revient,
     * parce qu'un deplacement renumerote toute une fratrie.
     */
    move: (id: number, parentId: number | null, beforeId: number | null) =>
      call<Place[]>('places:move', id, parentId, beforeId),
    /**
     * Le contour qu'une piece occupe sur le plan de son etage, et le point par
     * lequel on l'a nommee.
     */
    zone: (id: number, zone: [number, number][] | null, ancre?: [number, number] | null) =>
      call<Place | null>('places:zone', id, zone, ancre),
    /**
     * Les pièces d'un étage viennent de suivre ses murs (recalage côté
     * serveur) : on relit les lieux, et `suites` dit les lieux nés d'une coupe.
     */
    onRecales: (cb: (e: { placeId: number; suites: string[] }) => void) => {
      const h = (_e: unknown, e: { placeId: number; suites: string[] }): void => cb(e)
      ipcRenderer.on('places:recales', h)
      return (): void => {
        ipcRenderer.removeListener('places:recales', h)
      }
    },
    /**
     * Rogner le plan du lieu : une copie rognée de l'image, à côté de
     * l'originale, et tout ce qui était posé dessus recalé.
     */
    /** Un niveau devient bâtiment, ou l'inverse — pièces et tracés suivent. */
    etage: (id: number, tier: 'niveau' | 'lieu') => call<void>('places:etage', id, tier),
    rogner: (id: number, cadre: { x: number; y: number; w: number; h: number }) =>
      call<Place | null>('places:rogner', id, cadre),
    /** Caler : l'image reste, tout ce qui est posé dessus se recale au cadre. */
    /** L'échelle du plan de ce lieu, et la taille que ses pions en tirent. */
    echelle: (id: number) => call<EchellePlan>('places:echelle', id),
    /** Fixer l'échelle au trait (mètres de la largeur du plan) — `null`, revenir aux portes. */
    etalonner: (id: number, metres: number | null) =>
      call<EchellePlan>('places:etalonner', id, metres),
    caler: (id: number, cadre: { x: number; y: number; w: number; h: number }) =>
      call<Place | null>('places:caler', id, cadre),
    /** Caler en tournant : `octets`, l'image redressée, que le lieu prend en copie. */
    calerTourne: (
      id: number,
      octets: Uint8Array,
      jpeg: boolean,
      cadre: { x: number; y: number; w: number; h: number }
    ) => call<Place | null>('places:calerTourne', id, octets, jpeg, cadre),
    /** Le groupe y est entre, ou on s'etait trompe. */
    seen: (id: number, seen: boolean) => call<Place | null>('places:seen', id, seen),
    /**
     * La largeur que prendront les prochaines portes et fenetres de cette
     * carte. `null` remet la largeur d'usine.
     */
    ouvLargeur: (id: number, largeur: number | null) =>
      call<Place | null>('places:ouvLargeur', id, largeur),
    /** Une zone eclairee une fois reste-t-elle decouverte, sur cette carte ? */
    lumGarde: (id: number, garde: boolean) =>
      call<Place | null>('places:lumGarde', id, garde),
    /** La règle de la mémoire posée sur toutes les cartes ; rend combien ont changé. */
    lumGardePartout: (garde: boolean) => call<number>('places:lumGardePartout', garde),
    /** Ce lieu n'est qu'une pièce : ses murs le referment, il ne se découpe pas. */
    pieceUnique: (id: number, unique: boolean) =>
      call<Place | null>('places:pieceUnique', id, unique),
    /** Ce qui peut arriver dans ce bâtiment se montre aussi sur tous ses lieux. */
    epingleArrivees: (id: number, oui: boolean) =>
      call<Place | null>('places:epingleArrivees', id, oui),
    /** Le nom de cette pièce s'écrit sur le plan des joueurs. */
    nomMontre: (id: number, oui: boolean) => call<Place | null>('places:nomMontre', id, oui),
    nomVertical: (id: number, oui: boolean) => call<Place | null>('places:nomVertical', id, oui),
    /** Le soleil ou la lune, et d'où vient sa lumière ; `null`, aucun. */
    astre: (id: number, astre: Astre | null) => call<Place | null>('places:astre', id, astre),
    cielEspace: (id: number, astre: Astre | null) =>
      call<Place | null>('places:cielEspace', id, astre),
    ciel: (id: number) => call<CielDuLieu>('places:ciel', id),
    /** La teinte générale de la carte et le temps qu'il y fait ; `null`, la carte telle quelle. */
    ambiance: (id: number, a: Ambiance | null) => call<Ambiance | null>('places:ambiance', id, a),
    lireAmbiance: (id: number) => call<Ambiance | null>('places:lireAmbiance', id),
    nord: (id: number, nord: number) => call<CielDuLieu>('places:nord', id, nord),
    /** Jusqu'ou le regard porte ici, en part de la largeur ; `null`, sans limite. */
    regardPortee: (id: number, portee: number | null) =>
      call<Place | null>('places:regardPortee', id, portee)
  },

  /**
   * Les annotations d'un lieu, pour le MJ seul. Rien ici ne passe par
   * `display` : la fenêtre joueurs ne peut pas les recevoir.
   */
  /**
   * Le surligneur du Paravent, pour le MJ seul : rien ici ne passe par
   * `display`. Chaque écriture est un pas de Ctrl+Z.
   */
  surlignage: {
    liste: () => call<Record<Cible, Plage[]>>('surlignage:liste'),
    remplacer: (changes: { cible: Cible; plages: Plage[] }[]) => call<void>('surlignage:remplacer', changes),
    effacer: (cibles: Cible[]) => call<void>('surlignage:effacer', cibles)
  },

  annotations: {
    of: (placeId: number | null) => call<Annotation[]>('annotations:of', placeId),
    counts: () => call<Record<number, number>>('annotations:counts'),
    add: (input: {
      placeId: number
      kind: 'repere' | 'texte'
      texte?: string
      color?: string | null
      x: number
      y: number
    }) => call<Annotation>('annotations:add', input),
    update: (id: number, patch: { texte?: string; color?: string | null }) =>
      call<Annotation | null>('annotations:update', id, patch),
    move: (id: number, x: number, y: number) =>
      call<Annotation | null>('annotations:move', id, x, y),
    remove: (id: number) => call<void>('annotations:remove', id)
  },

  /**
   * La réserve de la campagne : ce qui se trouve, se ramasse, se porte.
   *
   * La réserve tient des **modèles** ; poser un objet crée un exemplaire. Comme
   * les annotations et les murs, rien ici ne passe par `display` : ce que le MJ
   * sait d'un objet ne peut pas atteindre la fenêtre des joueurs.
   */
  /** Les textes du tarot, préparés carte par carte pour la séance. */
  tarot: {
    liste: () => call<TexteTarot[]>('tarot:liste'),
    ajouter: (arcane: string, texte: string) => call<void>('tarot:ajouter', arcane, texte),
    modifier: (id: number, texte: string) => call<void>('tarot:modifier', id, texte),
    retirer: (id: number) => call<void>('tarot:retirer', id)
  },

  /** Le carnet des chasseurs : ses lignes se règlent ici ; les marques viennent des téléphones. */
  carnetChasse: {
    etat: () => call<CarnetVu>('carnetChasse:etat'),
    ajouter: (genre: GenreCarnet, nom: string) => call<CarnetVu>('carnetChasse:ajouter', genre, nom),
    renommer: (id: number, nom: string) => call<CarnetVu>('carnetChasse:renommer', id, nom),
    retirer: (id: number) => call<CarnetVu>('carnetChasse:retirer', id),
    ordonner: (genre: GenreCarnet, ids: number[]) => call<CarnetVu>('carnetChasse:ordonner', genre, ids),
    /** Le grimoire du MJ : outils des indices, indices des entités, entités choisies. */
    grimoire: () => call<GrimoireCarnet>('carnetChasse:grimoire'),
    poserOutil: (indiceId: number, outil: OutilIndice | null) =>
      call<GrimoireCarnet>('carnetChasse:outil', indiceId, outil),
    lier: (entiteId: number, indiceId: number, oui: boolean) =>
      call<GrimoireCarnet>('carnetChasse:lier', entiteId, indiceId, oui),
    choisir: (entiteIds: number[]) => call<GrimoireCarnet>('carnetChasse:choisir', entiteIds),
    poserComportement: (entiteId: number, texte: string) =>
      call<GrimoireCarnet>('carnetChasse:comportement', entiteId, texte),
    /** Une marque posée sur un téléphone, une ligne changée : relire. */
    onChange: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('carnetChasse:change', h)
      return () => void ipcRenderer.removeListener('carnetChasse:change', h)
    }
  },

  objets: {
    /** Tout d'un coup : la réserve, ses rayons, et l'unité de valeur. */
    list: () =>
      call<{ objets: Objet[]; familles: ObjetFamille[]; unite: string; inventaires: Inventaire[] }>(
        'objets:list'
      ),
    /** Un nom suffit : la fiche se remplit après, l'objet existe tout de suite. */
    add: (input: { nom: string; familleId?: number | null }) => call<Objet>('objets:add', input),
    update: (
      id: number,
      patch: {
        nom?: string
        familleId?: number | null
        imageItemId?: number | null
        imageCadre?: CadreCarre | null
        unique?: boolean
        qte?: number
        poids?: string | null
        places?: number
        bonusSac?: number
        /** Un nombre seulement : l'unité appartient à la campagne. */
        valeur?: number | null
        prix?: Record<string, number> | null
        vu?: string
        su?: string
        equipable?: boolean
        /** Les endroits du corps où il peut aller — vide, il ne se porte pas. */
        emplacements?: string[]
        chargeNom?: string | null
        chargeMax?: number | null
        effets?: EffetObjet[]
        /** L'appareil de chasse qu'il représente ; `null`, un objet ordinaire. */
        outil?: OutilObjet | null
        parole?: ParoleObjet
      }
    ) => call<Objet | null>('objets:update', id, patch),
    /** Repartir d'un objet : la description suit, les exemplaires posés, non. */
    copy: (id: number) => call<Objet | null>('objets:copy', id),
    remove: (id: number) => call<void>('objets:remove', id),

    /** Pose un exemplaire dans un lieu, sur un PNJ, dans le sac d'un joueur. */
    poser: (input: {
      objetId: number
      port: PortObjet
      placeId?: number | null
      characterId?: number | null
      /** Dans un inventaire partagé (`port: 'inventaire'`). */
      inventaireId?: number | null
      qte?: number
      precision?: string | null
      /** Sur quelqu'un : l'endroit du corps. Absent, c'est dans son sac. */
      emplacement?: string | null
    }) => call<Objet | null>('objets:poser', input),

    /**
     * Équiper quelqu'un à un endroit du corps. `objetId` nul vide la case —
     * ce qui s'y trouvait retombe dans son sac plutôt que de disparaître.
     */
    equiper: (input: { characterId: number; emplacement: string; objetId: number | null }) =>
      call<{ objets: Objet[] }>('objets:equiper', input),
    /** Le retirer du corps sans le lui prendre : il retombe dans son sac. */
    desequiper: (placementId: number) => call<Objet | null>('objets:desequiper', placementId),
    /** Cet exemplaire-là à un autre endroit du corps, ou au sac (`null`). */
    porter: (placementId: number, emplacement: string | null) =>
      call<Objet | null>('objets:porter', placementId, emplacement),
    /** Son point sur le plan (`null` l'en retire) ; `placeId` le range dans une autre pièce du plan. */
    /** `enJeu` : déplacé en partie, l'emplacement de départ ne suit pas. */
    situer: (
      placementId: number,
      pos: { x: number; y: number } | null,
      placeId?: number,
      enJeu?: boolean
    ) => call<Objet | null>('objets:situer', placementId, pos, placeId, enJeu),
    /** Allumer ou éteindre une lampe portée, sans la ranger. */
    allumer: (placementId: number, allumee: boolean) =>
      call<Objet | null>('objets:allumer', placementId, allumee),
    /**
     * Faire passer un exemplaire à quelqu'un d'autre, ou le poser dans un lieu.
     * L'emplacement ne suit pas — ce qu'on ramasse tombe dans le sac.
     */
    donner: (
      placementId: number,
      cible: { port: PortObjet; placeId?: number | null; characterId?: number | null },
      /** Combien en donner ; absent, tout l'exemplaire part. */
      qte?: number
    ) => call<Objet | null>('objets:donner', placementId, cible, qte),
    placement: (
      id: number,
      patch: { qte?: number; etat?: ObjetPlacement['etat']; precision?: string | null }
    ) => call<Objet | null>('objets:placement', id, patch),
    /** Retire un exemplaire de là où il était. L'objet, lui, reste en réserve. */
    reprendre: (id: number) => call<Objet | null>('objets:reprendre', id),
    /** Le jeter à la corbeille : il quitte sa place mais garde son emplacement initial. */
    jeter: (id: number) => call<Objet | null>('objets:jeter', id),
    /** Remettre des exemplaires à leur emplacement initial ; rend combien ont bougé. */
    ranger: (ids: number[]) => call<number>('objets:ranger', ids),
    /** Là où il est devient son emplacement initial. */
    fixerInitial: (id: number) => call<void>('objets:fixerInitial', id),
    /** Choisir son emplacement de départ ailleurs, sans le déplacer. */
    changerInitial: (
      id: number,
      cible: {
        port: PortObjet
        placeId?: number | null
        characterId?: number | null
        inventaireId?: number | null
      }
    ) => call<Objet | null>('objets:changerInitial', id, cible),
    /** Supprimer pour de bon des exemplaires de la corbeille. */
    supprimerJetes: (ids: number[]) => call<void>('objets:supprimerJetes', ids),
    viderCorbeille: () => call<void>('objets:viderCorbeille'),

    /** Un inventaire partagé — le camion, la malle. Il naît fermé. */
    inventaireAdd: (nom: string) => call<Inventaire>('objets:inventaireAdd', nom),
    /** Le renommer, ou l'ouvrir et le fermer aux téléphones. */
    inventaireUpdate: (
      id: number,
      patch: { nom?: string; ouvert?: boolean; enPochette?: boolean; meubleId?: string | null; aFouiller?: boolean }
    ) =>
      call<Inventaire | null>('objets:inventaireUpdate', id, patch),
    /** Le supprimer : son contenu retourne à la réserve. */
    /** Les meubles des plans de la séance, auxquels relier un inventaire. */
    meublesDuPlan: () => call<MeubleDuPlan[]>('objets:meublesDuPlan'),
    inventaireRemove: (id: number) => call<void>('objets:inventaireRemove', id),
    /** Ranger des objets de la réserve dans un inventaire ; rend combien y sont entrés. */
    remplir: (inventaireId: number, objetIds: number[]) =>
      call<number>('objets:remplir', inventaireId, objetIds),
    /** Remettre un exemplaire — celui d'un joueur, d'un lieu — dans un inventaire. */
    remettre: (placementId: number, inventaireId: number, qte?: number) =>
      call<string | null>('objets:remettre', placementId, inventaireId, qte),

    /** Le nom de l'unité de valeur de la campagne — francs, crédits, pièces d'or. */
    unite: (unite: string) => call<string>('objets:unite', unite),
    familleAdd: (input: { nom: string; teinte?: string; glyphe?: GlypheObjet }) =>
      call<ObjetFamille>('objets:familleAdd', input),
    familleUpdate: (id: number, patch: { nom?: string; teinte?: string; glyphe?: GlypheObjet }) =>
      call<ObjetFamille | null>('objets:familleUpdate', id, patch),
    /** Retirer un rayon laisse ses objets en réserve, sans famille. */
    familleRemove: (id: number) => call<void>('objets:familleRemove', id),
    /** Masquer à partir de la séance ouverte, ou réafficher partout. */

    /**
     * Un joueur vient de ranger une de ses affaires depuis son téléphone, ou
     * de piocher dans un inventaire — `geste` le dit alors en toutes lettres.
     * Renvoie la fonction de désabonnement.
     */
    onChanged: (cb: (geste: string | null) => void) => {
      const h = (_e: unknown, geste: string | null): void => cb(geste ?? null)
      ipcRenderer.on('objets:changes', h)
      return () => void ipcRenderer.removeListener('objets:changes', h)
    }
  },

  /**
   * Les murs invisibles d'un lieu, pour le MJ seul. Comme les annotations,
   * rien ici ne passe par `display` : un mur ne peut pas atteindre la fenêtre
   * des joueurs. Il sert à empêcher un pion de traverser et à calculer ce
   * qu'il voit — jamais à être montré.
   */
  murs: {
    of: (placeId: number | null) => call<Mur[]>('murs:of', placeId),
    counts: () => call<Record<number, number>>('murs:counts'),
    /** Murs, ouvertures, lumieres et la regle d'eclairage, d'un seul coup. */
    calque: (placeId: number | null) => call<CalqueBrouillard>('murs:calque', placeId),
    /** Un trait de moins de deux points ne barre rien : il n'est pas posé. */
    add: (input: { placeId: number; nature: NatureMur; pts: [number, number][] }) =>
      call<Mur | null>('murs:add', input),
    /** `ouvert` ne vaut que pour un rideau : tiré, il voile ; ouvert, on voit. */
    update: (
      id: number,
      patch: { nature?: NatureMur; pts?: [number, number][]; ouvert?: boolean }
    ) => call<Mur | null>('murs:update', id, patch),
    remove: (id: number) => call<void>('murs:remove', id)
  },

  /**
   * La construction des lieux : un plan qu'on construit. La construction est la
   * seule source de vérité ; l'image et le calque du lieu en dérivent à
   * chaque enregistrement.
   */
  construction: {
    /** Un nouveau lieu, bâti d'office, avec un terrain vide. */
    creer: (nom: string, parentId: number | null) => call<Place>('construction:creer', nom, parentId),
    /** Bâtir un lieu existant — refusé s'il a déjà une image. */
    construire: (placeId: number) => call<Place>('construction:construire', placeId),
    /** Un niveau de plus : le lieu doublé, construction comprise, rangé juste après. */
    ajouterNiveau: (placeId: number) => call<Place>('construction:ajouterNiveau', placeId),
    de: (placeId: number) => call<Construction | null>('construction:de', placeId),
    /** Repeindre les zones d'EMF et de température d'un lieu bâti, depuis son plan. */
    mesures: (placeId: number, m: Pick<Construction, 'emf' | 'temperature' | 'ambiante'>) =>
      call<Pick<Construction, 'emf' | 'temperature' | 'ambiante'>>('construction:mesures', placeId, m),
    /**
     * L'image devient la carte, le calque suit. `cadre` : où se place
     * l'ancienne carte dans la nouvelle, si le terrain a grandi.
     */
    enregistrer: (
      placeId: number,
      c: Construction,
      png: Uint8Array,
      cadre?: Cadre | null,
      breches?: BrecheExportee[]
    ) => call<Place>('construction:enregistrer', placeId, c, png, cadre ?? null, breches ?? []),
    /** Le pack livré puis les imports du MJ. Image : `jdr://construction/<source>/<fichier>`. */
    assets: () => call<AssetConstruction[]>('construction:assets'),
    /** L'image est déjà recadrée et raccordée par la construction. */
    importer: (meta: Omit<AssetConstruction, 'id' | 'source' | 'fichier'>, png: Uint8Array) =>
      call<AssetConstruction>('construction:importer', meta, png),
    /** Seulement un import du MJ (`moi:…`). */
    retirerAsset: (id: string) => call<void>('construction:retirerAsset', id)
  },

  /**
   * Les portes et les fenêtres, posées sur un mur : elles en prennent la
   * direction, on ne règle que leur largeur et leur place.
   */
  ouvertures: {
    of: (placeId: number | null) => call<Ouverture[]>('ouvertures:of', placeId),
    add: (input: { murId: number; nature: NatureOuverture; d: number; largeur?: number }) =>
      call<Ouverture | null>('ouvertures:add', input),
    update: (
      id: number,
      patch: {
        nature?: NatureOuverture
        /** Passer sur un autre mur du même lieu. */
        murId?: number
        d?: number
        largeur?: number
        ouverte?: boolean
        /** Verrouiller referme : une porte à clé ne reste pas ouverte. */
        verrouillee?: boolean
        /** Celui d'une porte commence toujours par « Porte » ; null l'efface. */
        nom?: string | null
      }
    ) => call<Ouverture | null>('ouvertures:update', id, patch),
    remove: (id: number) => call<void>('ouvertures:remove', id),
    /** Referme toutes les portes du lieu ; rend combien se sont refermées. */
    fermerPortes: (placeId: number) => call<number>('ouvertures:fermerPortes', placeId)
  },

  /** Les points de lumiere d'une carte : ce qui decide de ce qu'on y voit. */
  /** La sonothèque, et les sons posés sur les plans. */
  sons: {
    list: () => call<Son[]>('sons:list'),
    add: (input: { nom?: string; nature?: Son['nature']; planche?: string; itemIds?: number[] }) =>
      call<Son | null>('sons:add', input),
    addPlusieurs: (itemIds: number[], planche?: string) => call<Son[]>('sons:addPlusieurs', itemIds, planche),
    update: (
      id: number,
      patch: Partial<
        Pick<Son, 'nom' | 'emoji' | 'nature' | 'volume' | 'fonduEntree' | 'fonduSortie' | 'touche' | 'planche' | 'vibration' | 'imageItemId'>
      >
    ) => call<Son | null>('sons:update', id, patch),
    fichiers: (id: number, itemIds: number[]) => call<Son | null>('sons:fichiers', id, itemIds),
    /** Un son, ou plusieurs d'un coup. */
    remove: (id: number | number[]) => call<void>('sons:remove', id),
    ordonner: (ids: number[]) => call<void>('sons:ordonner', ids),
    planche: (avant: string, apres: string) => call<void>('sons:planche', avant, apres),
    /** Rendre aux sons le nom de leur fichier ; sans liste, à tous. */
    nomsDesFichiers: (ids?: number[]) => call<void>('sons:nomsDesFichiers', ids),
    usages: () => call<{ id: number; sonId: number; placeId: number; nom: string; x: number; y: number }[]>('sons:usages'),
    zones: (placeId: number | null) => call<ZoneSon[]>('sons:zones', placeId),
    zoneAdd: (input: { placeId: number; x: number; y: number; sonId?: number | null; rayon?: number }) =>
      call<ZoneSon | null>('sons:zoneAdd', input),
    zoneUpdate: (
      id: number,
      patch: Partial<Pick<ZoneSon, 'sonId' | 'nom' | 'x' | 'y' | 'rayon' | 'quand' | 'par' | 'tempsMort' | 'confirmer' | 'vibrer' | 'imageItemId'>>
    ) => call<ZoneSon | null>('sons:zoneUpdate', id, patch),
    zoneRemove: (id: number) => call<void>('sons:zoneRemove', id)
  },

  /** La régie du son, pendant la partie : rien ne s'y écrit, tout s'y joue. */
  regieSon: {
    etat: () => call<SonsMj>('regieSon:etat'),
    /** `unCoup` : une fois, sans boucle, même une ambiance ou une nappe. */
    jouer: (sonId: number, unCoup = false) => call<SonsMj>('regieSon:jouer', sonId, unCoup),
    ambiance: (sonId: number | null) => call<SonsMj>('regieSon:ambiance', sonId),
    nappe: (sonId: number) => call<SonsMj>('regieSon:nappe', sonId),
    reglerNappe: (sonId: number, patch: { volume?: number; on?: boolean }) =>
      call<SonsMj>('regieSon:reglerNappe', sonId, patch),
    retirerNappe: (sonId: number) => call<SonsMj>('regieSon:retirerNappe', sonId),
    regler: (patch: { general?: number; auto?: boolean }) => call<SonsMj>('regieSon:regler', patch),
    silence: () => call<SonsMj>('regieSon:silence'),
    feuVert: (zoneId: number) => call<SonsMj>('regieSon:feuVert', zoneId),
    jouerZone: (zoneId: number) => call<SonsMj>('regieSon:jouerZone', zoneId),
    rearmer: (zoneId: number) => call<SonsMj>('regieSon:rearmer', zoneId),
    toutRearmer: () => call<SonsMj>('regieSon:toutRearmer'),
    /** Rend combien de téléphones ont reçu l'ordre. */
    vibrer: (motif: MotifVibration) => call<number>('regieSon:vibrer', motif),
    onState: (cb: (e: SonsMj) => void) => {
      const h = (_e: unknown, e: SonsMj): void => cb(e)
      ipcRenderer.on('sons:state', h)
      return (): void => void ipcRenderer.removeListener('sons:state', h)
    },
    onJoue: (cb: (j: SonJoue) => void) => {
      const h = (_e: unknown, j: SonJoue): void => cb(j)
      ipcRenderer.on('sons:joue', h)
      return (): void => void ipcRenderer.removeListener('sons:joue', h)
    },
    onSilence: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('sons:silence', h)
      return (): void => void ipcRenderer.removeListener('sons:silence', h)
    },
    /** Une porte du lieu à l'écran vient de s'ouvrir ou de se fermer. */
    onBruitage: (cb: (b: BruitageSignal) => void) => {
      const h = (_e: unknown, b: BruitageSignal): void => cb(b)
      ipcRenderer.on('sons:bruitage', h)
      return (): void => void ipcRenderer.removeListener('sons:bruitage', h)
    }
  },

  /** Les outils de chasse en jeu : tous les appareils, et la main du MJ sur l'un d'eux. */
  chasse: {
    etat: () => call<AppareilChasse[]>('chasse:etat'),
    /** `null` rend l'appareil à sa zone. */
    controler: (placementId: number, valeur: number | null) =>
      call<AppareilChasse[]>('chasse:controler', placementId, valeur),
    onState: (cb: (a: AppareilChasse[]) => void) => {
      const h = (_e: unknown, a: AppareilChasse[]): void => cb(a)
      ipcRenderer.on('chasse:state', h)
      return (): void => void ipcRenderer.removeListener('chasse:state', h)
    }
  },

  lumieres: {
    of: (placeId: number | null) => call<Lumiere[]>('lumieres:of', placeId),
    add: (input: {
      placeId: number
      x: number
      y: number
      clair?: number
      penombre?: number
      teinte?: string
      ouverture?: number
      cap?: number
    }) => call<Lumiere | null>('lumieres:add', input),
    update: (
      id: number,
      patch: {
        x?: number
        y?: number
        clair?: number
        penombre?: number
        allumee?: boolean
        teinte?: string
        /** L'icône se montre-t-elle aux joueurs. */
        icone?: boolean
        /** 360 : tout autour ; moins, un faisceau directif. */
        ouverture?: number
        /** Où pointe le faisceau, 0 vers le haut. */
        cap?: number
        /** null l'efface : elle redevient « Lumière ». */
        nom?: string | null
        /** L'image d'illustration de sa fiche ; null la retire. */
        imageItemId?: number | null
      }
    ) => call<Lumiere | null>('lumieres:update', id, patch),
    remove: (id: number) => call<void>('lumieres:remove', id)
  },

  timeline: {
    sessions: () => call<GameSession[]>('timeline:sessions'),
    currentSession: () => call<GameSession>('timeline:currentSession'),
    createSession: (label: string, date?: string) =>
      call<GameSession>('timeline:createSession', label, date),
    setActiveSession: (id: number) => call<void>('timeline:setActiveSession', id),
    /** Placer une séance juste avant ou juste après une autre ; rend la liste. */
    placerSeance: (id: number, refId: number, sens: 'avant' | 'apres') =>
      call<GameSession[]>('timeline:placerSeance', id, refId, sens),
    /** Recopie `dossier` sous `nomDossier`, puis la séance, qui devient celle en cours. */
    /** `suite` : continuer une partie inachevée plutôt que la rejouer. */
    dupliquerSeance: (srcId: number, label: string, dossier: string | null, nomDossier: string, suite = false) =>
      call<GameSession>('timeline:dupliquerSeance', srcId, label, dossier, nomDossier, suite),
    /** Où en est la duplication : les fichiers (en octets), puis la séance. */
    onProgression: (cb: (p: { etape: 'fichiers' | 'seance'; fait: number; total: number }) => void) => {
      const h = (_e: unknown, p: { etape: 'fichiers' | 'seance'; fait: number; total: number }): void => cb(p)
      ipcRenderer.on('timeline:progression', h)
      return (): void => {
        ipcRenderer.removeListener('timeline:progression', h)
      }
    },
    updateSession: (
      id: number,
      patch: { label?: string; date?: string; notes?: string | null; folderRel?: string | null }
    ) =>
      call<GameSession | null>('timeline:updateSession', id, patch),
    deleteSession: (id: number) =>
      call<{ ok: boolean; raison?: string }>('timeline:deleteSession', id),
    beats: (sessionId?: number) =>
      call<(Beat & { items: UiItem[] })[]>('timeline:beats', sessionId),
    upsertBeat: (input: {
      id?: number
      atTime?: string | null
      title: string
      note?: string | null
      done?: boolean
      placeId?: number | null
    }) => call<Beat & { items: UiItem[] }>('timeline:upsertBeat', input),
    removeBeat: (id: number) => call<void>('timeline:removeBeat', id),
    reorderBeats: (ids: number[]) => call<void>('timeline:reorderBeats', ids),
    attach: (beatId: number, itemId: number) => call<void>('timeline:attach', beatId, itemId),
    /** Un moment pour chaque texte du dossier « Moments » qui n'en a pas ; rend leur nombre. */
    adopterTextes: () => call<number>('timeline:adopterTextes'),
    detach: (beatId: number, itemId: number) => call<void>('timeline:detach', beatId, itemId),
    /** Les PNJ que ce moment met en scène, donnés en entier. */
    setPnjs: (beatId: number, ids: number[]) => call<void>('timeline:setPnjs', beatId, ids),
    setPresenterJoueurs: (beatId: number, on: boolean) =>
      call<void>('timeline:setPresenterJoueurs', beatId, on)
  },

  /** La trame de la séance en cours : préparée, puis cochée au Paravent. */
  trame: {
    lire: () => call<Trame>('trame:lire'),
    creer: (input: { type: TrameType; x: number; y: number; titre?: string }) =>
      call<TrameCarte>('trame:creer', input),
    /** Un champ absent ne bouge pas ; les PNJ se donnent en entier. */
    maj: (id: number, patch: Partial<Omit<TrameCarte, 'id' | 'sessionId' | 'fait'>>) =>
      call<void>('trame:maj', id, patch),
    cocher: (id: number, fait: boolean) => call<void>('trame:cocher', id, fait),
    toutDecocher: () => call<void>('trame:toutDecocher'),
    supprimer: (id: number) => call<void>('trame:supprimer', id),
    relier: (de: number, a: number) => call<TrameLien | null>('trame:relier', de, a),
    majLien: (id: number, mot: string) => call<void>('trame:majLien', id, mot),
    supprimerLien: (id: number) => call<void>('trame:supprimerLien', id)
  },

  /** La fiche d'un lieu : scénarios, découvertes et déclencheurs, PNJ. Le MJ seul la voit. */
  fiche: {
    lire: (placeId: number) => call<FicheDuLieu>('fiche:lire', placeId),
    ajouterScenario: (placeId: number, titre?: string) =>
      call<LieuScenario>('fiche:ajouterScenario', placeId, titre),
    majScenario: (
      id: number,
      patch: { titre?: string; info?: string; beatId?: number | null; objetIds?: number[]; pnjIds?: number[] }
    ) =>
      call<void>('fiche:majScenario', id, patch),
    supprimerScenario: (id: number) => call<void>('fiche:supprimerScenario', id),
    /** Les numéros suivent l'ordre donné. */
    ordonnerScenarios: (placeId: number, ids: number[]) =>
      call<void>('fiche:ordonnerScenarios', placeId, ids),
    /** Une carte neuve arrive en haut de la liste ; rend son identifiant. */
    ajouterCarte: (placeId: number, c: ContenuCarte) => call<number>('fiche:ajouterCarte', placeId, c),
    /** Un champ absent ne bouge pas ; les liens se donnent en entier. */
    majCarte: (id: number, c: ContenuCarte) => call<void>('fiche:majCarte', id, c),
    /** Cochée, elle descend en bas ; décochée, elle remonte en haut. */
    cocherCarte: (id: number, fait: boolean) => call<void>('fiche:cocherCarte', id, fait),
    /** Joué ou non : il se range avec les faits, sans perdre son numéro. */
    cocherScenario: (id: number, fait: boolean) => call<void>('fiche:cocherScenario', id, fait),
    /** Poser une carte ou un scénario sur le plan ; `null`, l'en retirer. */
    situer: (genre: 'carte' | 'scenario', id: number, pos: { x: number; y: number } | null) =>
      call<void>('fiche:situer', genre, id, pos),
    supprimerCarte: (id: number) => call<void>('fiche:supprimerCarte', id),
    ajouterPnj: (placeId: number, characterId: number) =>
      call<void>('fiche:ajouterPnj', placeId, characterId),
    retirerPnj: (placeId: number, characterId: number) =>
      call<void>('fiche:retirerPnj', placeId, characterId),
    /** Des fiches reprises de leur fichier texte. Renvoie la fonction de désabonnement. */
    onRelue: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('fiche:relue', h)
      return (): void => {
        ipcRenderer.removeListener('fiche:relue', h)
      }
    }
  },

  templates: {
    list: () => call<SheetTemplate[]>('templates:list'),
    upsert: (input: { id?: number; name: string; spec: TemplateSpec }) =>
      call<SheetTemplate>('templates:upsert', input),
    remove: (id: number) => call<void>('templates:remove', id),
    blankData: (templateId: number) => call<CharacterData | null>('templates:blankData', templateId)
  },

  /**
   * Le portable des joueurs : un petit serveur sur le réseau local, un QR code
   * à tendre, et des appareils qui restent appairés d'une séance à l'autre.
   */
  mobile: {
    info: () => call<MobileInfo>('mobile:info'),
    /** Laisser les joueurs enregistrer ces statistiques en image — `null` les reprend. */
    partagerStats: (stats: StatsEcran | null) => call<boolean>('mobile:partagerStats', stats),
    statsPartagees: () => call<boolean>('mobile:statsPartagees'),
    open: () => call<{ info: MobileInfo; qr: string | null }>('mobile:open'),
    closeInvite: () => call<MobileInfo>('mobile:closeInvite'),
    /** Tendre le code à la table sur l'écran des joueurs, ou l'en retirer. */
    show: (on: boolean) => call<MobileInfo>('mobile:show', on),
    revoke: (id: number) => call<MobileInfo>('mobile:revoke', id),
    /** Couper tous les appareils d'un coup. */
    revokeAll: () => call<MobileInfo>('mobile:revokeAll'),

    onInfo: (cb: (i: MobileInfo) => void) => {
      const h = (_: unknown, i: MobileInfo): void => cb(i)
      ipcRenderer.on('mobile:info', h)
      return () => void ipcRenderer.removeListener('mobile:info', h)
    },
    /** Un jet arrive d'un téléphone : le MJ en est averti, toujours. */
    onRoll: (cb: (r: MobileRoll) => void) => {
      const h = (_: unknown, r: MobileRoll): void => cb(r)
      ipcRenderer.on('mobile:roll', h)
      return () => void ipcRenderer.removeListener('mobile:roll', h)
    },
    /** Un joueur a retiré un de ses jets depuis son téléphone. */
    onJetRetire: (cb: (r: { playerName: string; color: string | null }) => void) => {
      const h = (_: unknown, r: { playerName: string; color: string | null }): void => cb(r)
      ipcRenderer.on('mobile:jetRetire', h)
      return () => void ipcRenderer.removeListener('mobile:jetRetire', h)
    },
    /** Un joueur a pris un passage vers un autre plan (ou n'a pas pu). */
    onPassage: (cb: (p: { nom: string; vers: string; erreur: string | null; couleur: string | null }) => void) => {
      const h = (_: unknown, p: { nom: string; vers: string; erreur: string | null; couleur: string | null }): void => cb(p)
      ipcRenderer.on('mobile:passage', h)
      return () => void ipcRenderer.removeListener('mobile:passage', h)
    },
    /** Qui remue son pion en ce moment. */
    onNudge: (cb: (n: MobileNudge[]) => void) => {
      const h = (_: unknown, n: MobileNudge[]): void => cb(n)
      ipcRenderer.on('mobile:nudge', h)
      return () => void ipcRenderer.removeListener('mobile:nudge', h)
    },
    /** Les joueurs qui demandent à fouiller un meuble, et la réponse du MJ. */
    fouilles: () => call<DemandeFouille[]>('mobile:fouilles'),
    repondreFouille: (characterId: number, inventaireId: number, oui: boolean) =>
      call<void>('mobile:repondreFouille', characterId, inventaireId, oui),
    onFouilles: (cb: (d: DemandeFouille[]) => void) => {
      const h = (_: unknown, d: DemandeFouille[]): void => cb(d)
      ipcRenderer.on('mobile:fouilles', h)
      return () => void ipcRenderer.removeListener('mobile:fouilles', h)
    },
    /** Les pions arrivés devant une porte fermée, qui attendent la réponse du MJ. */
    portes: () => call<DemandePorte[]>('mobile:portes'),
    repondrePorte: (playerId: number, ouvrir: boolean) =>
      call<void>('mobile:repondrePorte', playerId, ouvrir),
    onPortes: (cb: (d: DemandePorte[]) => void) => {
      const h = (_: unknown, d: DemandePorte[]): void => cb(d)
      ipcRenderer.on('mobile:portes', h)
      return () => void ipcRenderer.removeListener('mobile:portes', h)
    },
    /** Le téléphone a changé quelque chose que le PC affiche aussi. */
    onChanged: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('mobile:changed', h)
      return () => void ipcRenderer.removeListener('mobile:changed', h)
    }
  },

  /** La fiche que partagent tous les personnages de la campagne. */
  sheet: {
    get: () => call<SheetTemplate>('sheet:get'),
    save: (input: { name: string; spec: TemplateSpec }) => call<SheetTemplate>('sheet:save', input)
  },

  /** Les briques de fiche gardées d'une campagne à l'autre. */
  catalogue: {
    list: () => call<CatalogueEntry[]>('catalogue:list'),
    add: (input: {
      kind: 'stat' | 'skill' | 'gauge'
      label: string
      code?: string | null
      color?: string | null
      max?: number | null
    }) => call<CatalogueEntry>('catalogue:add', input),
    remove: (uid: string) => call<void>('catalogue:remove', uid)
  },

  /** Les fiches entières, gardées pour servir de départ ailleurs. */
  models: {
    list: () => call<SheetModel[]>('models:list'),
    save: (name: string, spec: TemplateSpec) => call<SheetModel>('models:save', { name, spec }),
    remove: (uid: string) => call<void>('models:remove', uid)
  },

  characters: {
    list: () => call<Character[]>('characters:list'),
    /** Les PNJ d'une autre séance, pour en reprendre un. */
    pnjOf: (sessionId: number) => call<Character[]>('characters:pnjOf', sessionId),
    /** Copie un PNJ dans la séance en cours ; rend l'id de la copie. */
    duplicate: (id: number) => call<number>('characters:duplicate', id),
    /** Hors-jeu à partir de la séance en cours, ou de retour. */
    setHorsJeu: (id: number, horsJeu: boolean) =>
      call<Character | null>('characters:horsJeu', id, horsJeu),
    /** Présent ou absent à la séance en cours. */
    setPresent: (id: number, present: boolean) =>
      call<Character | null>('characters:present', id, present),
    get: (id: number) => call<Character | null>('characters:get', id),
    upsert: (input: {
      id?: number
      templateId: number
      /** La nature d'un personnage neuf ; un existant garde la sienne. */
      kind?: CharacterKind
      /** Ce que le MJ sait de lui — les PNJ seulement, jamais diffusé. */
      notes?: string | null
      /** Sa table de butin — les PNJ seulement, jamais diffusée. */
      butin?: ButinLigne[]
      name: string
      player?: string | null
      occupation?: string | null
      age?: string | null
      biographie?: string | null
      lieuNaissance?: string | null
      ville?: string | null
      /** Cinq émojis au plus, tous différents — le surplus est écarté. */
      emojis?: string[]
      color?: string | null
      /** La silhouette de sa poupée d'équipement — homme ou femme. */
      sexe?: Sexe | null
      portraitItemId?: number | null
      /** Le carré taillé dans le portrait pour le pion ; null le remet au centre. */
      portraitCadre?: CadreCarre | null
      sheetItemId?: number | null
      sheetFrame?: Frame | null
      data?: CharacterData
    }) => call<Character>('characters:upsert', input),
    /** Reposer la table de butin d'un PNJ, entière. */
    setButin: (id: number, lignes: ButinLigne[]) =>
      call<Character>('characters:setButin', id, lignes),
    /** Un PNJ montre-t-il son état (blessé, à terre) sur son pion ? */
    etatVisible: (id: number, on: boolean) => call<Character>('characters:etatVisible', id, on),
    /** Sa démarche : les pas qu'on entend quand son pion marche. */
    demarche: (id: number, pas: Demarche) => call<Character>('characters:demarche', id, pas),
    remove: (id: number) => call<void>('characters:remove', id),
    adjust: (id: number, key: string, delta: number, reason?: string | null, maxDelta = 0) =>
      call<{ character: Character; log: CharacterLogEntry[] }>(
        'characters:adjust',
        id,
        key,
        delta,
        reason,
        maxDelta
      ),
    /** Prendre une compétence de la campagne, ou la rendre. */
    pickSkill: (id: number, key: string, on: boolean) =>
      call<Character>('characters:pickSkill', id, key, on),
    setSkill: (id: number, key: string, value: number) =>
      call<Character>('characters:setSkill', id, key, value),
    setStat: (id: number, key: string, value: number) =>
      call<Character>('characters:setStat', id, key, value),
    setState: (id: number, key: string, on: boolean) =>
      call<Character>('characters:setState', id, key, on),
    /** Ses bonus et malus au jet, remplacés d'un bloc. */
    setModifs: (id: number, modifs: Modif[]) => call<Character>('characters:setModifs', id, modifs),
    /** Ce que des objets font à ce personnage — une entité ; jamais diffusé. */
    setEffetsObjets: (id: number, effets: EffetSurEntite[]) =>
      call<Character>('characters:setEffetsObjets', id, effets),
    /** Les mêmes effets, posés d'un coup sur d'autres personnages ; rend combien. */
    copierEffetsObjets: (effets: EffetSurEntite[], cibles: number[]) =>
      call<number>('characters:copierEffetsObjets', effets, cibles),
    /** Les mêmes, écrits par le jeu (santé mentale) : le Ctrl+Z ne les défait pas. */
    setModifsJeu: (id: number, modifs: Modif[]) => call<Character>('characters:setModifsJeu', id, modifs),
    log: (id: number) => call<CharacterLogEntry[]>('characters:log', id),
    /** Effacer son journal ; ses jauges et sa bourse n'en bougent pas. */
    viderJournal: (id: number) => call<void>('characters:viderJournal', id),
    /** Ajouter ou retirer de sa bourse, monnaie par monnaie ; chaque écart est journalisé. */
    bourse: (id: number, ecarts: Record<string, number>, reason?: string | null) =>
      call<{ character: Character; log: CharacterLogEntry[] }>('characters:bourse', id, ecarts, reason),
    /** Des PNJ repris de leur fichier texte. Renvoie la fonction de désabonnement. */
    onRelus: (cb: () => void) => {
      const h = (): void => cb()
      ipcRenderer.on('characters:relus', h)
      return (): void => {
        ipcRenderer.removeListener('characters:relus', h)
      }
    }
  },

  rolls: {
    list: (limit = 300, sessionOnly = true) => call<Roll[]>('rolls:list', limit, sessionOnly),
    roll: (req: RollRequest) => call<Roll>('rolls:roll', req),
    /** Noter le jet qu'un joueur vient de faire, dé en main. */
    record: (req: RollRecord) => call<Roll>('rolls:record', req),
    formula: (formula: string, label?: string) => call<Roll>('rolls:formula', formula, label),
    /** Le jet du MJ : tiré ici, au journal mais hors statistiques, jamais montré aux joueurs. */
    mj: (faces: number, characterId: number | null, caracKey: string | null) =>
      call<{ roll: Roll; de: number; bonus: number; total: number; faces: number }>(
        'rolls:mj',
        faces,
        characterId,
        caracKey
      ),
    stats: () =>
      call<{ total: number; judged: number; success: number; fumble: number; rate: number }>(
        'rolls:stats'
      ),
    /** Retirer un jet du journal : il passe à la corbeille, il n'est pas effacé. */
    trash: (id: number) => call<void>('rolls:trash', id),
    restore: (id: number) => call<void>('rolls:restore', id),
    /** Rendre une utilisation d'une compétence limitée ; le jet reste au journal. */
    rendreUsage: (characterId: number, skillKey: string) =>
      call<boolean>('rolls:rendreUsage', characterId, skillKey),
    trashList: () => call<Roll[]>('rolls:trashList'),
    emptyTrash: () => call<void>('rolls:emptyTrash'),
    clear: () => call<void>('rolls:clear'),
    exportImage: (png: Uint8Array) => call<string | null>('rolls:exportImage', png),
    /** Les statistiques en image (octets PNG), dans le presse-papiers. */
    copierImage: (png: Uint8Array) => call<boolean>('rolls:copierImage', png),
    exportCsv: () => call<string | null>('rolls:exportCsv')
  },

  seance: {
    /** Remettre la séance à son départ, case par case ; un Ctrl+Z la rend. */
    reinitialiser: (choix: ChoixReinit) =>
      call<Record<string, number>>('seance:reinitialiser', choix),
    /** Importer depuis une séance précédente — des copies, dans la séance ouverte. */
    importSource: (srcId: number) => call<ImportSource>('seance:importSource', srcId),
    importer: (srcId: number, choix: ImportChoix) => call<ImportBilan>('seance:importer', srcId, choix)
  },

  /**
   * Ctrl+Z, Ctrl+Y : la préparation se défait et se refait. Chaque fonction
   * rend le nom du module touché (« Lieux », « Murs »…), ou null s'il n'y
   * avait rien à faire. Un geste en plusieurs appels se regroupe entre
   * `ouvrirGroupe` et `fermerGroupe` : il se défait d'un seul coup.
   */
  defaire: {
    defaire: () => call<string | null>('defaire:defaire'),
    refaire: () => call<string | null>('defaire:refaire'),
    etat: () => call<{ defaire: string | null; refaire: string | null }>('defaire:etat'),
    ouvrirGroupe: () => call<void>('defaire:ouvrirGroupe'),
    fermerGroupe: () => call<void>('defaire:fermerGroupe'),
    onEtat: (cb: (e: { defaire: string | null; refaire: string | null }) => void) => {
      const h = (_e: unknown, e: { defaire: string | null; refaire: string | null }): void => cb(e)
      ipcRenderer.on('defaire:etat', h)
      return (): void => {
        ipcRenderer.removeListener('defaire:etat', h)
      }
    }
  },

  display: {
    state: () => call<DisplayState>('display:state'),
    screens: () => call<ScreenInfo[]>('display:screens'),
    show: (slide: SlidePayload) => call<DisplayState>('display:show', slide),
    showItem: (itemId: number) => call<DisplayState>('display:showItem', itemId),
    /** Montre une image tout de suite aux joueurs, dans la manière choisie (`ms` à 0 : d'un coup). */
    directItem: (itemId: number, ms?: number, mode?: Transition) =>
      call<DisplayState>('display:directItem', itemId, ms, mode),

    /** Pose une image dans une case du collage, ou la vide avec `null`. */
    prepareCell: (index: number, itemId: number | null) =>
      call<DisplayState>('display:prepareCell', index, itemId),
    /** La légende d'une case : elle appartient à la case, pas à l'écran. */
    cellCaption: (index: number, caption: string) =>
      call<DisplayState>('display:cellCaption', index, caption),
    /** Le texte d'une case qui ne porte pas d'image. Vide, la case se vide. */
    cellText: (index: number, texte: string, color?: string) =>
      call<DisplayState>('display:cellText', index, texte, color),
    /** Recadre une image : agrandissement et décalage. */
    frame: (cell: number | null, frame: Frame) => call<DisplayState>('display:frame', cell, frame),
    /** Remplace les textes posés sur l'écran. */
    texts: (texts: TextOverlay[]) => call<DisplayState>('display:texts', texts),
    blackout: () => call<DisplayState>('display:blackout'),
    /** Retire la présentation d'un joueur et rend l'écran d'avant. */
    arreterPresentation: () => call<DisplayState>('display:arreterPresentation'),
    freeze: (on: boolean) => call<DisplayState>('display:freeze', on),
    /** Arrêter, ou rendre, les déplacements des joueurs depuis leurs téléphones. */
    pionsEnPause: (on: boolean) => call<DisplayState>('display:pionsEnPause', on),
    pionLabels: (on: boolean) => call<DisplayState>('display:pionLabels', on),
    /** Ombre des regards, ou plein jour, sur l'écran des joueurs et les téléphones. */
    vision: (v: 'regards' | 'jour') => call<DisplayState>('display:vision', v),
    pionPv: (on: boolean) => call<DisplayState>('display:pionPv', on),
    // EN COMMENTAIRE — décompte de minuit (Nouvel An)
    // /** Le décompte du Nouvel An : la case, un essai accéléré, fermer la « Bonne année ». */
    // nouvelAn: (patch: {
      // on?: boolean
      // essai?: number | null
      // ferme?: number | null
      // /** La fenêtre du MJ dit quand se tait la musique de minuit. */
      // finMinuit?: { cible: number; a: number } | null
    // }) =>
      // call<DisplayState>('display:nouvelAn', patch),
    /** L'heure en haut à droite de l'écran des joueurs, avec ou sans les secondes. */
    horloge: (patch: { on?: boolean; secondes?: boolean }) =>
      call<DisplayState>('display:horloge', patch),
    encart: (patch: Partial<Encart>) => call<DisplayState>('display:encart', patch),
    /**
     * Pose une image en fenêtre par-dessus le direct ; déjà ouverte, la ramène
     * devant. `grande` : centrée, aussi grande que l'écran le permet.
     */
    fenetre: (itemId: number, grande?: boolean) =>
      call<DisplayState>('display:fenetre', itemId, grande),
    /** Déplace, retaille ou ramène devant une fenêtre : centre en fractions, largeur en %. */
    reglerFenetre: (
      itemId: number,
      patch: { x?: number; y?: number; largeur?: number; devant?: boolean }
    ) => call<DisplayState>('display:reglerFenetre', itemId, patch),
    /** Ferme la fenêtre d'une image ; sans image, toutes. */
    fermerFenetre: (itemId?: number) => call<DisplayState>('display:fermerFenetre', itemId),
    /** « Vu » : retire un d20 de l'écran de la table, ou tous sans identifiant. */
    retirerDe: (id?: number) => call<DisplayState>('display:retirerDe', id),
    /** Retirer une fiche compétence montrée par un joueur, ou toutes sans identifiant. */
    retirerCompetence: (id?: number) => call<DisplayState>('display:retirerCompetence', id),
    /** Un gain ou une perte de santé mentale, posé sur l'écran de la table. */
    annoncerSm: (a: Omit<AnnonceSm, 'id'>) => call<AnnonceSm>('display:annoncerSm', a),
    retirerAnnonceSm: (id?: number) => call<DisplayState>('display:retirerAnnonceSm', id),
    setOutput: (displayId: number | null) => call<DisplayState>('display:setOutput', displayId),
    openPlayer: () => call<DisplayState>('display:openPlayer'),
    closePlayer: () => call<DisplayState>('display:closePlayer'),
    togglePlayer: () => call<DisplayState>('display:togglePlayer'),
    audio: (patch: { itemId?: number | null; url?: string | null; title?: string | null; playing?: boolean; loop?: boolean; volume?: number; sonId?: number | null; fondu?: number }) =>
      call<DisplayState>('display:audio', patch),

    /** Met un lieu en scène : sa carte part à l'écran, ses pions reviennent. */
    setPlace: (placeId: number | null) => call<DisplayState>('display:setPlace', placeId),
    /** Affiche un lieu en direct : son plan part dans la manière choisie, ses pions avec lui. */
    directPlace: (placeId: number, ms?: number, mode?: Transition) =>
      call<DisplayState>('display:directPlace', placeId, ms, mode),

    /** Le pointeur va vite : canal léger, sans réponse. */
    pointer: (p: Pointer | null) => ipcRenderer.send('display:pointer', p),
    onPointer: (cb: (p: Pointer | null) => void) => {
      const h = (_e: unknown, p: Pointer | null): void => cb(p)
      ipcRenderer.on('display:pointer', h)
      return (): void => {
        ipcRenderer.removeListener('display:pointer', h)
      }
    },

    /** S'abonne à l'état de diffusion. Renvoie la fonction de désabonnement. */
    /** Une onde montrée depuis un téléphone — elle passe et ne reste pas. */
    onPing: (cb: (p: MobilePing) => void) => {
      const h = (_: unknown, p: MobilePing): void => cb(p)
      ipcRenderer.on('display:ping', h)
      return () => void ipcRenderer.removeListener('display:ping', h)
    },
    onState: (cb: (s: DisplayState) => void) => {
      const h = (_e: unknown, s: DisplayState): void => cb(s)
      ipcRenderer.on('display:state', h)
      return (): void => {
        ipcRenderer.removeListener('display:state', h)
      }
    },
    onScreens: (cb: (s: ScreenInfo[]) => void) => {
      const h = (_e: unknown, s: ScreenInfo[]): void => cb(s)
      ipcRenderer.on('display:screens', h)
      return (): void => {
        ipcRenderer.removeListener('display:screens', h)
      }
    }
  }
}

export type JdrApi = typeof api

contextBridge.exposeInMainWorld('jdr', api)
