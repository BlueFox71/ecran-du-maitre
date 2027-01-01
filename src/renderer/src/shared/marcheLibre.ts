import { useCallback, useEffect, useRef } from 'react'
import type { Pt } from '@shared/murs'

/**
 * Le battement de la marche libre : tant que le disque est poussé, `avancer`
 * reçoit la poussée (de longueur 1 au plus) et le temps écoulé, en secondes.
 * Relâché, tout s'arrête. Rend la fonction à donner au disque.
 *
 * `cadenceMs` espace les battements ; zéro, un par image. Le temps écoulé est
 * borné : un onglet qui se réveille ne fait pas bondir le pion.
 */
export function useMarcheLibre(avancer: (pousse: Pt, dt: number) => void, cadenceMs = 0): (pousse: Pt) => void {
  const pousse = useRef<Pt>({ x: 0, y: 0 })
  const image = useRef(0)
  const courant = useRef(avancer)
  courant.current = avancer

  useEffect(
    () => () => {
      cancelAnimationFrame(image.current)
      image.current = 0
    },
    []
  )

  return useCallback(
    (v: Pt): void => {
      pousse.current = v
      if (!v.x && !v.y) {
        cancelAnimationFrame(image.current)
        image.current = 0
        return
      }
      if (image.current) return
      let avant = performance.now()
      const battre = (now: number): void => {
        image.current = requestAnimationFrame(battre)
        const ecoule = now - avant
        if (ecoule <= 0 || ecoule < cadenceMs) return
        avant = now
        courant.current(pousse.current, Math.min(0.15, ecoule / 1000))
      }
      image.current = requestAnimationFrame(battre)
    },
    [cadenceMs]
  )
}
