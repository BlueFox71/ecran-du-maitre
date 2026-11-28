/**
 * Les assets de la construction, sur le disque.
 *
 * Le pack voyage avec l'application (`resources/construction`, copié à côté de
 * l'exécutable). Les imports du MJ vivent dans son profil, hors de toute
 * campagne : une bibliothèque de meubles sert à toutes ses maisons.
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, normalize, sep } from 'node:path'
import {
  appliquerRangement,
  lireCatalogue,
  type AssetConstruction,
  type SourceAsset
} from '@shared/constructionAssets'

export function dossierPack(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'construction')
    : join(app.getAppPath(), 'resources', 'construction')
}

export function dossierMoi(): string {
  const d = join(app.getPath('userData'), 'construction')
  /* Les assets importés vivaient dans « atelier » jusqu'à la 1.17 :
     on le renomme une fois, sans rien recopier. */
  const ancien = join(app.getPath('userData'), 'atelier')
  if (!existsSync(d) && existsSync(ancien)) renameSync(ancien, d)
  mkdirSync(d, { recursive: true })
  return d
}

const dossierDe = (s: SourceAsset): string => (s === 'pack' ? dossierPack() : dossierMoi())

function lire(s: SourceAsset): AssetConstruction[] {
  const f = join(dossierDe(s), 'catalogue.json')
  if (!existsSync(f)) return []
  try {
    return lireCatalogue(readFileSync(f, 'utf8'), s)
  } catch {
    return []
  }
}

/**
 * Le pack, rangé par thème, famille et rayon (`rangement.json`, à part du
 * catalogue que la découpe des planches réécrit). Les imports gardent leur
 * catégorie : ils sont réécrits sur le disque, le rangement n'a pas à s'y mêler.
 */
function lirePack(): AssetConstruction[] {
  const pack = lire('pack')
  const f = join(dossierPack(), 'rangement.json')
  if (!existsSync(f)) return pack
  try {
    return appliquerRangement(pack, readFileSync(f, 'utf8'))
  } catch {
    return pack
  }
}

/** Ce que la construction montre : tout le pack, puis les imports. */
export function tousLesAssets(): AssetConstruction[] {
  return [...lirePack(), ...lire('moi')]
}

/** Le chemin d'un fichier d'asset, ou `null` s'il sortirait de son dossier. */
export function cheminAsset(source: string, fichier: string): string | null {
  if (source !== 'pack' && source !== 'moi') return null
  const base = dossierDe(source)
  const abs = normalize(join(base, fichier))
  return abs.startsWith(base + sep) ? abs : null
}

function ecrireMoi(assets: AssetConstruction[]): void {
  const propres = assets.map(({ source: _s, ...a }) => ({ ...a, id: a.id.replace(/^moi:/, '') }))
  writeFileSync(join(dossierMoi(), 'catalogue.json'), JSON.stringify({ v: 1, assets: propres }, null, 2))
}

/** Un asset importé : l'image est déjà traitée par la construction (recadrée, raccordée). */
export function importer(
  meta: Omit<AssetConstruction, 'id' | 'source' | 'fichier'>,
  png: Uint8Array
): AssetConstruction {
  const id = crypto.randomUUID()
  const fichier = `${id}.png`
  writeFileSync(join(dossierMoi(), fichier), Buffer.from(png))
  const brut = { ...meta, id, fichier }
  const [asset] = lireCatalogue({ v: 1, assets: [brut] }, 'moi')
  if (!asset) {
    unlinkSync(join(dossierMoi(), fichier))
    throw new Error('Cet asset est incomplet : type, nom et image sont nécessaires')
  }
  ecrireMoi([...lire('moi'), asset])
  return asset
}

/** On ne retire que ses propres imports ; le pack reste. */
export function retirer(id: string): void {
  if (!id.startsWith('moi:')) throw new Error('Les assets livrés ne se retirent pas')
  const tous = lire('moi')
  const a = tous.find((x) => x.id === id)
  if (!a) return
  const abs = cheminAsset('moi', a.fichier)
  if (abs && existsSync(abs)) unlinkSync(abs)
  ecrireMoi(tous.filter((x) => x.id !== id))
}
