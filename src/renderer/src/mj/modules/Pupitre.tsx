import { useEffect, useMemo, useRef, useState } from 'react'
import { useEmpreintesDuLieu } from '../components/Empreintes'
import { estOutil } from '@shared/chasse'
import { useStore } from '../store'
import { usePoignee } from '../components/Poignee'
import { ChoixPnj, RetirerDeLaReserve, usePnjEnReserve } from '../components/ReservePnj'
import { MenuPion, type CiblePion } from '../components/MenuPion'
import { TailleEchelle } from '../components/TailleEchelle'
import { DetailPion } from '../components/DetailPion'
import { AjoutBonusMalus } from '../components/AjoutBonusMalus'
import { VueSm } from '../santeMentale/VueSm'
import { BoutonAffichage, useTraitsMj } from '../components/Affichage'
import { BoutonEntites } from '../components/BoutonEntites'
import { BulleBouton } from '../components/BulleBouton'
import { ARTICLES_SITUES, FicheCompacte } from '../components/FicheDuLieu'
import { BoutonSurligneur, EffacerSurlignage, Surlignable, Surligneur } from '../surligneur'
import { cible, type Cible } from '@shared/surlignage'
import { montrerDansFiche, useViseCarte } from '../viseCarte'
import type { ArticleSurCarte } from '../../shared/Slide'
import { Slide } from '../../shared/Slide'
import { BoutonTours, Tours, pionEnJeu } from '../components/Tours'
import { Valeur } from '../components/Valeur'
import { Visage } from '../../shared/Visage'
import { imageObjet } from '../../shared/outilsChasse'
import { Pings, usePings } from '../../shared/Pings'
import { DesSurTable } from '../../shared/DesSurTable'
import { CartesCompetence } from '../../shared/CartesCompetence'
import { duree } from '../../shared/mesures'
import { accepteSi, estPiece, profondeur, useMontrerPieces } from './Places'
import { initials } from './Sheets'
import { boiteDe, dansForme, ouEcrireLeNom } from '@shared/pieces'
import { MenuPoserIci } from '../components/MenuPoserIci'
import { TableauDeScene, type Surbrillance } from '../components/Tableau'
import { BoutonObjets, ObjetsDeScene, usePanneauScene } from '../components/ObjetsDeScene'
import { IconPhone, Portables } from '../components/Portables'
import { FilTables, LectureTable, useTablesParavent } from '../components/tablesDes/TablesParavent'
import { TexteCourt } from '../components/TexteCourt'
import { MotsSecrets } from '../components/MotsSecrets'
import { CarnetsJoueurs } from '../components/CarnetsJoueurs'
import { AmbianceDirect } from '../components/ConsoleDirect'
import { BoutonAttente } from '../components/Attente'
import { Galerie } from '../components/Galerie'
import {
  BoutonTextes,
  SensEncart,
  VoletCase,
  VoletTextes,
  caseDuCollage,
  useCalqueDuLieu,
  useTextesEcran
} from '../components/OutilsDeScene'
import { COLLAGE_CELLS, FRAME_NEUTRE, LUM_MAX, LUM_MIN } from '@shared/types'
import type {
  Annotation,
  Character,
  CollageLayout,
  Frame,
  JaugeVue,
  Pion,
  PionsDuLieu,
  Place,
  Pointer
} from '@shared/types'
import type { UiItem } from '../../../../preload/index'
import {
  IconCheck,
  IconDie,
  IconLecture,
  IconPause,
  IconVerrou,
  IconClose,
  IconDoc,
  IconSoleil,
  IconImage,
  IconPlace,
  IconPorte,
  IconPoser,
  IconScreen,
  IconEye,
  IconCercle,
  IconRetour,
  IconSearch,
  IconNote,
  IconTimeline,
  IconTrash,
  kindIcon
} from '../components/Icons'
import { useEchap } from '../echap'
import { useMeublesEnSeance } from '../construction/useMeublesEnSeance'
import { ChoixDansArbre } from '../components/ChoixDansArbre'
import { SelecteurApparence, imageMontree, porteurDe } from '../components/Apparences'
import { Visionneuse } from '../components/Visionneuse'
import { estPresente, presenterLeJoueur } from '../presentation'
import { montreLaCarte } from '@shared/scene'
import { PanneauSons, useSonsSurCarte, useTouchesSon } from '../components/PanneauSons'
import { colorFor, etatSuivant } from '@shared/types'
import { FenetreChasseVue } from '../../shared/chasse/FenetreChasse'

/* ============================================================
   Pupitre : le fil de la séance à gauche, l'écran des
   joueurs à droite. Ce que le moment a sous la main part
   directement en direct — un seul visuel, plus de bascule : on
   n'a pas à changer de page pour envoyer ce qu'on vient de lire.

   Seule page de diffusion depuis le retrait de la Régie : on y suit
   la partie, on compose l'écran des joueurs et on diffuse.
   ============================================================ */

/** Ce qui va vraiment à l'écran : le reste ne produit aucune diapositive. */
const A_L_ECRAN = new Set(['image', 'video'])

/*
 * Ce qu'on lisait au Paravent survit à un détour par une autre page : l'onglet,
 * le lieu et l'annexe. Gardé ici, hors du composant, le
 * temps que l'application tourne — on revient où l'on était, pas au premier
 * moment.
 */
const retenu = new Map<string, unknown>()
function useRetenu<T>(cle: string, depart: T): [T, (v: T | ((x: T) => T)) => void] {
  const [v, setV] = useState<T>(() => (retenu.has(cle) ? (retenu.get(cle) as T) : depart))
  const poser = (n: T | ((x: T) => T)): void =>
    setV((x) => {
      const suivant = typeof n === 'function' ? (n as (x: T) => T)(x) : n
      retenu.set(cle, suivant)
      return suivant
    })
  return [v, poser]
}

