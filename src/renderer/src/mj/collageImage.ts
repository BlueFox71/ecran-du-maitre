import { useEffect, useRef, useState } from 'react'
import { useStore } from './store'

/**
 * Ctrl+V pose l'image du presse-papiers (une capture d'écran, une image
 * copiée d'une page) : elle est enregistrée dans la bibliothèque, au nom
 * donné, et `onImage` reçoit son id.
 *
 * Le collage écoute la fenêtre tant que `actif` ; un champ de texte garde
 * Ctrl+V pour lui quand le presse-papiers porte aussi du texte brut — une
 * image copiée d'un navigateur n'en porte pas, elle se colle même depuis le
 * champ du nom.
 *
 * `dossier` : où ranger l'image ; `null`, le dossier de la séance ouverte.
 * Rend vrai pendant l'enregistrement.
 */
export function useCollageImage({
  actif,
  nom,
  dossier,
  onImage
}: {
  actif: boolean
  nom: string
  dossier: string | null
  onImage: (id: number) => void
}): boolean {
  const [colle, setColle] = useState(false)
  const dernier = useRef({ nom, dossier, onImage })
  dernier.current = { nom, dossier, onImage }

  useEffect(() => {
    if (!actif) return
    const coller = (e: ClipboardEvent): void => {
      const items = [...(e.clipboardData?.items ?? [])]
      const image = items.find((x) => x.kind === 'file' && x.type.startsWith('image/'))
      if (!image) return
      const el = e.target as HTMLElement | null
      const champ = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
      if (champ && items.some((x) => x.kind === 'string' && x.type === 'text/plain')) return
      const fichier = image.getAsFile()
      if (!fichier) return
      e.preventDefault()
      const ext = '.' + (fichier.type.split('/')[1] ?? 'png').replace('jpeg', 'jpg')
      const st = useStore.getState()
      const ou = dernier.current.dossier ?? (st.toutLaCampagne ? '' : (st.session?.folderRel ?? ''))
      setColle(true)
      void (async () => {
        try {
          const octets = new Uint8Array(await fichier.arrayBuffer())
          const fait = await window.jdr.items.collerImage(ou, dernier.current.nom || 'Image collée', octets, ext)
          await useStore.getState().refreshLibrary()
          if (fait) dernier.current.onImage(fait.id)
        } catch (err) {
          useStore.getState().toast('L’image collée n’a pas pu être enregistrée', true, String(err))
        } finally {
          setColle(false)
        }
      })()
    }
    window.addEventListener('paste', coller)
    return () => window.removeEventListener('paste', coller)
  }, [actif])

  return colle
}
