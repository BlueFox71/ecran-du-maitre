/**
 * L'image d'illustration d'une fiche — une lumière, un son posé.
 *
 * Elle ne sert qu'au MJ : reconnaître d'un coup d'œil le lustre du salon ou
 * la radio qui grésille. Rien ne part vers l'écran ni les téléphones. L'image
 * est un fichier de la bibliothèque, choisi comme celle d'un objet.
 *
 * Deux allures : `ligne`, une vignette dans une barre horizontale (la barre
 * d'une lampe) ; `bloc`, l'image en largeur dans un volet (la fiche d'un son).
 */
import { useState } from 'react'
import { itemById, useStore } from '../store'
import { useCollageImage } from '../collageImage'
import { ChoixDansArbre } from './ChoixDansArbre'
import { IconClose, IconImage } from './Icons'

export function IllustrationFiche({
  imageItemId,
  nom,
  allure,
  collerAuClavier = false,
  dossierCollage = null,
  onChanger
}: {
  imageItemId: number | null
  /** Ce que la fiche illustre, pour le titre du choix. */
  nom: string
  allure: 'ligne' | 'bloc'
  /**
   * Ctrl+V pose l'image du presse-papiers (une capture d'écran…) : elle est
   * enregistrée dans le dossier de la séance, au nom de la fiche.
   */
  collerAuClavier?: boolean
  /** Où ranger l'image collée ; à défaut, le dossier de la séance ouverte. */
  dossierCollage?: string | null
  onChanger: (id: number | null) => void
}): JSX.Element {
  const s = useStore()
  const [choisir, setChoisir] = useState(false)
  const img = itemById(s.allItems, imageItemId)
  const src = img ? (img.poster ?? img.url) : null
  /* Ctrl+V : la même mécanique que la fiche d'une compétence. */
  const colle = useCollageImage({
    actif: collerAuClavier,
    nom,
    dossier: dossierCollage,
    onImage: onChanger
  })

  return (
    <div className={`illu-fiche illu-${allure}${src ? ' a-image' : ''}`}>
      <button
        className="illu-vignette"
        title={
          (src ? 'Changer l’image' : 'Ajouter une image — pour toi seul, les joueurs ne la voient pas') +
          (collerAuClavier ? ' · Ctrl+V colle une capture' : '')
        }
        disabled={colle}
        aria-label={src ? `Changer l’image de ${nom}` : `Ajouter une image à ${nom}`}
        onClick={() => setChoisir(true)}
      >
        {src ? (
          <img src={src} alt="" draggable={false} />
        ) : (
          <>
            <IconImage />
            <span>
              {colle
                ? 'Collage…'
                : allure === 'bloc'
                  ? collerAuClavier
                    ? 'Ajouter une image — ou Ctrl+V'
                    : 'Ajouter une image'
                  : 'Image'}
            </span>
          </>
        )}
      </button>
      {src ? (
        <button
          className="illu-retirer"
          title="Retirer l’image — le fichier reste dans la bibliothèque"
          aria-label={`Retirer l’image de ${nom}`}
          onClick={() => onChanger(null)}
        >
          <IconClose />
        </button>
      ) : null}

      {choisir ? (
        <ChoixDansArbre
          titre={`Image — ${nom}`}
          icone={<IconImage />}
          kinds={['image']}
          rendu="vignettes"
          courant={imageItemId}
          sansLibelle="Pas d’image"
          onPick={(id) => {
            setChoisir(false)
            onChanger(id)
          }}
          onClose={() => setChoisir(false)}
        />
      ) : null}
    </div>
  )
}
