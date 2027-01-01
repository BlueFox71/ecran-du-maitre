import { useEffect, useState } from 'react'
import type { DisplayState } from '@shared/types'
// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// import { DECOMPTE_MS, phaseNouvelAn } from './nouvelAn'
// import { FeuDArtifice } from './FeuDArtifice'
// import { creneauDesPhotos } from '@shared/photosDecompte'

const deuxChiffres = (n: number): string => String(n).padStart(2, '0')

// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// /** Le 31 décembre ou le 1er janvier : la seconde compte, le décompte guette. */
// const jourDuReveillon = (d: Date): boolean =>
  // (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1)

/*
 * Ce que l'heure met sur l'écran de la table : l'horloge en haut à droite, et
 * le soir du 31 le décompte du Nouvel An. Par-dessus tout, voile noir compris,
 * comme l'encart.
 *
 * Un seul tic, calé sur la seconde (ou la minute) qui vient : l'horloge ne
 * prend pas de retard au fil d'une longue séance, et le décompte tombe juste.
 */
export function CoinDeTable({
  horloge
  // nouvelAn,
  // onFermerVoeux
}: {
  horloge?: DisplayState['horloge']
  // EN COMMENTAIRE — décompte de minuit (Nouvel An)
  // nouvelAn?: DisplayState['nouvelAn']
  // /** Côté MJ : fermer « Bonne année ! » : lui seul le fait. */
  // onFermerVoeux?: (cible: number) => void
}): JSX.Element | null {
  const [maintenant, setMaintenant] = useState(() => Date.now())
  // EN COMMENTAIRE — décompte de minuit (Nouvel An)
  // const p = nouvelAn ? phaseNouvelAn(nouvelAn, maintenant) : { phase: 'rien' as const }

  /* À la seconde : quand on la montre, quand le décompte joue ou peut jouer. */
  const alaSeconde =
    (horloge?.on && horloge.secondes) // ||
    // p.phase !== 'rien' ||
    // (nouvelAn?.essai != null && nouvelAn.essai > maintenant) ||
    // (!!nouvelAn?.on && jourDuReveillon(new Date(maintenant)))
  const actif = !!horloge?.on // || !!nouvelAn

  // EN COMMENTAIRE — décompte de minuit (Nouvel An)
  // const photos = nouvelAn?.photos ?? []
  // /* La musique de minuit s'est tue : le feu d'artifice s'éteint, les photos défilent. */
  // const suite = p.phase === 'bonneAnnee' && p.suite !== null && maintenant >= p.suite ? p.suite : null
  // /* Les photos ne changent pas à la seconde : le décompte est partagé entre elles,
     // et le défilé d'après garde ce même pas, en boucle. */
  // const debutPhotos = p.phase === 'decompte' ? p.cible - DECOMPTE_MS : suite
  // const creneau =
    // debutPhotos === null ? null : creneauDesPhotos(photos.length, DECOMPTE_MS, maintenant - debutPhotos)
  // const photoSuivante =
    // debutPhotos !== null && creneau && (suite !== null || creneau.index < photos.length)
      // ? debutPhotos + (creneau.index + 1) * creneau.dureeMs
      // : null
  // /* Le feu d'artifice s'éteint en fondu (CSS), puis s'en va : il ne tourne pas pour rien. */
  // const feuEteint = suite !== null && maintenant >= suite + FONDU_FEU_MS

  useEffect(() => {
    if (!actif) return
    const d = new Date()
    const reste = alaSeconde
      ? 1000 - d.getMilliseconds()
      : (60 - d.getSeconds()) * 1000 - d.getMilliseconds()
    // if (photoSuivante !== null) reste = Math.min(reste, Math.max(0, photoSuivante - d.getTime()))
    const t = setTimeout(() => setMaintenant(Date.now()), reste + 15)
    return () => clearTimeout(t)
  }, [actif, alaSeconde, maintenant /* , photoSuivante */])

  /* Un réglage qui change (un essai lancé) se voit tout de suite. */
  useEffect(() => setMaintenant(Date.now()), [horloge?.on, horloge?.secondes /* , nouvelAn?.essai */])

  const d = new Date(maintenant)
  const hm = `${deuxChiffres(d.getHours())}:${deuxChiffres(d.getMinutes())}`
  const hms = `${hm}:${deuxChiffres(d.getSeconds())}`

  // EN COMMENTAIRE — décompte de minuit (Nouvel An)
  // /* Le groupe d'avant reste le temps de son fondu (0,5 s, en CSS). */
  // const groupes = creneau
    // ? [creneau.index - 1, creneau.index]
        // .filter((i) => i >= 0 && i < photos.length)
        // .map((i) => ({ i, photos: photos[i] }))
    // : []
  // const autour = creneau ? <PhotosAutour groupes={groupes} dureeMs={creneau.dureeMs} /> : null

  // if (p.phase === 'decompte') {
    // return (
      // <div className={`na-voile${groupes.length ? ' na-avec-photos' : ''}`} aria-live="assertive">
        // <CielDuReveillon />
        // <Prechargees photos={photos} />
        // {autour}
        // {/* Les trois dernières : plus grosses, plus vives. */}
        // <span key={p.reste} className={`na-chiffre${p.reste <= 3 ? ' na-fin' : ''}`}>
          // {p.reste}
        // </span>
      // </div>
    // )
  // }
  // if (p.phase === 'bonneAnnee')
    // return (
      // <div className={`na-voile na-voeux${suite !== null ? ' na-suite' : ''}`}>
        // <CielDuReveillon />
        // <Prechargees photos={photos} />
        // {feuEteint ? null : (
          // <div className={`na-feux${suite !== null ? ' na-feux-fin' : ''}`}>
            // <FeuDArtifice />
          // </div>
        // )}
        // {suite !== null && creneau ? <TasDePhotos photos={photos} jusquA={creneau.index} /> : null}
        // <div className="na-bonne-annee">
          // Bonne année !
          // {/* Le minuit d'un essai tombe n'importe quel jour : c'est l'an qui vient. */}
          // <span className="na-annee">{new Date(p.cible - 1).getFullYear() + 1}</span>
        // </div>
        // {onFermerVoeux ? (
          // <button
            // type="button"
            // className="na-fermer"
            // onClick={() => onFermerVoeux(p.cible)}
            // title="Retirer « Bonne année ! » de l’écran des joueurs"
          // >
            // Fermer
          // </button>
        // ) : null}
      // </div>
    // )
  // if (p.phase === 'avance')
    // return (
      // <>
        // <Prechargees photos={photos} />
        // <time className="horloge-table en-avant" aria-label="Heure">
          // {hms}
        // </time>
      // </>
    // )
  if (!horloge?.on) return null
  return (
    <time className="horloge-table" aria-label="Heure">
      {horloge.secondes ? hms : hm}
    </time>
  )
}

