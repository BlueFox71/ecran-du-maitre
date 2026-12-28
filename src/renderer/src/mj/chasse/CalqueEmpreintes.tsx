/**
 * Les empreintes UV, posées depuis le plan du lieu (bloc « Lampe UV » de
 * l'onglet Objets et PNJ).
 *
 * On choisit une image — dans la galerie livrée ou dans la bibliothèque —, et
 * chaque clic sur le plan pose une empreinte. Elles ne se voient jamais chez
 * les joueurs tant que le MJ ne les a pas révélées au faisceau d'une lampe UV.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { styleMiroir, type EmpreinteMj } from '@shared/empreintes'
import { ChoixDansArbre } from '../components/ChoixDansArbre'
import { IconImage, IconTrash } from '../components/Icons'

type Galerie = { fichier: string; url: string }[]
/** L'image que le prochain clic pose : un fichier de la galerie, ou un document de la bibliothèque. */
export type ImagePosee = { fichier: string; url: string } | { itemId: number } | null

export function useEmpreintes(planId: number): {
  liste: EmpreinteMj[]
  galerie: Galerie
  image: ImagePosee
  setImage: (i: ImagePosee) => void
  choisie: number | null
  setChoisie: (id: number | null) => void
  poser: (x: number, y: number) => Promise<void>
  deplacer: (id: number, x: number, y: number) => Promise<void>
  deplacerVite: (id: number, x: number, y: number) => void
  pivoter: (id: number, rotation: number) => Promise<void>
  pivoterVite: (id: number, rotation: number) => void
  retourner: (id: number, miroir: boolean) => Promise<void>
  changerImage: (id: number, i: ImagePosee) => Promise<void>
  oter: (id: number) => Promise<void>
} {
  const [liste, setListe] = useState<EmpreinteMj[]>([])
  const [galerie, setGalerie] = useState<Galerie>([])
  const [image, setImage] = useState<ImagePosee>(null)
  const [choisie, setChoisie] = useState<number | null>(null)

  const relire = useCallback(async () => setListe(await window.jdr.empreintes.duLieu(planId)), [planId])
  useEffect(() => {
    setChoisie(null)
    void relire()
    const h = (): void => void relire()
    window.addEventListener('jdr:defait', h)
    const off = window.jdr.empreintes.onAttente(h)
    return () => {
      window.removeEventListener('jdr:defait', h)
      off()
    }
  }, [relire])
  useEffect(() => {
    void window.jdr.empreintes.galerie().then(setGalerie)
  }, [])

  const itemDe = async (i: ImagePosee): Promise<number | null> =>
    !i ? null : 'itemId' in i ? i.itemId : window.jdr.empreintes.adopter(i.fichier)

  return {
    liste,
    galerie,
    image,
    setImage,
    choisie,
    setChoisie,
    poser: async (x, y) => {
      const imageItemId = await itemDe(image)
      if (imageItemId == null) return
      const e = await window.jdr.empreintes.add({ placeId: planId, x, y, imageItemId })
      await relire()
      setChoisie(e.id)
    },
    deplacer: async (id, x, y) => {
      await window.jdr.empreintes.update(id, { x, y })
      await relire()
    },
    deplacerVite: (id, x, y) => setListe((l) => l.map((e) => (e.id === id ? { ...e, x, y } : e))),
    pivoter: async (id, rotation) => {
      await window.jdr.empreintes.update(id, { rotation })
      await relire()
    },
    pivoterVite: (id, rotation) => setListe((l) => l.map((e) => (e.id === id ? { ...e, rotation } : e))),
    retourner: async (id, miroir) => {
      await window.jdr.empreintes.update(id, { miroir })
      await relire()
    },
    changerImage: async (id, i) => {
      const imageItemId = await itemDe(i)
      if (imageItemId == null) return
      await window.jdr.empreintes.update(id, { imageItemId })
      await relire()
    },
    oter: async (id) => {
      await window.jdr.empreintes.remove(id)
      setChoisie((c) => (c === id ? null : c))
      await relire()
    }
  }
}

const ETAT = { cache: 'cachée', flou: 'floue', net: 'nette' } as const

/* ============================================================
   Le calque posé sur la carte
   ============================================================ */

