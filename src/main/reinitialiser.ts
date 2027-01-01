import { activeCampaignId, activeSessionId, getDb } from './db/index'
import * as chars from './db/repos/characters'
import * as objets from './db/repos/objets'
import * as rolls from './db/repos/rolls'
import * as surlignage from './db/repos/surlignage'
import * as sons from './db/repos/sons'
import * as mots from './db/repos/mots'
import * as tablesDes from './db/repos/tablesDes'
import { oublierBrouillard } from './db/repos/murs'
import type { ChoixReinit } from '@shared/types'

/**
 * Remettre la séance à son départ — pour la rejouer, ou pour l'essayer avant
 * la table. Le MJ coche ce qu'il veut remettre ; le reste ne bouge pas.
 *
 * Tout passe par un seul appel suivi par le défaire : un Ctrl+Z rend la
 * séance telle qu'elle était, objets, jauges, journaux, portes et coches
 * compris (voir CANAUX_TOUT_JEU, dans defaire.ts). Seuls les sons réarmés et
 * la mémoire du brouillard ne reviennent pas.
 */
export function reinitialiser(c: ChoixReinit): {
  objets: number
  jauges: number
  surlignages: number
  pions: number
  sons: number
  mots: number
  lieux: number
  nomsPieces: number
  portes: number
  empreintes: number
  documents: number
  coches: number
  carnet: number
  tirages: number
} {
  const db = getDb()
  const cid = activeCampaignId()
  let ranges = 0
  let jauges = 0

  const sid = activeSessionId()
  /* Les lieux de la séance, et tout ce qu'ils tiennent : les espaces communs
     de la campagne ne bougent pas, comme dans une séance dupliquée. */
  const LIEUX = `WITH RECURSIVE lieux(id) AS (
      SELECT id FROM place WHERE session_id = ${Number(sid)}
      UNION SELECT p.id FROM place p JOIN lieux l ON p.parent_id = l.id
    ) SELECT id FROM lieux`

  if (c.objets) {
    /* Tous les exemplaires de la séance : `ranger` ne bouge que ceux qui ont
       quitté leur emplacement initial, et laisse ceux qui l'ont perdu. */
    const ids = (
      db.prepare(`SELECT id FROM objet_placement WHERE session_id = ?`).all(sid) as { id: number }[]
    ).map((r) => r.id)
    ranges = objets.ranger(ids)
    /* Ceux qui n'ont pas bougé mais qu'on a trouvés ou montrés sur place
       redeviennent à trouver : leur état de départ. */
    ranges += db
      .prepare(
        `UPDATE objet_placement SET etat = COALESCE(init_etat, 'cache')
          WHERE session_id = ? AND port = 'lieu' AND init_port = 'lieu'
            AND place_id = init_place_id AND etat IS NOT COALESCE(init_etat, 'cache')`
      )
      .run(sid).changes
    /* Les meubles fouillés se referment : il faudra le redemander. */
    db.prepare(`UPDATE inventaire SET ouvert = 0 WHERE session_id = ? AND a_fouiller = 1 AND ouvert = 1`).run(sid)
  }

  const lieux = c.lieux ? db.prepare(`UPDATE place SET seen = 0 WHERE seen = 1 AND id IN (${LIEUX})`).run().changes : 0
  /* L'écran des joueurs, la Régie et les téléphones oublient ce qu'ils avaient vu. */
  if (c.lieux) oublierBrouillard()

  /* Les noms écrits sur le plan des joueurs : masqués, comme une pièce neuve. */
  const nomsPieces = c.nomsPieces
    ? db.prepare(`UPDATE place SET nom_montre = 0 WHERE nom_montre = 1 AND id IN (${LIEUX})`).run().changes
    : 0

  /* Portes, fenêtres, murs à abattre : fermés. Les verrous préparés restent. */
  const portes = c.portes
    ? db
        .prepare(
          `UPDATE ouverture SET ouverte = 0
            WHERE ouverte = 1 AND mur_id IN (SELECT id FROM mur WHERE place_id IN (${LIEUX}))`
        )
        .run().changes
    : 0

  /* Les empreintes de nouveau à trouver. Leur numéro et leur photo déjà
     transposée restent : la rephotographier ne la mettra pas deux fois. */
  const empreintes = c.empreintes
    ? db.prepare(`UPDATE empreinte SET etat = 'cache' WHERE etat <> 'cache' AND place_id IN (${LIEUX})`).run()
        .changes
    : 0

  /* La Pochette comme neuve : montré ce qui l'est par défaut et rien d'autre,
     rien de lu, aucune étoile. */
  let documents = 0
  if (c.pochette) {
    documents = db
      .prepare(`UPDATE pochette SET visible = par_defaut WHERE session_id = ? AND visible <> par_defaut`)
      .run(sid).changes
    db.prepare(`DELETE FROM pochette_lu WHERE pochette_id IN (SELECT id FROM pochette WHERE session_id = ?)`).run(sid)
    db.prepare(`DELETE FROM pochette_favori WHERE pochette_id IN (SELECT id FROM pochette WHERE session_id = ?)`).run(sid)
  }

  /* Ce qu'on a coché en jouant : moments, trame, fiches des lieux. */
  let coches = 0
  if (c.coches) {
    coches += db.prepare(`UPDATE beat SET done = 0 WHERE session_id = ? AND done = 1`).run(sid).changes
    coches += db.prepare(`UPDATE trame_carte SET fait = 0 WHERE session_id = ? AND fait = 1`).run(sid).changes
    coches += db.prepare(`UPDATE lieu_scenario SET fait = 0 WHERE fait = 1 AND place_id IN (${LIEUX})`).run().changes
    coches += db.prepare(`UPDATE lieu_carte SET fait = 0 WHERE fait = 1 AND place_id IN (${LIEUX})`).run().changes
  }

  /* Le carnet des chasseurs vierge ; l'entité choisie par le MJ reste. */
  const carnet = c.carnet ? db.prepare(`DELETE FROM carnet_marque WHERE session_id = ?`).run(sid).changes : 0

  const persos = chars
    .listCharacters()
    .filter((p) => !p.horsJeu && ((p.kind === 'pj' && c.jaugesPj) || (p.kind === 'pnj' && c.jaugesPnj)))
  for (const p of persos)
    for (const [cle, g] of Object.entries(p.data.gauges)) {
      if (g.value >= g.max) continue
      chars.adjustGauge(p.id, cle, g.max - g.value, 'Réinitialisation de la séance')
      jauges++
    }

  if (c.modifs)
    for (const p of chars.listCharacters())
      if (p.kind === 'pj' && (p.data.modifs ?? []).length) chars.setModifs(p.id, [])

  /* Les journaux en dernier : les remises au maximum ci-dessus n'y laissent pas de trace. */
  if (c.journalJauges)
    db.prepare(`DELETE FROM character_log WHERE character_id IN (SELECT id FROM character WHERE campaign_id = ?)`).run(
      cid
    )
  if (c.journalJets && c.jetsMj) rolls.clearSessionRolls()
  else if (c.journalJets) rolls.clearSessionRolls('joueurs')
  else if (c.jetsMj) rolls.clearSessionRolls('mj')
  const tirages = c.tiragesTables ? tablesDes.effacerTirages(sid) : 0
  const surlignages = c.surlignages ? surlignage.toutEffacer() : 0
  /* Les joueurs quittent le plateau : on les reposera là où la partie reprend.
     Les pions des PNJ et les images restent où le MJ les a mis. */
  const pions = c.pionsPj
    ? db
        .prepare(
          `DELETE FROM pion WHERE character_id IN (SELECT id FROM character WHERE campaign_id = ? AND kind = 'pj')`
        )
        .run(cid).changes
    : 0

  /* Les sons posés « une seule fois » déjà joués se réarment. Hors du
     Ctrl+Z, comme un son qui part : ça se réarme, ça ne s'annule pas. */
  const sonsRearmes = c.sons ? sons.rearmerTout(cid) : 0

  /* Les mots secrets partis quittent les téléphones et attendent de nouveau
     sur leur moment : rejouer la scène les renverra. */
  const motsRepris = c.mots ? mots.reprendreTout() : 0

  return {
    objets: ranges,
    tirages,
    jauges,
    surlignages,
    pions,
    sons: sonsRearmes,
    mots: motsRepris,
    lieux,
    nomsPieces,
    portes,
    empreintes,
    documents,
    coches,
    carnet
  }
}