// EN COMMENTAIRE — décompte de minuit (Nouvel An)
// /* Les étoiles du ciel : tirées une fois, les mêmes chez la table et chez le MJ. */
// const ETOILES = Array.from({ length: 90 }, (_, i) => {
  // /* Un hasard fixé par l'indice : le ciel ne change pas d'une seconde à l'autre. */
  // const h = (n: number): number => {
    // const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453
    // return x - Math.floor(x)
  // }
  // return {
    // x: h(1) * 100,
    // y: h(2) * 78,
    // taille: 0.08 + h(3) * 0.16,
    // delai: h(4) * 4,
    // duree: 2 + h(5) * 3
  // }
// })

// /** Le fond du décompte : un ciel de nuit qui remplace ce qu'on montrait. */
// function CielDuReveillon(): JSX.Element {
  // return (
    // <div className="na-ciel" aria-hidden="true">
      // {ETOILES.map((e, i) => (
        // <span
          // key={i}
          // className="na-etoile"
          // style={{
            // left: `${e.x}%`,
            // top: `${e.y}%`,
            // width: `${e.taille}em`,
            // height: `${e.taille}em`,
            // animationDelay: `${e.delai}s`,
            // animationDuration: `${e.duree}s`
          // }}
        // />
      // ))}
    // </div>
  // )
// }

// /*
 // * Les photos du décompte, chargées et décodées d'avance, cachées : à leur
 // * seconde, elles s'affichent sans le moindre retard. Les grandes photos d'un
 // * téléphone mettent plus d'une seconde à arriver.
 // */
// function Prechargees({ photos }: { photos: string[][] }): JSX.Element | null {
  // if (!photos.length) return null
  // return (
    // <div className="na-prechargees" aria-hidden="true">
      // {photos.flat().map((src) => (
        // <img key={src} src={src} alt="" decoding="sync" />
      // ))}
    // </div>
  // )
