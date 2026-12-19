/**
 * L'emblème d'un son dans une liste ou une tuile : sa vignette s'il a une
 * image d'illustration (choisie ou collée sur sa fiche), sinon son emoji.
 * À poser dans le `<span className="emo">` déjà en place.
 */
import { itemById, useStore } from '../store'
import { emojiDe } from '../sons'
import type { Son } from '@shared/types'

/** L'URL de l'image d'illustration d'un son ; null s'il n'en a pas. */
export function useImageSon(son: Pick<Son, 'imageItemId'> | null | undefined): string | null {
  const img = useStore((x) => itemById(x.allItems, son?.imageItemId ?? null))
  return img ? (img.poster ?? img.url) : null
}

/**
 * Une carte ou une tuile de son couverte par son image : la classe et le
 * style à poser sur elle (`a-fond`, l'image en `--fond-son`).
 */
export function fondSon(src: string | null): { className: string; style?: React.CSSProperties } {
  return src
    ? { className: ' a-fond', style: { ['--fond-son' as string]: `url("${src.replace(/"/g, '%22')}")` } }
    : { className: '' }
}

export function EmblemeSon({ son }: { son: Pick<Son, 'emoji' | 'nature' | 'imageItemId'> }): JSX.Element {
  const src = useImageSon(son)
  return src ? <img className="emo-img" src={src} alt="" draggable={false} /> : <>{emojiDe(son)}</>
}
