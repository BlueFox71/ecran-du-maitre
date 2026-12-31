/**
 * L'ombre posée sur une carte diffusée.
 *
 * C'est le calque des murs, mais joué pour de vrai : les yeux ne sont plus un
 * pion d'essai, ce sont **les pions des joueurs**. Chacun regarde devant lui,
 * dans le sens où son jeton est tourné ; ce qu'ils voient est la réunion de
 * leurs regards, et rien d'autre ne sort du noir.
 *
 * Deux règles, les mêmes que dans la fiche du lieu :
 * - **la lumière commande** — dès qu'une lampe existe sur la carte, on ne voit
 *   que ce qui tombe à la fois dans un regard et dans une lueur ;
 * - **la mémoire dépend du lieu** — si « laisser une zone éclairée découverte »
 *   est cochée, ce qui a été vu reste sur la carte, en sombre ; sinon tout
 *   retombe au noir dès qu'on tourne le dos.
 *
 * Ce composant ne décide de rien et n'écrit rien : on lui donne un calque, des
 * yeux et la taille de l'image, il rend du noir.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { FORCE_ASTRE, lumiereCommande, nuitNoire, type CalqueBrouillard } from '@shared/types'
import { formesDesMurs } from '@shared/pieces'
import { bordsOuverture } from '@shared/ouvertures'
import {
  CLAIR_DE_TORCHE,
  DegradesLueurs,
  LumiereDuDehors,
  MELANGE_LUMIERE,
  FlouRegard,
  CouchesRegard,
  DegradesDuRegard,
  couchesDuRegard,
  empreinteDehors,
  empreinteLueurs,
  halosDesLampes,
  type Dehors,
  type Lueur
} from './Lueur'
import {
  barrieres,
  bords,
  casesAutour,
  casesDuDecor,
  champDeVision,
  cheminDesInconnues,
  dansPolygone,
  grille,
  lueurDuDehors,
  marquerCasesVues,
  polygone,
  type Pt
} from '@shared/murs'

/** Ce qu'un pion de joueur voit : d'où il regarde, et de quel côté. */
export interface Oeil {
  /** En fractions de l'image, comme les murs. */
  x: number
  y: number
  /** Le cap en degrés, 0 vers le haut — la rotation du jeton. */
  cap: number
  /** Le personnage derrière le jeton : c'est lui qui porte, ou non, une lampe. */
  characterId: number
}

/*
 * L'ouverture du regard d'un joueur ne se décide plus ici : elle arrive avec
 * le calque. C'est un réglage de la campagne, et il doit être le même sur les
 * trois écrans qui dessinent ce cône — sans quoi le MJ verrait un secteur et
 * les joueurs un autre.
 */

/** Ce qu'on a au bout des bras, même dans le noir : en part de la largeur. */
const A_PORTEE = 0.018

/** La couleur d'une lueur éclaircit sans repeindre — comme `.lueur-teinte`. */
export const TEINTE_LUEUR = { opacity: 0.22, mixBlendMode: 'soft-light', pointerEvents: 'none' } as const

/** Une lueur qui a une couleur à dire : le blanc ne teinte rien. */
export const aUneTeinte = (l: Lueur): boolean =>
  !!l.teinte && !['#fff', '#ffffff'].includes(l.teinte.toLowerCase())

/**
 * Une part de ce que voient les joueurs : un point y est s'il tombe dans
 * **tous** ses polygones — un regard seul, ou un regard et la lueur d'une
 * lampe à la fois, la nuit.
 */
export type ZoneVue = Pt[][]

/**
 * Les champs de vision des joueurs, en pixels de l'image : le même calcul que
 * l'ombre ci-dessous (murs, portée, lampe portée), sans rien dessiner. Il sert
 * à ne montrer un pion « au regard » que s'il tombe dans l'un d'eux — sur la
 * table, le moniteur et les téléphones, qui doivent dire la même chose.
 */
