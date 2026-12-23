import { useLayoutEffect, useRef, useState } from 'react'
import { nomDuJet, signe } from '@shared/jet'
import type { AnnonceSm, DeSurTable } from '@shared/types'
import { D20 } from './D20'

/**
 * Les dés déjà vus tomber dans cette fenêtre. Quitter la Régie et y revenir
 * remonte le composant : sans cette mémoire, chaque dé retomberait.
 */
const vus = new Set<number>()

/** En dessous, un dé ne se lirait plus, même sur l'écran de la table. */
const ECHELLE_MIN = 0.25

/**
 * Les dés restent jusqu'au « Vu » du MJ : ils s'accumulent. À taille fixe, le
 * septième sortait de la scène de la Régie et tombait hors de vue, son bouton
 * avec lui. On cherche donc la plus grande échelle où tous tiennent — mesurée,
 * parce qu'un nom long ou un verdict changent la place que prend un dé.
 */
function ajuster(el: HTMLElement): void {
  const cadre = el.getBoundingClientRect()
  if (!cadre.width || !cadre.height) return
  const tient = (e: number): boolean => {
    el.style.setProperty('--ech', e.toFixed(3))
    return [...el.children].every((c) => {
      const r = c.getBoundingClientRect()
      return r.top >= cadre.top && r.bottom <= cadre.bottom && r.left >= cadre.left && r.right <= cadre.right
    })
  }
  if (tient(1)) return
  /* Par moitiés : chaque essai refait la mise en page, autant en faire peu. */
  let bas = ECHELLE_MIN
  let haut = 1
  for (let i = 0; i < 5; i++) {
    const e = (bas + haut) / 2
    if (tient(e)) bas = e
    else haut = e
  }
  el.style.setProperty('--ech', bas.toFixed(3))
}

/**
 * Les d20 lancés depuis les téléphones, au centre de la scène : sur l'écran
 * de la table, et dans la Régie, où le MJ les voit tomber au même moment.
 *
 * La couche se mesure elle-même (`container-type`) : le même dé remplit
 * l'écran de la table et tient dans la scène de la Régie.
 */
export function DesSurTable({
  des,
  onVu,
  annonces = [],
  onVuAnnonce
}: {
  des: DeSurTable[]
  /** Chez le MJ seulement : « Vu » sur le dé lui-même. */
  onVu?: (id: number) => void
  /** Les gains et pertes de santé mentale, posés à côté des dés. */
  annonces?: AnnonceSm[]
  /** Chez le MJ seulement : « Vu » sur l'annonce. */
  onVuAnnonce?: (id: number) => void
}): JSX.Element | null {
  const couche = useRef<HTMLDivElement>(null)
  const nombre = des.length + annonces.length
  useLayoutEffect(() => {
    const el = couche.current
    if (!el) return
    ajuster(el)
    const ro = new ResizeObserver(() => ajuster(el))
    ro.observe(el)
    return () => ro.disconnect()
  }, [nombre])

  if (nombre === 0) return null
  return (
    <div ref={couche} className={`des-table${nombre > 2 ? ' nombreux' : ''}`}>
      {des.map((d) => (
        <DeTombe key={d.id} d={d} onVu={onVu} />
      ))}
      {annonces.map((a) => (
        <CarteSm key={a.id} a={a} onVu={onVuAnnonce} />
      ))}
    </div>
  )
}

/**
 * Ce qu'un joueur gagne ou perd en santé mentale, lu de loin : son nom, le
 * nombre en grand — rouge une perte, vert un gain —, et ce qui l'a causé.
 */
function CarteSm({ a, onVu }: { a: AnnonceSm; onVu?: (id: number) => void }): JSX.Element {
  const perte = a.delta < 0
  return (
    <div className={`des-table-de sm-annonce c-${a.couleur ?? 'neutral'}`}>
      <span className="des-table-qui">
        <b>{a.perso}</b> · santé mentale
      </span>
      <span className={`sm-annonce-nb ${perte ? 'perte' : 'gain'}`}>
        {perte ? `−${-a.delta}` : `+${a.delta}`}
      </span>
      <span className="des-table-calc vu">{a.raison}</span>
      {onVu ? (
        <button className="des-table-vu" onClick={() => onVu(a.id)}>
          Vu
        </button>
      ) : null}
    </div>
  )
}

const VERDICTS = { crit: 'Critique !', ok: 'Réussite', ko: 'Échec' } as const

function DeTombe({ d, onVu }: { d: DeSurTable; onVu?: (id: number) => void }): JSX.Element {
  const [deja] = useState(() => vus.has(d.id))
  const [pose, setPose] = useState(deja)
  /* Un jet de l'Aventure : un dé d'or, le titre en lettres du jeu, et le verdict qui éclate. */
  if (d.wow) {
    const w = d.wow
    return (
      <div className="des-table-de des-wow">
        <span className="des-wow-titre">
          <b>{d.perso || d.joueur}</b>
          <span>{d.carac}</span>
        </span>
        <div className="des-wow-de">
          <D20
            valeur={d.de}
            sansChute={deja}
            onPose={() => {
              vus.add(d.id)
              setPose(true)
            }}
          />
          {d.faces && d.faces !== 20 ? <span className="des-wow-faces">D{d.faces}</span> : null}
        </div>
        <span className={`des-table-calc des-wow-calc${pose ? ' vu' : ''}`}>
          {d.bonus ? (
            <>
              {d.de} {signe(d.bonus)} = <b>{d.total}</b>
            </>
          ) : (
            <b>{d.total}</b>
          )}
          {w.dd != null ? <span className="des-wow-dd"> contre {w.dd}</span> : null}
        </span>
        {w.issue ? (
          <span className={`des-wow-verdict ${w.issue}${pose ? ' vu' : ''}`}>{VERDICTS[w.issue]}</span>
        ) : null}
        {onVu ? (
          <button className="des-table-vu" onClick={() => onVu(d.id)}>
            Vu
          </button>
        ) : null}
      </div>
    )
  }
  return (
    <div className={`des-table-de c-${d.couleur ?? 'neutral'}`}>
      <span className="des-table-qui">
        <b>{d.perso || d.joueur}</b> · {d.competence?.nom ?? nomDuJet(d.carac, d.faces)}
      </span>
      <D20
        valeur={d.de}
        faces={d.faces}
        decor={d.decor}
        finesse="grande"
        sansChute={deja}
        onPose={() => {
          vus.add(d.id)
          setPose(true)
        }}
      />
      <span className={`des-table-calc${pose ? ' vu' : ''}`}>
        {/* Un dé seul n'a rien à additionner : son chiffre suffit. */}
        {d.bonus || d.code ? `${d.de} ${signe(d.bonus)} ${d.code ?? ''} = ` : null}
        <b>{d.total}</b>
        {d.competence ? <span className="des-comp-seuil"> · seuil {d.competence.seuil}</span> : null}
      </span>
      {/* Un jet de compétence : le verdict éclate une fois le dé posé. */}
      {d.competence ? (
        <span className={`des-comp-verdict ${d.competence.reussi ? 'ok' : 'ko'}${pose ? ' vu' : ''}`}>
          {d.competence.reussi ? 'Réussi' : 'Raté'}
        </span>
      ) : null}
      {onVu ? (
        <button className="des-table-vu" onClick={() => onVu(d.id)}>
          Vu
        </button>
      ) : null}
    </div>
  )
}
