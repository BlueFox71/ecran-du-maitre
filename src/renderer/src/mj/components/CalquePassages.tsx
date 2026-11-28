/**
 * Le point de départ et les passages d'un plan — l'outil « Passages » de
 * l'éditeur de plan.
 *
 * Le départ (un seul par plan) est l'endroit où le Paravent pose les joueurs
 * qui arrivent. Un passage mène à un autre plan : quand un joueur y amène son
 * pion depuis son téléphone, on lui demande « Descendre ? ».
 *
 * Comme les sons posés : un clic pose, on glisse pour déplacer, la poignée
 * règle le rond d'un passage. Hors de l'outil, les points restent visibles,
 * pâles et sans prise. C'est le calque du MJ, jamais celui des joueurs.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Curseur } from '../modules/Sonotheque'
import { IconTrash } from './Icons'
import { questionDuPassage, type NaturePoint, type PointPassage } from '@shared/passages'
import type { Place } from '@shared/types'

type Patch = Parameters<typeof window.jdr.passages.update>[1]

/** L'icône de l'outil : trois marches et une flèche. */
export function IconPassage(): JSX.Element {
  return (
    <svg className="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <path d="M2 13.5h3.5V10H9V6.5h3.5V3H14" />
      <path d="M3 3.5l3 3M6 3.5v3H3" />
    </svg>
  )
}

/* ============================================================
   L'état : les points de ce plan
   ============================================================ */

export function usePassages(planId: number): {
  points: PointPassage[]
  choisi: number | null
  setChoisi: (id: number | null) => void
  /** Ce qu'un clic sur le plan pose. */
  pose: NaturePoint
  setPose: (n: NaturePoint) => void
  poser: (x: number, y: number) => Promise<void>
  regler: (id: number, patch: Patch) => Promise<void>
  reglerVite: (id: number, patch: Patch) => void
  oter: (id: number) => Promise<void>
} {
  const [points, setPoints] = useState<PointPassage[]>([])
  const [choisi, setChoisi] = useState<number | null>(null)
  const [pose, setPose] = useState<NaturePoint>('passage')

  const relire = useCallback(async () => {
    const l = await window.jdr.passages.of(planId)
    setPoints(l)
    return l
  }, [planId])
  useEffect(() => {
    setChoisi(null)
    /* Un plan sans départ commence par lui : c'est le premier dont on a besoin. */
    void relire().then((l) => setPose(l.some((p) => p.nature === 'depart') ? 'passage' : 'depart'))
    const h = (): void => void relire()
    window.addEventListener('jdr:defait', h)
    return () => window.removeEventListener('jdr:defait', h)
  }, [relire])

  return {
    points,
    choisi,
    setChoisi,
    pose,
    setPose,
    poser: async (x, y) => {
      const p = await window.jdr.passages.add({ placeId: planId, nature: pose, x, y })
      if (!p) return
      setPoints((l) => [...l.filter((q) => q.id !== p.id), p])
      setChoisi(p.id)
      /* Le départ posé, le clic suivant pose un passage. */
      if (pose === 'depart') setPose('passage')
    },
    regler: async (id, patch) => {
      setPoints((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p)))
      const p = await window.jdr.passages.update(id, patch)
      if (p) setPoints((l) => l.map((q) => (q.id === id ? p : q)))
    },
    reglerVite: (id, patch) => setPoints((l) => l.map((p) => (p.id === id ? { ...p, ...patch } : p))),
    oter: async (id) => {
      await window.jdr.passages.remove(id)
      setPoints((l) => l.filter((p) => p.id !== id))
      setChoisi((c) => (c === id ? null : c))
    }
  }
}

/* ============================================================
   Le calque posé sur la carte
   ============================================================ */