export function regardsDes(calque: CalqueBrouillard, yeux: Oeil[], w: number, h: number): ZoneVue[] {
  if (w <= 0 || h <= 0 || !yeux.length) return []
  const enPx = (p: [number, number]): Pt => ({ x: p[0] * w, y: p[1] * h })
  const murs = barrieres(calque.murs, 'vue', enPx, calque.ouvertures).concat(bords(w, h))
  const nuit = nuitNoire(calque.astre)
  /* Sous la lumière, pas de portée : c'est l'éclairage qui borne. */
  const commande = lumiereCommande(calque)
  /* Sans ciel qui éclaire le dehors, on ne voit un pion que s'il est à la
     fois sous une lampe allumée et dans un regard. */
  const lampesSeules = commande && (!calque.astre || nuit)
  const lampes = lampesSeules
    ? calque.lumieres
        .filter((l) => l.allumee)
        .map((l) => champDeVision(murs, enPx([l.x, l.y]), l.cap, l.ouverture, l.penombre * w))
        .filter((pts) => pts.length > 2)
    : []
  /* Le regard garde la portée de la carte ; ce qu'il porte éclaire en plus,
     mais seulement dans son faisceau — une lampe de poche ne fait pas voir
     tout le cône du regard à sa portée. La nuit, le regard seul ne voit
     rien : il lui faut une lampe. */
  return yeux
    .flatMap((o): ZoneVue[] => {
      const c = { x: o.x * w, y: o.y * h }
      const portee = commande ? null : calque.regardPortee
      const regard = champDeVision(
        murs,
        c,
        o.cap,
        calque.regardOuverture,
        portee ? portee * w : Infinity
      )
      const faisceaux = calque.porteurs
        .filter((p) => p.characterId === o.characterId)
        .map((p) => [champDeVision(murs, c, o.cap, p.ouverture ?? 360, p.rayon * w)])
      return lampesSeules
        ? [...faisceaux, ...lampes.map((l) => [regard, l])]
        : [[regard], ...faisceaux]
    })
    .filter((z) => z.every((pts) => pts.length > 2))
}

/** Ce point (en pixels de l'image) est-il sous le regard d'un joueur ? */
export function sousUnRegard(regards: ZoneVue[], x: number, y: number): boolean {
  return regards.some((z) => z.every((pts) => dansPolygone(pts, x, y)))
}

/**
 * Ce que voient les joueurs, calculé sans rien dessiner : leurs regards et
 * leurs couches, les lueurs, la lumière du dehors, et ce que la table a déjà
 * vu. Deux façons de le peindre s'en servent — les masques SVG de
 * `Brouillard`, et le canvas de `BrouillardToile` (iPad, iPhone).
 */
/**
 * Ce que la table a déjà vu, plan par plan, le temps que l'écran reste ouvert.
 * Hors du composant : il est démonté quand on change de carte, la mémoire non.
 */
const MEMOIRES = new Map<string, Set<number>>()

/** Les portes à marquer dans le champ de vision, en pixels de l'image. */
export function portesADessiner(
  murs: CalqueBrouillard['murs'],
  ouvertures: CalqueBrouillard['ouvertures'],
  w: number,
  h: number
): { id: number; ouverte: boolean; a: Pt; z: Pt }[] {
  return ouvertures
    .filter((o) => o.nature === 'porte' && !o.murPorte)
    .flatMap((o) => {
      const mur = murs.find((m) => m.id === o.murId)
      if (!mur) return []
      const b = bordsOuverture(mur, o)
      return {
        id: o.id,
        ouverte: o.ouverte && !o.verrouillee,
        a: { x: b.a[0] * w, y: b.a[1] * h },
        z: { x: b.b[0] * w, y: b.b[1] * h }
      }
    })
}

