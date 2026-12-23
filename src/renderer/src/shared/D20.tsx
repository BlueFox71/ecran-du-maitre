import { memo, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ENCRES, lireDecor, type DecorDe } from '@shared/decorDes'
import { graver, TAILLE_CHIFFRE } from '@shared/gravures'
import { naturel, type Naturel } from '@shared/jet'
import { facesDuDe, type FaceDe } from '@shared/polyedres'
import { cadreDe, useMatiere, type Finesse, type Planche } from './matieres'
import './d20.css'

/** Le temps que met le dé à tomber, rebondir et se poser. */
export const CHUTE_MS = 1800

/** Une face posée dans l'espace : on la porte à son centre, puis on la tourne sur ses axes. */
const placer = ({ centre, x, y, z }: FaceDe): string => {
  const t = centre.map((c) => `calc(var(--d20-taille, 120px) * ${c.toFixed(5)})`).join(', ')
  const m = [...x, 0, ...y, 0, ...z, 0, 0, 0, 0, 1].map((n) => n.toFixed(5)).join(', ')
  return `translate3d(${t}) matrix3d(${m})`
}

/** Un contour, dans le repère du SVG d'une face. */
const points = (c: [number, number][]): string =>
  c.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ')

/** Sa teinte : la couleur du joueur, éclaircie ou assombrie selon sa lumière. */
const teinter = (l: number): string =>
  `color-mix(in srgb, var(--d20-or) ${Math.round(100 - Math.abs(l) * (l > 0 ? 30 : 48))}%, ${l > 0 ? 'white' : 'black'})`

/** Sur une matière, la lumière se pose par-dessus : un voile blanc, ou noir. */
const voiler = (l: number): React.CSSProperties =>
  l > 0 ? { fill: '#fff', fillOpacity: l * 0.2 } : { fill: '#000', fillOpacity: -l * 0.55 }

/** La lumière qui passe par les arêtes : un cœur vif, puis des lueurs qui s'étalent. Largeur, opacité. */
const LUEURS = [
  [1.15, 0.07],
  [0.85, 0.09],
  [0.6, 0.13],
  [0.4, 0.2],
  [0.24, 0.42],
  [0.14, 0.85]
]
/** Le halo du chiffre tiré. */
const HALO = [
  [1.1, 0.07],
  [0.8, 0.1],
  [0.55, 0.16],
  [0.34, 0.28],
  [0.17, 0.6]
]

