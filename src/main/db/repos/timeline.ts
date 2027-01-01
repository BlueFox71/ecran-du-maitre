import { activeCampaignId, activeSessionId, adopterCommuns, getDb } from '../index'
import { getItem } from './library'
import { copierLieu } from './places'
import { copierPnj } from './characters'
import { copierLigne } from '../copie'
import { copierTablesSeance } from './tablesDes'
import { copierTarot } from './tarot'
import { ranger } from './objets'
import { copierDoc, copierFamille, copierInventaire, copierObjet, copierOnglet, nouvelleCorrespondance, rattacherASeance } from './copieSeance'
import { copierTrame } from './trame'
import { raccrocherFiches } from './ficheLieu'
import { dossierDeLApp } from '@shared/dossierDeLApp'
import { DOSSIER_MOMENTS, renameEntry, renommerJumeauTxt, safeName } from '../../library'
import type { Beat, GameSession, Item } from '@shared/types'

export function listSessions(): GameSession[] {
  return getDb()
    .prepare(
      `SELECT id, label, date, notes, folder_rel AS folderRel FROM game_session WHERE campaign_id = ? ORDER BY ord, id`
    )
    .all(activeCampaignId()) as GameSession[]
}

export function createSession(label: string, date?: string): GameSession {
  const cid = activeCampaignId()
  const db = getDb()
  const info = db.transaction(() => {
    db.prepare(`UPDATE game_session SET active = 0 WHERE campaign_id = ?`).run(cid)
    return db
      .prepare(
        `INSERT INTO game_session (campaign_id, label, date, active, ord)
         VALUES (?, ?, COALESCE(?, date('now')), 1, ?)`
      )
      .run(cid, label, date ?? null, rangSuivant())
  })()
  /* Une séance neuve part vide — sauf la toute première, qui recueille ce
     que la campagne avait avant d'avoir des séances. */
  const n = db.prepare(`SELECT COUNT(*) AS n FROM game_session WHERE campaign_id = ?`).get(cid) as { n: number }
  if (n.n === 1) adopterCommuns(cid, Number(info.lastInsertRowid))
  return listSessions().find((s) => s.id === Number(info.lastInsertRowid))!
}

/** Une séance neuve se range en bas de la liste. */
function rangSuivant(): number {
  const r = getDb()
    .prepare(`SELECT MAX(ord) AS m FROM game_session WHERE campaign_id = ?`)
    .get(activeCampaignId()) as { m: number | null }
  return (r.m ?? -1) + 1
}

/**
 * Placer une séance juste avant ou juste après une autre. L'ordre est celui
 * de la liste, et c'est aussi lui qui dit « la séance d'avant » : l'état des
 * joueurs qu'on recopie en entrant, le hors-jeu. On renumérote tout, de 0.
 */
export function placerSeance(id: number, refId: number, sens: 'avant' | 'apres'): GameSession[] {
  if (id === refId) return listSessions()
  const db = getDb()
  const ids = listSessions().map((s) => s.id).filter((x) => x !== id)
  const i = ids.indexOf(refId)
  if (i < 0) return listSessions()
  ids.splice(sens === 'avant' ? i : i + 1, 0, id)
  const poser = db.prepare(`UPDATE game_session SET ord = ? WHERE id = ?`)
  db.transaction(() => ids.forEach((x, n) => poser.run(n, x)))()
  return listSessions()
}

export function setActiveSession(id: number): void {
  const db = getDb()
  db.transaction(() => {
    db.prepare(`UPDATE game_session SET active = 0 WHERE campaign_id = ?`).run(activeCampaignId())
    db.prepare(`UPDATE game_session SET active = 1 WHERE id = ?`).run(id)
  })()
}

export function currentSession(): GameSession {
  const id = activeSessionId()
  return getDb()
    .prepare(`SELECT id, label, date, notes, folder_rel AS folderRel FROM game_session WHERE id = ?`)
    .get(id) as GameSession
}

