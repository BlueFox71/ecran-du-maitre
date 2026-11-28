/**
 * La galerie des empreintes UV livrées avec l'application (`resources/empreintes`),
 * et ce qui en fait un fichier de la campagne : une empreinte posée, sa photo
 * dans la pochette et son image sur les téléphones ont besoin d'un document de
 * la bibliothèque, pas d'un fichier du programme.
 */
import { app } from 'electron'
import { existsSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import * as lib from './db/repos/library'
import * as fsLib from './library'
import { dossierDeLApp } from '@shared/dossierDeLApp'

/** Le dossier de l'app où les empreintes de la galerie deviennent des documents. */
export const DOSSIER_EMPREINTES = dossierDeLApp(null, 'Empreintes UV')

const IMAGE = /\.(png|webp|jpe?g)$/i

export function dossierGalerie(): string {
  return app.isPackaged ? join(process.resourcesPath, 'empreintes') : join(app.getAppPath(), 'resources', 'empreintes')
}

/** Le fichier de la galerie, s'il existe et reste bien dans son dossier. */
export function cheminGalerie(fichier: string): string | null {
  if (fichier !== basename(fichier) || !IMAGE.test(fichier)) return null
  const abs = join(dossierGalerie(), fichier)
  return existsSync(abs) ? abs : null
}

/** Les images livrées, à montrer au MJ (`jdr://empreintes/<fichier>`). */
export function galerie(): { fichier: string; url: string }[] {
  const d = dossierGalerie()
  if (!existsSync(d)) return []
  return readdirSync(d)
    .filter((f) => IMAGE.test(f))
    .sort((a, b) => a.localeCompare(b, 'fr'))
    .map((fichier) => ({ fichier, url: `jdr://empreintes/${encodeURIComponent(fichier)}` }))
}

/**
 * Le document de la campagne pour une image de la galerie : copiée la
 * première fois dans le dossier de l'app, retrouvée les fois suivantes.
 */
export function adopter(fichier: string): number | null {
  const src = cheminGalerie(fichier)
  if (!src) return null
  const deja = lib.itemByPath(`${DOSSIER_EMPREINTES}/${fichier}`)
  if (deja) return deja.id
  fsLib.assurerDossier(DOSSIER_EMPREINTES)
  const [rel] = fsLib.importInto(DOSSIER_EMPREINTES, [src])
  return rel ? (lib.itemByPath(rel)?.id ?? null) : null
}