/** Une face du dé : sa matière, sa gravure, son chiffre — et ce qui s'allume une fois posé. */
const Face = memo(function Face({
  f,
  decor,
  planche,
  id,
  eclat,
  nat
}: {
  f: FaceDe
  decor: DecorDe
  planche: Planche | null
  /** De quoi nommer son contour de coupe, propre à ce dé. */
  id: string
  /** Son chiffre vient d'être tiré : il brille. */
  eclat: boolean
  nat: Naturel | null
}): JSX.Element {
  /* La face n'occupe que son rectangle, pas toute la taille du dé : vingt
     calques qui volent pèsent alors trois à quatre fois moins. */
  const c = cadreDe(f)
  const pc = (n: number): string => `${(n * 100).toFixed(3)}%`
  const pts = points(f.contour)
  const grave = useMemo(() => graver(f, decor.gravure), [f, decor.gravure])
  const taille = f.rayon * TAILLE_CHIFFRE[decor.gravure] * (f.nombre > 99 ? 72 : 105)
  const chiffre = { textAnchor: 'middle', dominantBaseline: 'central' } as const
  const habillee = decor.matiere !== 'unie'
  const [cx, cy] = planche ? [f.rang % planche.colonnes, Math.floor(f.rang / planche.colonnes)] : [0, 0]
  const vue = [c.x, c.y, c.l, c.h].map((n) => (n * 100).toFixed(2)).join(' ')
  const dessus = (
    <>
      {grave ? (
        <g className="d20-gravure">
          {grave.traits.map((t, k) => (
            <path key={k} d={t.d} strokeWidth={t.l} />
          ))}
          {grave.plein ? <path className="d20-plein" d={grave.plein} /> : null}
        </g>
      ) : null}
      {eclat ? (
        <g className="d20-halo">
          {HALO.map(([l, o]) => (
            <text key={l} {...chiffre} style={{ fontSize: taille, strokeWidth: taille * l, strokeOpacity: o }}>
              {f.nombre}
            </text>
          ))}
        </g>
      ) : null}
      <text className={`d20-chiffre${eclat ? ' d20-brille' : ''}`} {...chiffre} style={{ fontSize: taille }}>
        {f.nombre}
      </text>
    </>
  )
  return (
    <div
      className={`d20-cote${f.tiree ? ' d20-tiree' : ''}`}
      style={{
        left: pc(0.5 + c.x),
        top: pc(0.5 + c.y),
        width: pc(c.l),
        height: pc(c.h),
        transformOrigin: `${pc(-c.x / c.l)} ${pc(-c.y / c.h)}`,
        transform: placer(f)
      }}
    >
      {habillee ? (
        <div
          className="d20-matiere"
          style={{
            clipPath: `polygon(${f.contour.map(([x, y]) => `${pc((x - c.x) / c.l)} ${pc((y - c.y) / c.h)}`).join(', ')})`,
            ...(planche
              ? {
                  backgroundImage: `url(${planche.url})`,
                  backgroundSize: `${planche.colonnes * 100}% ${planche.rangees * 100}%`,
                  backgroundPosition: `${pc(cx / Math.max(1, planche.colonnes - 1))} ${pc(cy / Math.max(1, planche.rangees - 1))}`
                }
              : {})
          }}
        />
      ) : null}
      <svg viewBox={vue}>
        <polygon className="d20-face" points={pts} style={habillee ? voiler(f.lumiere) : { fill: teinter(f.lumiere) }} />
        {f.biseau.map((b, k) => (
          <polygon
            key={k}
            className="d20-biseau"
            points={points(b.contour)}
            style={habillee ? voiler(b.lumiere * 1.5 - 0.3) : { fill: teinter(b.lumiere) }}
          />
        ))}
        {nat ? null : dessus}
      </svg>
      {nat ? (
        <>
          {/* À part, et rognée à la face : le navigateur donne à ce qui bat une
              surface à lui, qui sinon prendrait toute la largeur des lueurs —
              cent mégaoctets sur un téléphone, au lieu d'une dizaine. */}
          <svg className="d20-lueur" viewBox={vue}>
            <clipPath id={id}>
              <polygon points={pts} />
            </clipPath>
            <g clipPath={`url(#${id})`}>
              {LUEURS.map(([l, o]) => (
                <polygon key={l} points={pts} strokeWidth={f.rayon * 100 * l} strokeOpacity={o} />
              ))}
              <polygon className="d20-coeur" points={pts} strokeWidth={f.rayon * 9} />
            </g>
          </svg>
          <svg viewBox={vue}>{dessus}</svg>
        </>
      ) : null}
    </div>
  )
})

/**
 * Un dé en vraie 3D qui tombe du coin, rebondit et se pose sur la face tirée.
 * Le d4, d6, d8, d10, d12 et d20 ont leur forme (`polyedres.ts`) ; les autres
 * empruntent celle du d20.
 *
 * Il prend la couleur du joueur : `--pion-ring` (les classes `c-*`) ou
 * `--d20-couleur` posés par qui l'affiche ; l'or à défaut.
 *
 * Le même dé sert au téléphone du joueur et à l'écran de la table : la table
 * voit tomber exactement ce que le joueur a vu tomber. Une fois posé, pas
 * avant, le chiffre tiré brille ; au d20, une lumière d'or sort des arêtes sur
 * un 20, une rouge sur un 1, dont tous les autres chiffres s'éteignent.
 *
 * Son décor (`decorDes.ts`) l'habille d'une pierre, d'une gravure et d'une
 * encre ; sans décor, il est uni à chiffres blancs.
 *
 * L'animation se joue une fois, au montage : rediffuser l'état de l'écran ne
 * relance pas le dé, tant que sa clé ne change pas.
 */