export function useOmbre(calque: CalqueBrouillard, yeux: Oeil[], w: number, h: number) {
  const { murs, ouvertures, lumieres, lumGarde } = calque
  const nuit = nuitNoire(calque.astre)
  /* Ceux qui portent de la lumière, réduits à ceux qui sont sur cette carte :
     un personnage resté au campement n'éclaire pas le manoir. */
  const porteurs = useMemo(
    () => calque.porteurs.filter((p) => yeux.some((o) => o.characterId === p.characterId)),
    [calque.porteurs, yeux]
  )
  /* Sous la lumière — une lampe, le soleil, la lune, la nuit noire —, on ne
     distingue rien dans le noir : la portée du regard ne compte plus, seul
     ce qui est éclairé se voit. Elle ne sert qu'aux cartes sans lumière. */
  const regardPortee = lumiereCommande({ lumieres, porteurs, astre: calque.astre })
    ? null
    : calque.regardPortee
  const enPx = (p: [number, number]): Pt => ({ x: p[0] * w, y: p[1] * h })

  const barrieresVue = useMemo(
    () => (w > 0 && h > 0 ? barrieres(murs, 'vue', enPx, ouvertures).concat(bords(w, h)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [murs, ouvertures, w, h]
  )

  /**
   * Le regard de chaque joueur, arrêté par les murs.
   *
   * Sa portée est celle de la carte — sur une carte sans lumière ; sous la
   * lumière, il n'en a plus, et c'est l'éclairage qui borne ce qu'il voit. Une
   * lampe portée ne lui fait pas distinguer tout son cône : elle n'éclaire
   * que son faisceau. `loin`, le même regard sans limite, pour ce qu'une
   * lampe éclaire au-delà de la portée.
   */
  const regardsY = useMemo(
    () =>
      w > 0 && h > 0
        ? yeux
            .map((o) => {
              const c = { x: o.x * w, y: o.y * h }
              /* La portée de la carte, lampe ou pas : ce que la lampe
                 éclaire plus loin passe par `loin`, sous sa lueur. */
              const portee = regardPortee
              const pts = champDeVision(barrieresVue, c, o.cap, calque.regardOuverture, portee ? portee * w : Infinity)
              return {
                c,
                cap: o.cap,
                portee,
                pts,
                loin: portee ? champDeVision(barrieresVue, c, o.cap, calque.regardOuverture) : pts
              }
            })
            .filter((r) => r.pts.length > 2)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [yeux, porteurs, barrieresVue, regardPortee, calque.regardOuverture, w, h]
  )
  const regards = useMemo(() => regardsY.map((r) => r.pts), [regardsY])
  const loins = useMemo(() => regardsY.map((r) => r.loin), [regardsY])
  /** Ce qu'on voit sans lumière : les regards, jusqu'à leur portée. */
  const proches = regardsY.filter((r) => r.portee).map((r) => r.pts)
  /** Les mêmes murs, où les vitres ne laissent rien passer — s'il y en a. */
  const sansVitres = useMemo(
    () =>
      w > 0 && h > 0 && ouvertures.some((o) => o.nature === 'vitre')
        ? barrieres(
            murs,
            'vue',
            enPx,
            ouvertures.filter((o) => o.nature !== 'vitre')
          ).concat(bords(w, h))
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [murs, ouvertures, w, h]
  )
  /**
   * Chaque regard en couches : ses côtés, flous, et sa part nette — chacun vu
   * directement ou à travers une vitre, qui le voile encore. Sans limite pour
   * ce qu'une lampe éclaire ; jusqu'à la portée pour ce qu'on distingue dans
   * le noir. Dans l'ordre des regards, pour aller avec leur fondu.
   */
  const couchesY = useMemo(
    () =>
      regardsY.map((r) => ({
        loin: couchesDuRegard(barrieresVue, sansVitres, r.c, r.cap, calque.regardOuverture, null),
        proche: r.portee
          ? couchesDuRegard(barrieresVue, sansVitres, r.c, r.cap, calque.regardOuverture, r.portee * w)
          : []
      })),
    [regardsY, barrieresVue, sansVitres, calque.regardOuverture, w]
  )

  /**
   * Les ronds de lumière, arrêtés par les mêmes murs.
   *
   * Deux sortes, et elles se valent : celles du décor, posées sur le plan, et
   * **celles qu'on porte** — la torche au poing d'un personnage, qui le suit.
   * Une pièce éclairée l'est pour toute la table, quelle que soit la main qui
   * tient la lampe.
   */
  /*
   * Les lampes du décor ne bougent pas quand un pion marche : leur rayonnement
   * contre les murs se calcule une fois, et se refait seulement si une lampe
   * change. Recalculées à chaque pas avec la lampe portée, elles prenaient
   * l'essentiel du temps de l'ombre — plus de 100 ms par pas sur un PC
   * modeste, et le pion marchait par à-coups.
   */
  const lueursDecor = useMemo(() => {
    if (w <= 0 || h <= 0) return { ronds: [] as Lueur[], halos: [] as Lueur[] }
    const ronds: Lueur[] = lumieres
      .filter((l) => l.allumee)
      /* Une lampe directive n'éclaire que son faisceau — le même secteur que
         le regard d'un pion. */
      .map((l) => {
        const c = { x: l.x * w, y: l.y * h }
        return {
          pts: champDeVision(barrieresVue, c, l.cap, l.ouverture, l.penombre * w),
          c,
          r: l.penombre * w,
          f: l.clair / l.penombre,
          teinte: l.teinte
        }
      })
    return { ronds, halos: halosDesLampes(lumieres, barrieresVue, w, h) }
  }, [lumieres, barrieresVue, w, h])

  /** Celles qu'on porte : elles seules suivent les pions. */
  const lueursPortees = useMemo((): Lueur[] => {
    if (w <= 0 || h <= 0) return []
    const ronds: Lueur[] = []
    /* Chacune de ses lampes : la lampe de poche et la lampe UV éclairent
       toutes les deux, chacune de sa couleur. */
    for (const o of yeux) {
      const c = { x: o.x * w, y: o.y * h }
      for (const porte of porteurs.filter((p) => p.characterId === o.characterId)) {
        ronds.push({
          /* Une lampe de poche éclaire où le pion regarde. */
          pts: champDeVision(barrieresVue, c, o.cap, porte.ouverture ?? 360, porte.rayon * w),
          c,
          r: porte.rayon * w,
          f: CLAIR_DE_TORCHE,
          teinte: porte.teinte
        })
      }
    }
    return ronds
  }, [porteurs, yeux, barrieresVue, w, h])

  const lueurs = useMemo(
    (): Lueur[] => [...lueursDecor.ronds, ...lueursPortees, ...lueursDecor.halos].filter((l) => l.pts.length > 2),
    [lueursDecor, lueursPortees]
  )

  /**
   * La lumière commande-t-elle ?
   *
   * Dès qu'il y a une lampe sur la carte — posée ou portée —, on ne voit que
   * ce qui tombe à la fois dans un regard et dans une lueur. Une carte sans la
   * moindre lampe se visite comme avant, à la seule vue.
   */
  /* Le soleil ou la lune : dehors éclairé, et ce qui entre par les fenêtres. */
  const dehors = useMemo((): Dehors | null => {
    if (!calque.astre || nuit || w <= 0 || h <= 0) return null
    return {
      dedans: lueurDuDehors(murs, ouvertures, calque.astre.cap, w, h),
      pieces: formesDesMurs(murs).map((f) => f.pts.map(enPx)),
      force: FORCE_ASTRE[calque.astre.nature]
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calque.astre?.nature, calque.astre?.cap, nuit, murs, ouvertures, w, h])

  /* La nuit noire commande comme une lampe : sans lumière, on ne voit rien —
     même sur une carte qui n'a encore aucune lampe. */
  const sousLaLampe = lumiereCommande({ lumieres, porteurs, astre: calque.astre })


  /* La mémoire de la table : ce qui a été vu et qu'on ne regarde plus. Elle ne
     sert que si le lieu garde ce qu'il éclaire — sinon rien ne se retient. */

  const carreaux = useMemo(() => (w > 0 && h > 0 ? grille(w, h) : null), [w, h])
  /* Ce que le décor éclaire ne change pas quand un pion marche : une fois
     suffit. Seules les lampes portées se refont à chaque pas, plus bas. */
  const casesDecor = useMemo(
    () =>
      lumGarde && sousLaLampe && carreaux
        ? casesDuDecor([...lueursDecor.ronds, ...lueursDecor.halos].map((l) => l.pts), dehors, carreaux)
        : null,
    [lumGarde, sousLaLampe, carreaux, lueursDecor, dehors]
  )
  const [connu, setConnu] = useState<Set<number>>(new Set())
  const cle = useRef('')

  /* La mémoire suit son plan. Changer de carte n'efface plus rien : on range
     ce qu'on savait de celle qu'on quitte, et l'on retrouve ce qu'on savait de
     celle où l'on revient — l'étage exploré reste exploré quand le groupe
     redescend puis remonte. On reconnaît un plan à son identifiant (celui
     que portent ses murs) et à la taille de son image : une image changée
     n'a plus la même grille, sa mémoire repart de zéro. */
  /* La génération de la mémoire en plus : une séance réinitialisée en change,
     et ce que la table avait vu s'oublie sur tous les écrans. */
  const plan = `${murs[0]?.placeId ?? '?'}:${w}x${h}:${calque.memoire ?? 0}`

  useEffect(() => {
    if (cle.current === plan) return
    cle.current = plan
    setConnu(MEMOIRES.get(plan) ?? new Set())
  }, [plan])

  useEffect(() => {
    if (!lumGarde || !carreaux || !regards.length) return
    const vues = new Uint8Array(carreaux.cols * carreaux.rows)
    for (const r of loins) marquerCasesVues(r, carreaux, vues)
    if (casesDecor) {
      const portees = new Uint8Array(vues.length)
      for (const l of lueursPortees) marquerCasesVues(l.pts, carreaux, portees)
      for (let c = 0; c < vues.length; c++) if (!casesDecor[c] && !portees[c]) vues[c] = 0
      for (const r of proches) marquerCasesVues(r, carreaux, vues)
    }
    for (const o of yeux)
      for (const c of casesAutour({ x: o.x * w, y: o.y * h }, Math.max(carreaux.taille, w * A_PORTEE), carreaux))
        vues[c] = 1
    setConnu((cur) => {
      const neuves: number[] = []
      for (let c = 0; c < vues.length; c++) if (vues[c] && !cur.has(c)) neuves.push(c)
      if (!neuves.length) return cur
      const s = new Set(cur)
      for (const c of neuves) s.add(c)
      MEMOIRES.set(cle.current, s)
      return s
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regards, loins, lueursPortees, casesDecor, carreaux, lumGarde])

  const inconnu = useMemo(
    () => (lumGarde && carreaux && connu.size ? cheminDesInconnues(connu, carreaux) : ''),
    [lumGarde, carreaux, connu]
  )

  return { murs, ouvertures, lumGarde, regardsY, couchesY, lueurs, dehors, sousLaLampe, connu, inconnu }
}

export function Brouillard({
  calque,
  yeux,
  w,
  h,
  sansFlou = false
}: {
  calque: CalqueBrouillard
  yeux: Oeil[]
  /** La taille naturelle de l'image : le repère de tout ce qu'on dessine. */
  w: number
  h: number
  /** Bords nets : le flou coûte trop cher à certains navigateurs (Safari). */
  sansFlou?: boolean
}): JSX.Element | null {
  const flou = sansFlou ? undefined : 'flou'
  const { murs, ouvertures, lumGarde, regardsY, couchesY, lueurs, dehors, sousLaLampe, connu, inconnu } =
    useOmbre(calque, yeux, w, h)

  /*
   * Un identifiant par calque, et non par taille d'image.
   *
   * Deux ombres peuvent vivre dans la même page — la régie et son moniteur, ou
   * les deux images d'un enchaînement chez les joueurs. Avec un `id` calculé
   * sur la taille, elles portaient le même : le navigateur résout `url(#…)`
   * sur le premier venu, et l'une se masquait avec les masques de l'autre.
   *
   * Il se prend **ici**, avec les autres crochets : plus bas, après le retour
   * anticipé du cas « personne sur la carte », le nombre de crochets changeait
   * d'un rendu à l'autre — et React casse le composant quand le dernier pion
   * quitte le lieu, ou quand le premier y arrive.
   */
  const propre = useId().replace(/:/g, '')

  /**
   * Une empreinte des lueurs, collée à l'identifiant des masques.
   *
   * Sans elle, souffler les lampes ne change rien à l'écran. React remplace
   * pourtant bien les polygones du masque `-lum` — mesuré : neuf lueurs
   * deviennent deux —, mais **le navigateur ne repeint pas** ce qui référence
   * ce masque, parce qu'il est lui-même utilisé depuis un autre masque
   * (`<g mask="url(#…-lum)">`, dans `-vu`, `-champ` et `-noir`). Le rendu
   * gardait l'ancienne lumière jusqu'à ce qu'un pion bouge et force le
   * repeint — d'où l'impression que les lampes n'obéissaient qu'au pas des
   * joueurs.
   *
   * Changer l'identifiant quand la lumière change crée des masques neufs :
   * il n'y a plus rien à réutiliser. L'empreinte se calcule sur les polygones
   * déjà en main, donc elle ne coûte qu'une boucle d'entiers, et elle ne
   * bouge que si l'image doit bouger.
   */
  const empreinte = useMemo(
    () => `${empreinteLueurs(lueurs)}${empreinteDehors(dehors)}`,
    [lueurs, dehors]
  )

  const id = `${propre}-${empreinte}`

  /* Personne sur la carte : personne ne regarde, on n'y voit donc rien — la
     nuit, comme ailleurs hors des regards. Montrer le plan entier tant qu'on
     n'y avait pas posé de pion donnait aux joueurs ce qu'un pion leur aurait
     caché. (Une carte sans murs n'a pas de brouillard du tout : elle reste
     entière.) */
  if (w <= 0 || h <= 0) return null

  /**
   * Les portes, dessinées dans le champ de vision.
   *
   * Sur une carte peinte, un seuil ne se voit pas toujours : le plan montre un
   * mur, et les joueurs passent devant une porte sans la remarquer. On la
   * marque donc — mais **seulement là où ils voient**, sinon on leur donnerait
   * le plan de la maison. Fermée, un trait plein en travers ; ouverte, un
   * trait creux : le passage est libre, et ça se lit d'un coup d'œil.
   */
  /* Le fondu de chaque regard proche : net près de l'œil, effacé au bout de
     la portée — comme une lampe. Un par œil ; l'identifiant suit l'œil. */
  const fondus = regardsY.map((r, i) =>
    r.portee
      ? {
          id: `${id}-rg-${i}-${Math.round(r.c.x)}-${Math.round(r.c.y)}-${Math.round(r.portee * 1000)}`,
          c: r.c,
          r: r.portee * w
        }
      : null
  )
  /**
   * Les regards dans un masque : `voir`, le blanc est ce qu'on voit ; sinon le
   * blanc est l'ombre. Les côtés d'abord, à moitié, puis la part nette ; sous
   * la lampe, ce qui est éclairé au loin, puis ce qu'on distingue jusqu'à la
   * portée, en fondu.
   */
  const regardsDans = (voir: boolean): JSX.Element => (
    /* Les bords des cônes, adoucis : tout le regard passe par un léger flou. */
    <g filter={flou && `url(#${id}-flou)`}>
      {sousLaLampe ? (
        <g mask={`url(#${id}-lum)`}>
          {couchesY.map((c, i) => (
            <CouchesRegard key={i} couches={c.loin} voir={voir} />
          ))}
        </g>
      ) : (
        couchesY.map((c, i) =>
          regardsY[i]?.portee ? null : <CouchesRegard key={i} couches={c.loin} voir={voir} />
        )
      )}
      {/* Jusqu'à la portée, on distingue sans lumière — de moins en moins. */}
      {couchesY.map((c, i) => (
        <CouchesRegard key={`p${i}`} couches={c.proche} voir={voir} fondu={fondus[i]?.id ?? null} />
      ))}
    </g>
  )
  /* Un mur à abattre ne se marque pas : debout, c'est un mur ; à terre, la
     carte montre la brèche. */
  const portes = portesADessiner(murs, ouvertures, w, h)
  /* L'ombre déborde un peu de l'image. Arrêtée pile à son bord, qui tombe
     entre deux pixels, elle n'en couvrait qu'une part, et la dernière colonne
     de la carte passait en liseré clair sur le côté. */
  const deb = Math.max(w, h) * 0.004
  return (
    <svg
      className="brouillard"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        {/* Blanc là où une lampe porte : tout ce qu'on croise avec elle. */}
        {/* Plein jour jusqu'au clair, puis la pénombre qui baisse : ce qu'on
            y voit se voit moins bien. */}
        {fondus.map((f, i) =>
          f ? (
            <DegradesDuRegard key={f.id} id={f.id} c={f.c} r={f.r} couches={couchesY[i]?.proche ?? []} voir />
          ) : null
        )}
        <FlouRegard id={`${id}-flou`} w={w} h={h} />
        <mask id={`${id}-lum`}>
          <DegradesLueurs lueurs={lueurs} id={`${id}-g`} />
          {/* Le même flou que le regard : une lueur arrêtée par un mur, ou le
              bord d'un faisceau, ne fait pas un trait net. */}
          <g filter={flou && `url(#${id}-flou)`}>
            {lueurs.map((l, i) => (
              <polygon
                key={i}
                points={polygone(l.pts)}
                fill={`url(#${id}-g-${i})`}
                style={MELANGE_LUMIERE}
              />
            ))}
            {dehors ? <LumiereDuDehors dehors={dehors} w={w} h={h} /> : null}
          </g>
        </mask>
        {/* Blanc = on voit. C'est l'inverse du masque d'ombre, et il sert à
            n'écrire sur la carte que dans le champ des joueurs. */}
        <mask id={`${id}-champ`}>
          {regardsDans(true)}
          {yeux.map((o, i) => (
            <circle key={i} cx={o.x * w} cy={o.y * h} r={w * A_PORTEE} fill="#fff" />
          ))}
        </mask>
        {/* Blanc = on ne voit pas. Chaque regard y creuse son trou. */}
        <mask id={`${id}-vu`}>
          <rect x={-deb} y={-deb} width={w + 2 * deb} height={h + 2 * deb} fill="#fff" />
          {regardsDans(false)}
          {/* Ce qu'on a au bout des bras, lampe ou pas : on ne joue pas un
              aveugle qui ne sait pas où il pose les pieds. */}
          {yeux.map((o, i) => (
            <circle key={i} cx={o.x * w} cy={o.y * h} r={w * A_PORTEE} fill="#000" />
          ))}
        </mask>
        {inconnu ? (
          <mask id={`${id}-noir`}>
            {/* Défaut connu : sur le déjà-vu, les gris du regard (les côtés, une
                vitre) assombrissent une seconde fois. Le corriger ici divisait
                les images par seconde par deux ; le canvas, lui, est juste. */}
            <path d={inconnu} fill="#fff" />
            {regardsDans(false)}
            {yeux.map((o, i) => (
              <circle key={i} cx={o.x * w} cy={o.y * h} r={w * A_PORTEE} fill="#000" />
            ))}
          </mask>
        ) : null}
      </defs>

      {/* La couleur des lampes, seulement là où l'on voit : une lueur orange
          dans le dos des joueurs ne les regarde pas. Le blanc ne teinte rien.
          En styles posés sur l'élément : le téléphone ne charge pas app.css. */}
      {sousLaLampe && lueurs.some(aUneTeinte) ? (
        <g mask={`url(#${id}-champ)`} filter={flou && `url(#${id}-flou)`}>
          {lueurs.filter(aUneTeinte).map((l, i) => (
            <polygon key={i} points={polygone(l.pts)} fill={l.teinte} style={TEINTE_LUEUR} />
          ))}
        </g>
      ) : null}

      {/* Ce qu'on ne voit pas à cet instant : sombre si on l'a déjà vu, noir
          plein sinon. Sans mémoire, il n'y a qu'un seul noir — et tant que
          rien n'a été vu, rien n'est « déjà vu » : tout est noir. */}
      <rect
        x={-deb}
        y={-deb}
        width={w + 2 * deb}
        height={h + 2 * deb}
        className={lumGarde && connu.size ? 'br-vu' : 'br-noir'}
        mask={`url(#${id}-vu)`}
      />
      {inconnu ? (
        <rect x="0" y="0" width={w} height={h} className="br-noir" mask={`url(#${id}-noir)`} />
      ) : null}

      {/* Les portes, par-dessus l'ombre et coupées à son bord. */}
      {portes.length ? (
        <g mask={`url(#${id}-champ)`}>
          {portes.map((p) => (
            <line
              key={p.id}
              x1={p.a.x}
              y1={p.a.y}
              x2={p.z.x}
              y2={p.z.y}
              className={`br-porte${p.ouverte ? ' ouverte' : ''}`}
              strokeWidth={Math.max(2, w * 0.004)}
            />
          ))}
        </g>
      ) : null}
    </svg>
  )
}
