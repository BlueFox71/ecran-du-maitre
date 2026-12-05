/**
 * Un pas qui glisse : de `de` vers `vers` en `ms`, linéairement, image après
 * image. Un appui qui arrive en plein glissement repart de `cible()` — la
 * position où le pas en cours va se poser — et non de la position animée :
 * sinon des appuis rapprochés raccourciraient chaque pas et dériveraient.
 */
export interface PoseGlissee {
  x: number
  y: number
}

export function creerGlisseur(
  onPose: (p: PoseGlissee) => void,
  ms = 250
): {
  aller(de: PoseGlissee, vers: PoseGlissee): void
  cible(): PoseGlissee | null
  arreter(): void
} {
  let image = 0
  let vers: PoseGlissee | null = null

  const arreter = (): void => {
    if (image) cancelAnimationFrame(image)
    image = 0
    vers = null
  }

  return {
    aller(de, a) {
      if (image) cancelAnimationFrame(image)
      const but = { x: a.x, y: a.y }
      vers = but
      const t0 = performance.now()
      const battre = (now: number): void => {
        const k = ms <= 0 ? 1 : Math.min(1, Math.max(0, (now - t0) / ms))
        if (k >= 1) {
          image = 0
          vers = null
          onPose({ x: but.x, y: but.y })
          return
        }
        onPose({ x: de.x + (but.x - de.x) * k, y: de.y + (but.y - de.y) * k })
        image = requestAnimationFrame(battre)
      }
      image = requestAnimationFrame(battre)
    },
    cible: () => vers,
    arreter
  }
}