export function D20({
  valeur,
  onPose,
  sansChute,
  className,
  faces = 20,
  decor: ecrit,
  vitrine,
  entier,
  mene,
  finesse = 'normale'
}: {
  valeur: number
  /** Le nombre de faces du dé tiré ; 20 par défaut. */
  faces?: number
  /** Son décor, tel qu'il s'enregistre : « nuit/celeste/or ». */
  decor?: string | null
  /** En présentation : posé d'emblée, et rien ne s'allume. */
  vitrine?: boolean
  /** On le fait rouler à la main : son dos reste monté. */
  entier?: boolean
  /** Quelqu'un d'autre conduit sa chute (DeAuDoigt.tsx) : il roule, puis on le dit posé. */
  mene?: 'roule' | 'pose'
  /** Le grain de sa matière, selon la taille où on le verra. */
  finesse?: Finesse
  /** Déjà vu tomber dans cette fenêtre : on le montre posé, sans rejouer la chute. */
  sansChute?: boolean
  /** Le dé vient de se poser : c'est le moment de montrer le total. */
  onPose?: () => void
  className?: string
}): JSX.Element {
  const [tombe, setPose] = useState(false)
  const pose = mene ? mene === 'pose' : tombe
  const rappel = useRef(onPose)
  rappel.current = onPose
  const toutes = useMemo(() => facesDuDe(faces, valeur), [faces, valeur])
  const decor = useMemo(() => lireDecor(ecrit), [ecrit])
  const planche = useMatiere(faces, decor, finesse)
  const id = useId().replace(/:/g, '')
  const fixe = sansChute || vitrine

  useEffect(() => {
    if (mene) return
    const finir = (): void => {
      setPose(true)
      rappel.current?.()
    }
    if (fixe || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finir()
      return
    }
    const fin = setTimeout(finir, CHUTE_MS)
    return () => clearTimeout(fin)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const nat = pose && !vitrine ? naturel(valeur, faces) : null
  /* Posé, il ne montre plus son dos : ces faces-là rendent leurs calques. */
  const cotes = (pose || fixe) && !entier ? toutes.filter((f) => f.z[2] > 0.01) : toutes
  const encre = ENCRES.find((e) => e.cle === decor.encre)!
  const orne = !!ecrit
  return (
    <div
      className={['d20', fixe ? 'd20-sans-chute' : '', mene ? 'd20-mene' : '', pose ? 'd20-pose' : '', nat ? `d20-${nat}` : '', orne ? 'd20-orne' : '', className ?? '']
        .filter(Boolean)
        .join(' ')}
      style={
        orne
          ? {
              ['--d20-encre' as string]: encre.reflets ? `url(#${id}e)` : encre.hex,
              /* L'encre noire n'éclaire pas : c'est autour d'elle que ça brille. */
              ['--d20-halo' as string]: encre.cle === 'noir' ? '#fff' : encre.hex,
              ['--d20-vif' as string]: encre.cle === 'noir' ? encre.hex : `color-mix(in srgb, ${encre.hex} 45%, white)`
            }
          : undefined
      }
      role="img"
      aria-label={pose ? `d${faces} : ${valeur}` : `d${faces} qui roule`}
    >
      {orne && encre.reflets ? (
        <svg className="d20-defs" aria-hidden="true">
          <linearGradient id={`${id}e`} gradientUnits="userSpaceOnUse" x1="-28" y1="-32" x2="28" y2="32">
            {encre.reflets.map((c, k) => (
              <stop key={k} offset={k / 2} stopColor={c} />
            ))}
          </linearGradient>
        </svg>
      ) : null}
      {/* L'ombre au sol : petite et pâle quand le dé est haut, nette quand il touche. */}
      <span className="d20-ombre" aria-hidden="true" />
      {/* L'onde du choc, à la couleur du joueur, quand il se pose. */}
      <span className="d20-onde" aria-hidden="true" />
      {/* Trois étages : le vol porte l'avancée de gauche à droite, le saut la
          hauteur et l'écrasement, le solide les tours dans l'espace. */}
      <div className="d20-vol" aria-hidden="true">
        <div className="d20-saut">
          <div className="d20-scene">
            <div className="d20-solide">
              {cotes.map((f) => (
                <Face
                  key={f.rang}
                  f={f}
                  decor={decor}
                  planche={planche}
                  id={`${id}f${f.rang}`}
                  eclat={f.tiree && pose && !vitrine}
                  nat={nat}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