/** Renommer, redater, annoter. Un champ absent du patch ne bouge pas. */
export function updateSession(
  id: number,
  patch: { label?: string; date?: string; notes?: string | null; folderRel?: string | null }
): GameSession | null {
  const db = getDb()
  const cur = db.prepare(`SELECT id, label, date, notes, folder_rel AS folderRel FROM game_session WHERE id = ?`).get(id) as
    | GameSession
    | undefined
  if (!cur) return null
  db.prepare(`UPDATE game_session SET label = ?, date = ?, notes = ?, folder_rel = ? WHERE id = ?`).run(
    patch.label !== undefined ? patch.label.trim() || cur.label : cur.label,
    patch.date !== undefined ? patch.date : cur.date,
    patch.notes !== undefined ? patch.notes : cur.notes,
    patch.folderRel !== undefined ? patch.folderRel || null : cur.folderRel,
    id
  )
  return db.prepare(`SELECT id, label, date, notes, folder_rel AS folderRel FROM game_session WHERE id = ?`).get(id) as GameSession
}

/**
 * Supprime une séance et ses moments. La dernière ne s'efface pas : une
 * campagne sans séance n'aurait nulle part où poser ce qui se joue.
 */
export function deleteSession(id: number): { ok: boolean; raison?: string } {
  const db = getDb()
  const cid = activeCampaignId()
  const n = db.prepare(`SELECT COUNT(*) AS n FROM game_session WHERE campaign_id = ?`).get(cid) as {
    n: number
  }
  if (n.n <= 1) return { ok: false, raison: 'La campagne garde au moins une séance.' }

  db.transaction(() => {
    const etaitActive = db.prepare(`SELECT active FROM game_session WHERE id = ?`).get(id) as
      | { active: number }
      | undefined
    db.prepare(`DELETE FROM game_session WHERE id = ?`).run(id)
    if (etaitActive?.active) {
      const suivante = db
        .prepare(`SELECT id FROM game_session WHERE campaign_id = ? ORDER BY ord DESC, id DESC LIMIT 1`)
        .get(cid) as { id: number } | undefined
      if (suivante) db.prepare(`UPDATE game_session SET active = 1 WHERE id = ?`).run(suivante.id)
    }
  })()
  return { ok: true }
}

/**
 * Dupliquer une séance : une nouvelle, qui devient la séance en cours, avec
 * une copie de ce que l'autre préparait — ses lieux (non découverts, sans
 * pions, comme toute reprise), ses PNJ, ses moments (à rejouer : aucun n'est
 * coché), sa trame (décochée de même), ses notes, la liste de ses absents,
 * ses documents annexes et ses événements de santé mentale.
 *
 * `folderRel` est le dossier déjà recopié qui devient celui de la séance ;
 * `jumeaux` dit, pour chaque fichier de l'ancien dossier, son double dans le
 * nouveau. Plans, portraits et textes des moments pointent alors sur la copie
 * — corriger un texte de la séance 5 ne touche pas celui de la séance 4. Ce
 * qui est rangé ailleurs dans la campagne reste partagé, comme avant.
 *
 * L'état des joueurs, lui, ne se copie pas d'ici : il suit la règle de toute
 * séance où l'on entre, et vient de la plus récente.
 *
 * `suite` : la nouvelle séance continue une partie inachevée au lieu de la
 * rejouer. Tout reste où la table l'a laissé — lieux découverts, objets
 * trouvés, sons joués, moments et trame cochés, fiches des lieux jouées — et
 * les pions sont recopiés à leur place.
 */