export function Pupitre(): JSX.Element {
  const s = useStore()
  const display = s.display

  /* Le moment courant est celui du store : on le partage avec la Chronologie,
     pour ne pas perdre sa place en passant d'un module à l'autre. */
  const beat = s.beats.find((b) => b.id === s.activeBeatId) ?? s.beats[0] ?? null

  const [activeCell, setActiveCell] = useState(0)
  const [edit, setEdit] = useState<{ pions: Pion[]; size: number }>({ pions: [], size: 6 })
  const [choix, setChoix] = useState(false)
  /* Qui se tient où, pour prévenir qu'un joueur posé ici quittera son lieu. */
  const [presence, setPresence] = useState<Record<number, PionsDuLieu>>({})
  /* Le côté gauche lit soit le fil de la séance, soit les lieux — ce que voient
     les joueurs en arrivant, et ce qu'ils ne doivent pas savoir —, soit les
     documents annexes : règles maison, tables, fiches qu'on garde sous la main
     toute la partie —, soit le dossier de la campagne, soit les portables. Ces
     deux derniers prennent toute la colonne : ils n'ont rien à lire à côté. */
  const [cote, setCote] = useRetenu<'chrono' | 'lieux' | 'annexes' | 'portables' | 'tables'>(
    'cote',
    'lieux'
  )
  const plein = cote === 'portables'
  /* Les tables de dés : le fil choisit, la lecture lance — un seul état pour les deux. */
  const tablesDes = useTablesParavent(cote === 'tables')
  /* Un onglet retenu qui n'existe plus (l'ancien « Dossier », les Sons partis
     dans la barre de la scène) : retour aux lieux, le premier. */
  useEffect(() => {
    if (!COTES.some((c) => c.id === cote)) setCote('lieux')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cote])
  /* Les chiffres jouent les bruitages et le point fait silence, quel que soit l'onglet. */
  useTouchesSon()
  const [annexeVue, setAnnexeVue] = useRetenu<number | null>('annexe', null)
  /* Sur un petit écran, on lit ou on joue : la page ne montre qu'un côté, et
     la console du direct reste au pied dans les deux cas. Au large, ce choix
     ne fait rien — tout est côte à côte. */
  const [vue, setVue] = useRetenu<'lire' | 'scene'>('vue', 'lire')
  const [lieuVu, setLieuVu] = useRetenu<number | null>('lieu', null)
  /* Le plan qu'on regarde en grand, pour soi seul. */
  const [planVu, setPlanVu] = useState<number | null>(null)
  /* Ce que la scène du MJ montre de son calque : murs, portes, fenêtres… */
  const [traits] = useTraitsMj()
  /* Le menu de l'encart, ouvert d'un clic sur lui dans la scène. */
  const [menuEncart, setMenuEncart] = useState<{ x: number; y: number } | null>(null)
  /* Le pion dont le détail est ouvert sous la réserve — ou, choisi dans la
     réserve sans être posé ici, le personnage seul. */
  const [choisi, setChoisi] = useRetenu<{ pionId: number | null; characterId: number | null } | null>(
    'choisi',
    null
  )
  /* La vue SM prend la place du détail du pion : l'une ou l'autre, jamais les
     deux. Ouvrir la vue SM désélectionne le pion ; choisir un pion la ferme. */
  const [vueSm, setVueSm] = useRetenu<boolean>('vueSm', false)
  const [ajoutBm, setAjoutBm] = useState(false)
  useEffect(() => {
    if (choisi) setVueSm(false)
  }, [choisi])
  /* Le lieu survolé dans le fil, et où poser sa bulle : à gauche de la ligne. */
  const [bulleLieu, setBulleLieu] = useState<{ id: number; x: number; y: number } | null>(null)
  const [galerie, setGalerie] = useState(false)
  /* L'ombre exacte de l'écran des joueurs, posée sur la scène à la demande. */
  const [leurOeil, setLeurOeil] = useState(false)
  /* Ce que le MJ survole dans son tableau de scène : un halo chez lui seul. */
  const [survol, setSurvol] = useState<Surbrillance>(null)
  /* Le tableau de scène (portes et lumières) ou les objets du lieu : un tiroir
     par-dessus la carte, l'un ou l'autre, qu'on ouvre par à-coups (17 oct.).
     Fermé au départ — ouvert, il cacherait la carte. Échap le referme. */
  const [panneau, basculerPanneau] = usePanneauScene('paravent.tiroir', () => null)
  const voirScene = panneau === 'scene'
  useEchap(() => panneau && basculerPanneau(panneau), panneau != null)
  const basculerScene = (): void => basculerPanneau('scene')


  /* Le pointeur, comme en Régie : P le maintient, Ctrl le prête le temps d'un
     geste. Les deux se lisent ici aussi, sinon on montrerait du doigt sur une
     page et pas sur l'autre. */
  const [pointing, setPointing] = useState(false)
  const [pointer, setPointer] = useState<Pointer | null>(null)
  const held = useRef(false)
  /* La fiche du lieu lu : son bouton « Effacer le surlignage » la prend toute. */
  const ficheLue = useRef<HTMLDivElement>(null)
  const lastSent = useRef(0)

  const ondes = usePings()
  const poserOnde = ondes.ajouter
  useEffect(() => window.jdr.display.onPing(poserOnde), [poserOnde])

  /* Un seul visuel : le direct. Ce qu'on y fait part aussitôt aux joueurs. */
  const slide = display?.slots?.[display.liveSlot] ?? { type: 'black' as const }
  /*
   * « Bloquer le zoom MJ » : sur le direct, la molette et le glisser ne
   * recadrent plus que la scène du MJ. Les joueurs gardent leur cadrage ; le
   * MJ regarde de près sans rien leur montrer. Le cadrage local s'oublie dès
   * qu'on débloque, ou que l'image change.
   */
  const [zoomMj, setZoomMj] = useState(false)
  const [cadreMj, setCadreMj] = useState<Frame | null>(null)
  /* Une carte redessinée continue la précédente (`suite`) : le cadrage local tient. */
  const imageVue = slide.type === 'image' ? (slide.suite ?? slide.itemId) : 'itemId' in slide ? slide.itemId : null
  useEffect(() => setCadreMj(null), [imageVue, zoomMj])
  const slideVu =
    zoomMj && cadreMj && (slide.type === 'image' || slide.type === 'video') ? { ...slide, frame: cadreMj } : slide
  const layout: CollageLayout = slide.type === 'collage' ? slide.layout : '1'

  /*
   * La scène prend la forme de l'écran des joueurs, pas un 16/9 de principe :
   * un cadre qui ment sur les proportions fait composer de travers, et le
   * 16/9 laissait du vide dans sa boîte. Même choix d'écran que le moniteur
   * du rail — la sortie réglée, sinon le premier écran qui n'est pas le
   * principal.
   */
  const sortie =
    s.screens.find((x) => x.id === display?.outputDisplayId) ??
    s.screens.find((x) => !x.primary) ??
    s.screens[0] ??
    null
  const ecran = sortie ? `${sortie.width} / ${sortie.height}` : '16 / 9'

  const frozen = display?.frozen ?? false
  const dark = (display?.slide ?? { type: 'black' }).type === 'black'
  const pillClass = frozen ? 'frozen' : dark ? 'off' : 'on'
  const pillText = frozen ? 'Figé — rien ne part' : dark ? 'Voile noir' : 'Direct'

  /** Le lieu qu'on arrange : celui en scène — sur sa carte seulement. Une
      autre image à l'écran ne porte ni ses pions ni ses murs. */
  const editPlaceId = montreLaCarte(slide, display?.carteDuLieu ?? null) ? (display?.placeId ?? null) : null
  /* Les empreintes UV du lieu à l'écran, cachées comprises : la case d'Affichage les montre au MJ. */
  const { liste: empreintesScene } = useEmpreintesDuLieu(editPlaceId)

  const refreshEdit = async (): Promise<void> => setEdit(await window.jdr.pions.of(editPlaceId))
  const refreshPresence = async (): Promise<void> => setPresence(await window.jdr.pions.presence())
  useEffect(() => {
    void refreshEdit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editPlaceId, display?.pions])
  /* Un pion poussé depuis le téléphone d'un joueur bouge le même jeton ici. */
  useEffect(() => {
    void refreshPresence()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [display?.pions])

  /* Le calque du lieu : il retient les pions, nourrit le tableau de scène et
     l'œil des joueurs. Il se relit dès qu'un pion ou une porte bouge. */
  const calque = useCalqueDuLieu(editPlaceId, edit.pions, display?.pions, display?.calqueRev)
  /* Les textes posés sur l'écran, et la case visée d'un collage. */
  const textes = useTextesEcran(slide)
  /* Déplacer un meuble de la construction en pleine séance : le plan se redessine. */
  const meubles = useMeublesEnSeance(
    editPlaceId,
    !!s.places.find((p) => p.id === editPlaceId)?.construit
  )
  /* Un joueur pose l'un de ses objets dans le lieu : armé depuis le détail du
     pion, il attend un clic sur le plan. Changer de lieu le désarme. */
  const [objetAPoser, setObjetAPoser] = useState<number | null>(null)
  useEffect(() => setObjetAPoser(null), [editPlaceId])
  useEchap(() => setObjetAPoser(null), objetAPoser != null)
  /* Un point du plan tombe dans l'une des pièces de l'étage, ou sur l'étage
     même : c'est là que l'objet se range, et que la fiche du lieu le retrouve. */
  const lieuSous = (x: number, y: number): number | null => {
    if (editPlaceId == null) return null
    const piece = s.places.find(
      (p) => p.parentId === editPlaceId && p.zone && p.zone.length > 2 && dansForme([x, y], p.zone)
    )
    return piece?.id ?? editPlaceId
  }
  const poserObjet =
    objetAPoser != null && editPlaceId != null
      ? (x: number, y: number): void => {
          const id = objetAPoser
          setObjetAPoser(null)
          void (async () => {
            /* Posé par un joueur, l'objet est su de la table : il arrive
               « trouvé », et sa place part vers l'écran des joueurs. */
            await window.jdr.objets.donner(id, { port: 'lieu', placeId: lieuSous(x, y) })
            await window.jdr.objets.situer(id, { x, y })
            await s.refreshObjets()
          })()
        }
      : undefined
  /* Le clic droit sur le plan : poser là l'objet d'un joueur, sans passer
     par le détail de son pion. */
  const [menuPoser, setMenuPoser] = useState<{ x: number; y: number; ex: number; ey: number } | null>(null)
  useEffect(() => setMenuPoser(null), [editPlaceId])
  const poserIci = (placementId: number, x: number, y: number): void => {
    void (async () => {
      await window.jdr.objets.donner(placementId, { port: 'lieu', placeId: lieuSous(x, y) })
      await window.jdr.objets.situer(placementId, { x, y })
      await s.refreshObjets()
    })()
  }
  /* Un clic sur un objet du plan : la table le voit, ou ne le voit plus. */
  const basculerObjet = (id: number): void => {
    const p = s.objets.flatMap((o) => o.placements).find((x) => x.id === id)
    if (!p) return
    void (async () => {
      await window.jdr.objets.placement(id, { etat: etatSuivant(p.etat) })
      await s.refreshObjets()
    })()
  }
  /* Un clic sur un élément du plan : la fiche de son lieu s'ouvre à côté, sur
     sa ligne. Le lieu est le sien — l'étage ou la pièce où il est posé. */
  const ouvrirDansFiche = (lieuId: number | null | undefined, cible: { objet: number } | { article: string }): void => {
    setCote('lieux')
    if (lieuId != null) setLieuVu(lieuId)
    montrerDansFiche(cible)
  }
  const choisirObjet = (id: number): void => {
    const p = s.objets.flatMap((o) => o.placements).find((x) => x.id === id)
    ouvrirDansFiche(p?.placeId ?? editPlaceId, { objet: id })
  }
  const choisirArticle = (a: ArticleSurCarte): void => ouvrirDansFiche(a.lieuId ?? editPlaceId, { article: a.cle })
  /* Le MJ reprend un objet du plan à la main et le pose ailleurs — dans une
     autre pièce de l'étage s'il le lâche dedans. */
  const deplacerObjet = (id: number, x: number, y: number): void => {
    void (async () => {
      await window.jdr.objets.situer(id, { x, y }, lieuSous(x, y) ?? undefined, true)
      await s.refreshObjets()
    })()
  }
  /* Les sons posés sur ce lieu, pour la carte du MJ (case « Sons » d'Affichage). */
  const sonsScene = useSonsSurCarte(editPlaceId)
  /* Les objets posés en un point du plan : dans l'étage même, ou l'une de
     ses pièces (case « Objets » d'Affichage). */
  const objetsScene = useMemo(() => {
    if (editPlaceId == null) return []
    const ici = new Set(
      s.places.filter((p) => p.id === editPlaceId || p.parentId === editPlaceId).map((p) => p.id)
    )
    return s.objets.flatMap((o) =>
      o.placements
        .filter((x) => x.port === 'lieu' && x.pos && x.placeId != null && ici.has(x.placeId))
        .map((x) => ({
          id: x.id,
          x: x.pos!.x,
          y: x.pos!.y,
          nom: x.qte > 1 ? `${o.nom} ×${x.qte}` : o.nom,
          etat: x.etat,
          image: o.outil ? imageObjet(o, s.allItems) : o.imageItemId != null ? (s.allItems.find((i) => i.id === o.imageItemId)?.url ?? null) : null,
          cadre: o.outil ? null : o.imageCadre,
          /* Un appareil (pas la lampe UV, qui n'en est pas un) : sa lueur sur la carte. */
          ...(estOutil(o.outil) ? { outil: o.outil } : {}),
          /* Posé par un joueur : la couleur de son pion, derrière l'appareil. */
          ...(estOutil(o.outil) && x.posePar != null
            ? { couleur: s.characters.find((c) => c.id === x.posePar)?.color ?? colorFor(x.posePar) }
            : {})
        }))
    )
  }, [s.objets, s.places, s.allItems, editPlaceId])
  /* Ce qui peut arriver, posé sur le plan : de l'étage même, ou de l'une de
     ses pièces (cases « Découvertes », « Déclencheurs », « Scénarios »
     d'Affichage). Relu quand un article bouge, se coche ou s'écrit. */
  const articlesPoses = useArticlesSurCarte(
    editPlaceId,
    s.places.filter((p) => p.id === editPlaceId || p.parentId === editPlaceId).map((p) => p.id)
  )
  /* Ce que la main survole dans la fiche du lieu ressort sur la carte. */
  const viseCarte = useViseCarte()
  const articlesScene = useMemo(
    () =>
      articlesPoses.map((a) =>
        viseCarte && 'article' in viseCarte && viseCarte.article === a.cle ? { ...a, vise: true } : a
      ),
    [articlesPoses, viseCarte]
  )
  const objetsVises = useMemo(
    () =>
      objetsScene.map((o) => (viseCarte && 'objet' in viseCarte && viseCarte.objet === o.id ? { ...o, vise: true } : o)),
    [objetsScene, viseCarte]
  )
  const iCase = caseDuCollage(slide, activeCell)

  /* ---------------- pointeur ---------------- */

  const sendPointer = (p: Pointer | null): void => {
    setPointer(p)
    window.jdr.display.pointer(p)
  }

  useEffect(() => {
    const inField = (t: EventTarget | null): boolean =>
      t instanceof HTMLElement &&
      (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

    const down = (e: KeyboardEvent): void => {
      if ((e.key === 'p' || e.key === 'P') && !e.ctrlKey && !e.metaKey && !inField(e.target)) {
        setPointing((v) => !v)
      }
      if (e.key === 'Control') held.current = true
    }
    const up = (e: KeyboardEvent): void => {
      if (e.key === 'Control') {
        held.current = false
        if (!pointing) sendPointer(null)
      }
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [pointing])

  useEffect(() => {
    if (!pointing) sendPointer(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointing])

  const onStageMove = (e: React.MouseEvent<HTMLDivElement>): void => {
    if (!pointing && !held.current) return
    const now = performance.now()
    if (now - lastSent.current < 40) return
    lastSent.current = now
    const b = e.currentTarget.getBoundingClientRect()
    sendPointer({ x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height })
  }

  /* ---------------- diffusion ---------------- */

  /**
   * Un clic montre : l'image part tout de suite aux joueurs, dans la manière
   * choisie — il n'y a plus de visuel en préparation. Une image s'ouvre en
   * fenêtre sur le direct, le plan reste dessous ; une vidéo prend l'écran.
   * Un son se joue, et on l'arrête d'un bouton.
   */
  const poser = async (it: UiItem): Promise<void> => {
    if (it.kind === 'audio') {
      await window.jdr.display.showItem(it.id)
      return
    }
    if (it.kind === 'image') {
      await window.jdr.display.fenetre(it.id)
      return
    }
    await window.jdr.display.directItem(it.id, s.reglages.basculeMs, s.transition)
  }

  /** Afficher un lieu en direct : son plan part dans la manière choisie, ses pions avec. */
  const afficherLieu = async (id: number): Promise<void> => {
    await window.jdr.display.directPlace(id, s.reglages.basculeMs, s.transition)
  }

  /* ---------------- l'image visée : pivot et lumière ---------------- */

  /**
   * Sur quoi portent le pivot et la lumière : l'image plein écran, ou la case
   * visée s'il s'agit d'un collage.
   */
  const cadreVise = (): { cell: number | null; frame: Frame } | null => {
    // Une vidéo se recadre comme une image, donc elle se pivote et s'éclaircit.
    if (slide.type === 'image' || slide.type === 'video')
      return { cell: null, frame: slide.frame ?? FRAME_NEUTRE }
    if (slide.type === 'collage') {
      const i = activeCell % COLLAGE_CELLS[slide.layout]
      const c = slide.cells[i]
      // Une case de texte ne se recadre pas : rien à pivoter, rien à éclaircir.
      return c?.kind === 'image' ? { cell: i, frame: c.frame ?? FRAME_NEUTRE } : null
    }
    return null
  }

  const vise = cadreVise()
  const pivotable = vise !== null
  const lum = Math.round((vise?.frame.lum ?? 1) * 100)

  /* La carte à l'écran a-t-elle d'autres apparences ? */
  const lieuDuVisuel = display?.placeId ?? null
  const lieuDuVisuelVu = s.places.find((p) => p.id === lieuDuVisuel)
  const porteurVu = lieuDuVisuelVu ? porteurDe(lieuDuVisuelVu, s.places) : null
  const avecApparences =
    porteurVu &&
    porteurVu.apparences.length &&
    slide.type === 'image' &&
    slide.itemId === porteurVu.mapItemId
      ? porteurVu
      : null

  /** Corrige la luminosité de l'image visée, sans toucher à son cadrage. */
  const poseLum = (pct: number): void => {
    if (!vise) return
    void window.jdr.display.frame(vise.cell, {
      ...vise.frame,
      lum: pct / 100
    })
  }


  /* ---------------- pions sur la scène ---------------- */

  const dropOnStage = async (
    e: React.DragEvent,
    x: number,
    y: number,
    cell: number | null
  ): Promise<void> => {
    const pionId = e.dataTransfer.getData('text/pion')
    const itemId = e.dataTransfer.getData('text/pion-item')

    const charId = e.dataTransfer.getData('text/pion-char')
    const lieuId = e.dataTransfer.getData('text/lieu')

    /* Un lieu lâché sur l'écran y va tout de suite. */
    if (lieuId) {
      await afficherLieu(Number(lieuId))
      return
    }
    if (pionId) {
      await window.jdr.pions.move(Number(pionId), x, y)
      await refreshEdit()
      return
    }
    /* Une image lâchée dans une case du collage y prend place ; ailleurs, elle
       devient un pion. */
    const visee = cell
    if (itemId && visee != null && visee < COLLAGE_CELLS[layout]) {
      await window.jdr.display.prepareCell(visee, Number(itemId))
      setActiveCell((visee + 1) % COLLAGE_CELLS[layout])
      return
    }
    if (!itemId && !charId) return
    if (editPlaceId == null) {
      s.toast('Choisis d’abord le lieu où se tient la scène', true)
      return
    }
    /* Déjà sur ce plan : son pion y va, tel qu'il est — caché ou montré, même
       taille, même aplomb. Rien ne se repose ni ne s'ouvre. */
    const dejaLa = charId ? edit.pions.find((p) => p.characterId === Number(charId)) : undefined
    if (dejaLa) {
      await window.jdr.pions.move(dejaLa.id, x, y)
      await refreshEdit()
      return
    }
    if (charId) {
      /* Un joueur n'est pas à deux endroits à la fois : le poser ici le retire
         du lieu où il se tenait. On le dit, sinon son pion disparaît ailleurs
         sans que personne ne l'ait vu partir. */
      const quitte = ailleurs(Number(charId), editPlaceId)
      /* Un PNJ se pose caché, fiche ou pas : le MJ range sa scène avant de
         l'ouvrir, et les joueurs n'ont pas à voir arriver ce qui les attend.
         Un personnage joueur, lui, est déjà connu de tous. */
      const cache = s.characters.find((c) => c.id === Number(charId))?.kind === 'pnj'
      await window.jdr.pions.add({ placeId: editPlaceId, characterId: Number(charId), x, y, cache })
      if (quitte) s.toast(`${quitte.nom} quitte ${quitte.lieu}`)
    } else {
      await window.jdr.pions.add({ placeId: editPlaceId, itemId: Number(itemId), x, y })
    }
    await refreshPresence()
    /* Le pion posé ouvre aussitôt sa fiche : on le pose pour s'en occuper.
       L'ajout ne rend pas le pion, on le retrouve — le plus récent des siens. */
    const frais = await window.jdr.pions.of(editPlaceId)
    setEdit(frais)
    const neuf = frais.pions
      .filter((p) => (charId ? p.characterId === Number(charId) : p.itemId === Number(itemId)))
      .sort((a, b) => b.id - a.id)[0]
    if (neuf) setChoisi({ pionId: neuf.id, characterId: neuf.characterId })
  }

  const removePion = async (id: number): Promise<void> => {
    await window.jdr.pions.remove(id)
    await refreshPresence()
    await refreshEdit()
  }

  /* Le menu du pion : calque, cachette, aplomb. Il se dessine ici et non dans
     la scène — voir MenuPion.tsx. */
  const [ciblePion, setCiblePion] = useState<CiblePion | null>(null)

  /**
   * La molette tourne le pion sous le curseur. On rafraîchit la scène du MJ,
   * mais pas la présence : un pion qui tourne ne change pas de lieu, et
   * relire toute la table à chaque cran de molette serait cher pour rien.
   */
  const tournerPion = async (id: number, deg: number): Promise<void> => {
    await window.jdr.pions.rotate(id, deg)
    await refreshEdit()
  }

  const clearPions = async (): Promise<void> => {
    if (editPlaceId == null) return
    await window.jdr.pions.clear(editPlaceId)
    await refreshPresence()
    await refreshEdit()
  }

  /** Où ce personnage se tient déjà, si ce n'est pas ici. */
  const ailleurs = (characterId: number, sauf: number): { nom: string; lieu: string } | null => {
    for (const [id, l] of Object.entries(presence)) {
      if (Number(id) === sauf) continue
      const j = l.joueurs.find((x) => x.characterId === characterId)
      if (j)
        return {
          nom: j.name,
          lieu: s.places.find((p) => p.id === Number(id))?.name ?? 'son lieu'
        }
    }
    return null
  }

  /** Donner un visage à un personnage : une image lâchée sur son pion. */
  const setPhoto = async (e: React.DragEvent, characterId: number): Promise<void> => {
    e.preventDefault()
    const itemId = Number(e.dataTransfer.getData('text/pion-item'))
    if (!itemId) return
    const c = s.characters.find((x) => x.id === characterId)
    if (!c) return
    await window.jdr.characters.upsert({
      id: c.id,
      templateId: c.templateId,
      name: c.name,
      portraitItemId: itemId
    })
    await s.refreshCharacters()
    s.toast(`Photo de ${c.name} mise à jour`)
  }


  /* La réserve porte les deux : un PNJ se pose sur la carte comme un joueur.
     Les joueurs d'abord, cependant — ils sont trois, les PNJ peuvent être
     vingt, et ce sont les trois qu'on cherche en pleine partie. */
  /* Puis, parmi les PNJ, ceux que le moment en cours met en scène : ce sont
     eux qu'on cherche. Les autres restent là, en retrait. */
  const enScene = useMemo(
    () => new Set(s.beats.find((b) => b.id === s.activeBeatId)?.pnjIds ?? []),
    [s.beats, s.activeBeatId]
  )
  const rang = (c: Character): number => (c.kind !== 'pnj' ? 0 : enScene.has(c.id) ? 1 : 2)
  /* Les joueurs, et les seuls PNJ que le MJ a mis sur la ligne (le +). */
  const reserve = usePnjEnReserve()
  const [choixPnj, setChoixPnj] = useState(false)
  const reservePions = useMemo(
    () =>
      s.characters
        .filter((c) => c.present && (c.kind !== 'pnj' || reserve.ids.has(c.id)))
        .sort((a, b) => rang(a) - rang(b)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.characters, enScene, reserve.ids]
  )

  const placedChars = new Set(edit.pions.map((p) => p.characterId).filter(Boolean))

  /* Le point de départ du plan à l'écran : « Au départ » y pose un joueur,
     « Tout le groupe au départ » les y range tous. Relu à chaque plan, et à
     chaque retour du mode plan (on vient peut-être de le poser). */
  const lieuEdit = s.places.find((p) => p.id === editPlaceId) ?? null
  const planEdit = lieuEdit?.zone && lieuEdit.parentId != null ? lieuEdit.parentId : editPlaceId
  const [departIci, setDepartIci] = useState(false)
  useEffect(() => {
    if (planEdit == null) return setDepartIci(false)
    let vivant = true
    void window.jdr.passages.of(planEdit).then((l) => vivant && setDepartIci(l.some((p) => p.nature === 'depart')))
    return () => {
      vivant = false
    }
  }, [planEdit, s.view])
  const leGroupe = reservePions.filter((c) => c.kind !== 'pnj')
  const auDepart = async (ids: number[]): Promise<void> => {
    if (editPlaceId == null || !ids.length) return
    try {
      await window.jdr.pions.auDepart(editPlaceId, ids)
      await refreshPresence()
      await refreshEdit()
    } catch (e) {
      s.toast(e instanceof Error ? e.message : String(e), true)
    }
  }
  const choisiAuDepart =
    choisi?.characterId != null ? (s.characters.find((c) => c.id === choisi.characterId) ?? null) : null

  /* ---------------- la matière de ce moment ---------------- */

  const lieu = s.places.find((p) => p.id === beat?.placeId) ?? null
  const carte = s.allItems.find((i) => i.id === lieu?.mapItemId) ?? null

  /* Les pièces jointes du moment arrivent sans leur URL : on les retrouve
     dans la bibliothèque, seule liste qui porte le `jdr://` des vignettes. */
  const matiere = useMemo<UiItem[]>(() => {
    const ids = new Set((beat?.items ?? []).map((i) => i.id))
    return s.allItems.filter((i) => ids.has(i.id))
  }, [beat, s.allItems])

  const visuels = useMemo(() => matiere.filter((i) => A_L_ECRAN.has(i.kind)), [matiere])

  /* Une image ou une vidéo de l'étagère, celle du moment comme celle du lieu :
     un clic l'ouvre en fenêtre sur le direct (une vidéo prend l'écran) ;
     glissée sur la scène, un pion. */
  const vignetteVisuel = (it: UiItem): JSX.Element => (
    <button
      key={it.id}
      className="pu-vig"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/media-item', String(it.id))
        e.dataTransfer.setData('text/pion-item', String(it.id))
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onClick={() => void poser(it)}
      title={
        it.kind === 'image'
          ? `${it.title} — clic : en fenêtre sur le direct ; glisser sur la scène : un pion`
          : `Montrer ${it.title} en direct — ou le glisser sur la scène pour en faire un pion`
      }
    >
      {it.poster || (it.kind === 'image' && it.url) ? (
        <img src={it.poster ?? it.url!} alt="" />
      ) : null}
      {it.kind === 'video' ? <span className="pu-play" /> : null}
      {/* Le triangle dit déjà que c'est une vidéo ; la place sert
          mieux à dire combien de temps elle dure. */}
      <span className="pu-kind">
        {it.kind === 'video' ? (duree(it.duration) ?? 'vidéo') : 'image'}
      </span>
      <span className="pu-nom">{it.title}</span>
    </button>
  )
  const sons = useMemo(() => matiere.filter((i) => i.kind === 'audio'), [matiere])
  const docs = useMemo(() => matiere.filter((i) => i.kind === 'doc'), [matiere])
  /* Les PNJ que la Chronologie a mis en scène : leur portrait se prépare d'un
     clic, leur pion se glisse sur la scène. */
  /* Le moment où l'on présente les joueurs : ceux de la séance, présents et
     encore en jeu, comme sur l'écran d'attente. */
  const joueursAPresenter = useMemo(
    () =>
      beat?.presenterJoueurs
        ? s.characters.filter((c) => c.kind !== 'pnj' && c.present && !c.horsJeu)
        : [],
    [s.characters, beat]
  )
  const pnjsEnScene = useMemo(
    () => s.characters.filter((c) => c.kind === 'pnj' && (beat?.pnjIds ?? []).includes(c.id)),
    [s.characters, beat]
  )

  const audio = display?.audio
  const played = s.beats.filter((b) => b.done).length
  /* L'annexe qu'on lit : celle qu'on a choisie, sinon la première. */
  const annexe = s.annexes.find((a) => a.id === annexeVue) ?? s.annexes[0] ?? null

  /* Les lieux en arbre, comme leurs fichiers : l'espace, puis ses niveaux,
     puis leurs pièces. Un lieu dont le parent a disparu remonte à la racine. */
  const lieuxEnArbre = useMemo(() => {
    const ids = new Set(s.places.map((p) => p.id))
    const enfants = new Map<number | null, Place[]>()
    for (const p of s.places) {
      const cle = p.parentId != null && ids.has(p.parentId) ? p.parentId : null
      enfants.set(cle, [...(enfants.get(cle) ?? []), p])
    }
    const out: { p: Place; prof: number }[] = []
    const vus = new Set<number>()
    const descendre = (cle: number | null, prof: number): void => {
      const freres = [...(enfants.get(cle) ?? [])].sort((a, b) => a.ord - b.ord || a.id - b.id)
      for (const p of freres) {
        if (vus.has(p.id)) continue
        vus.add(p.id)
        out.push({ p, prof })
        descendre(p.id, prof + 1)
      }
    }
    descendre(null, 0)
    return out
  }, [s.places])
  /* Le lieu qu'on lit : celui qu'on a choisi, sinon celui du moment. */
  const lieuLu =
    s.places.find((p) => p.id === lieuVu) ?? lieu ?? lieuxEnArbre[0]?.p ?? null
  /* Ses images à montrer, et celles de son étage pour une pièce. */
  const imagesLieuLu = lieuLu
    ? [...new Set([...lieuLu.imageIds, ...porteurDe(lieuLu, s.places).imageIds])]
        .map((id) => s.allItems.find((i) => i.id === id))
        .filter((i): i is UiItem => !!i && A_L_ECRAN.has(i.kind))
    : []
  /* Taire les pièces ; celle qu'on lit reste, sa ligne allumée dit où l'on est. */
  const [montrerPieces, basculerPieces] = useMontrerPieces('paravent.montrerPieces')
  const sansPieces = !montrerPieces
  const lieuxLus = lieuxEnArbre.filter(({ p }) => p.id === lieuLu?.id || !sansPieces || !estPiece(p))
  const filiationLu = useMemo(() => {
    const noms: string[] = []
    for (
      let p = lieuLu ? s.places.find((x) => x.id === lieuLu.parentId) : undefined;
      p && noms.length < 12;
      p = s.places.find((x) => x.id === p!.parentId)
    )
      noms.unshift(p.name)
    return noms.join(' › ')
  }, [lieuLu, s.places])

  const setDone = async (done: boolean): Promise<void> => {
    if (!beat) return
    await window.jdr.timeline.upsertBeat({
      id: beat.id,
      title: beat.title,
      atTime: beat.atTime,
      note: beat.note,
      placeId: beat.placeId,
      done
    })
    await s.refreshTimeline()
  }

  /* Les joueurs d'un lieu, sans les PNJ qui ont une fiche : ceux-là ont leur
     propre rubrique dans la bulle. */
  const joueursIci = (id: number): PionsDuLieu['joueurs'] => {
    const ici = presence[id]
    const pnj = new Set((ici?.pnjs ?? []).map((x) => x.characterId))
    return (ici?.joueurs ?? []).filter((j) => !pnj.has(j.characterId))
  }
  /* Les visages de ceux qui se tiennent là : pas un décompte. */
  const visages = (ici: PionsDuLieu['joueurs']): JSX.Element | null =>
    ici.length ? (
      <span className="seats ici">
        {ici.map((j) => (
          <span key={j.characterId} className={`jeton c-${j.color}${j.url ? ' photo' : ''}`} title={j.name}>
            {j.url ? <Visage url={j.url} cadre={j.cadre} /> : j.initials}
          </span>
        ))}
      </span>
    ) : null
  /*
   * Les plans : les lieux qui en portent un. Une pièce n'en a pas à elle,
   * elle est dessinée sur celui de son étage — ses joueurs s'y rangent donc.
   * Celui à l'écran passe en tête, les autres gardent l'ordre de l'arbre.
   */
  const planEnDirect = montreLaCarte(slide, display?.carteDuLieu ?? null) ? (display?.placeId ?? null) : null
  const plans = lieuxEnArbre
    .map(({ p }) => p)
    .filter((p) => p.mapItemId != null && porteurDe(p, s.places) === p)
    .map((p) => {
      const vus = new Set<number>()
      const ici = [p, ...s.places.filter((q) => q !== p && porteurDe(q, s.places) === p)]
        .flatMap((q) => joueursIci(q.id))
        .filter((j) => {
          if (vus.has(j.characterId)) return false
          vus.add(j.characterId)
          return true
        })
      return { p, image: imageMontree(p, s.allItems), ici, direct: p.id === planEnDirect }
    })
    .sort((a, b) => Number(b.direct) - Number(a.direct))
  const planOuvert = plans.find((x) => x.p.id === planVu) ?? null
  /* La bulle d'un lieu survolé : qui s'y trouve, joueurs puis PNJ. */
  const BulleLieu = ({ id, x, y }: { id: number; x: number; y: number }): JSX.Element | null => {
    const lieuSurvole = s.places.find((p) => p.id === id)
    if (!lieuSurvole) return null
    const joueurs = joueursIci(id)
    const pnjs = presence[id]?.pnjs ?? []
    const visage = (j: { name: string; color: string; url: string | null; cadre: PionsDuLieu['joueurs'][number]['cadre']; initials: string }): JSX.Element => (
      <span className={`jeton c-${j.color}${j.url ? ' photo' : ''}`}>
        {j.url ? <Visage url={j.url} cadre={j.cadre} /> : j.initials}
      </span>
    )
    return (
      <div
        className="pu-bulle"
        role="tooltip"
        style={{ left: x - 10, top: Math.max(70, Math.min(y, window.innerHeight - 70)) }}
      >
        <span className="pu-bulle-nom">{lieuSurvole.name}</span>
        {joueurs.length === 0 && pnjs.length === 0 ? (
          <span className="pu-bulle-vide">Personne ici.</span>
        ) : null}
        {joueurs.length ? (
          <div className="pu-bulle-groupe">
            <span className="eyebrow">Pions · {joueurs.length}</span>
            {joueurs.map((j) => (
              <span key={j.characterId} className="pu-bulle-ligne">
                {visage(j)}
                {j.name}
              </span>
            ))}
          </div>
        ) : null}
        {pnjs.length ? (
          <div className="pu-bulle-groupe">
            <span className="eyebrow">PNJ · {pnjs.length}</span>
            {pnjs.map((j, i) => (
              <span key={`${j.characterId ?? 'n'}-${i}`} className="pu-bulle-ligne">
                {visage(j)}
                {j.name}
              </span>
            ))}
          </div>
        ) : null}
        <span className="pu-bulle-aide">Clic : lire · glisser sur la scène : envoyer</span>
      </div>
    )
  }

  /* La frontière entre la lecture et la régie se tire à la souris. */
  const colonnes = usePoignee({ variable: '--pu-g', cle: 'paravent.largeurGauche', gauche: ':scope > .pu-chrono', min: 420, resteMin: 480, demiEcart: 7 })

  /** « 2 sur Rez-de-chaussée », au bout de la réserve de pions. */
  const compte = edit.pions.length
    ? `${edit.pions.length} sur ${s.places.find((p) => p.id === editPlaceId)?.name ?? ''}`
    : ''

  return (
    /* `chrono` n'est pas décoratif : les panneaux, leurs en-têtes et le
       sélecteur à deux boutons ne sont stylés que sous cette classe. */
    <section className="view chrono pupitre">
      <Surligneur />
      <div
        ref={colonnes.ref}
        className="pu-grid"
        data-vue={vue}
        style={colonnes.largeur != null ? ({ '--pu-g': `${colonnes.largeur}px` } as React.CSSProperties) : undefined}
      >
        {colonnes.poignee}
        <div className="seg pu-vue" role="tablist" aria-label="Lire ou jouer">
          <button
            role="tab"
            aria-selected={vue === 'lire'}
            className={vue === 'lire' ? 'on' : ''}
            onClick={() => setVue('lire')}
          >
            <IconDoc />
            Lire
          </button>
          <button
            role="tab"
            aria-selected={vue === 'scene'}
            className={vue === 'scene' ? 'on' : ''}
            onClick={() => setVue('scene')}
          >
            <IconScreen />
            Scène
          </button>
        </div>
        {/* ================= la séance ================= */}
        <div className={`pu-chrono${plein ? ' plein' : ''}`}>
          <aside className="pane">
            <div className="pane-head pu-cote-tete">
              {/* Les onglets dans la largeur du fil : des icônes de même
                  largeur, et le nom de celui qu'on lit écrit dessous. */}
              <div className="seg pu-cote" role="tablist" aria-label="Ce qu’on lit">
                {COTES.map((c) => (
                  <button
                    key={c.id}
                    role="tab"
                    aria-selected={cote === c.id}
                    aria-label={c.nom}
                    className={cote === c.id ? 'on' : ''}
                    onClick={() => setCote(c.id)}
                    title={`${c.nom} — ${c.aide}`}
                  >
                    <c.Icone />
                  </button>
                ))}
              </div>
              <div className="pu-cote-nom">
                <span className="nm">{COTES.find((c) => c.id === cote)?.nom}</span>
                <span className="eyebrow num">
                  {cote === 'chrono'
                    ? `${played} / ${s.beats.length} joués`
                    : cote === 'lieux'
                      ? `${s.places.length} lieux`
                      : cote === 'annexes'
                        ? `${s.annexes.length} documents`
                        : cote === 'tables'
                          ? `${tablesDes.contenu.tables.length} ${tablesDes.contenu.tables.length > 1 ? 'tables' : 'table'}`
                          : `${s.mobile?.devices.length ?? 0} appareils`}
                </span>
              </div>
            </div>
            <div className="pane-body">
              {cote === 'portables' ? (
                <>
                  <Portables />
                  {/* Ce que la table entoure et barre dans ses carnets. */}
                  <CarnetsJoueurs />
                  {/* Les mots partent vers les téléphones : on les écrit aussi
                      d'ici, rattachés au moment en cours. */}
                  <MotsSecrets key={beat?.id ?? 0} beatId={beat?.id ?? null} />
                </>
              ) : cote === 'tables' ? (
                <FilTables e={tablesDes} />
              ) : cote === 'lieux' ? (
                <div className="fil">
                  <label className="lieux-filtre pu-filtre">
                    <input
                      type="checkbox"
                      checked={montrerPieces}
                      onChange={(e) => basculerPieces(e.target.checked)}
                    />
                    Montrer les pièces
                  </label>
                  {lieuxLus.map(({ p, prof }) => {
                    const ici = joueursIci(p.id)
                    return (
                      <div
                        key={p.id}
                        className={`pu-lieu-ligne${display?.placeId === p.id ? ' direct' : ''}`}
                        onMouseEnter={(e) => {
                          const r = e.currentTarget.getBoundingClientRect()
                          setBulleLieu({ id: p.id, x: r.left, y: r.top + r.height / 2 })
                        }}
                        onMouseLeave={() => setBulleLieu(null)}
                      >
                        <button
                          className={`moment pu-lieu${(lieuLu?.id ?? null) === p.id ? ' on' : ''}`}
                          style={{ '--prof': prof } as React.CSSProperties}
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/lieu', String(p.id))
                            e.dataTransfer.effectAllowed = 'copy'
                          }}
                          onClick={() => setLieuVu(p.id)}
                        >
                          <span className="t">
                            <span className="ttl">{p.name}</span>
                            {/* Qui se trouve là : les visages, pas un décompte —
                                sous le nom, qui garde ainsi toute sa largeur. */}
                            {visages(ici)}
                          </span>
                        </button>
                      </div>
                    )
                  })}
                  {lieuxEnArbre.length === 0 ? <p className="vide">Aucun lieu.</p> : null}

                  {/* Les plans : ce qu'on peut mettre à l'écran. Celui en direct
                      en tête ; sous chacun, les joueurs qui s'y tiennent. */}
                  <div className="pu-plans">
                    <div className="pu-sect">
                      <span className="eyebrow">Plans</span>
                      <span className="pu-line" />
                    </div>
                    {plans.map(({ p, image, ici, direct }) => (
                      <div key={p.id} className={`pu-plan${direct ? ' direct' : ''}`}>
                        <div className="pu-plan-tete">
                          {/* La vignette est le « Voir le plan » : la colonne est trop
                              étroite pour deux boutons côte à côte. */}
                          <button
                            className="pu-plan-vig"
                            onClick={() => setPlanVu(p.id)}
                            title={`Voir le plan de ${p.name} en grand — pour toi seul, rien ne part aux joueurs`}
                            aria-label={`Voir le plan de ${p.name}`}
                          >
                            {image?.url ? (
                              <img src={image.poster ?? image.url} alt="" />
                            ) : (
                              <span className="pu-rien" />
                            )}
                            <span className="pu-plan-loupe" aria-hidden>
                              <IconSearch />
                            </span>
                          </button>
                          <div className="pu-plan-titre">
                            <span className="pu-plan-nom">{p.name}</span>
                            {direct ? (
                              <span className="pu-plan-direct">
                                <span className="point" />
                                En direct
                              </span>
                            ) : null}
                            {/* Qui s'y tient : sous le nom, à côté de l'image. */}
                            {ici.length ? <div className="pu-plan-pions">{visages(ici)}</div> : null}
                          </div>
                        </div>
                        {direct ? null : (
                          <button
                            className="btn btn-sm btn-brass pu-plan-direct-btn"
                            onClick={() => void afficherLieu(p.id)}
                            title={`Afficher ${p.name} aux joueurs tout de suite, dans la manière choisie — ses pions avec lui`}
                          >
                            <IconScreen />
                            L’afficher en direct
                          </button>
                        )}
                      </div>
                    ))}
                    {plans.length === 0 ? <p className="vide">Aucun lieu n’a de plan.</p> : null}
                  </div>
                </div>
              ) : cote === 'annexes' ? (
                <div className="fil">
                  {s.annexes.map((a) => (
                    <button
                      key={a.id}
                      className={`moment${(annexe?.id ?? null) === a.id ? ' on' : ''}`}
                      onClick={() => setAnnexeVue(a.id)}
                      title={a.relPath ?? a.title}
                    >
                      <span className="t">
                        <span className="ttl">{a.title}</span>
                      </span>
                    </button>
                  ))}
                  {s.annexes.length === 0 ? (
                    <p className="vide">Aucun document annexe.</p>
                  ) : null}
                </div>
              ) : (
              <ol className="fil">
                {s.beats.map((b) => (
                  <li key={b.id}>
                    <button
                      className={`moment${b.id === beat?.id ? ' on' : ''}${b.done ? ' done' : ''}`}
                      onClick={() => s.setActiveBeat(b.id)}
                    >
                      <span className="h num">{b.atTime ?? '—'}</span>
                      <span className="t">
                        <span className="ttl">{b.title}</span>
                        {b.placeId ? (
                          <span className="sub">
                            {s.places.find((p) => p.id === b.placeId)?.name}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
                {s.beats.length === 0 ? (
                  <li className="vide">Aucun moment dans cette séance.</li>
                ) : null}
              </ol>
              )}
            </div>
          </aside>

          {plein ? null : (
          <section className="pane lecture">
            {cote === 'tables' ? (
              <LectureTable e={tablesDes} />
            ) : cote === 'lieux' ? (
              /* Au Paravent on lit ; on écrit dans Lieux, ou dans le fichier. */
              lieuLu ? (
                <>
                  <header className="lect-head">
                    <div>
                      <span className="eyebrow">{filiationLu || 'lieu'}</span>
                      <h3 className="display">{lieuLu.name}</h3>
                    </div>
                    <div className="spacer" />
                    <EffacerSurlignage conteneur={ficheLue} />
                    <BoutonSurligneur />
                    <button
                      className={`btn btn-sm${display?.placeId === lieuLu.id ? ' btn-on' : ''}`}
                      onClick={() =>
                        void afficherLieu(lieuLu.mapItemId ? lieuLu.id : porteurDe(lieuLu, s.places).id)
                      }
                      title="Afficher ce lieu aux joueurs tout de suite, dans la manière choisie"
                    >
                      <IconScreen />
                      L’afficher en direct
                    </button>
                  </header>
                  {/* Ses images à montrer — et celles de son étage, pour une pièce. */}
                  {imagesLieuLu.length ? (
                    <div className="pu-montrer">
                      <div className="pu-sect">
                        <span className="eyebrow">À montrer</span>
                        <span className="pu-line" />
                      </div>
                      <div className="pu-etagere">{imagesLieuLu.map(vignetteVisuel)}</div>
                    </div>
                  ) : null}
                  <div className="lect-body lect-lieu" ref={ficheLue}>
                    {/* La fiche du lieu, simplifiée : on y coche et on y montre ;
                        on l'écrit dans Lieux. */}
                    <FicheCompacte
                      key={lieuLu.id}
                      p={lieuLu}
                      onChanger={setLieuVu}
                      onMontrer={(item) => void poser(item)}
                      avant={
                        <article className="read pu-lieu-lecture">
                          <h4>Ce que voient les joueurs</h4>
                          <TexteDeLieu texte={lieuLu.summary} cible={cible('place', lieuLu.id, 'summary')} />
                        </article>
                      }
                      apres={
                        <article className="read pu-lieu-lecture">
                          <h4>Notes du MJ</h4>
                          <TexteDeLieu texte={lieuLu.notes} cible={cible('place', lieuLu.id, 'notes')} />
                        </article>
                      }
                    />
                  </div>
                </>
              ) : (
                <div className="vide-grand">
                  Aucun lieu.
                  <br />
                  Crée-les dans Lieux.
                </div>
              )
            ) : cote === 'annexes' ? (
              /* Au Paravent on lit ; on écrit dans Préparation › Annexes. */
              annexe ? (
                <>
                  <header className="lect-head">
                    <div>
                      <span className="eyebrow">document annexe</span>
                      <Surlignable as="h3" className="display" cible={cible('item', annexe.id, 'title')}>
                        {annexe.title}
                      </Surlignable>
                    </div>
                    <div className="spacer" />
                    <EffacerSurlignage
                      cibles={[cible('item', annexe.id, 'title'), cible('item', annexe.id, 'body')]}
                    />
                    <BoutonSurligneur />
                  </header>
                  <div className="lect-body">
                    <article className="read">
                      <Surlignable
                        className="read-body"
                        cible={cible('item', annexe.id, 'body')}
                        html={annexe.body || '<p class="rien">Ce texte est vide.</p>'}
                      />
                    </article>
                  </div>
                </>
              ) : (
                <div className="vide-grand">
                  Aucun document annexe.
                  <br />
                  Ajoute-les dans Préparation de la séance › Annexes.
                </div>
              )
            ) : beat ? (
              <>
                <header className="lect-head">
                  <div>
                    <span className="eyebrow">
                      {beat.atTime ? `${beat.atTime} · ` : ''}
                      {lieu?.name ?? 'sans lieu'}
                    </span>
                    <h3 className="display">{beat.title}</h3>
                  </div>
                  <div className="spacer" />
                  {/* La note du moment ; chaque document a son bouton, à son titre. */}
                  <EffacerSurlignage cibles={[cible('beat', beat.id, 'note')]} />
                  <BoutonSurligneur />
                  <button
                    className={`btn btn-sm${beat.done ? ' btn-on' : ''}`}
                    onClick={() => void setDone(!beat.done)}
                    title={beat.done ? 'Joué' : 'Marquer comme joué'}
                  >
                    <IconCheck />
                    {beat.done ? 'Joué' : 'Jouer'}
                  </button>
                </header>

                {/* Ce que le moment a à montrer, juste sous son titre : son lieu,
                    ses images, ses PNJ en scène et ses sons — préparés dans la
                    Chronologie, envoyés d'ici. */}
                <div className="pu-montrer">
                  <div className="pu-sect">
                    <span className="eyebrow">À montrer</span>
                    <span className="pu-line" />
                    {display?.fenetres.length ? (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => void window.jdr.display.fermerFenetre()}
                        title={`Retirer de l’écran des joueurs : ${display.fenetres
                          .map((f) => `« ${f.title} »`)
                          .join(', ')}`}
                      >
                        <IconClose />
                        {display.fenetres.length > 1
                          ? `Fermer les ${display.fenetres.length} fenêtres`
                          : 'Fermer la fenêtre'}
                      </button>
                    ) : null}
                    <button className="btn btn-ghost btn-sm" onClick={() => setChoix(true)}>
                      <IconSearch />
                      Bibliothèque…
                    </button>
                  </div>
                  <div className="pu-etagere">
                    {lieu ? (
                      <button
                        className="pu-vig pu-lieu"
                        onClick={() => void afficherLieu(lieu.id)}
                        title={`Afficher ${lieu.name} en direct — ses pions reviennent avec lui`}
                      >
                        {carte?.url ? <img src={carte.poster ?? carte.url} alt="" /> : <span className="pu-rien" />}
                        <span className="pu-kind">lieu</span>
                        <span className="pu-nom">{lieu.name}</span>
                      </button>
                    ) : null}

                    {visuels.map(vignetteVisuel)}

                    {pnjsEnScene.map((c) => {
                      const photo = s.allItems.find((i) => i.id === c.portraitItemId)
                      return (
                        <button
                          key={c.id}
                          className="pu-vig pu-pnj"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/pion-char', String(c.id))
                            e.dataTransfer.effectAllowed = 'copy'
                          }}
                          onClick={() => (photo ? void poser(photo) : undefined)}
                          title={
                            photo
                              ? `${c.name} — clic : son portrait en fenêtre sur le direct ; glisser sur la scène : son pion`
                              : `${c.name} n’a pas de portrait — glisse-le sur la scène pour poser son pion`
                          }
                        >
                          {photo?.url ? (
                            <img src={photo.url} alt="" draggable={false} />
                          ) : (
                            <span className="pu-initiales">{initials(c.name)}</span>
                          )}
                          <span className="pu-kind">pnj</span>
                          <span className="pu-nom">{c.name}</span>
                        </button>
                      )
                    })}

                    {joueursAPresenter.map((c) => {
                      const photo = s.allItems.find((i) => i.id === c.portraitItemId)
                      const presente = estPresente(c.id)
                      return (
                        <button
                          key={c.id}
                          className={`pu-vig pu-pnj${presente ? ' on' : ''}`}
                          aria-pressed={presente}
                          onClick={() =>
                            presente ? void window.jdr.display.arreterPresentation() : presenterLeJoueur(c)
                          }
                          title={
                            presente
                              ? `Arrêter la présentation de ${c.name} : l’écran revient à ce qu’il montrait avant`
                              : `Présenter ${c.name} à l’écran : son portrait, son nom et ses émojis, en direct`
                          }
                        >
                          {photo?.url ? (
                            <img src={photo.url} alt="" draggable={false} />
                          ) : (
                            <span className="pu-initiales">{initials(c.name)}</span>
                          )}
                          <span className="pu-kind">{presente ? 'à l’écran' : 'joueur'}</span>
                          <span className="pu-nom">{c.name}</span>
                        </button>
                      )
                    })}

                    {sons.length ? (
                      <div className="pu-sons">
                        {sons.map((it) => (
                          <button
                            key={it.id}
                            className={`pu-son${audio?.itemId === it.id && audio.playing ? ' on' : ''}`}
                            onClick={() => void poser(it)}
                            title="Lancer cette ambiance"
                          >
                            {kindIcon('audio')}
                            <span className="t">{it.title}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}

                    {!lieu &&
                    visuels.length === 0 &&
                    pnjsEnScene.length === 0 &&
                    joueursAPresenter.length === 0 &&
                    sons.length === 0 ? (
                      <p className="pu-vide">
                        Rien à montrer pour ce moment — prépare-le dans la Chronologie, ou prends dans la bibliothèque.
                      </p>
                    ) : null}
                  </div>
                </div>

                {/* Ce que le moment a à dire en secret : gardé pour lui, ou
                    écrit sur le moment, pour un seul téléphone. */}
                <MotsSecrets key={beat.id} beatId={beat.id} />

                <div className="lect-body">
                  {beat.note ? (
                    <Surlignable as="p" className="mine" cible={cible('beat', beat.id, 'note')}>
                      {beat.note}
                    </Surlignable>
                  ) : null}
                  {docs.map((d) => (
                    <article key={d.id} className="read">
                      {/* On lit au Paravent ; on écrit dans la Chronologie. */}
                      <h4>
                        <IconDoc />
                        <Surlignable as="span" cible={cible('item', d.id, 'title')}>
                          {d.title}
                        </Surlignable>
                        <EffacerSurlignage cibles={[cible('item', d.id, 'title'), cible('item', d.id, 'body')]} />
                      </h4>
                      <Surlignable
                        className="read-body"
                        cible={cible('item', d.id, 'body')}
                        html={d.body || '<p class="rien">Ce texte est vide.</p>'}
                      />
                    </article>
                  ))}
                  {!beat.note && docs.length === 0 ? (
                    <p className="vide-grand">
                      Rien à lire pour ce moment.
                      <br />
                      Ce qu’il a à montrer est juste au-dessus.
                    </p>
                  ) : null}
                </div>
              </>
            ) : (
              <div className="vide-grand">Aucun moment dans cette séance.</div>
            )}
          </section>
          )}
        </div>

        {/* ================= l'écran des joueurs ================= */}
        <section className="pane pu-regie">
          {/* ---- la barre de la régie ---- */}
          <div className="pu-bar stage-bar">
            <button
              className={`btn btn-sm barre-teinte bt-jade${voirScene ? ' btn-on' : ''}`}
              onClick={basculerScene}
              aria-pressed={voirScene}
              title={
                !calque?.murs.length
                  ? 'Gestion des pièces — ce lieu n’a pas de murs.'
                  : voirScene
                    ? 'Refermer le tiroir — Échap'
                    : 'Ouvrir par-dessus la carte les pièces du lieu : leurs portes, fenêtres et lumières, et leur nom pour les joueurs'
              }
            >
              <IconPorte />
              Gestion des pièces
            </button>
            <BoutonObjets
              on={panneau === 'objets'}
              placeId={editPlaceId}
              onClick={() => basculerPanneau('objets')}
            />
            {/* Les sons sous la main sans quitter le fil : le même panneau que
                l'onglet Sons, en tiroir sur la carte. */}
            <button
              className={`btn btn-sm barre-teinte bt-amethyste${panneau === 'sons' ? ' btn-on' : ''}`}
              onClick={() => basculerPanneau('sons')}
              aria-pressed={panneau === 'sons'}
              title={
                panneau === 'sons'
                  ? 'Refermer les sons — Échap'
                  : 'Ouvrir par-dessus la carte ce qui joue, les sons du lieu et ceux de la séance'
              }
            >
              <IconNote />
              Sons
            </button>
            {/* L'ambiance du direct, à côté des sons : la bande du bas n'est plus. */}
            <AmbianceDirect />
            <BoutonTours />
            <span className="sep" />
            {/* La luminosité, rangée derrière un soleil : la barre passait à la
                ligne. Le soleil s'allume quand l'image visée est corrigée. */}
            <BulleBouton
              className={`btn-ico barre-teinte bt-brass${lum !== 100 ? ' lum-corrigee' : ''}`}
              etiquette="Luminosité de l’image"
              titre={
                pivotable
                  ? `Luminosité de l’image visée — ${lum} %`
                  : 'Luminosité : rien à corriger sur ce visuel'
              }
              largeur={340}
              bouton={<IconSoleil />}
            >
              {/* La luminosité appartient à l'image, pas à l'écran : une carte
                  scannée trop sombre s'éclaircit ici, et la correction la suit
                  partout — au moniteur, chez les joueurs, et si on la bascule. */}
              <label
                className={`lum${pivotable ? '' : ' off'}`}
                title={
                  pivotable
                    ? 'Éclaircit ou assombrit l’image visée — de 30 % à 250 %'
                    : 'Rien à corriger sur ce visuel'
                }
              >
                <span className="eyebrow">Luminosité</span>
                <input
                  type="range"
                  min={LUM_MIN * 100}
                  max={LUM_MAX * 100}
                  step={5}
                  value={lum}
                  disabled={!pivotable}
                  onChange={(e) => poseLum(Number(e.target.value))}
                />
                <Valeur
                  className={`val num${lum !== 100 ? ' corrige' : ''}`}
                  value={lum}
                  min={LUM_MIN * 100}
                  max={LUM_MAX * 100}
                  step={5}
                  unite=" %"
                  disabled={!pivotable}
                  label="Luminosité de l’image"
                  onChange={poseLum}
                />
                <button
                  type="button"
                  className="btn btn-sm lum-neutre"
                  disabled={!pivotable || lum === 100}
                  onClick={() => poseLum(100)}
                  aria-label="Remettre la luminosité à 100 %"
                  title="Revenir à l’image d’origine — 100 %"
                >
                  <IconRetour />
                </button>
              </label>
            </BulleBouton>

            {avecApparences ? <SelecteurApparence porteur={avecApparences} /> : null}

            <div className="spacer" />
            {/* Les entités de la séance, leur comportement et leurs indices. */}
            <BoutonEntites />
            {/* Toutes les cases de ce qui se montre, au bout de la barre. */}
            <BoutonAffichage className="barre-teinte bt-ardoise" />
          </div>

          {/* ---- les tours : à qui de jouer ---- */}
          <Tours />

          {/* ---- la grande scène : celle qu'on arrange ---- */}
          {/* Le tableau de scène, les objets ou les sons, en volet à gauche de
              la carte : elle leur cède la place plutôt que d'être recouverte. */}
          <div className="big-avec-tableau pu-avec-tableau">
            {voirScene && calque?.murs.length ? (
              <TableauDeScene
                calque={calque}
                placeId={editPlaceId}
                lieux={s.places.filter((p) => p.parentId === editPlaceId)}
                survol={survol}
                onSurvol={setSurvol}
              />
            ) : null}
            {panneau === 'objets' ? (
              <ObjetsDeScene
                placeId={editPlaceId}
                onSurvol={setSurvol}
                onMontrer={(item) => void poser(item)}
              />
            ) : null}
            {panneau === 'sons' ? (
              <aside className="tableau sons-scene">
                <PanneauSons />
              </aside>
            ) : null}
          <div
            className="big-frame live"
            style={{ ['--ecran' as string]: ecran }}
          >
            <div className="big-inner">
              <div
                className={`big-stage${pointing ? ' pointing' : ''}`}
                onMouseMove={onStageMove}
                onMouseLeave={() => sendPointer(null)}
              >
                <Pings pings={ondes.pings} />
                {/* Les d20 des joueurs tombent ici comme sur l'écran de la table ;
                    « Vu » sur le dé les retire de partout. */}
                <CartesCompetence
                  cartes={display?.cartesCompetence ?? []}
                  onRetirer={(id) => void window.jdr.display.retirerCompetence(id)}
                />
                <DesSurTable
                  des={display?.des ?? []}
                  onVu={(id) => void window.jdr.display.retirerDe(id)}
                  annonces={display?.annoncesSm ?? []}
                  onVuAnnonce={(id) => void window.jdr.display.retirerAnnonceSm(id)}
                />
                <Slide
                  slide={slideVu}
                  /* Le calque est toujours donné : les murs retiennent les pions.
                     L'ombre seule s'allume au bouton « Voir ce qu'ils voient ». */
                  brouillard={calque}
                  ombre={leurOeil && display?.vision !== 'jour'}
                  jour={display?.vision === 'jour'}
                  surbrillance={survol}
                  pions={edit.pions}
                  pionSize={edit.size}
                  focusPionId={display?.focusPionId ?? null}
                  /* Le halo de celui qui joue, comme chez les joueurs. */
                  pionEnJeuId={pionEnJeu(s.tours, edit.pions)}
                  onDefocus={() => void window.jdr.pions.focus(null)}
                  pionLabels={display?.pionLabels ?? true}
                  pionPv={display?.pionPv ?? false}
                  fondVoile={display?.fondVoile}
                  fondAutour={editPlaceId != null}
                  horloge={display?.horloge}
                  // EN COMMENTAIRE — décompte de minuit (Nouvel An)
                  // nouvelAn={display?.nouvelAn}
                  // onFermerVoeux={(cible) => void window.jdr.display.nouvelAn({ ferme: cible })}
                  joueurs={display?.joueurs}
                  encart={display?.encart}
                  onMoveEncart={(x, y) => void window.jdr.display.encart({ x, y })}
                  onMenuEncart={(x, y) => setMenuEncart({ x, y })}
                  onSizeEncart={(largeur, hauteur) =>
                    void window.jdr.display.encart({ largeur, hauteur })
                  }
                  fenetres={display?.fenetres}
                  onFenetre={(id, patch) => void window.jdr.display.reglerFenetre(id, patch)}
                  onFermerFenetre={(id) => void window.jdr.display.fermerFenetre(id)}
                  pointer={pointer}
                  onDropAt={(e, x, y, cell) => void dropOnStage(e, x, y, cell)}
                  onRemovePion={(id) => void removePion(id)}
                  onRotatePion={(id, deg) => void tournerPion(id, deg)}
                  onPionMenu={(pion, x, y) => setCiblePion({ pion, x, y })}
                  onPionClic={(pion) =>
                    setChoisi((c) =>
                      c?.pionId === pion.id ? null : { pionId: pion.id, characterId: pion.characterId }
                    )
                  }
                  pionChoisiId={choisi?.pionId ?? null}
                  activeCell={slide.type === 'collage' ? activeCell : undefined}
                  onPickCell={slide.type === 'collage' ? setActiveCell : undefined}
                  /* La molette agrandit, le glisser recadre ; les textes se
                     déplacent et se choisissent sur l'image — comme en Régie. */
                  onFrame={(cell, f) =>
                    zoomMj && cell == null ? setCadreMj(f) : void window.jdr.display.frame(cell, f)
                  }
                  onMoveText={textes.bouge}
                  activeText={textes.over?.id ?? null}
                  onPickText={textes.choisit}
                  onPoserSurCarte={poserObjet}
                  onMenuCarte={
                    editPlaceId != null
                      ? (x, y, ex, ey) => setMenuPoser({ x, y, ex, ey })
                      : undefined
                  }
                  lumieresMJ
                  traitsMj={traits}
                  /* Les pièces de l'étage qu'on arrange, au cœur de chacune. */
                  nomsPieces={s.places.flatMap((p) => {
                    const pt = p.parentId === editPlaceId ? ouEcrireLeNom(p.zone, p.ancre) : null
                    if (!pt) return []
                    const b = p.zone ? boiteDe(p.zone) : null
                    return [{ nom: p.name, x: pt[0], y: pt[1], vertical: p.nomVertical, l: b?.w, h: b?.h }]
                  })}
                  sonsMj={sonsScene}
                  empreintesMj={empreintesScene}
                  objetsMj={objetsVises}
                  /* Ce que lisent les appareils : leur lueur sur la carte. */
                  chasse={s.chasse}
                  onDeplacerObjet={editPlaceId != null ? deplacerObjet : undefined}
                  meublesMj={meubles.meubles}
                  onDeplacerMeuble={meubles.arme ? meubles.deplacer : undefined}
                  onTournerMeuble={meubles.arme ? meubles.tourner : undefined}
                  meublesEnCours={meubles.enCours}
                  onBasculerObjet={editPlaceId != null ? basculerObjet : undefined}
                  onChoisirObjet={editPlaceId != null ? choisirObjet : undefined}
                  onChoisirArticle={choisirArticle}
                  articlesMj={articlesScene}
                />
                {/* Le livre, la planche ou le tarot montrés à la table : la même
                    fenêtre qu'eux, par-dessus la carte. Elle ne prend pas la
                    souris : le MJ garde la main sur la carte dessous. */}
                {s.apercuChasse ? (
                  <div className="pu-fenetre-chasse apercu">
                    <span className="pu-apercu-badge">
                      Aperçu — les joueurs ne le voient pas
                      <button onClick={() => s.setApercuChasse(null)} title="Fermer l’aperçu">
                        <IconClose />
                        Fermer
                      </button>
                    </span>
                    <FenetreChasseVue f={s.apercuChasse} />
                  </div>
                ) : display?.fenetreChasse ? (
                  <div className="pu-fenetre-chasse">
                    <span className="pu-apercu-badge">
                      <button
                        onClick={() =>
                          void (display.fenetreChasse?.sorte === 'tarot'
                            ? window.jdr.parole.retirerTarot()
                            : window.jdr.parole.montrer(null))
                        }
                        title="Retirer la fenêtre de la table"
                      >
                        <IconClose />
                        Retirer de la table
                      </button>
                    </span>
                    <FenetreChasseVue f={display.fenetreChasse} />
                  </div>
                ) : null}
              </div>
            </div>
            <span className={`big-badge live-pill ${pillClass}`}>
              <span className="dot" />
              {pillText}
            </span>
          </div>
            {/* Les outils de la carte : ils changent ce que fait la souris sur la
                scène ou ce qu'on y voit. Nommés, en colonne (choix de Jules,
                17 oct.) ; la bascule et le voile restent dans la console.
                Hors du cadre de la scène, qui rogne ce qui dépasse : sans volet,
                ils se rangent dans la place libre à droite du visuel ; avec un
                volet, ils se posent sur le coin de la carte. */}
            {/* Les meubles armés, la barre se réduit à leur bouton, rangé en bas à
                gauche : posée sur le coin de la carte, elle cachait les meubles
                qu'on voulait justement prendre. */}
            {/* Masquable depuis Affichage › Barre d'outils. */}
            <div
              className={`pu-outils${meubles.arme ? ' reduit' : ''}`}
              role="toolbar"
              aria-label="Outils de la carte"
              hidden={!traits.barreOutils}
            >
              {/* Le pointeur avait son raccourci, pas son bouton : on doit
                  pouvoir l'allumer sans connaître la touche. */}
              <button
                className={`btn btn-sm${pointing ? ' btn-on' : ''}`}
                aria-pressed={pointing}
                onClick={() => setPointing((v) => !v)}
                title="Montre du doigt aux joueurs ce que la souris survole sur la scène — P, ou maintiens Ctrl le temps d’un geste"
              >
                <IconSearch />
                Pointeur
                <span className="kbd">P</span>
              </button>
              {/* Le brouillard s'applique tout seul dès qu'un lieu a des murs :
                  ce bouton te met un instant à la place des joueurs. */}
              <button
                className={`btn btn-sm${leurOeil ? ' btn-on' : ''}`}
                aria-pressed={leurOeil}
                onClick={() => setLeurOeil((v) => !v)}
                disabled={!calque?.murs.length}
                title={
                  !calque?.murs.length
                    ? 'Ce lieu n’a pas de murs : les joueurs voient la carte entière'
                    : leurOeil
                      ? 'Revenir au plan entier — c’est de là que tu mènes'
                      : 'Voir ce qu’ils voient : poser sur ta prévisualisation l’ombre exacte de leur écran'
                }
              >
                <IconEye />
                Leur vue
              </button>
              {/* Les meubles du plan construit : l'étagère qu'on pousse, la table qu'on renverse. */}
              {meubles.possible ? (
                <button
                  className={`btn btn-sm pu-meubles${meubles.arme ? ' btn-on' : ''}`}
                  aria-pressed={meubles.arme}
                  onClick={meubles.basculer}
                  disabled={meubles.enCours}
                  title={
                    meubles.erreur
                      ? meubles.erreur
                      : meubles.enCours
                        ? 'Le plan se redessine…'
                        : meubles.arme
                          ? 'Glisse un meuble pour le déplacer, clique-le pour le faire pivoter. Le plan se redessine chez les joueurs — Échap pour arrêter'
                          : 'Déplacer un meuble du plan construit pendant la séance'
                  }
                >
                  <IconPoser />
                  {meubles.enCours
                    ? 'Redessin…'
                    : meubles.erreur
                      ? 'Meubles ⚠'
                      : meubles.arme
                        ? 'Meubles — Échap pour finir'
                        : 'Meubles'}
                </button>
              ) : null}
              <span className="pu-outils-sep" />
              <button
                className={`btn btn-sm${galerie ? ' btn-on' : ''}`}
                aria-pressed={galerie}
                onClick={() => setGalerie(true)}
                title="Toutes les images de la campagne, à chercher par nom ou par dossier"
              >
                <IconImage />
                Images
              </button>
              <BoutonTextes t={textes} petit />
              <span className="pu-outils-sep" />
              {/* Regarder de près sans que la table suive. */}
              <button
                className={`btn btn-sm${zoomMj ? ' btn-on' : ''}`}
                aria-pressed={zoomMj}
                onClick={() => setZoomMj((v) => !v)}
                title={
                  zoomMj
                    ? 'Le zoom du direct ne vaut que pour toi — cliquer pour que les joueurs suivent de nouveau'
                    : 'Bloquer le zoom MJ : zoomer et recadrer le direct pour toi seul, l’écran des joueurs ne bouge pas'
                }
              >
                <IconVerrou />
                Zoom MJ
              </button>
              <span className="pu-outils-sep" />
              {/* Avant la partie : l'écran qu'on laisse pendant qu'ils s'installent. */}
              <BoutonAttente petit />
            </div>
          </div>

          {/* ---- les volets, sous la scène, quand on les demande ---- */}
          <VoletCase slide={slide} iCase={iCase} />
          {textes.ouvert ? <VoletTextes t={textes} /> : null}

          {/* ---- la réserve de pions ---- */}
          {choixPnj ? (
            <ChoixPnj
              enScene={enScene}
              onClose={() => setChoixPnj(false)}
            />
          ) : null}
          <div className="tray pu-tray">
            <span className="eyebrow">Pions</span>
            {/* En tête, et allumé : une pause oubliée laisserait les joueurs sans pion. */}
            <button
              type="button"
              className={`btn btn-sm pu-pause-pions${display?.pionsEnPause ? ' btn-on' : ''}`}
              aria-pressed={!!display?.pionsEnPause}
              title={
                display?.pionsEnPause
                  ? 'Les joueurs ne peuvent plus bouger leur pion — cliquer pour leur rendre la main'
                  : 'Empêcher les joueurs de bouger leur pion depuis leur téléphone ; toi, tu les déplaces toujours'
              }
              onClick={() => void window.jdr.display.pionsEnPause(!display?.pionsEnPause)}
            >
              {display?.pionsEnPause ? <IconLecture /> : <IconPause />}
              {display?.pionsEnPause ? 'Reprendre les déplacements' : 'Pause déplacements'}
            </button>
            <div className="tray-pions">
              {reservePions.map((c) => {
                const placed = placedChars.has(c.id)
                /* Posé ailleurs : le glisser ici le déménagera, autant le dire
                   avant plutôt que de le voir disparaître d'un autre lieu. */
                const parti = placed || editPlaceId == null ? null : ailleurs(c.id, editPlaceId)
                const photo = s.allItems.find((i) => i.id === c.portraitItemId)
                return (
                  <span key={c.id} className="tray-tok">
                    <div
                      className={`tok teinte c-${c.color ?? 'neutral'}${placed ? ' placed' : ''}${
                        enScene.size && rang(c) === 2 ? ' en-retrait' : ''
                      }${
                        photo ? ' photo' : ''
                      }`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/pion-char', String(c.id))
                        e.dataTransfer.effectAllowed = 'copy'
                      }}
                      onDragEnter={(e) => void accepteSi(e, 'text/pion-item')}
                      onDragOver={(e) => void accepteSi(e, 'text/pion-item')}
                      onDrop={(e) => void setPhoto(e, c.id)}
                      onClick={() => {
                        const pose = edit.pions.find((x) => x.characterId === c.id)
                        setChoisi((ch) =>
                          ch?.characterId === c.id ? null : { pionId: pose?.id ?? null, characterId: c.id }
                        )
                      }}
                      title={
                        placed
                          ? `${c.name} — déjà sur le plan ; le glisser ailleurs l’y déplace`
                          : parti
                            ? `${c.name} — actuellement à ${parti.lieu} ; le poser ici l’y fera quitter`
                            : photo
                              ? c.name
                              : `${c.name} — glisse une image ici pour lui donner sa photo`
                      }
                    >
                      {photo?.url ? <img src={photo.url} alt="" draggable={false} /> : initials(c.name)}
                    </div>
                    {c.kind === 'pnj' ? <RetirerDeLaReserve c={c} onRetirer={() => reserve.retirer(c.id)} /> : null}
                  </span>
                )
              })}

              <button
                type="button"
                className="tok neuf"
                title="Ajouter des PNJ à la ligne des pions"
                onClick={() => setChoixPnj(true)}
              >
                +
              </button>
            </div>

            {editPlaceId != null ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!departIci || !leGroupe.length}
                  title={
                    departIci
                      ? 'Poser tous les joueurs au point de départ de ce plan, rangés en cercle autour'
                      : 'Ce plan n’a pas de point de départ : pose-le en mode plan, outil Passages'
                  }
                  onClick={() => void auDepart(leGroupe.map((c) => c.id))}
                >
                  Tout le groupe au départ
                </button>
                {choisiAuDepart ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!departIci}
                    title={
                      departIci
                        ? `Poser ${choisiAuDepart.name} au point de départ de ce plan`
                        : 'Ce plan n’a pas de point de départ : pose-le en mode plan, outil Passages'
                    }
                    onClick={() => void auDepart([choisiAuDepart.id])}
                  >
                    {choisiAuDepart.name} au départ
                  </button>
                ) : null}
              </>
            ) : null}

            {s.reglages.sm.actif ? (
              <button
                type="button"
                className={`btn btn-sm${vueSm ? ' btn-on' : ''}`}
                title="Le barème de la santé mentale et l’état des joueurs, à la place du détail du pion"
                onClick={() => {
                  setChoisi(null)
                  setVueSm((v) => !v)
                }}
              >
                ◐ Gérer les SM
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-sm"
              title="Poser un bonus ou un malus sur un ou plusieurs joueurs"
              onClick={() => setAjoutBm(true)}
            >
              ± Ajouter bonus et malus
            </button>
            {ajoutBm ? <AjoutBonusMalus onClose={() => setAjoutBm(false)} /> : null}

            {/* Les gestes s'apprennent au survol ; seul l'empêchement se dit. */}
            {/* Sans lieu préparé, la taille et l'échelle ne règlent
                rien : la consigne prend leur place, et la rangée tient sur une
                ligne même dans la colonne étroite d'un écran de 1920. */}
            {editPlaceId == null ? (
              <span className="note">Prépare un lieu pour poser des pions.</span>
            ) : (
              <>
                <span className="sep" />
                <label className="size" title="Taille des pions de ce lieu">
                  <span className="eyebrow">Taille</span>
                  <input
                    type="range"
                    min={2}
                    max={20}
                    step={0.5}
                    value={edit.size}
                    onChange={async (e) => {
                      await window.jdr.pions.size(editPlaceId, Number(e.target.value))
                      await refreshEdit()
                    }}
                  />
                  <Valeur
                    className="val num"
                    value={edit.size}
                    min={2}
                    max={20}
                    step={0.5}
                    decimales={1}
                    unite=" %"
                    label="Taille des pions"
                    onChange={async (v) => {
                      await window.jdr.pions.size(editPlaceId, v)
                      await refreshEdit()
                    }}
                  />
                </label>
                <TailleEchelle placeId={editPlaceId} size={edit.size} onFait={refreshEdit} />
                <span className="sep" />
              </>
            )}
            {/* Noms et PV sous les pions : dans « Affichage », avec le reste. */}

            {/* Le compte prend la place qui reste et s'abrège : il ne renvoie
                plus « Retirer » seul sur une seconde ligne. */}
            <span className="eyebrow pu-compte" title={compte || undefined}>
              {compte}
            </span>
            <button
              className="btn btn-sm btn-danger"
              disabled={!edit.pions.length}
              onClick={() => void clearPions()}
            >
              <IconTrash />
              Retirer
            </button>
          </div>

          {/* ---- le détail du pion choisi ----
              Il prend la hauteur qui reste sous la réserve, et défile en
              lui-même : la scène ne lui cède rien. */}
          {choisi ? (
            <div className="pu-detail">
              <DetailPion
                pion={choisi.pionId != null ? (edit.pions.find((x) => x.id === choisi.pionId) ?? null) : null}
                ch={choisi.characterId != null ? (s.characters.find((c) => c.id === choisi.characterId) ?? null) : null}
                focusId={display?.focusPionId ?? null}
                onFerme={() => setChoisi(null)}
                onFait={async () => {
                  await refreshPresence()
                  await refreshEdit()
                }}
                pose={editPlaceId != null ? { arme: objetAPoser, armer: setObjetAPoser } : undefined}
              />
            </div>
          ) : vueSm && s.reglages.sm.actif ? (
            <div className="pu-detail">
              <VueSm onFerme={() => setVueSm(false)} />
            </div>
          ) : null}

        </section>
      </div>

      {choix ? (
        /* Ce que le moment n'a pas sous la main, cherché dans l'arborescence. */
        <ChoixDansArbre
          titre="Prendre dans la bibliothèque"
          icone={<IconSearch />}
          kinds={['image', 'video', 'audio']}
          rendu="vignettes"
          courant={null}
          onClose={() => setChoix(false)}
          onPick={async (id) => {
            setChoix(false)
            const it = id == null ? null : s.allItems.find((i) => i.id === id)
            if (it) await poser(it)
          }}
        />
      ) : null}
      {galerie ? (
        <Galerie
          onClose={() => setGalerie(false)}
          onChoisir={(item) => {
            setGalerie(false)
            void poser(item)
          }}
        />
      ) : null}
      {planOuvert ? (
        <Visionneuse
          titre={planOuvert.p.name}
          kind="image"
          url={planOuvert.image?.url ?? null}
          zoom
          onClose={() => setPlanVu(null)}
        />
      ) : null}
      {bulleLieu ? <BulleLieu {...bulleLieu} /> : null}
      {menuEncart ? <MenuEncart {...menuEncart} onFerme={() => setMenuEncart(null)} /> : null}
      {menuPoser ? (
        <MenuPoserIci
          x={menuPoser.ex}
          y={menuPoser.ey}
          onPoser={(id) => poserIci(id, menuPoser.x, menuPoser.y)}
          onClose={() => setMenuPoser(null)}
        />
      ) : null}
      <MenuPion
        cible={ciblePion}
        focusId={display?.focusPionId ?? null}
        onFerme={() => setCiblePion(null)}
        onFait={async () => {
          await refreshPresence()
          await refreshEdit()
        }}
      />
    </section>
  )
}

/**
 * Le menu de l'encart des joueurs, ouvert d'un clic sur lui dans la scène :
 * en ligne ou en colonne, et le remettre à sa place. La place et la taille,
 * elles, se prennent toujours à la main sur l'image.
 */
function MenuEncart({ x, y, onFerme }: { x: number; y: number; onFerme: () => void }): JSX.Element {
  const zone = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const dehors = (e: MouseEvent): void => {
      if (zone.current && !zone.current.contains(e.target as Node)) onFerme()
    }
    window.addEventListener('mousedown', dehors)
    return () => window.removeEventListener('mousedown', dehors)
  }, [onFerme])
  useEchap(onFerme)
  return (
    <div
      ref={zone}
      className="menu-encart"
      role="dialog"
      aria-label="L’encart des joueurs"
      /* Sous l'encart, centré sur lui ; s'il touche le bas, il remonte juste ce qu'il faut. */
      style={{
        left: Math.max(190, Math.min(x, window.innerWidth - 190)),
        top: Math.min(y + 6, window.innerHeight - 90)
      }}
    >
      <span className="eyebrow">Encart des joueurs</span>
      <div className="menu-encart-ligne">
        <SensEncart />
      </div>
    </div>
  )
}

/* Les onglets du fil, à gauche du Paravent. Les portables se règlent sans
   quitter la scène, comme en Régie. */
const COTES = [
  { id: 'lieux', nom: 'Lieux', aide: 'ce que voient les joueurs, qui est où, et les plans à afficher', Icone: IconPlace },
  { id: 'chrono', nom: 'Chronologie', aide: 'le fil de la séance', Icone: IconTimeline },
  { id: 'annexes', nom: 'Annexes', aide: 'les documents gardés sous la main', Icone: IconDoc },
  { id: 'portables', nom: 'Portables', aide: 'fiches, jets et pions depuis le téléphone', Icone: IconPhone },
  { id: 'tables', nom: 'Tables', aide: 'les tables de dés de la séance', Icone: IconDie }
] as const

/**
 * Le texte d'un lieu, tel qu'on l'a tapé ou écrit dans son fichier : une ligne
 * vide sépare deux paragraphes, un retour simple reste un retour.
 */
function TexteDeLieu({ texte, cible: c }: { texte: string | null; cible: Cible }): JSX.Element {
  const paras = (texte ?? '')
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (paras.length === 0) return <p className="rien">Rien d’écrit.</p>
  return (
    <TexteCourt lignes={4} className="read-body">
      {/* Un seul texte surlignable, tous ses paragraphes ensemble : c'est un seul champ. */}
      <Surlignable cible={c}>
        {paras.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </Surlignable>
    </TexteCourt>
  )
}

/**
 * Les découvertes, déclencheurs et scénarios posés sur le plan du lieu en
 * scène et de ses pièces, en fractions de la carte. Chaque fiche se lit à
 * part ; on relit tout quand un article est posé, coché ou réécrit.
 */
function useArticlesSurCarte(placeId: number | null, lieux: number[]): ArticleSurCarte[] {
  const [articles, setArticles] = useState<ArticleSurCarte[]>([])
  const cle = lieux.join(',')
  useEffect(() => {
    setArticles([])
    if (placeId == null || !lieux.length) return
    let vivant = true
    const relire = async (): Promise<void> => {
      const fiches = await Promise.all(lieux.map((id) => window.jdr.fiche.lire(id)))
      if (!vivant) return
      setArticles(
        fiches.flatMap((f, k): ArticleSurCarte[] => [
          ...f.cartes.flatMap((c): ArticleSurCarte[] =>
            c.pos
              ? [
                  {
                    cle: `c${c.id}`,
                    lieuId: lieux[k],
                    x: c.pos.x,
                    y: c.pos.y,
                    genre: c.sorte,
                    titre: c.titre,
                    si: c.si,
                    alors: c.alors,
                    fait: c.fait
                  }
                ]
              : []
          ),
          ...f.scenarios.flatMap((sc, i): ArticleSurCarte[] =>
            sc.pos
              ? [
                  {
                    cle: `s${sc.id}`,
                    lieuId: lieux[k],
                    x: sc.pos.x,
                    y: sc.pos.y,
                    genre: 'scenario',
                    num: i + 1,
                    titre: sc.titre || 'Sans titre',
                    info: sc.info,
                    fait: sc.fait
                  }
                ]
              : []
          )
        ])
      )
    }
    void relire()
    const h = (): void => void relire()
    window.addEventListener(ARTICLES_SITUES, h)
    window.addEventListener('jdr:defait', h)
    const lache = window.jdr.fiche.onRelue(h)
    return () => {
      vivant = false
      window.removeEventListener(ARTICLES_SITUES, h)
      window.removeEventListener('jdr:defait', h)
      lache()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId, cle])
  return articles
}
