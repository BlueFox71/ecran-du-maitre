import { describe, expect, it } from 'vitest'
import { casesDuDecor, casesVues, grille, marquerCasesVues, type Pt } from './murs'

const carre = (x: number, y: number, c: number): Pt[] => [
  { x, y },
  { x: x + c, y },
  { x: x + c, y: y + c },
  { x, y: y + c }
]
const trie = (s: Set<number>): number[] => [...s].sort((a, b) => a - b)
const marquees = (t: Uint8Array): number[] => [...t.keys()].filter((c) => t[c])

describe('casesDuDecor', () => {
  const g = grille(400, 240)

  it('réunit les cases de chaque lampe', () => {
    const a = carre(16, 16, 60)
    const b = carre(200, 100, 80)
    expect(marquees(casesDuDecor([a, b], null, g))).toEqual(trie(new Set([...casesVues(a, g), ...casesVues(b, g)])))
  })

  it('marque les mêmes cases que casesVues, même en biais et hors du cadre', () => {
    const biais: Pt[] = [{ x: -30, y: 20 }, { x: 250, y: -15 }, { x: 180, y: 130 }, { x: 460, y: 300 }, { x: 60, y: 210 }]
    const t = new Uint8Array(g.cols * g.rows)
    marquerCasesVues(biais, g, t)
    expect(marquees(t)).toEqual(trie(casesVues(biais, g)))
  })

  it('sans lampe ni astre, rien n’est éclairé', () => {
    expect(marquees(casesDuDecor([], null, g))).toEqual([])
  })

  it('l’astre éclaire tout le dehors, et dedans seulement ce qu’il fait entrer', () => {
    const piece = carre(80, 40, 160)
    const entre = carre(100, 60, 40)
    const s = casesDuDecor([], { pieces: [piece], dedans: entre }, g)
    const dansPiece = casesVues(piece, g)
    const rai = casesVues(entre, g)
    for (let c = 0; c < g.cols * g.rows; c++) expect(!!s[c]).toBe(!dansPiece.has(c) || rai.has(c))
  })
})