export function dupliquerSeance(
  srcId: number,
  label: string,
  folderRel: string | null,
  jumeaux: Map<number, number>,
  suite = false
): GameSession {
  const db = getDb()
  const cid = activeCampaignId()
  const fichier = (v: number): number => jumeaux.get(v) ?? v
  let nid = 0

  db.transaction(() => {
    nid = copierLigne('game_session', srcId, {
      label: label.trim() || 'Séance',
      date: new Date().toISOString().slice(0, 10),
      active: 0,
      ord: rangSuivant(),
      folder_rel: folderRel
    })

    /* Les lieux : chaque racine de la séance emporte ce qu'elle tient. Une
       racine rangée sous un espace commun y reste ; sous un lieu d'une autre
       séance, elle remonte à la racine de l'arbre. */
    const lieux = new Map<number, number>()
    const siens = db
      .prepare(`SELECT id, parent_id AS parentId FROM place WHERE campaign_id = ? AND session_id = ? ORDER BY ord, id`)
      .all(cid, srcId) as { id: number; parentId: number | null }[]
    const ids = new Set(siens.map((p) => p.id))
    const commun = db.prepare(`SELECT 1 FROM place WHERE id = ? AND session_id IS NULL`)
    for (const p of siens) {
      if (p.parentId != null && ids.has(p.parentId)) continue
      const parentId = p.parentId != null && commun.get(p.parentId) ? p.parentId : null
      for (const [a, b] of copierLieu(p.id, nid, { parentId }, jumeaux, suite)) lieux.set(a, b)
    }

    const pnj = new Map<number, number>()
    for (const c of db
      .prepare(`SELECT id FROM character WHERE campaign_id = ? AND session_id = ? AND kind = 'pnj' ORDER BY ord, id`)
      .all(cid, srcId) as { id: number }[])
      pnj.set(c.id, copierPnj(c.id, nid, jumeaux))

    const insItem = db.prepare(`INSERT OR IGNORE INTO beat_item (beat_id, item_id, ord) VALUES (?, ?, ?)`)
    const insPnj = db.prepare(`INSERT OR IGNORE INTO beat_pnj (beat_id, character_id) VALUES (?, ?)`)
    const beats = new Map<number, number>()
    for (const b of db
      .prepare(`SELECT id, place_id AS placeId FROM beat WHERE session_id = ? ORDER BY ord, id`)
      .all(srcId) as { id: number; placeId: number | null }[]) {
      const neuf = copierLigne('beat', b.id, {
        session_id: nid,
        ...(suite ? {} : { done: 0 }),
        place_id: b.placeId == null ? null : (lieux.get(b.placeId) ?? b.placeId)
      })
      beats.set(b.id, neuf)
      for (const i of db
        .prepare(`SELECT item_id AS id, ord FROM beat_item WHERE beat_id = ?`)
        .all(b.id) as { id: number; ord: number }[])
        insItem.run(neuf, fichier(i.id), i.ord)
      for (const c of db.prepare(`SELECT character_id AS id FROM beat_pnj WHERE beat_id = ?`).all(b.id) as {
        id: number
      }[])
        insPnj.run(neuf, pnj.get(c.id) ?? c.id)
    }

    /* La trame suit, à rejouer : rien n'y est coché. */
    copierTrame(srcId, nid, { beats, lieux, pnj, fichiers: jumeaux }, suite)

    /* La suite reprend le plateau tel quel, chaque pion sur la copie de son
       lieu. Un personnage n'a qu'un pion dans toute la campagne : celui d'un
       joueur (ou d'un PNJ commun) passe dans la nouvelle séance ; celui d'un
       PNJ de la séance est recopié pour son double, comme les images. */
    if (suite) {
      const lirePions = db.prepare(
        `SELECT id, character_id AS c, item_id AS i FROM pion WHERE place_id = ?`
      )
      const deplacer = db.prepare(`UPDATE pion SET place_id = ? WHERE id = ?`)
      for (const [de, vers] of lieux)
        for (const p of lirePions.all(de) as { id: number; c: number | null; i: number | null }[]) {
          if (p.c != null && !pnj.has(p.c)) deplacer.run(vers, p.id)
          else
            copierLigne('pion', p.id, {
              place_id: vers,
              character_id: p.c == null ? null : pnj.get(p.c)!,
              item_id: p.i == null ? null : fichier(p.i)
            })
        }
    }

    /* Les fiches des lieux recopiés désignent les doubles des PNJ et des moments. */
    raccrocherFiches(lieux.values(), pnj, beats)

    copierObjetsEtPochette(srcId, nid, lieux, pnj, suite)

    db.prepare(
      `INSERT OR IGNORE INTO seance_absent (session_id, character_id)
         SELECT ?, character_id FROM seance_absent WHERE session_id = ?`
    ).run(nid, srcId)

    /* Les documents annexes, dans leur ordre ; un fichier du dossier recopié
       cède la place à son double. */
    const insAnnexe = db.prepare(
      `INSERT OR IGNORE INTO annexe (campaign_id, session_id, item_id, ord) VALUES (?, ?, ?, ?)`
    )
    for (const a of db
      .prepare(`SELECT item_id AS id, ord FROM annexe WHERE session_id = ? ORDER BY ord, id`)
      .all(srcId) as { id: number; ord: number }[])
      insAnnexe.run(cid, nid, fichier(a.id), a.ord)

    /* Les événements de santé mentale préparés pour la séance, dans leur ordre. */
    db.prepare(
      `INSERT INTO sm_evenement (campaign_id, session_id, ord, nom, note, perte, jet, tous)
         SELECT campaign_id, ?, ord, nom, note, perte, jet, tous
           FROM sm_evenement WHERE session_id = ? ORDER BY ord, id`
    ).run(nid, srcId)

    /* Les tables de dés, dans leurs groupes ; la suite garde ce qui est sorti. */
    copierTablesSeance(srcId, nid, suite)

    /* Le double d'un fichier rattaché à un lieu l'est à la copie de ce lieu,
       et garde la page de PDF choisie pour sa vignette. */
    const lire = db.prepare(`SELECT place_id AS placeId, thumb_page AS page FROM item WHERE id = ?`)
    const poser = db.prepare(`UPDATE item SET place_id = ?, thumb_page = ? WHERE id = ?`)
    for (const [de, vers] of jumeaux) {
      const o = lire.get(de) as { placeId: number | null; page: number } | undefined
      if (o) poser.run(o.placeId == null ? null : (lieux.get(o.placeId) ?? o.placeId), o.page, vers)
    }
  })()

  setActiveSession(nid)
  /* Une copie se rejoue depuis le départ : chaque objet retourne à sa place
     initiale. La suite, elle, reprend la table comme on l'a laissée. */
  if (!suite)
    ranger(
      (getDb().prepare(`SELECT id FROM objet_placement WHERE session_id = ?`).all(nid) as { id: number }[]).map(
        (r) => r.id
      )
    )
  return listSessions().find((s) => s.id === nid)!
}

