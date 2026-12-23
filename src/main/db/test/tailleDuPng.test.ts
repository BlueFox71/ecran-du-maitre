import { expect, it } from 'vitest'
import { tailleDuPng } from '../../planConstruit'

/** L'en-tête d'un PNG : signature, longueur, « IHDR », largeur, hauteur. */
const entete = (w: number, h: number): Buffer => {
  const b = Buffer.alloc(33)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  b.writeUInt32BE(13, 8)
  b.write('IHDR', 12, 'latin1')
  b.writeUInt32BE(w, 16)
  b.writeUInt32BE(h, 20)
  return b
}

it('lit la taille du plan dans son image, même au milieu d’un tampon', () => {
  expect(tailleDuPng(entete(2400, 1600))).toEqual({ w: 2400, h: 1600 })
  const grand = Buffer.concat([Buffer.alloc(7), entete(800, 1200)])
  expect(tailleDuPng(new Uint8Array(grand.buffer, grand.byteOffset + 7, 33))).toEqual({ w: 800, h: 1200 })
})

it('ne devine rien d’une image tronquée ou d’un autre format', () => {
  expect(tailleDuPng(entete(10, 10).subarray(0, 20))).toBeNull()
  expect(tailleDuPng(Buffer.from('GIF89a, et de quoi dépasser l’en-tête'))).toBeNull()
})
