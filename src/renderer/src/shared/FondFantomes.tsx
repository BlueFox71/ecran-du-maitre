import { useEffect, useRef } from 'react'
import { tempsDuVoile } from '@shared/fantomes'
import { peintreFantomes } from './fantomesGl'

/** Trente images par seconde suffisent à de la brume, et ménagent un PC modeste. */
const CADENCE_MS = 1000 / 30

/** Le fond fantomatique du voile noir. Il remplit son cadre, petit ou grand. */
export function FondFantomes(): JSX.Element {
  const cadre = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const hote = cadre.current
    if (!hote) return
    /* Une toile neuve à chaque montage : celle dont on a rendu le contexte ne resservirait pas. */
    const toile = document.createElement('canvas')
    const peintre = peintreFantomes(toile)
    if (!peintre) return
    hote.appendChild(toile)

    let image = 0
    let avant = -Infinity
    const mesurer = (): void => {
      peintre.taille(hote.clientWidth, hote.clientHeight)
      peintre.peindre(tempsDuVoile(Date.now()))
    }
    const ro = new ResizeObserver(mesurer)
    ro.observe(hote)
    mesurer()

    const pas = (t: number): void => {
      image = requestAnimationFrame(pas)
      if (t - avant < CADENCE_MS - 2) return
      avant = t
      peintre.peindre(tempsDuVoile(Date.now()))
    }
    image = requestAnimationFrame(pas)

    return () => {
      cancelAnimationFrame(image)
      ro.disconnect()
      peintre.fermer()
      toile.remove()
    }
  }, [])

  return <div className="voile-fantomes" ref={cadre} aria-hidden="true" />
}