/**
 * Familles, objets, inventaires et pochette suivent la séance dupliquée, en
 * copies. Les lieux et les PNJ ont déjà emporté leurs exemplaires ; restent
 * ceux des joueurs, des inventaires et de la corbeille. La suite garde la
 * pochette telle quelle ; une copie la reprend cachée, comme neuve.
 */
function copierObjetsEtPochette(
  srcId: number,
  nid: number,
  lieux: Map<number, number>,
  pnj: Map<number, number>,
  suite: boolean
): void {
  const db = getDb()
  const c = nouvelleCorrespondance()
  const ids = (sql: string): number[] => (db.prepare(sql).all(srcId) as { id: number }[]).map((r) => r.id)

  for (const f of ids(`SELECT id FROM objet_famille WHERE session_id = ? ORDER BY ord, id`)) copierFamille(f, nid, c)
  for (const i of ids(`SELECT id FROM inventaire WHERE session_id = ? ORDER BY ord, id`))
    copierInventaire(i, nid, c, { enPochette: true, refermer: !suite })

  const vers = (m: Map<number, number>, v: number | null): number | null => (v == null ? null : (m.get(v) ?? v))
  /* La suite garde ce que les lieux et les PNJ ont emporté tels quels. Une
     copie, elle, doit savoir d'où chaque objet partait : les lieux et les PNJ
     recopiés ont oublié ce départ, on reprend donc tous les exemplaires de la
     source, chacun avec son départ, et `ranger` les y ramènera. */
  if (!suite) db.prepare(`DELETE FROM objet_placement WHERE session_id = ?`).run(nid)
  for (const p of db
    .prepare(
      `SELECT id, place_id AS pl, character_id AS ch, origine_place_id AS og,
              init_place_id AS l, init_character_id AS c FROM objet_placement
        WHERE session_id = ?${
          suite
            ? ` AND place_id IS NULL
                AND (character_id IS NULL OR character_id IN (SELECT id FROM character WHERE kind = 'pj'))`
            : ''
        }`
    )
    .all(srcId) as { id: number; pl: number | null; ch: number | null; og: number | null; l: number | null; c: number | null }[])
    copierLigne('objet_placement', p.id, {
      session_id: nid,
      place_id: vers(lieux, p.pl),
      character_id: vers(pnj, p.ch),
      origine_place_id: vers(lieux, p.og),
      init_place_id: vers(lieux, p.l),
      init_character_id: vers(pnj, p.c)
    })

  rattacherASeance(nid, c)
  for (const o of ids(`SELECT id FROM objet WHERE session_id = ? ORDER BY ord, id`))
    if (!c.objets.has(o)) copierObjet(o, nid, c)

  for (const o of ids(`SELECT id FROM pochette_onglet WHERE session_id = ? ORDER BY ord, id`)) copierOnglet(o, nid, c)
  for (const d of ids(`SELECT id FROM pochette WHERE session_id = ? ORDER BY ord, id`))
    copierDoc(d, nid, c, suite ? 'actuel' : 'depart')
  /* Les textes du tarot préparés pour la séance, carte par carte. */
  copierTarot(srcId, nid)
}