export function CalqueEmpreintes({
  z,
  arme,
  /** La largeur du plan en mètres, pour dessiner l'empreinte à sa taille. */
  metres
}: {
  z: ReturnType<typeof useEmpreintes>
  arme: boolean
  metres: number
}): JSX.Element {
  const hote = useRef<HTMLDivElement>(null)

  /* Suppr retire l'empreinte choisie. */
  useEffect(() => {
    if (!arme) return
    const h = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return
      if (z.choisie == null) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        void z.oter(z.choisie)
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

  const saisir = (ev: React.PointerEvent, e: EmpreinteMj): void => {
    if (!arme || ev.button !== 0) return
    ev.preventDefault()
    ev.stopPropagation()
    z.setChoisie(e.id)
    const depart = fraction(ev)
    let fin: { x: number; y: number } | null = null
    const bouge = (p: PointerEvent): void => {
      const q = fraction(p)
      fin = {
        x: Math.max(0, Math.min(1, e.x + q.x - depart.x)),
        y: Math.max(0, Math.min(1, e.y + q.y - depart.y))
      }
      z.deplacerVite(e.id, fin.x, fin.y)
    }
    const lacher = (): void => {
      window.removeEventListener('pointermove', bouge)
      window.removeEventListener('pointerup', lacher)
      if (fin) void z.deplacer(e.id, fin.x, fin.y)
    }
    window.addEventListener('pointermove', bouge)
    window.addEventListener('pointerup', lacher)
  }

  /* La poignée ronde tourne l'empreinte autour de son centre ; Maj : par pas de 15°. */
  const tourner = (ev: React.PointerEvent, e: EmpreinteMj): void => {
    if (!arme || ev.button !== 0) return
    ev.preventDefault()
    ev.stopPropagation()
    const b = (ev.currentTarget as HTMLElement).closest('.uv-point')!.getBoundingClientRect()
    const cx = b.left + b.width / 2
    const cy = b.top + b.height / 2
    const angle = (p: { clientX: number; clientY: number }): number =>
      (Math.atan2(p.clientX - cx, cy - p.clientY) * 180) / Math.PI
    const ecart = e.rotation - angle(ev)
    let fin: number | null = null
    const bouge = (p: PointerEvent): void => {
      const pas = p.shiftKey ? 15 : 1
      fin = (Math.round((angle(p) + ecart) / pas) * pas + 720) % 360
      z.pivoterVite(e.id, fin)
    }
    const lacher = (): void => {
      window.removeEventListener('pointermove', bouge)
      window.removeEventListener('pointerup', lacher)
      if (fin != null) void z.pivoter(e.id, fin)
    }
    window.addEventListener('pointermove', bouge)
    window.addEventListener('pointerup', lacher)
  }

  /* Au moins 28 px à l'écran : une empreinte de 60 cm sur un grand terrain serait un point. */
  const cote = `max(28px, ${(60 / Math.max(1, metres * 100)) * 100}%)`
  return (
    <div
      ref={hote}
      className={`uv-calque${arme ? ' arme' : ''}`}
      onPointerDown={(ev) => {
        if (!arme || ev.button !== 0) return
        ev.preventDefault()
        const p = fraction(ev)
        if (z.choisie != null) z.setChoisie(null)
        else void z.poser(p.x, p.y)
      }}
    >
      {z.liste.map((e) => (
        <div
          key={e.id}
          className={`uv-point uv-${e.etat}${arme && z.choisie === e.id ? ' on' : ''}`}
          style={{ left: `${e.x * 100}%`, top: `${e.y * 100}%`, width: cote }}
          title={`Empreinte ${ETAT[e.etat]} — ${e.piece}`}
          onPointerDown={(ev) => saisir(ev, e)}
        >
          {e.url ? (
            <img
              src={e.url}
              alt=""
              draggable={false}
              style={{ transform: `rotate(${e.rotation}deg)${e.miroir ? ' scaleX(-1)' : ''}` }}
            />
          ) : (
            <span className="uv-sans-image" />
          )}
          <span className="uv-pastille">{ETAT[e.etat]}</span>
          {arme && z.choisie === e.id ? (
            <span className="uv-pivot" style={{ transform: `rotate(${e.rotation}deg)` }}>
              <span
                className="uv-poignee"
                title="Tire pour pivoter — Maj : par 15°"
                onPointerDown={(ev) => tourner(ev, e)}
              />
            </span>
          ) : null}
        </div>
      ))}
    </div>
  )
}

/* ============================================================
   Le choix de l'image : la galerie livrée, ou la bibliothèque
   ============================================================ */

export function ChoixImageUv({
  galerie,
  courante,
  onChoisir
}: {
  galerie: Galerie
  courante: ImagePosee
  onChoisir: (i: ImagePosee) => void
}): JSX.Element {
  const [biblio, setBiblio] = useState(false)
  return (
    <div className="uv-galerie">
      {galerie.length ? (
        galerie.map((g) => (
          <button
            key={g.fichier}
            className={`uv-galerie-image${courante && 'fichier' in courante && courante.fichier === g.fichier ? ' on' : ''}`}
            title={g.fichier.replace(/\.[a-z]+$/i, '')}
            onClick={() => onChoisir(g)}
          >
            <img src={g.url} alt="" draggable={false} />
          </button>
        ))
      ) : (
        <p className="snd-aide">Aucune image livrée — prends-en une dans la bibliothèque.</p>
      )}
      <button
        className={`btn btn-sm${courante && 'itemId' in courante ? ' btn-brass' : ''}`}
        onClick={() => setBiblio(true)}
      >
        <IconImage />
        Choisir dans la bibliothèque…
      </button>
      {biblio ? (
        <ChoixDansArbre
          titre="Image d’empreinte"
          icone={<IconImage />}
          kinds={['image']}
          rendu="vignettes"
          courant={courante && 'itemId' in courante ? courante.itemId : null}
          sansLibelle="Pas d’image"
          onPick={(id) => {
            setBiblio(false)
            if (id != null) onChoisir({ itemId: id })
          }}
          onClose={() => setBiblio(false)}
        />
      ) : null}
    </div>
  )
}

/* ============================================================
   Le volet : l'empreinte choisie, sinon ce qu'un clic pose
   ============================================================ */

export function VoletEmpreintes({
  z,
  onFini
}: {
  z: ReturnType<typeof useEmpreintes>
  onFini: () => void
}): JSX.Element {
  const e = z.liste.find((q) => q.id === z.choisie) ?? null
  if (e)
    return (
      <div className="snd-volet uv-volet-edition">
        <header>
          <span className="snd-pastille">empreinte UV · {ETAT[e.etat]}</span>
          <h3>{e.piece}</h3>
        </header>
        {e.url ? <img className="uv-apercu" src={e.url} alt="" style={styleMiroir(e.miroir)} /> : null}
        <span className="eyebrow">Orientation · {Math.round(e.rotation) % 360}°</span>
        <div className="uv-orientation">
          <button className="btn btn-sm" title="Pivoter de 15° vers la gauche" onClick={() => void z.pivoter(e.id, e.rotation - 15)}>
            −15°
          </button>
          <button className="btn btn-sm" title="Pivoter de 15° vers la droite" onClick={() => void z.pivoter(e.id, e.rotation + 15)}>
            +15°
          </button>
          <button
            className={`btn btn-sm${e.miroir ? ' btn-brass' : ''}`}
            aria-pressed={e.miroir}
            title="Retourner l’empreinte : une main gauche devient une main droite"
            onClick={() => void z.retourner(e.id, !e.miroir)}
          >
            Miroir
          </button>
          <button className="btn btn-sm btn-ghost" disabled={!e.rotation} onClick={() => void z.pivoter(e.id, 0)}>
            Remettre droite
          </button>
        </div>
        <span className="eyebrow">Changer l’image</span>
        <ChoixImageUv galerie={z.galerie} courante={null} onChoisir={(i) => void z.changerImage(e.id, i)} />
        <div className="snd-pied">
          <button className="btn btn-sm btn-ghost" onClick={() => z.setChoisie(null)}>
            Poser d’autres empreintes
          </button>
          <button
            className="btn btn-sm btn-ghost btn-danger"
            title="Retirer l’empreinte — Suppr"
            onClick={() => void z.oter(e.id)}
          >
            <IconTrash />
            Retirer
          </button>
        </div>
      </div>
    )
  return (
    <div className="snd-volet uv-volet-edition">
      <header>
        <span className="eyebrow">Lampe UV</span>
        <h3>
          {z.liste.length
            ? `${z.liste.length} empreinte${z.liste.length > 1 ? 's' : ''} dans ce plan`
            : 'Aucune empreinte'}
        </h3>
      </header>
      <span className="eyebrow">L’image que le clic pose</span>
      <ChoixImageUv galerie={z.galerie} courante={z.image} onChoisir={z.setImage} />
      <p className="snd-aide">
        {z.image
          ? 'Clique sur le plan pour poser une empreinte · glisse pour la déplacer, tire sa poignée ronde pour la pivoter · Suppr retire.'
          : 'Choisis d’abord une image.'}{' '}
        Les joueurs ne la voient qu’au faisceau d’une lampe UV, et seulement si tu la révèles.
      </p>
      <div className="snd-pied">
        <button className="btn btn-sm btn-brass" onClick={onFini}>
          Terminé
        </button>
      </div>
    </div>
  )
}
