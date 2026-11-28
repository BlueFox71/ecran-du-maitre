/**
 * Découpe les planches d'empreintes UV (docs/empreintes/planches) en images de
 * la galerie livrée (resources/empreintes).
 *
 *   npx vite-node outils/empreintes/decouper.ts
 *
 * Chaque planche est une grille de cases carrées sur fond noir. La case n'est
 * pas rognée : l'app dessine toute empreinte en carré de 60 cm, et c'est la
 * case qui donne l'échelle (une main en occupe un tiers). La clarté devient
 * l'opacité, comme les toiles d'araignée de la construction.
 * Ajouter une planche = ajouter une entrée à PLANCHES, puis relancer.
 */
import { PNG } from 'pngjs'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { lumiereEnAlpha } from '../../src/shared/constructionAssets'

const RACINE = join(__dirname, '..', '..')
const SOURCES = join(RACINE, 'docs', 'empreintes', 'planches')
const GALERIE = join(RACINE, 'resources', 'empreintes')

/** Le noir d'une image générée n'est jamais tout à fait noir : en dessous, c'est du fond. */
const SEUIL = 14

interface Planche {
  fichier: string
  cols: number
  rows: number
  /** Le nom de chaque case, dans l'ordre de lecture ; `null` : case laissée vide. */
  noms: (string | null)[]
}

const PLANCHES: Planche[] = [
  {
    fichier: 'uv 1.png',
    cols: 3,
    rows: 2,
    noms: ['Main ouverte', 'Main qui glisse', 'Main d’enfant', 'Deux mains', 'Ongles qui raclent', 'Doigts sur une poignée']
  },
  {
    fichier: 'uv 2.png',
    cols: 3,
    rows: 2,
    noms: ['Pied nu', 'Pied d’enfant', 'Semelle de chaussure', 'Talon aiguille', 'Petits pas', 'Semelle qui dérape']
  },
  {
    fichier: 'uv 3.png',
    cols: 3,
    rows: 2,
    noms: ['Griffures', 'Griffures croisées', 'Entaille', 'Pattes de loup', 'Patte à trois doigts', 'Main griffue']
  },
  {
    fichier: 'uv 4.png',
    cols: 3,
    rows: 2,
    noms: ['Éclaboussures', 'Gouttes', 'Tache essuyée', 'Traînée', 'Écriture inconnue', 'Cercle rituel']
  },
  {
    fichier: 'uv 5.png',
    cols: 3,
    rows: 2,
    noms: ['Chat qui marche', 'Chat en diagonale', 'Chat assis', 'Chat dans une flaque', 'Chat qui saute', 'Griffes de chat']
  }
]

/** Le fond presque noir, ramené au noir ; le reste étiré pour garder toute la lueur. */
function sansBruit(rgba: Uint8ClampedArray): void {
  for (let i = 0; i < rgba.length; i += 4) {
    const l = Math.max(rgba[i], rgba[i + 1], rgba[i + 2])
    const f = l <= SEUIL ? 0 : (l - SEUIL) / (255 - SEUIL) / (l / 255)
    rgba[i] *= f
    rgba[i + 1] *= f
    rgba[i + 2] *= f
  }
}

/** Une case carrée, centrée dans sa cellule de grille (une planche pas tout à fait 3:2 reste juste). */
function decouperCase(img: PNG, p: Planche, n: number): PNG {
  const cw = img.width / p.cols
  const ch = img.height / p.rows
  const cote = Math.floor(Math.min(cw, ch))
  const x0 = Math.round((n % p.cols) * cw + (cw - cote) / 2)
  const y0 = Math.round(Math.floor(n / p.cols) * ch + (ch - cote) / 2)
  const brut = new Uint8ClampedArray(cote * cote * 4)
  for (let y = 0; y < cote; y++) {
    const de = ((y0 + y) * img.width + x0) * 4
    brut.set(img.data.subarray(de, de + cote * 4), y * cote * 4)
  }
  sansBruit(brut)
  const out = new PNG({ width: cote, height: cote })
  Buffer.from(lumiereEnAlpha(brut).buffer).copy(out.data)
  return out
}

function main(): void {
  mkdirSync(GALERIE, { recursive: true })
  let faites = 0
  for (const p of PLANCHES) {
    const src = join(SOURCES, p.fichier)
    if (!existsSync(src)) {
      console.log(`— ${p.fichier} : absente, passée`)
      continue
    }
    const img = PNG.sync.read(readFileSync(src))
    p.noms.forEach((nom, n) => {
      if (!nom) return
      writeFileSync(join(GALERIE, `${nom}.png`), PNG.sync.write(decouperCase(img, p, n)))
      faites++
    })
    console.log(`✓ ${p.fichier} (${img.width}×${img.height})`)
  }
  console.log(`${faites} empreinte(s) dans resources/empreintes`)
}

main()