function beatItems(beatId: number): Item[] {
  const ids = getDb()
    .prepare(`SELECT item_id AS id FROM beat_item WHERE beat_id = ? ORDER BY ord, item_id`)
    .all(beatId) as { id: number }[]
  return ids.map((r) => getItem(r.id)).filter((i): i is Item => i !== null)
}

export function listBeats(sessionId?: number): Beat[] {
  const sid = sessionId ?? activeSessionId()
  const rows = getDb()
    .prepare(
      `SELECT id, session_id AS sessionId, ord, at_time AS atTime, title, note, done,
              place_id AS placeId, presenter_joueurs AS presenterJoueurs
         FROM beat WHERE session_id = ? ORDER BY ord, id`
    )
    .all(sid) as any[]
  const pnj = getDb().prepare(`SELECT character_id AS id FROM beat_pnj WHERE beat_id = ?`)
  return rows.map((r) => ({
    ...r,
    done: !!r.done,
    presenterJoueurs: !!r.presenterJoueurs,
    items: beatItems(r.id),
    pnjIds: (pnj.all(r.id) as { id: number }[]).map((x) => x.id)
  }))
}

/** Les PNJ que ce moment met en scène, donnés en entier. */
export function setBeatPnjs(beatId: number, ids: number[]): void {
  const db = getDb()
  db.transaction(() => {
    db.prepare(`DELETE FROM beat_pnj WHERE beat_id = ?`).run(beatId)
    const ins = db.prepare(
      `INSERT OR IGNORE INTO beat_pnj (beat_id, character_id)
         SELECT ?, id FROM character WHERE id = ? AND kind = 'pnj'`
    )
    for (const id of ids) ins.run(beatId, id)
  })()
}

export function setBeatPresenterJoueurs(beatId: number, on: boolean): void {
  getDb().prepare(`UPDATE beat SET presenter_joueurs = ? WHERE id = ?`).run(on ? 1 : 0, beatId)
}

export function upsertBeat(input: {
  id?: number
  sessionId?: number
  atTime?: string | null
  title: string
  note?: string | null
  done?: boolean
  placeId?: number | null
}): Beat {
  const db = getDb()
  const sid = input.sessionId ?? activeSessionId()
  let id = input.id ?? 0

  if (id) {
    db.prepare(
      `UPDATE beat SET at_time = @atTime, title = @title, note = @note, done = @done,
                       place_id = @placeId
        WHERE id = @id`
    ).run({
      id,
      atTime: input.atTime ?? null,
      title: input.title,
      note: input.note ?? null,
      done: input.done ? 1 : 0,
      placeId: input.placeId ?? null
    })
  } else {
    const ord =
      ((db.prepare(`SELECT MAX(ord) AS m FROM beat WHERE session_id = ?`).get(sid) as any)?.m ?? -1) +
      1
    const info = db
      .prepare(
        `INSERT INTO beat (session_id, ord, at_time, title, note, done, place_id)
         VALUES (@sid, @ord, @atTime, @title, @note, @done, @placeId)`
      )
      .run({
        sid,
        ord,
        atTime: input.atTime ?? null,
        title: input.title,
        note: input.note ?? null,
        done: input.done ? 1 : 0,
        placeId: input.placeId ?? null
      })
    id = Number(info.lastInsertRowid)
  }
  return listBeats(sid).find((b) => b.id === id)!
}

/**
 * Les textes qui n'appartiennent qu'à ce moment : rangés dans un dossier
 * « Moments » et attachés à aucun autre. Ce sont eux qui partent avec lui ;
 * une image, un document rattaché depuis ailleurs, restent.
 */
export function textesPropres(beatId: number): string[] {
  const rows = getDb()
    .prepare(
      `SELECT i.rel_path AS rel FROM beat_item bi JOIN item i ON i.id = bi.item_id
        WHERE bi.beat_id = ? AND i.kind = 'doc' AND i.rel_path IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM beat_item o WHERE o.item_id = i.id AND o.beat_id <> ?)`
    )
    .all(beatId, beatId) as { rel: string }[]
  return rows.map((r) => r.rel).filter((rel) => rel.split('/').slice(-2, -1)[0] === DOSSIER_MOMENTS)
}

