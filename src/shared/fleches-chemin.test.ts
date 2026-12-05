import { describe, expect, it } from 'vitest'
import { faireUnPas, type Direction, type PortePx, type Terrain } from './fleches'
import { cheminContraint, RAYON_PION, type Barriere, type Pt } from './murs'

/*
 * Le téléphone calcule son pas avec `faireUnPas`, puis le poste rejoue le
 * glissement point par point avec `cheminContraint`. Les deux doivent tomber
 * au même endroit : sinon le pion du joueur s'arrête ici, et celui de la table
 * là.
 */

const cadre = { w: 1000, h: 700 }
const RAYON = Math.max(cadre.w, cadre.h) * RAYON_PION

const seg = (x1: number, y1: number, x2: number, y2: number): Barriere => ({
  a: { x: x1, y: y1 },
  b: { x: x2, y: y2 }
})

function terrain(murs: Barriere[], portes: PortePx[] = []): Terrain {
  return { murs, portes, cadre, longueur: 60, marge: 2, rayon: RAYON }
}

/** Le glissement tel que le téléphone l'envoie : quelques points jusqu'à la pose. */
function rejouer(t: Terrain, de: Pt, d: Direction, n = 5): { attendu: Pt; rejoue: Pt } {
  const { pose } = faireUnPas(t, de, d)
  const points: Pt[] = []
  for (let k = 1; k <= n; k++) points.push({ x: de.x + (pose.x - de.x) * (k / n), y: de.y + (pose.y - de.y) * (k / n) })
  return { attendu: pose, rejoue: cheminContraint(t.murs!, de, points, cadre, 2, RAYON) }
}

function memeArrivee(t: Terrain, de: Pt, d: Direction, n = 5): void {
  const { attendu, rejoue } = rejouer(t, de, d, n)
  expect(Math.hypot(rejoue.x - attendu.x, rejoue.y - attendu.y)).toBeLessThan(0.5)
}

/* Une cloison verticale en x = 530, percée d'une porte entre y = 320 et y = 360. */
const cloison = [seg(530, 0, 530, 320), seg(530, 360, 530, 700)]
const porte: PortePx = { a: { x: 530, y: 320 }, b: { x: 530, y: 360 } }

describe('le pas du téléphone, rejoué au poste', () => {
  it('tout droit et en diagonale, en terrain libre', () => {
    const t = terrain([seg(0, 100, 1000, 100)])
    for (const d of ['N', 'E', 'S', 'O', 'NE', 'SE', 'SO', 'NO'] as Direction[]) memeArrivee(t, { x: 500, y: 350 }, d)
  })

  it('jusqu’au contact d’un mur, droit et en biais', () => {
    const t = terrain([seg(0, 330, 1000, 330)])
    memeArrivee(t, { x: 500, y: 360 }, 'N')
    memeArrivee(t, { x: 500, y: 360 }, 'NE')
    memeArrivee(t, { x: 500, y: 360 }, 'NO')
  })

  it('en frôlant le bout d’un mur', () => {
    /* Le trajet passe à 3 px du bout (530, 340), moins que le rayon ; la
       pose, elle, en est loin. */
    const t = terrain([seg(530, 0, 530, 340)])
    memeArrivee(t, { x: 506, y: 343 }, 'E')
    memeArrivee(t, { x: 515, y: 358 }, 'NE')
  })

  it('en diagonale, au ras du bout d’un mur en biais', () => {
    /* Le trajet passe à un cheveu du bout (470, 260) : d'un seul tenant, il
       passait ; rejoué point par point, le pion glissait de côté et restait
       coincé derrière le mur. Le pas s'arrête donc avant de le frôler. */
    const t = terrain([seg(400, 200, 470, 260)])
    for (const n of [5, 15]) {
      memeArrivee(t, { x: 475.62, y: 254.47 }, 'SO', n)
      memeArrivee(t, { x: 474.25, y: 255.88 }, 'SO', n)
    }
  })

  it('en franchissant une porte, au ras du chambranle', () => {
    const t = terrain(cloison, [porte])
    memeArrivee(t, { x: 510, y: 340 }, 'E')
    memeArrivee(t, { x: 506, y: 323 }, 'E')
    memeArrivee(t, { x: 506, y: 357 }, 'E')
    memeArrivee(t, { x: 515, y: 350 }, 'NE')
    memeArrivee(t, { x: 515, y: 330 }, 'SE')
  })

  it('virer en plein pas : passer par la cible du pas en cours, pas par la corde', () => {
    /* → puis ↑ devant une porte : le premier pas est en vol (cible `de`), le
       second se calcule depuis lui. La corde ici→vers coupe le coin et bute sur
       le chambranle ; ici→de→vers se rejoue jusqu'à `vers`. */
    const t = terrain(cloison, [porte])
    const ici = { x: 480, y: 332 }
    const de = faireUnPas(t, ici, 'E').pose
    const { pose: vers } = faireUnPas(t, de, 'N')
    const droit = (a: Pt, b: Pt, n = 5): Pt[] =>
      Array.from({ length: n }, (_, k) => ({ x: a.x + (b.x - a.x) * ((k + 1) / n), y: a.y + (b.y - a.y) * ((k + 1) / n) }))
    const parDe = cheminContraint(t.murs!, ici, [...droit(ici, de), ...droit(de, vers)], cadre, 2, RAYON)
    expect(Math.hypot(parDe.x - vers.x, parDe.y - vers.y)).toBeLessThan(0.5)
    const corde = cheminContraint(t.murs!, ici, droit(ici, vers), cadre, 2, RAYON)
    expect(Math.hypot(corde.x - vers.x, corde.y - vers.y)).toBeGreaterThan(5)
  })
})
