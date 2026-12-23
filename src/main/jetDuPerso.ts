/**
 * Le jet d'un personnage, compté une seule fois pour tout le monde.
 *
 * Le téléphone du joueur et la saisie du MJ arrivent ici : le dé, le
 * modificateur de la carac, puis ses bonus et malus — posés par le MJ ou
 * portés sur lui. Ce qui se compte en jets en perd un au passage.
 */
import * as chars from './db/repos/characters'
import * as objets from './db/repos/objets'
import * as rolls from './db/repos/rolls'
import { DE_SEUL, FACES_DES, modificateur, nomDuJet, signe } from '@shared/jet'
import { apresUnJet, bonusDuJet, sommeBonus, type LigneBonus } from '@shared/modifs'
import type { Character, JetSm, Roll, StatSpec } from '@shared/types'
import * as display from './display'

/** Les caracs de sa fiche : son gabarit, sinon celui de la campagne. */
function caracsDe(perso: Character): StatSpec[] {
  const tpl = chars.listTemplates().find((t) => t.id === perso.templateId) ?? chars.campaignSheet()
  return tpl.spec.stats
}

/** Ce qu'un jet sur cette carac ajouterait au dé, sans rien user. */
export function compteDuJet(
  perso: Character,
  caracKey: string
): { carac: StatSpec; mod: number; lignes: LigneBonus[] } | null {
  const carac = caracsDe(perso).find((st) => st.key === caracKey)
  if (!carac) return null
  return {
    carac,
    mod: modificateur(perso.data.stats[carac.key] ?? 10),
    lignes: bonusDuJet(perso.data.modifs, objets.listObjets(), perso.id, carac)
  }
}

/** Les bonus de chaque carac, pour le téléphone qui les affiche avant le jet. */
export function bonusParCarac(perso: Character): Record<string, LigneBonus[]> {
  const tous = objets.listObjets()
  return Object.fromEntries(
    caracsDe(perso).map((c) => [c.key, bonusDuJet(perso.data.modifs, tous, perso.id, c)])
  )
}

/**
 * Noter le jet, et user ce qui se comptait en jets. Rend aussi le compte, que
 * le téléphone renvoie tel quel au joueur ; `null` si la carac n'existe pas.
 *
 * `caracKey` à `null` : un dé seul. Rien ne s'y ajoute, aucun bonus ne s'use,
 * et la santé mentale, qui attend une carac, n'en est pas prévenue.
 */
export function noterJet(
  perso: Character,
  caracKey: string | null,
  de: number,
  /** Un jet de compétence : il se journalise sous son nom, avec son verdict. */
  competence?: { nom: string; seuil: number; key?: string },
  /** Un autre dé que le d20. Une compétence, elle, se joue toujours au d20. */
  facesVoulues = 20
): {
  roll: Roll
  mod: number
  lignes: LigneBonus[]
  bonus: number
  total: number
  use: boolean
  reussi: boolean | null
} | null {
  const faces = !competence && FACES_DES.includes(facesVoulues) ? facesVoulues : 20
  if (caracKey === null) {
    const roll = rolls.recordRoll({
      characterId: perso.id,
      label: nomDuJet(DE_SEUL, faces),
      system: 'd20-plus',
      target: 0,
      die: de,
      faces,
      detail: `d${faces}=${de}`
    })
    return { roll, mod: 0, lignes: [], bonus: 0, total: de, use: false, reussi: null }
  }
  const c = compteDuJet(perso, caracKey)
  if (!c) return null
  const bonus = c.mod + sommeBonus(c.lignes)
  const reussi = competence ? de + bonus >= competence.seuil : null
  /* « d20=14 +3 FOR +2 Béni −1 Blessé » : le journal dit d'où vient chaque point. */
  const detail = [
    `d${faces}=${de}`,
    `${signe(c.mod)} ${c.carac.code ?? c.carac.label}`,
    ...c.lignes.map((l) => `${signe(l.valeur)} ${l.raison}`),
    ...(competence ? [`(seuil ${competence.seuil} : ${reussi ? 'réussi' : 'raté'})`] : [])
  ].join(' ')
  const roll = rolls.recordRoll({
    characterId: perso.id,
    /* Au journal, la carac se dit par son abrégé (« FOR ») ; sans abrégé, son nom. */
    label: competence ? competence.nom : nomDuJet(c.carac.code?.trim() || c.carac.label, faces),
    system: 'd20-plus',
    target: bonus,
    die: de,
    faces,
    detail,
    ...(competence?.key ? { skillKey: competence.key } : {})
  })
  /* Un seul point d'émission : téléphone et saisie du MJ passent tous deux ici.
     Un jet de santé mentale se joue au d20 : un d6 ne répond pas à l'attente. */
  if (faces === 20)
    display.versMj('sm:jet', { characterId: perso.id, caracKey, die: de, total: de + bonus } satisfies JetSm)
  const apres = apresUnJet(perso.data.modifs, caracKey)
  const use = JSON.stringify(apres) !== JSON.stringify(perso.data.modifs ?? [])
  if (use) chars.setModifs(perso.id, apres)
  return { roll, mod: c.mod, lignes: c.lignes, bonus, total: de + bonus, use, reussi }
}

/**
 * Le jet du MJ, lancé depuis le Paravent : un dé de `faces`, plus la carac
 * d'un PNJ et ses bonus et malus s'il en a choisi un. Il va au journal marqué
 * MJ, hors statistiques, et ne prévient ni l'écran ni les téléphones. Les
 * bonus « au prochain jet » du PNJ s'usent comme ceux d'un joueur.
 */
export function lancerMj(
  faces: number,
  characterId: number | null,
  caracKey: string | null,
  donne?: number
): { roll: Roll; de: number; bonus: number; total: number; faces: number } {
  const perso = characterId != null ? chars.getCharacter(characterId) : null
  const c = perso && caracKey ? compteDuJet(perso, caracKey) : null
  const f = rolls.FACES_MJ.includes(faces) ? faces : 20
  const de = donne ?? rolls.die(f)
  if (!perso || !c) {
    const roll = rolls.rollMj({ faces: f, characterId: perso?.id ?? null, label: 'Jet MJ', bonus: 0 }, de)
    return { roll, de, bonus: 0, total: de, faces: f }
  }
  const bonus = c.mod + sommeBonus(c.lignes)
  const detail = [
    `d${f}=${de}`,
    `${signe(c.mod)} ${c.carac.code ?? c.carac.label}`,
    ...c.lignes.map((l) => `${signe(l.valeur)} ${l.raison}`)
  ].join(' ')
  const roll = rolls.rollMj(
    { faces: f, characterId: perso.id, label: c.carac.code?.trim() || c.carac.label, bonus, detail },
    de
  )
  const apres = apresUnJet(perso.data.modifs, caracKey!)
  if (JSON.stringify(apres) !== JSON.stringify(perso.data.modifs ?? [])) chars.setModifs(perso.id, apres)
  return { roll, de, bonus, total: de + bonus, faces: f }
}