/**
 * Le fichier du texte porte le nom du moment : le titre fait foi, le fichier
 * (et sa version .txt) le suit. Pour un moment, ou pour tous ceux de la
 * campagne — à l'ouverture, ce qui rattrape les textes nés sous un autre nom.
 * Un nom déjà pris par un autre texte reçoit « (2) » et n'est plus retouché.
 * Rend le nombre de fichiers renommés.
 */
export function alignerNomsDesTextes(beatId?: number): number {
  const beats = (
    beatId
      ? getDb().prepare(`SELECT id, title FROM beat WHERE id = ?`).all(beatId)
      : getDb()
          .prepare(
            `SELECT b.id, b.title FROM beat b JOIN game_session g ON g.id = b.session_id
              WHERE g.campaign_id = ? ORDER BY b.session_id, b.ord, b.id`
          )
          .all(activeCampaignId())
  ) as { id: number; title: string }[]
  let n = 0
  for (const b of beats) {
    let voulu: string
    try {
      voulu = safeName(b.title)
    } catch {
      continue // un titre sans caractère utilisable : le fichier garde son nom
    }
    for (const rel of textesPropres(b.id)) {
      const nom = rel.split('/').pop()!.replace(/\.html?$/i, '')
      if (nom.toLowerCase() === voulu.toLowerCase()) continue
      if (nom.startsWith(`${voulu} (`) && /^ \(\d+\)$/.test(nom.slice(voulu.length))) continue
      const neuf = renameEntry(rel, voulu)
      renommerJumeauTxt(rel, neuf.split('/').pop()!.replace(/\.html?$/i, ''))
      n++
    }
  }
  return n
}

export function removeBeat(id: number): void {
  getDb().prepare(`DELETE FROM beat WHERE id = ?`).run(id)
}

export function reorderBeats(ids: number[]): void {
  const db = getDb()
  const stmt = db.prepare(`UPDATE beat SET ord = ? WHERE id = ?`)
  db.transaction(() => ids.forEach((id, i) => stmt.run(i, id)))()
}

export function attachToBeat(beatId: number, itemId: number): void {
  const ord =
    ((getDb().prepare(`SELECT MAX(ord) AS m FROM beat_item WHERE beat_id = ?`).get(beatId) as any)
      ?.m ?? -1) + 1
  getDb()
    .prepare(`INSERT OR IGNORE INTO beat_item (beat_id, item_id, ord) VALUES (?, ?, ?)`)
    .run(beatId, itemId, ord)
}

/**
 * Les textes posés dans le dossier « Moments » de la séance sans passer par
 * l'application (l'explorateur, une autre session) : chacun fait naître son
 * moment, au nom du fichier, à la suite des autres. Un texte déjà attaché à un
 * moment — de n'importe quelle séance — est laissé tel quel. Rend le nombre de
 * moments créés.
 */
export function adopterTextesDeMoments(sessionId?: number): number {
  const db = getDb()
  const sid = sessionId ?? activeSessionId()
  const seance = db.prepare(`SELECT folder_rel AS base FROM game_session WHERE id = ?`).get(sid) as
    | { base: string | null }
    | undefined
  if (!seance) return 0
  const dossier = `${dossierDeLApp(seance.base, DOSSIER_MOMENTS)}/`
  const orphelins = (
    db
      .prepare(
        `SELECT i.id, i.title, i.rel_path AS rel FROM item i
          WHERE i.campaign_id = ? AND i.kind = 'doc'
            AND substr(i.rel_path, 1, length(?)) = ?
            AND NOT EXISTS (SELECT 1 FROM beat_item bi WHERE bi.item_id = i.id)
          ORDER BY i.id`
      )
      .all(activeCampaignId(), dossier, dossier) as { id: number; title: string; rel: string }[]
  ).filter((r) => /\.html?$/i.test(r.rel) && !r.rel.slice(dossier.length).includes('/'))

  db.transaction(() => {
    for (const r of orphelins) {
      const b = upsertBeat({ sessionId: sid, title: r.title })
      attachToBeat(b.id, r.id)
    }
  })()
  return orphelins.length
}

export function detachFromBeat(beatId: number, itemId: number): void {
  getDb().prepare(`DELETE FROM beat_item WHERE beat_id = ? AND item_id = ?`).run(beatId, itemId)
}
