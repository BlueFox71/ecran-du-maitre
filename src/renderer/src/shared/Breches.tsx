/**
 * Les murs abattus, posés sur la carte.
 *
 * Un mur à abattre reste peint sur le plan tant qu'il est debout. Ouvert, on
 * pose par-dessus le morceau de carte que la construction a dessiné mur à
 * terre — le sol, les gravats — exactement à sa place : c'est l'image qui
 * change, sous l'ombre, comme si le plan avait été redessiné.
 */
import type { Ouverture } from '@shared/types'

export function Breches({
  ouvertures,
  w,
  h,
  prefixe = ''
}: {
  ouvertures: Ouverture[]
  /** La taille de la carte, en pixels de son image. */
  w: number
  h: number
  /** Devant chaque adresse : le serveur, pour le téléphone. */
  prefixe?: string
}): JSX.Element | null {
  const ouverts = ouvertures.filter((o) => o.murPorte && o.ouverte && o.breche)
  if (!ouverts.length || w <= 0 || h <= 0) return null
  return (
    <svg className="breches" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      {ouverts.map((o) => {
        const b = o.breche!
        return (
          <image
            key={o.id}
            href={prefixe + b.url}
            x={b.x * w}
            y={b.y * h}
            width={b.w * w}
            height={b.h * h}
            preserveAspectRatio="none"
          />
        )
      })}
    </svg>
  )
}