// }

// /**
 // * Les places du tas : l'écran coupé en 5 × 3 cases, visitées dans un ordre
 // * mêlé — l'écran se remplit partout, sans trou ni paquet.
 // */
// const COLONNES = 5
// const LIGNES = 3
// const ORDRE_DES_CASES = [7, 0, 13, 4, 10, 2, 14, 6, 9, 1, 12, 5, 11, 3, 8]

// /**
 // * Après la musique de minuit, les photos tombent une à une, en tirages à bord
 // * blanc, et s'entassent sans jamais disparaître, partout sur l'écran ;
 // * « Bonne année ! » reste par-dessus. Le tas reprend la liste au début une
 // * fois au bout : la photo qui revient chasse son ancien tirage, qui s'efface
 // * en fondu pendant qu'elle tombe — jamais deux fois la même à l'écran. Chaque
 // * tirage garde sa place et son angle, tirés de son rang.
 // */
// function TasDePhotos({ photos, jusquA }: { photos: string[][]; jusquA: number }): JSX.Element {
  // const une = photos.flat()
  // /* Un tour complet, plus l'ancien tirage de la dernière tombée, qui s'efface. */
  // const tirages: { k: number; src: string; part: boolean }[] = []
  // for (let k = Math.max(0, jusquA - une.length); k <= jusquA; k++)
    // tirages.push({ k, src: une[k % une.length], part: k + une.length <= jusquA })
  // return (
    // <div className="na-tas" aria-hidden="true">
      // {tirages.map(({ k, src, part }) => {
        // /* Un hasard fixé par le rang : le tas ne bouge pas d'un rendu à l'autre. */
        // const h = (n: number): number => {
          // const x = Math.sin(k * 91.7 + n * 47.3) * 43758.5453
          // return x - Math.floor(x)
        // }
        // const tour = Math.floor(k / ORDRE_DES_CASES.length)
        // const caseN = ORDRE_DES_CASES[(k + tour * 4) % ORDRE_DES_CASES.length]
        // const col = caseN % COLONNES
        // const lig = Math.floor(caseN / COLONNES)
        // /* Le centre de la case, bougé d'un peu : du bord à bord, sans sortir. */
        // const x = 10 + ((col + 0.15 + h(1) * 0.7) / COLONNES) * 80
        // const y = 14 + ((lig + 0.15 + h(2) * 0.7) / LIGNES) * 72
        // return (
          // <img
            // key={k}
            // src={src}
            // alt=""
            // draggable={false}
            // className={`na-tirage${part ? ' na-tirage-part' : ''}`}
            // style={
              // {
                // left: `${x}%`,
                // top: `${y}%`,
                // '--na-angle': `${(h(3) - 0.5) * 24}deg`
              // } as React.CSSProperties
            // }
          // />
        // )
      // })}
    // </div>
  // )
// }

// /** Le feu d'artifice s'éteint en deux secondes, une fois la musique finie. */
// const FONDU_FEU_MS = 2_000

// /** Les photos de part et d'autre du milieu : le chiffre, ou « Bonne année ! ». */
// function PhotosAutour({
  // groupes,
  // dureeMs
// }: {
  // groupes: { i: number; photos: string[] }[]
  // dureeMs: number
// }): JSX.Element {
  // return (
    // <>
      // {groupes.map((g) => (
        // <div key={`p${g.i}`} className="na-photos" style={{ '--na-duree': `${dureeMs}ms` } as React.CSSProperties}>
          // {cotes(g.photos, g.i).map((cote, i) => (
            // <div key={i} className="na-cote">
              // {cote.map((src) => (
                // <img key={src} src={src} alt="" draggable={false} />
              // ))}
            // </div>
          // ))}
        // </div>
      // ))}
    // </>
  // )
// }

// /**
 // * Gauche et droite du chiffre : deux photos, une de chaque côté ; une seule,
 // * elle change de côté d'une seconde à l'autre ; davantage, moitié-moitié.
 // */
// function cotes(photos: string[], rang: number): [string[], string[]] {
  // if (photos.length === 1) return rang % 2 ? [[], photos] : [photos, []]
  // const moitie = Math.ceil(photos.length / 2)
  // return [photos.slice(0, moitie), photos.slice(moitie)]
// }
