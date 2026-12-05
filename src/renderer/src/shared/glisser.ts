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

/**
 * D'où glisse un nouveau pas, et par où il faut passer pour que le poste le
 * rejoue fidèlement. Dans le même sens que le pas en cours, la corde ici→vers
 * est dans le prolongement : on glisse depuis la position animée. Dans un
 * autre sens, la corde couperait le coin des deux pas (et buterait sur un
 * chambranle que le poste, lui, ne coupe pas) : on glisse donc depuis la cible
 * du pas en cours, après être passé par la position animée.
 */
export function departDuPas(
  ici: PoseGlissee,
  de: PoseGlissee,
  enCours: boolean,
  memeSens: boolean
): { depart: PoseGlissee; passages: PoseGlissee[] } {
  if (!enCours || memeSens) return { depart: ici, passages: [] }
  return { depart: de, passages: [ici] }
}