export function CalquePassages({
  z,
  arme,
  plans
}: {
  z: ReturnType<typeof usePassages>
  /** L'outil en main : on pose, on glisse, on règle. Sinon, on regarde. */
  arme: boolean
  /** Les plans où un passage peut mener, pour nommer sa destination. */
  plans: Place[]
}): JSX.Element {
  const hote = useRef<HTMLDivElement>(null)
  const [taille, setTaille] = useState({ w: 0, h: 0 })

  useEffect(() => {
    const el = hote.current
    if (!el) return
    const ro = new ResizeObserver(() => setTaille({ w: el.offsetWidth, h: el.offsetHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* Suppr retire le point choisi. */
  useEffect(() => {
    if (!arme) return
    const h = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return
      if (z.choisi == null) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        void z.oter(z.choisi)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [arme, z])

  const fraction = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const b = hote.current!.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)),
      y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))
    }
  }

  const saisir = (e: React.PointerEvent, p: PointPassage, quoi: 'deplacer' | 'rayon'): void => {
    if (!arme || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    z.setChoisi(p.id)
    const depart = fraction(e)
    let fin: Patch = {}
    const bouge = (ev: PointerEvent): void => {
      const q = fraction(ev)
      if (quoi === 'deplacer') {
        fin = {
          x: Math.max(0, Math.min(1, p.x + q.x - depart.x)),
          y: Math.max(0, Math.min(1, p.y + q.y - depart.y))
        }
      } else {
        const dx = q.x - p.x
        const dy = ((q.y - p.y) * taille.h) / Math.max(1, taille.w)
        fin = { rayon: Math.max(0.01, Math.min(0.3, Math.hypot(dx, dy))) }
      }
      z.reglerVite(p.id, fin)
    }
    const lacher = (): void => {
      window.removeEventListener('pointermove', bouge)
      window.removeEventListener('pointerup', lacher)
      if (Object.keys(fin).length) void z.regler(p.id, fin)
    }
    window.addEventListener('pointermove', bouge)
    window.addEventListener('pointerup', lacher)
  }

  const { w, h } = taille
  const nomDe = (id: number | null): string | null => (id == null ? null : (plans.find((q) => q.id === id)?.name ?? null))
  return (
    <div
      ref={hote}
      className={`psg-calque${arme ? ' arme' : ''}`}
      onPointerDown={(e) => {
        if (!arme || e.button !== 0) return
        e.preventDefault()
        const p = fraction(e)
        if (z.choisi != null) z.setChoisi(null)
        else void z.poser(p.x, p.y)
      }}
    >
      <svg width={w} height={h} viewBox={`0 0 ${Math.max(1, w)} ${Math.max(1, h)}`}>
        {z.points.map((p) => {
          const on = arme && z.choisi === p.id
          const cx = p.x * w
          const cy = p.y * h
          if (p.nature === 'depart')
            return (
              <g key={p.id} className={`psg-point depart${on ? ' on' : ''}`} onPointerDown={(e) => saisir(e, p, 'deplacer')}>
                <circle cx={cx} cy={cy} r={11} className="pastille" />
                <path d={`M${cx - 3} ${cy + 6}V${cy - 6}l7 3-7 3`} className="drapeau" />
              </g>
            )
          const r = p.rayon * w
          return (
            <g
              key={p.id}
              className={`psg-point passage${on ? ' on' : ''}${p.versPlaceId == null ? ' orphelin' : ''}`}
              onPointerDown={(e) => saisir(e, p, 'deplacer')}
            >
              <circle cx={cx} cy={cy} r={r} className="disque" />
              {on ? <circle cx={cx + r} cy={cy} r={6} className="poignee" onPointerDown={(e) => saisir(e, p, 'rayon')} /> : null}
            </g>
          )
        })}
      </svg>
      {z.points.map((p) => (
        <span
          key={p.id}
          className={`psg-etiquette ${p.nature}`}
          style={{ left: `${p.x * 100}%`, top: `calc(${p.y * 100}% + ${p.nature === 'depart' ? 20 : 0}px)` }}
        >
          {p.nature === 'depart' ? 'Départ' : `→ ${nomDe(p.versPlaceId) ?? 'à relier'}`}
        </span>
      ))}
    </div>
  )
}

/* ============================================================
   Le volet : le point choisi, sinon la liste
   ============================================================ */

export function VoletPassages({
  z,
  plan,
  plans,
  onChoisir
}: {
  z: ReturnType<typeof usePassages>
  /** Le plan qui porte ces points. */
  plan: Place
  /** Les plans où un passage peut mener (celui-ci compris : il est écarté ici). */
  plans: Place[]
  /** Choisir un point de la liste ; absent, il s'ouvre ici même. */
  onChoisir?: (id: number) => void
}): JSX.Element {
  const point = z.points.find((p) => p.id === z.choisi) ?? null
  const ailleurs = plans.filter((q) => q.id !== plan.id)
  const nomDe = (id: number | null): string | null => (id == null ? null : (plans.find((q) => q.id === id)?.name ?? null))
  const depart = z.points.find((p) => p.nature === 'depart')
  const passages = z.points.filter((p) => p.nature === 'passage')

  if (!point)
    return (
      <div className="snd-volet psg-volet">
        <header>
          <span className="eyebrow">Départ et passages</span>
          <h3>{depart ? 'Départ posé' : 'Pas encore de départ'}</h3>
        </header>
        <div className="snd-seg snd-seg-plein" role="radiogroup" aria-label="Ce qu’un clic pose">
          <button className={z.pose === 'depart' ? 'on' : ''} onClick={() => z.setPose('depart')}>
            {depart ? 'Déplacer le départ' : 'Poser le départ'}
          </button>
          <button className={z.pose === 'passage' ? 'on' : ''} onClick={() => z.setPose('passage')}>
            Poser un passage
          </button>
        </div>
        <p className="snd-aide">
          Le <b>départ</b> est l’endroit où le Paravent pose les joueurs qui arrivent sur ce plan. Un <b>passage</b> mène
          à un autre plan : quand un joueur y amène son pion, son téléphone lui demande s’il veut y aller. Il passe
          aussitôt, et tu es prévenu.
        </p>
        {depart ? (
          <button className="psg-ligne" onClick={() => (onChoisir ? onChoisir(depart.id) : z.setChoisi(depart.id))}>
            <b>Départ</b>
            <span>où arrivent les joueurs</span>
          </button>
        ) : null}
        {passages.map((p) => (
          <button key={p.id} className="psg-ligne" onClick={() => (onChoisir ? onChoisir(p.id) : z.setChoisi(p.id))}>
            <b>→ {nomDe(p.versPlaceId) ?? 'Passage à relier'}</b>
            <span>{p.versPlaceId != null ? questionDuPassage(p, plan.name, nomDe(p.versPlaceId) ?? '') : 'choisis où il mène'}</span>
          </button>
        ))}
      </div>
    )

  if (point.nature === 'depart')
    return (
      <div className="snd-volet psg-volet">
        <header>
          <span className="snd-pastille">point de départ</span>
          <h3>Départ de {plan.name}</h3>
        </header>
        <p className="snd-aide">
          Au Paravent, « Au départ » pose ici un joueur, et « Tout le groupe au départ » les range en cercle autour.
          Un joueur qui arrive d’un autre plan sans passage de retour arrive aussi ici. Glisse le drapeau pour le déplacer.
        </p>
        <div className="snd-pied">
          <button className="btn btn-sm btn-ghost btn-danger" title="Retirer le départ — Suppr" onClick={() => void z.oter(point.id)}>
            <IconTrash />
            Retirer
          </button>
        </div>
      </div>
    )

  const vers = nomDe(point.versPlaceId)
  const deduite = vers ? questionDuPassage({ ...point, question: '' }, plan.name, vers) : ''
  return (
    <div className="snd-volet psg-volet">
      <header>
        <span className="snd-pastille">passage</span>
        <h3>{vers ? `Vers ${vers}` : 'Passage à relier'}</h3>
      </header>
      <div className="field">
        <label htmlFor="psg-vers">Mène à</label>
        <select
          id="psg-vers"
          value={point.versPlaceId ?? ''}
          onChange={(e) => void z.regler(point.id, { versPlaceId: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">— Choisir un plan —</option>
          {ailleurs.map((q) => (
            <option key={q.id} value={q.id}>
              {q.name}
            </option>
          ))}
        </select>
        {vers ? (
          <span className="snd-aide">
            Le joueur arrive sur le passage de {vers} qui revient ici ; s’il n’y en a pas, au départ de {vers}.
          </span>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="psg-question">Question au joueur</label>
        <input
          key={point.id}
          id="psg-question"
          type="text"
          maxLength={120}
          placeholder={deduite || 'Descendre ?'}
          defaultValue={point.question}
          onBlur={(e) => e.target.value !== point.question && void z.regler(point.id, { question: e.target.value })}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
        />
        <span className="snd-aide">Laisse vide : « {deduite || 'Aller à … ?'} », déduite des deux plans.</span>
      </div>
      <Curseur
        label="Rayon"
        value={point.rayon * 100}
        min={1}
        max={30}
        step={0.5}
        decimales={1}
        unite=" %"
        onChange={(v) => void z.regler(point.id, { rayon: v / 100 })}
      />
      <div className="snd-pied">
        <button className="btn btn-sm btn-ghost btn-danger" title="Retirer ce passage — Suppr" onClick={() => void z.oter(point.id)}>
          <IconTrash />
          Retirer
        </button>
        <span className="snd-aide">
          Invisible des joueurs. <b>Échap</b> ou un clic à côté le lâche.
        </span>
      </div>
    </div>
  )
}
