/**
 * Le portable des joueurs.
 *
 * Une table, ce sont des gens autour d'un écran — et chacun son téléphone dans
 * la poche. Ce module ouvre une petite porte sur le réseau local pour que
 * chaque joueur consulte sa fiche, note son dé et pousse son pion sans passer
 * par-dessus l'épaule du maître du jeu.
 *
 * Trois règles tiennent tout le reste :
 *
 *  — **Le réseau local, et rien d'autre.** Le serveur écoute sur le Wi-Fi de la
 *    maison. Rien ne sort, rien n'entre d'ailleurs, aucun compte nulle part.
 *  — **Le PC reste le maître.** Il ouvre l'accès quand il veut, le referme
 *    quand il veut, et voit qui est connecté. Un téléphone ne peut rien faire
 *    que le MJ n'ait autorisé.
 *  — **Un joueur n'agit que sur lui-même.** Sa fiche, son jet, son pion. Les
 *    jauges restent au MJ, qui les journalise ; l'écran gelé le reste.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { basename, extname, join, normalize } from 'node:path'
import { BrowserWindow, app } from 'electron'
import { toDataURL } from 'qrcode'
import { activeCampaignId, activeSessionId, getDb, isDbOpen } from './db'
import { absOf, insideRoot } from './library'
import { copieReduite, mediaUrl, vignettesDir } from './vault'
import { plageDemandee } from './plage'
import { PORTS_SECOURS, ecouterPremier } from './ports'
import * as chars from './db/repos/characters'
import * as players from './db/repos/players'
import { addPion, listPionsVus, movePion, tournerPion } from './db/repos/pions'
import { arreterVol } from './pionsEnVol'
import { listPoints } from './db/repos/passages'
import { getPlace } from './db/repos/places'
import { passageSous, pointDArrivee, questionDuPassage } from '@shared/passages'
import { pionSurPlan, planVersPion } from '@shared/chasse'
import { calqueDe, listMurs } from './db/repos/murs'
import { echelleDe, planDe, type EchelleBrute } from './db/repos/echelle'
import type { Terrain, PortePx } from '@shared/fleches'
import { barrieres, cheminContraint, distanceAuSegment, RAYON_PION, type Pt } from '@shared/murs'
import { bordsOuverture, DEVANT_LA_PORTE } from '@shared/ouvertures'
import { classerAdresses } from '@shared/adresses'
import { porteConnue, porteFranchissable, type DemandeFouille, type DemandePorte, type Inventaire, type Ouverture, type PointMur } from '@shared/types'
import * as ouvertures from './db/repos/ouvertures'
import * as poche from './db/repos/pochette'
import * as motsRepo from './db/repos/mots'
import * as objets from './db/repos/objets'
import * as carnet from './carnet'
import * as carnetChasse from './db/repos/carnetChasse'
import type { CarnetVu } from '@shared/carnetChasse'
import { lireCampagne, lirePoste, type ReglagesPoste } from '@shared/reglages'
import { monnaiesActives } from '@shared/monnaies'
import { refusSac } from '@shared/sac'
import { DE_SEUL, FACES_DES, modificateur, naturel, nomDuJet } from '@shared/jet'
import * as reglagesCampagne from './db/repos/reglages'
import * as display from './display'
import * as bruitages from './bruitages'
import * as dons from './dons'
import * as fouille from './fouille'
import * as wowFiches from './wowFiches'
import { portActuel as portDuJeuWow } from './wowServeur'
import { slugJoueurWow } from '@shared/wow'
import * as prepa from './preparation'
import { exigenceDe } from '@shared/preparation'
import * as chasse from './chasse'
import * as parole from './parole'
import { bonusParCarac, noterJet } from './jetDuPerso'
import * as rolls from './db/repos/rolls'
import { bonusDuPerso, ditDuree } from '@shared/modifs'
import { EMPLACEMENTS_OBJET, PION_COULEURS, etatDeVie } from '@shared/types'
import { AbonneSse } from './fluxSse'
import type { DisplayState, SkillSpec, StatSpec, EchellePlan, CadreCarre, MobileInfo, MobileDevice, MobileNudge, MobilePing, StatsEcran } from '@shared/types'

/**
 * Le port et le nombre d'appareils sont des réglages du poste : ils se lisent
 * au moment de s'en servir, jamais gardés dans une constante. Un port déjà
 * pris par un autre logiciel se change alors dans la fenêtre des paramètres,
 * au lieu de condamner les portables pour la soirée.
 */
const reglages = (): ReglagesPoste => lirePoste(carnet.reglagesPoste())
const PORT_VOULU = (): number => reglages().port
/** Celui qui s'est vraiment ouvert : un port de secours, si le voulu se refuse. */
let portOuvert: number | null = null
const PORT = (): number => portOuvert ?? PORT_VOULU()
/** Deux appareils par joueur par défaut : le portable et la tablette, pas la maisonnée. */
const MAX_APPAREILS = (): number => reglages().appareils
/** On dit « il déplace son pion » encore cinq secondes après son dernier geste. */
const REMUE_MS = 5000

let serveur: Server | null = null
/**
 * L'invitation : le code que porte le QR.
 *
 * Elle ne s'éteint pas toute seule. Un code qui périme, c'est un QR à refaire
 * chaque fois qu'un joueur arrive en retard ou change de téléphone — et le
 * réseau est celui de la maison, pas la rue. Elle vit tant que le projet est
 * ouvert, et le même code vaut toute la soirée.
 */
let invite: string | null = null
/** L'image du code, gardée : la remontrer ne doit pas la refabriquer. */
let qrImage: string | null = null
let mj: BrowserWindow | null = null

/**
 * Les flux ouverts vers les téléphones, par jeton d'appareil. On n'y écrit
 * jamais directement : `abonne` tient la contre-pression (voir `fluxSse.ts`).
 */
const flux = new Map<string, { res: ServerResponse; abonne: AbonneSse; playerId: number }[]>()

/*
 * Les statistiques de la séance que le MJ laisse emporter aux joueurs : une
 * fois révélées à l'écran, il coche « Enregistrables par les joueurs », et
 * chaque téléphone peut en faire une image — celle du groupe, et la sienne.
 * Gardées le temps que l'application tourne ; décocher les reprend.
 */
let statsPartagees: StatsEcran | null = null

export function partagerStats(stats: StatsEcran | null): boolean {
  statsPartagees = stats
  broadcast()
  return statsPartagees !== null
}

export function statsSontPartagees(): boolean {
  return statsPartagees !== null
}

/** Les statistiques telles qu'un téléphone les reçoit : les portraits en adresse du réseau. */
function statsPourTelephone(): StatsEcran | null {
  if (!statsPartagees) return null
  const s = statsPartagees
  const visage = <V extends { url: string | null }>(v: V): V => ({ ...v, url: httpMedia(relDeUrl(v.url)) })
  return {
    ...s,
    faits: s.faits.map((f) => ({ ...f, visage: f.visage ? visage(f.visage) : null })),
    joueurs: s.joueurs.map(visage)
  }
}
/** Qui remue son pion en ce moment, et jusqu'à quand. */
const remuent = new Map<number, { nom: string; jusqua: number; minuteur: NodeJS.Timeout }>()

export function bindMjWindow(w: BrowserWindow): void {
  mj = w
}

/* ============================================================
   L'adresse à laquelle les joueurs nous trouvent
   ============================================================ */

/**
 * L'adresse du poste sur le réseau local.
 *
 * On ne garde que l'IPv4 d'une interface réelle. Les cartes virtuelles —
 * VirtualBox, WSL, Docker — portent des adresses qu'aucun téléphone ne sait
 * joindre : les proposer enverrait le joueur sur une page qui ne répond pas.
 */
export function adresses(): { nom: string; ip: string }[] {
  const candidates: { nom: string; ip: string }[] = []

  for (const [nom, liste] of Object.entries(networkInterfaces())) {
    for (const i of liste ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue
      candidates.push({ nom, ip: i.address })
    }
  }

  /* Le Wi-Fi d'abord, les réseaux internes et le 169.254 en dernier (voir `classerAdresses`). */
  return classerAdresses(candidates)
}

/**
 * L'adresse qu'on annonce.
 *
 * Le réglage du poste l'emporte s'il désigne une carte encore là : sur une
 * machine qui a deux réseaux, le QR ne peut en porter qu'un, et la devinette
 * envoyait le joueur sur celui qui ne répond pas.
 */
function adresseLocale(): string | null {
  const liste = adresses()
  const voulue = reglages().adresse
  if (voulue && liste.some((c) => c.ip === voulue)) return voulue
  return liste[0]?.ip ?? null
}

const baseUrl = (): string | null => {
  const ip = adresseLocale()
  return ip ? `http://${ip}:${PORT()}` : null
}

/* ============================================================
   Les appareils appairés
   ============================================================ */

function toDevice(r: any): MobileDevice {
  return {
    id: r.id,
    playerId: r.player_id,
    playerName: r.player_name,
    playerColor: r.player_color,
    characterName: r.character_name,
    label: r.label,
    pairedAt: r.paired_at,
    lastSeen: r.last_seen,
    /* « En ligne » ne se devine pas : c'est un flux ouvert, ou rien. */
    online: flux.has(r.token) && (flux.get(r.token)?.length ?? 0) > 0,
    spectateur: !!r.spectateur
  }
}

export function listDevices(): MobileDevice[] {
  if (!isDbOpen()) return []
  return (
    getDb()
      .prepare(
        `SELECT d.id, d.player_id, d.token, d.label, d.paired_at, d.last_seen, d.spectateur,
                p.name AS player_name, p.color AS player_color, c.name AS character_name
           FROM mobile_device d
           JOIN player p ON p.id = d.player_id
      LEFT JOIN character c ON c.id = p.character_id
          WHERE p.campaign_id = ?
          ORDER BY p.ord, d.paired_at`
      )
      .all(activeCampaignId()) as any[]
  ).map(toDevice)
}

/**
 * Retâter la ligne d'un appareil et couper son flux. Dit si elle existait.
 *
 * Trois chemins mènent ici : le MJ qui déconnecte un téléphone, le téléphone
 * qui s'oublie lui-même, et le même téléphone qui revient se faire appairer
 * autrement. Aucun des trois ne doit laisser de ligne fantôme derrière lui :
 * elle compterait encore dans les deux appareils alloués au joueur.
 */
function supprimerAppareil(id: number): boolean {
  const db = getDb()
  const r = db.prepare(`SELECT token FROM mobile_device WHERE id = ?`).get(id) as
    | { token: string }
    | undefined
  if (!r) return false
  for (const { res } of flux.get(r.token) ?? []) res.end()
  flux.delete(r.token)
  db.prepare(`DELETE FROM mobile_device WHERE id = ?`).run(id)
  return true
}

export function revokeDevice(id: number): void {
  if (supprimerAppareil(id)) prevenirMj()
}

/** Couper tous les appareils de la campagne : chacun devra rescanner. */
export function revokeAllDevices(): void {
  const ids = info().devices.map((d) => d.id)
  let un = false
  for (const id of ids) un = supprimerAppareil(id) || un
  if (un) prevenirMj()
}

/** Le jeton présenté par un téléphone, s'il vaut encore quelque chose. */
function appareilDe(
  token: string | null
): { id: number; playerId: number; spectateur: boolean } | null {
  if (!token || !isDbOpen()) return null
  const r = getDb()
    .prepare(
      `SELECT d.id, d.player_id AS playerId, d.spectateur FROM mobile_device d
         JOIN player p ON p.id = d.player_id
        WHERE d.token = ? AND p.campaign_id = ?`
    )
    .get(token, activeCampaignId()) as { id: number; playerId: number; spectateur: number } | undefined
  if (r) {
    getDb().prepare(`UPDATE mobile_device SET last_seen = datetime('now') WHERE id = ?`).run(r.id)
  }
  return r ? { id: r.id, playerId: r.playerId, spectateur: !!r.spectateur } : null
}

/** L'état poussé à un appareil : celui du joueur suivi, et s'il ne fait que regarder. */
function etatPour(
  ap: { playerId: number; spectateur: boolean },
  appareils: ReturnType<typeof chasse.lecteurTelephones> = chasse.lecteurTelephones(),
  carnetVu: CarnetVu = carnetChasse.vu()
) {
  return { ...etatJoueur(ap.playerId, appareils, carnetVu), spectateur: ap.spectateur }
}

/**
 * La clé que le téléphone porte sur lui, telle qu'on accepte de la lire.
 *
 * Elle ne prouve rien — elle ne donne accès à rien : elle sert seulement à
 * reconnaître un appareil déjà venu. On la borne quand même, pour n'écrire en
 * base que ce qu'on a demandé.
 */
function cleAppareil(brut: unknown): string | null {
  return typeof brut === 'string' && /^[0-9a-f]{16,64}$/.test(brut) ? brut : null
}

/** La ligne de cet appareil dans la campagne ouverte, s'il en a une. */
function appareilParCle(cle: string): { id: number } | null {
  const r = getDb()
    .prepare(
      `SELECT d.id FROM mobile_device d
         JOIN player p ON p.id = d.player_id
        WHERE d.device_key = ? AND p.campaign_id = ?`
    )
    .get(cle, activeCampaignId()) as { id: number } | undefined
  return r ?? null
}

/* ============================================================
   Ouvrir et refermer
   ============================================================ */

export function info(): MobileInfo {
  const base = serveur ? baseUrl() : null
  return {
    running: serveur !== null,
    url: base,
    lien: base && invite ? `${base}/?i=${invite}` : null,
    port: PORT(),
    portVoulu: PORT_VOULU(),
    inviteOpen: invite !== null,
    qr: qrImage,
    devices: listDevices(),
    maxPerPlayer: MAX_APPAREILS(),
    adresses: adresses(),
    adresse: adresseLocale()
  }
}

/** Le code gardé en base, et celui qu'on y écrit. */
function codeEnBase(): string | null {
  if (!isDbOpen()) return null
  const r = getDb()
    .prepare(`SELECT mobile_invite FROM campaign WHERE id = ?`)
    .get(activeCampaignId()) as { mobile_invite: string | null } | undefined
  return r?.mobile_invite ?? null
}

function garderCode(code: string | null): void {
  if (!isDbOpen()) return
  getDb()
    .prepare(`UPDATE campaign SET mobile_invite = ? WHERE id = ?`)
    .run(code, activeCampaignId())
}

/**
 * Rallume l'accès à l'ouverture d'un projet qui en avait un.
 *
 * Sans cela, les téléphones déjà appairés parleraient dans le vide jusqu'à ce
 * que le MJ pense à rouvrir le panneau — et il n'a aucune raison d'y penser,
 * puisque de son côté rien n'a l'air fermé.
 */
export async function restore(): Promise<void> {
  const code = codeEnBase()
  if (!code) return
  try {
    await open()
    console.log('[portable] accès rallumé pour cette campagne')
  } catch (e) {
    console.error('[portable] impossible de rallumer :', e)
  }
}

/** Démarre le serveur s'il dort, et ouvre l'accès des téléphones. */
export async function open(): Promise<{ info: MobileInfo; qr: string | null }> {
  if (!serveur) {
    /* Le voulu d'abord, toujours : dès qu'il se libère, on y revient. Pris par
       un autre logiciel ou réservé par Windows, on passe à un port de secours. */
    const voulu = PORT_VOULU()
    const s = createServer(router)
    serveur = s
    try {
      const p = await ecouterPremier(s, [voulu, ...PORTS_SECOURS], '0.0.0.0')
      /* Refermé entre-temps : on ne laisse pas un serveur orphelin. */
      if (serveur !== s) {
        s.close()
        return { info: info(), qr: qrImage }
      }
      portOuvert = p
    } catch (e) {
      if (serveur === s) serveur = null
      throw new Error(`Impossible d'ouvrir le port ${voulu}, ni aucun port de secours : ${String(e)}`)
    }
    if (portOuvert !== voulu) console.warn(`[portable] port ${voulu} indisponible, secours sur ${portOuvert}`)
    console.log(`[portable] serveur ouvert sur ${baseUrl() ?? `le port ${PORT()}`}`)
  }

  /* Le même code d'une séance à l'autre : il dort en base, et ne se refabrique
     que s'il n'y en a jamais eu. */
  if (!invite) invite = codeEnBase() ?? randomBytes(4).toString('hex')
  garderCode(invite)

  const base = baseUrl()
  qrImage = base
    ? await toDataURL(`${base}/?i=${invite}`, {
        margin: 1,
        width: 420,
        color: { dark: '#0a1013', light: '#e7e2d4' }
      })
    : null

  prevenirMj()
  return { info: info(), qr: qrImage }
}

/**
 * Tendre le code à la table, ou le retirer.
 *
 * C'est un geste à part de l'ouverture de l'accès : l'accès reste ouvert toute
 * la séance, le code ne reste à l'écran que le temps que chacun scanne.
 */
export function showOnPlayers(on: boolean): MobileInfo {
  const base = baseUrl()
  if (on && qrImage && base) display.setQr({ dataUrl: qrImage, url: base.replace('http://', '') })
  else display.setQr(null)
  return info()
}

/**
 * Referme l'invitation. Les appareils déjà appairés restent connectés : on
 * ferme la porte d'entrée, on ne met personne dehors.
 */
export function closeInvite(): MobileInfo {
  invite = null
  qrImage = null
  garderCode(null)
  display.setQr(null)
  prevenirMj()
  return info()
}

/** Éteint tout — à la fermeture d'un projet ou de l'application. */
/**
 * Le port ou l'adresse viennent de changer dans les paramètres.
 *
 * On ne sait pas déplacer un serveur déjà ouvert : on le referme et on le
 * rouvre. Les téléphones appairés se reconnectent d'eux-mêmes — ils gardent
 * leur jeton — mais ils devront viser la nouvelle adresse, et c'est pourquoi
 * la fenêtre des paramètres le dit avant qu'on y touche.
 */
export async function reconfigurer(): Promise<MobileInfo> {
  if (!serveur) return info()
  const ouvert = invite !== null
  const code = invite
  serveur.close()
  serveur = null
  portOuvert = null
  if (ouvert) {
    invite = code
    await open()
  }
  return info()
}

export function stop(): void {
  invite = null
  qrImage = null
  if (isDbOpen()) display.setQr(null)
  for (const liste of flux.values()) for (const { res } of liste) res.end()
  flux.clear()
  for (const r of remuent.values()) clearTimeout(r.minuteur)
  remuent.clear()
  serveur?.close()
  serveur = null
  portOuvert = null
}

/* ============================================================
   Ce que le PC apprend des téléphones
   ============================================================ */

function versMj(canal: string, charge: unknown): void {
  if (mj && !mj.isDestroyed()) mj.webContents.send(canal, charge)
}

const prevenirMj = (): void => versMj('mobile:info', info())

prepa.brancher(versMj, () => broadcast())

/**
 * « Alexis déplace son pion. »
 *
 * Un déplacement, ce sont vingt messages par seconde ; on n'en fait qu'un seul
 * état, qui s'éteint cinq secondes après le dernier geste. Le MJ voit que ça
 * bouge sans que l'écran clignote à chaque pixel.
 */
function remue(playerId: number, nom: string): void {
  const avant = remuent.get(playerId)
  if (avant) clearTimeout(avant.minuteur)
  const minuteur = setTimeout(() => {
    remuent.delete(playerId)
    versMj('mobile:nudge', nudges())
  }, REMUE_MS)
  remuent.set(playerId, { nom, jusqua: Date.now() + REMUE_MS, minuteur })
  if (!avant) versMj('mobile:nudge', nudges())
}

const nudges = (): MobileNudge[] =>
  [...remuent.entries()].map(([playerId, r]) => ({ playerId, playerName: r.nom }))

/* ============================================================
   « Il est devant la porte : l'ouvrir ? »
   ============================================================ */

/**
 * Une demande par joueur, au plus — son pion n'est devant qu'une porte à la
 * fois. `refusee` : le MJ a dit non, on ne repose pas la question tant que le
 * pion ne s'est pas éloigné de cette porte-là.
 */
const demandesPorte = new Map<number, DemandePorte & { refusee: boolean }>()

const listeDemandesPorte = (): DemandePorte[] =>
  [...demandesPorte.values()]
    .filter((d) => !d.refusee)
    .map(({ refusee: _r, ...d }) => d)

const prevenirPortes = (): void => versMj('mobile:portes', listeDemandesPorte())

/**
 * La porte la plus proche du pion parmi celles que `garder` retient, s'il est
 * devant. `marge` élargit un peu la portée : le téléphone juge au plus juste,
 * le poste ne doit pas lui refuser un geste pour un pas d'écart.
 */
function porteDevant(
  placeId: number,
  pion: { x: number; y: number },
  garder: (o: Ouverture) => boolean,
  marge = 1
): Ouverture | null {
  const cal = mursEtPortes(placeId)
  if (!cal.ouvertures.length) return null
  const { w, h } = repereDuPlan(placeId)
  const murs = new Map(cal.murs.map((m) => [m.id, m]))
  const p = { x: pion.x * w, y: pion.y * h }
  const portee = Math.max(w, h) * DEVANT_LA_PORTE * marge
  let meilleure: { o: Ouverture; d: number } | null = null
  for (const o of cal.ouvertures) {
    /* Un mur à abattre ne se pousse pas : c'est le MJ qui l'ouvre. */
    if (!porteConnue(o) || !garder(o)) continue
    const m = murs.get(o.murId)
    if (!m) continue
    const { a, b } = bordsOuverture(m, o)
    const d = distanceAuSegment(p, { x: a[0] * w, y: a[1] * h }, { x: b[0] * w, y: b[1] * h })
    if (d <= portee && (!meilleure || d < meilleure.d)) meilleure = { o, d }
  }
  return meilleure?.o ?? null
}

/**
 * Le pion d'un joueur vient de bouger : est-il arrivé devant une porte
 * verrouillée ? Les autres, il les pousse lui-même depuis son téléphone
 * (`/api/porte`) : le MJ n'est dérangé que pour celles qui lui résistent.
 */
function surveillerPorte(
  placeId: number,
  joueur: { id: number; color: string | null },
  perso: { name: string },
  pion: { x: number; y: number }
): void {
  const o = porteDevant(placeId, pion, (o) => o.verrouillee)
  const avant = demandesPorte.get(joueur.id)
  if (!o) {
    if (avant) {
      demandesPorte.delete(joueur.id)
      if (!avant.refusee) prevenirPortes()
    }
    return
  }
  if (avant?.ouvertureId === o.id && avant.verrouillee === o.verrouillee) return
  demandesPorte.set(joueur.id, {
    playerId: joueur.id,
    nom: perso.name,
    couleur: joueur.color,
    ouvertureId: o.id,
    porte: o.nom?.trim() || 'Porte',
    verrouillee: o.verrouillee,
    /* Toujours la même porte : un refus tient, même si on l'a verrouillée depuis. */
    refusee: avant?.ouvertureId === o.id ? avant.refusee : false
  })
  prevenirPortes()
}

/**
 * La réponse du MJ. Ouvrir, c'est aussi déverrouiller : s'il dit oui à une
 * porte fermée à clé, c'est qu'il la laisse passer.
 */
export function repondrePorte(playerId: number, ouvrir: boolean): void {
  const d = demandesPorte.get(playerId)
  if (!d) return
  if (ouvrir) {
    const avant = ouvertures.getOuverture(d.ouvertureId)
    bruitages.porteABouge(avant, ouvertures.updateOuverture(d.ouvertureId, { ouverte: true, verrouillee: false }))
    demandesPorte.delete(playerId)
    porteABouge()
  } else d.refusee = true
  prevenirPortes()
}

/** Une porte s'est ouverte ou fermée : la chasse, la table et les téléphones relisent. */
function porteABouge(): void {
  chasse.plansChanges()
  chasse.recalculer(false)
  display.calqueABouge()
  revoirDemandesPorte()
}

/**
 * Le joueur ouvre ou referme une porte devant son pion. Seulement une porte
 * que le MJ n'a pas verrouillée — celles-là passent par lui — et seulement
 * sur le lieu à l'écran, avec son pion devant : le téléphone ne pousse pas
 * une porte à l'autre bout de la maison.
 */
function basculerPorte(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })

  const d = display.getState()
  if (d.frozen) return json(res, 409, { erreur: 'gele' })
  if (sousLeVoile(d)) return json(res, 409, { erreur: 'L’écran est noir : attends un instant.' })
  if (d.placeId == null) return json(res, 409, { erreur: 'Aucun lieu à l’écran.' })
  const mien = listPionsVus(d.placeId).find((p) => p.characterId === perso.id)
  if (!mien) return json(res, 409, { erreur: 'Ton pion n’est pas sur ce lieu.' })

  const id = Number(corps.ouvertureId)
  const ouvrir = corps.ouvrir === true
  const o = porteDevant(d.placeId, pionVersPlan(d.placeId, mien), (o) => o.id === id, 1.25)
  if (!o) return json(res, 409, { erreur: 'Ton pion n’est plus devant cette porte.' })
  if (o.verrouillee) return json(res, 403, { erreur: 'Porte verrouillée : le maître du jeu est prévenu.' })
  if (o.ouverte !== ouvrir) {
    bruitages.porteABouge(o, ouvertures.updateOuverture(o.id, { ouverte: ouvrir }))
    porteABouge()
  }
  json(res, 200, { ok: true })
}

/**
 * Une porte a bougé ailleurs — à la Régie, ou par la réponse à un autre
 * joueur : les demandes qui l'attendaient n'ont plus d'objet. Une porte que le
 * MJ vient de déverrouiller non plus : le joueur l'ouvre désormais lui-même.
 */
export function revoirDemandesPorte(): void {
  let change = false
  for (const [id, d] of demandesPorte) {
    const o = ouvertures.getOuverture(d.ouvertureId)
    if (!o || porteFranchissable(o) || !o.verrouillee) {
      demandesPorte.delete(id)
      change = true
    } else if (o.verrouillee !== d.verrouillee || (o.nom?.trim() || 'Porte') !== d.porte) {
      d.verrouillee = o.verrouillee
      d.porte = o.nom?.trim() || 'Porte'
      change = true
    }
  }
  if (change) prevenirPortes()
}

/** Ce que le MJ doit trancher, à l'instant — relu à l'ouverture de sa fenêtre. */
export const demandesDePorte = (): DemandePorte[] => listeDemandesPorte()

/* ============================================================
   « Fouiller le comptoir » — le joueur demande, le MJ tranche
   ============================================================ */

/** Le dernier envoi au MJ : une diffusion qui n'y change rien ne le redérange pas. */
let fouillesDites = '[]'

/** Les demandes de fouille à l'instant — relues à l'ouverture de la fenêtre du MJ. */
export const demandesDeFouille = (): DemandeFouille[] => fouille.enAttente()

/** Un pion parti, un meuble ouvert ou rempli autrement : les demandes suivent, et le MJ avec. */
function revoirFouilles(): void {
  fouille.revoir()
  const liste = fouille.enAttente()
  const cle = JSON.stringify(liste)
  if (cle === fouillesDites) return
  fouillesDites = cle
  versMj('mobile:fouilles', liste)
}

/** Le joueur devant un meuble demande à le fouiller : rien ne s'ouvre sans le MJ. */
function demanderFouille(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })
  const d = display.getState()
  if (d.frozen) return json(res, 409, { erreur: 'gele' })
  if (sousLeVoile(d)) return json(res, 409, { erreur: 'L’écran est noir : attends un instant.' })
  const refus = fouille.demander(perso.id, Number(corps.inventaireId))
  if (refus) return json(res, 409, { erreur: refus })
  broadcast()
  json(res, 200, { ok: true })
}

/** La réponse du MJ : oui, le meuble s'ouvre et le téléphone montre ce qu'il contient. */
export function repondreFouille(characterId: number, inventaireId: number, oui: boolean): void {
  if (fouille.repondre(characterId, inventaireId, oui)) versMj('objets:changes', null)
  broadcast()
}

/* ============================================================
   « Descendre ? » — les passages d'un plan à l'autre
   ============================================================ */

/**
 * Le passage où se tient le pion de chaque joueur, s'il en a un sous lui. La
 * question ne se pose qu'en **entrant** dans le rond : celui qui a dit non, ou
 * qui vient d'arriver par l'escalier, ne la revoit qu'après s'en être éloigné.
 */
const dansLePassage = new Map<number, number>()
/** La question posée au joueur, en attente de son oui ou de son non. */
const passagesOfferts = new Map<number, number>()

/** Le pion d'un joueur vient de bouger sur le plan `placeId` : arrive-t-il sur un passage ? */
function surveillerPassage(placeId: number, playerId: number, pion: { x: number; y: number }): void {
  const plan = planDe(placeId)
  const { w, h } = repereDuPlan(plan)
  const p = passageSous(listPoints(plan), pion, h / w)
  const avant = passagesOfferts.get(playerId)
  if (!p) {
    dansLePassage.delete(playerId)
    if (avant != null) passagesOfferts.delete(playerId)
    return
  }
  if (dansLePassage.get(playerId) === p.id) return
  dansLePassage.set(playerId, p.id)
  passagesOfferts.set(playerId, p.id)
  /* Le pion qui marche diffuse déjà ; la question part avec lui. */
}

/** La question à montrer à ce joueur, s'il en a une. */
function passageOffert(playerId: number, placeId: number | null): { id: number; question: string } | null {
  const id = passagesOfferts.get(playerId)
  if (id == null || placeId == null) return null
  const p = listPoints(planDe(placeId)).find((x) => x.id === id)
  if (!p || p.versPlaceId == null) return null
  const ici = getPlace(p.placeId)?.name ?? ''
  const la = getPlace(p.versPlaceId)?.name ?? ''
  return { id: p.id, question: questionDuPassage(p, ici, la) }
}

/**
 * Sa réponse. Oui : son pion quitte ce plan pour l'autre, sur le passage qui
 * en revient (sinon au point de départ), sans attendre le MJ — qui est
 * seulement prévenu. Le plan à l'écran ne change pas : le joueur reste dans le
 * noir tant que le MJ n'a pas mis l'autre plan à l'écran.
 */
function repondrePassage(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })
  const id = Number(corps.id)
  if (passagesOfferts.get(ap.playerId) !== id) return json(res, 409, { erreur: 'Tu n’es plus sur ce passage.' })
  passagesOfferts.delete(ap.playerId)
  if (corps.oui !== true) {
    broadcast()
    return json(res, 200, { ok: true })
  }

  const d = display.getState()
  if (d.frozen) return json(res, 409, { erreur: 'gele' })
  if (sousLeVoile(d)) return json(res, 409, { erreur: 'L’écran est noir : attends un instant.' })
  if (d.pionsEnPause) return json(res, 409, { erreur: EN_PAUSE })
  const p = d.placeId != null ? listPoints(planDe(d.placeId)).find((x) => x.id === id) : undefined
  const mien = d.placeId != null ? listPionsVus(d.placeId).find((x) => x.characterId === perso.id) : undefined
  if (!p || p.versPlaceId == null || !mien) return json(res, 409, { erreur: 'Ton pion n’est plus sur ce passage.' })
  const vers = getPlace(p.versPlaceId)
  const arrivee = vers ? pointDArrivee(listPoints(vers.id), p.placeId) : null
  if (!vers || !arrivee) {
    versMj('mobile:passage', {
      nom: perso.name,
      vers: vers?.name ?? 'un plan disparu',
      erreur: `${vers?.name ?? 'Ce plan'} n’a ni point de départ ni passage de retour : ${perso.name} reste où il est.`,
      couleur: null
    })
    return json(res, 409, { erreur: 'Le maître du jeu n’a pas encore préparé l’arrivée : demande-lui.' })
  }

  addPion({ placeId: vers.id, characterId: perso.id, ...planVersPionDuLieu(vers.id, arrivee) })
  /* Arrivé sur l'escalier qui remonte : pas de « Monter ? » tant qu'il n'en est pas sorti. */
  if (arrivee.passageId != null) dansLePassage.set(ap.playerId, arrivee.passageId)
  else dansLePassage.delete(ap.playerId)
  versMj('mobile:passage', { nom: perso.name, vers: vers.name, erreur: null, couleur: joueur?.color ?? null })
  display.refreshPions()
  broadcast()
  json(res, 200, { ok: true })
}

/* ============================================================
   Ce que les téléphones apprennent du PC
   ============================================================ */

/**
 * Les jets de Volonté que le MJ attend, par personnage — tenus par la vue SM
 * du poste, qui les pose ici à chaque changement. Le téléphone en fait une
 * invite ; le jet envoyé sur cette carac résout l'attente côté MJ.
 */
let jetsAttendus = new Map<number, { titre: string; caracKey: string }>()
export function poserJetsAttendus(liste: { characterId: number; titre: string; caracKey: string }[]): void {
  jetsAttendus = new Map(liste.map((j) => [j.characterId, { titre: j.titre, caracKey: j.caracKey }]))
  broadcast()
}

/** Une marque posée, une ligne changée : les téléphones et le poste du MJ relisent (voir `broadcast`). */
export function carnetChange(): void {
  broadcast()
}

/**
 * Le dernier carnet signalé au poste du MJ. Tout ce qui le change — une marque,
 * un Ctrl+Z, une autre séance, un absent, une couleur — passe par `broadcast` :
 * c'est donc ici qu'on prévient le MJ, une fois, et seulement s'il a changé.
 */
let carnetDuMj = ''

/**
 * Pendant un pas de pion, l'état complet des téléphones attend.
 *
 * Le reconstruire relit la fiche, la pochette, les objets et le plan de chaque
 * joueur : 15 à 20 ms par téléphone, vingt fois par seconde et par marcheur —
 * le poste n'avait plus une milliseconde à lui, et tous les écrans ramaient.
 * Un pas n'envoie donc que ce qui bouge avec le pion ; le reste (ce qu'il a à
 * portée, qui est à côté de lui) suit au plus tard `COMPLET_MS` après.
 */
const COMPLET_MS = 500
let unPas = false
let completPrevu: ReturnType<typeof setTimeout> | null = null

/** Le refus, quand le MJ a mis les déplacements en pause. */
const EN_PAUSE = 'Déplacements en pause : le maître du jeu te rendra la main.'

/** Le MJ a mis le voile noir : la table ne voit plus rien. */
const sousLeVoile = (d: DisplayState): boolean => d.slide.type === 'black'

/**
 * Le lieu que les téléphones ont le droit de montrer : celui que la table a
 * sous les yeux. Aucun si l'écran est gelé, ni sous le voile noir — le plan y
 * resterait allumé dans la main de chacun.
 */
const lieuDuTelephone = (d: DisplayState): number | null =>
  d.frozen || sousLeVoile(d) ? null : d.placeId

/** Diffuser un pas : `diffuser` prévient les écrans, les téléphones n'ont que l'essentiel. */
export function pendantUnPas<T>(diffuser: () => T): T {
  unPas = true
  try {
    return diffuser()
  } finally {
    unPas = false
  }
}

function diffuserUnPas(): void {
  completPrevu ??= setTimeout(broadcast, COMPLET_MS)
  if (flux.size === 0) return
  const d = display.getState()
  const placeId = lieuDuTelephone(d)
  const pionsTel = pionsVusAuTelephone(placeId)
  const appareils = chasse.lecteurTelephones()
  for (const liste of flux.values()) {
    for (const { abonne, playerId } of liste) {
      const persoId = players.getPlayer(playerId)?.characterId ?? null
      abonne.partiel({
        pions: pionsPour(persoId, pionsTel),
        passage: passageOffert(playerId, placeId),
        ...appareils(persoId, placeId)
      })
    }
  }
}

/** Pousse l'état à tous les téléphones. Appelé quand le PC change quelque chose. */
export function broadcast(): void {
  if (unPas && isDbOpen()) return diffuserUnPas()
  if (completPrevu) clearTimeout(completPrevu)
  completPrevu = null
  if (!isDbOpen()) return
  revoirFouilles()
  /* Le carnet se lit une fois pour tous — et pour le MJ, même sans téléphone. */
  const carnetVu = carnetChasse.vu()
  const cle = JSON.stringify(carnetVu)
  if (cle !== carnetDuMj) {
    carnetDuMj = cle
    versMj('carnetChasse:change', null)
  }
  if (flux.size === 0) return
  /* Les appareils de chasse se lisent une fois pour tous les téléphones. */
  const appareils = chasse.lecteurTelephones()
  for (const [token, liste] of flux) {
    const ap = appareilDe(token)
    if (!ap) continue
    const etat = etatPour(ap, appareils, carnetVu)
    for (const { abonne } of liste) abonne.etat(etat)
  }
}

/** Les pions vus, prêts pour les téléphones : les mêmes pour tous, à `mien` près. */
function pionsVusAuTelephone(placeId: number | null) {
  if (placeId == null) return []
  const vie = chars.campaignSheet().spec.gauges[0]
  const { w, h } = repereDuPlan(placeId)
  return listPionsVus(placeId).map((p) => {
    /* L'état se lit sur la vie du personnage — la première jauge du gabarit,
       la même règle que sur l'écran des joueurs. Les pions qui ne sont à
       personne, PNJ et créatures, n'en ont pas à dire. */
    const sien = p.characterId != null ? chars.getCharacter(p.characterId) : null
    return {
      id: p.id,
      label: p.label,
      initials: p.initials,
      color: p.color,
      /* En fractions de la carte : c'est elle seule que le téléphone montre. */
      ...pionSurPlan(p, w / h, display.ratioEcran()),
      /* Le cap : sans lui le téléphone ne saurait pas dessiner les regards,
         et l'ombre qu'il montrerait ne serait pas celle de la table. */
      rotation: p.rotation,
      characterId: p.characterId,
      pnj: p.pnj,
      url: httpMedia(relDeUrl(p.url)),
      cadre: p.cadre,
      /* Un PNJ ne dit son état que si le MJ l'a voulu (sa case). */
      etat: p.pnj ? (p.etat ?? null) : etatDeVie(vie && sien ? sien.data.gauges[vie.key] : null),
      regard: p.regard
    }
  })
}

const pionsPour = (persoId: number | null, pions: ReturnType<typeof pionsVusAuTelephone>) =>
  pions.map((p) => ({ ...p, mien: persoId != null && p.characterId === persoId }))

/**
 * Tout ce qu'un téléphone affiche, en un seul objet : sa fiche, le lieu à
 * l'écran, les pions dessus. On ne lui envoie rien d'autre — ni la
 * préparation du MJ, ni ce que voient les autres.
 */
function etatJoueur(
  playerId: number,
  appareils: ReturnType<typeof chasse.lecteurTelephones>,
  carnetVu: CarnetVu
) {
  const joueur = players.getPlayer(playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  const fiche = chars.campaignSheet()
  const bonusCaracs = perso ? bonusParCarac(perso) : {}
  const d = display.getState()

  /* L'écran gelé fige aussi les téléphones : ce qu'ils montrent doit être ce
     que les joueurs ont sous les yeux, sinon l'application ment. */
  const placeId = lieuDuTelephone(d)
  /* Le téléphone est un écran de joueur : il ne reçoit que les pions vus. */
  const pionsTel = pionsVusAuTelephone(placeId)

  const nomsObjets = nomsDesObjets()
  const favoris = poche.favorisDe(playerId)
  const chasseDuJoueur = appareils(perso?.id ?? null, placeId)
  return {
    campagne: nomCampagne(),
    /* Une campagne WoW : le joueur joue dans son Aventure, posée sur le plan.
       Son identifiant est celui de son personnage né dans l'Aventure, sinon
       son prénom (l'Aventure le fera créer). */
    wow: (() => {
      if (!joueur || lireCampagne(reglagesCampagne.tous()).regles !== 'wow') return null
      const port = portDuJeuWow()
      if (!port) return null
      const id = (perso ? wowFiches.joueurDe(perso.id) : null) ?? slugJoueurWow(joueur.name)
      return id ? { joueur: id, port } : null
    })(),
    joueur: joueur
      ? { id: joueur.id, nom: joueur.name, couleur: joueur.color, decorDe: joueur.decorDe }
      : null,
    /* Les couleurs déjà prises par un autre de la séance, et par qui : le
       téléphone les barre plutôt que de laisser essayer et refuser ensuite. */
    /* La compétence qu'il montre à la table : son téléphone propose de la retirer. */
    competenceMontree: (d.cartesCompetence ?? []).find((c) => c.playerId === playerId)?.cle ?? null,
    couleursPrises: joueursDeLaSeance()
      .filter((p) => p.id !== playerId && p.color)
      .map((p) => ({ cle: p.color!, par: p.name })),
    perso: perso
      ? {
          id: perso.id,
          nom: perso.name,
          occupation: perso.occupation,
          age: perso.age,
          /* Son histoire, que le MJ a écrite sur sa fiche : à lui seul, comme le reste. */
          biographie: perso.biographie,
          lieuNaissance: perso.lieuNaissance,
          ville: perso.ville,
          portrait: httpMedia(portraitDe(perso.portraitItemId)),
          cadre: perso.portraitCadre,
          jauges: fiche.spec.gauges.map((g) => ({
            key: g.key,
            label: g.label,
            color: g.color,
            ...(perso.data.gauges[g.key] ?? { value: 0, max: g.max })
          })),
          caracs: fiche.spec.stats.map((st) => ({
            key: st.key,
            label: st.label,
            code: st.code ?? null,
            valeur: perso.data.stats[st.key] ?? 0,
            /* Ce que le jet ajoute au dé : le téléphone l'affiche sur le bouton. */
            mod: modificateur(perso.data.stats[st.key] ?? 10),
            /* Ses bonus et malus sur cette carac, chacun avec sa raison. */
            bonus: bonusCaracs[st.key] ?? []
          })),
          /* Tous ses bonus et malus d'un coup, pour la fiche : ce qu'ils
             touchent, et combien de temps ils durent. */
          bonus: bonusDuPerso(perso.data.modifs, objets.listObjets(), perso.id, fiche.spec.stats),
          /* null : la campagne ne se sert pas des compétences, la rubrique disparaît. */
          comps: fiche.spec.sansCompetences
            ? null
            : fiche.spec.skills
                .filter((sk) => sk.key in perso.data.skills)
                .map((sk) => ficheCompetence(sk, fiche.spec.stats, perso.data.skills[sk.key], perso.id)),
          /* Sa bourse, à lire seulement : c'est le MJ qui encaisse et qui
             paie. Vide quand la campagne n'a pas d'argent. */
          bourse: monnaiesActives(lireCampagne(reglagesCampagne.tous()).monnaies).map((m) => ({
            key: m.key,
            nom: m.nom,
            abbr: m.abbr,
            teinte: m.teinte,
            image: httpMedia(portraitDe(m.imageItemId)),
            valeur: perso.data.bourse?.[m.key] ?? 0
          }))
        }
      : null,
    /*
     * Ce qu'on lui a mis en main. Les onglets d'abord, puis ses documents —
     * ceux de toute la table et ceux qui ne sont qu'à lui, jamais ceux d'un
     * autre : `pochetteDe` ne laisse pas passer la lettre du voisin, et c'est
     * là, pas dans l'interface, que la garantie doit tenir.
     *
     * Les onglets voyagent tels quels ; c'est le téléphone qui décide de les
     * montrer ou non, selon qu'il a de quoi en remplir plus d'un.
     */
    pochette: {
      onglets: poche.listOnglets().map((o) => ({
        id: o.id,
        nom: o.name,
        /* La teinte voyage en code : le téléphone n'a pas la palette. */
        couleur: PION_COULEURS.find((c) => c.key === o.couleur)?.hex ?? null
      })),
      docs: poche.pochetteDe(playerId).map((x) => ({
        id: x.id,
        /* L'image d'un objet se nomme comme lui : « Spirit box », pas le
           nom du fichier. Les autres documents gardent leur titre. */
        titre: nomsObjets.get(x.item.id) ?? x.item.title,
        genre: x.item.kind,
        url: httpMedia(x.item.relPath),
        /* À l'écran de la table en ce moment : par lui, ou par un autre. */
        aLEcran: ((f) => (!f ? null : f.par?.playerId === playerId ? 'moi' : 'autre'))(
          d.fenetres.find((f) => f.itemId === x.item.id)
        ),
        /*
         * L'image gravée quand il y en a une — pour un PDF, c'est sa première
         * page (voir `examen.ts`) ; pour une vidéo, un arrêt sur image.
         *
         * Sinon le fichier lui-même, mais **seulement s'il est une image** :
         * autrement le téléphone recevait l'adresse d'un PDF dans une balise
         * `img`, et affichait l'icône de l'image cassée. Mieux vaut pas de
         * vignette du tout — la carte a un dessin pour ce cas.
         */
        vignette:
          httpVignette(x.item.id, x.item.thumbAt) ??
          (x.item.kind === 'image' ? httpMedia(x.item.relPath) : null),
        ongletId: x.ongletId,
        sien: x.playerId !== null,
        donneA: x.givenAt,
        lu: x.luPar.includes(playerId),
        favori: favoris.has(x.id)
      }))
    },
    /*
     * Son carnet des chasseurs : les lignes, ses marques et celles des autres
     * présents. Rien du tout si la campagne n'a aucune ligne — pas d'onglet.
     * `moi` : son personnage, pour reconnaître ses propres marques ; null s'il
     * n'en a pas ou s'il n'est pas noté à la séance — le téléphone masque
     * alors l'onglet, plutôt que de laisser marquer dans le vide.
     */
    carnet: carnetVu.elements.length
      ? {
          ...carnetVu,
          moi: perso && carnetVu.joueurs.some((j) => j.characterId === perso.id) ? perso.id : null
        }
      : null,
    /*
     * Les mots que le MJ lui a glissés — à lui seul, et seulement ceux qui sont
     * partis : `motsDe` ne laisse passer ni le mot du voisin, ni celui que le
     * MJ garde encore pour plus tard.
     */
    mots: motsRepo.motsDe(playerId).map((m) => ({
      id: m.id,
      texte: m.texte,
      envoyeA: m.envoyeA,
      lu: m.luA !== null,
      /* Le MJ a pu le vouloir silencieux : une vibration s'entend à la table. */
      vibre: m.vibre
    })),
    /*
     * Ses affaires, et les endroits du corps où il peut les mettre.
     *
     * Ce sont **ses** exemplaires, personne d'autre : la requête part de son
     * personnage, comme la pochette part de lui. Un téléphone ne voit jamais
     * le sac du voisin.
     */
    objets: perso ? objets.objetsDe(perso.id).map(avecImage) : [],
    /* Ses appareils de chasse, en main ou posés par lui, et ceux posés dans le lieu affiché. */
    outils: chasseDuJoueur.outils,
    appareilsPoses: chasseDuJoueur.appareilsPoses,
    /* Ce que disent la spirit box, le livre, la planche qu'il tient ou qui sont posés près de lui. */
    paroles: parole.paroleDe(perso?.id ?? null),
    /* Ce que tient son sac, pour qu'il sache avant de piocher s'il a la place. */
    sac: perso ? sacDe(perso.id) : null,
    /* Ceux qui sont à côté de lui, et ce qui passe de main en main. */
    ...donsPour(perso?.id ?? null),
    /* Le jet de Volonté que le MJ attend de lui ; le spectateur, lui, ne l’affiche pas. */
    jetAttendu: perso ? (jetsAttendus.get(perso.id) ?? null) : null,
    /* Les inventaires que le MJ a ouverts à la table, et ce qu'ils contiennent :
       chacun y pioche. Fermés, ils n'existent pas pour le téléphone. */
    inventaires: perso
      ? inventairesDe(perso.id)
          .map((i) => ({ id: i.id, nom: i.nom, pres: i.meubleId != null, fouille: i.aFouiller, contenu: objets.contenuInventaire(i.id).map(avecImage) }))
      : [],
    /* Les meubles qu'il peut demander à fouiller : leur nom, jamais ce qu'ils cachent. */
    fouilles: perso ? fouille.pour(perso.id) : [],
    connus: perso ? objetsConnus(perso.id) : [],
    emplacements: EMPLACEMENTS_OBJET.map((e) => ({ cle: e.cle, nom: e.nom })),

    /* Le lieu et les pions ne sortent que si l'écran n'est pas gelé. */
    gele: d.frozen,
    /* Le voile noir : le plan quitte aussi les téléphones, jusqu'à ce que la table le retrouve. */
    voile: sousLeVoile(d),
    /* Les pions ne répondent plus aux téléphones : le MJ a demandé une pause. */
    pionsEnPause: d.pionsEnPause,
    /* Plein jour : le téléphone montre la carte entière, sans ombre. */
    jour: d.vision === 'jour',
    lieu: placeId != null ? lieuVu(placeId) : null,
    pions: pionsPour(perso?.id ?? null, pionsTel),
    /*
     * Le numéro du calque d'ombre. On ne pousse pas les murs dans le flux —
     * ils pèsent, et ils ne changent pas dix fois par seconde. Ce compteur
     * avance dès qu'une porte ou une lampe bouge, et le téléphone va relire
     * `/api/calque` quand il le voit changer. C'est exactement ce que fait la
     * fenêtre des joueurs.
     */
    calqueRev: d.calqueRev,
    /*
     * À qui le tour. On reprend la vue des joueurs, déjà taillée — les
     * participants cachés n'y sont pas —, et on y marque le sien : c'est le
     * téléphone qui dira « C'est ton tour » et combien d'autres passent avant.
     */
    tour: d.tour
      ? {
          round: d.tour.round,
          curseur: d.tour.curseur,
          actifCache: d.tour.actifCache,
          ordre: d.tour.ordre.map((e) => ({
            nom: e.nom,
            color: e.color,
            initials: e.initials,
            url: httpMedia(relDeUrl(e.url)),
            cadre: e.cadre,
            fait: e.fait,
            mien: perso != null && e.characterId === perso.id
          }))
        }
      : null,
    /* Arrivé sur un passage : « Descendre ? », oui ou non. */
    passage: joueur ? passageOffert(joueur.id, placeId) : null,
    /* Le pion qui joue porte un halo sur le plan du téléphone aussi. */
    pionEnJeuId: d.frozen ? null : (d.tour?.pionEnJeuId ?? null),
    /* Le MJ a invité à préparer son personnage : la règle, et où il en est. */
    preparation: perso ? prepa.pourTelephone(perso.id) : null,
    /* Les statistiques de la séance, quand le MJ les a laissées emporter. */
    stats: statsPourTelephone()
  }
}

function nomCampagne(): string {
  const r = getDb().prepare(`SELECT name FROM campaign WHERE id = ?`).get(activeCampaignId()) as
    | { name: string }
    | undefined
  return r?.name ?? 'La campagne'
}

/**
 * Le lieu tel que le téléphone le montre : son nom, et son plan.
 *
 * Le plan sert de repère, pas de tableau : il s'affiche en fond effacé, pour
 * que les pions s'y détachent. Un petit écran tenu dans une pièce sombre ne
 * supporte pas deux choses qui réclament l'œil en même temps.
 */
/**
 * Le nom de l'objet dont chaque image est le portrait. Deux objets qui
 * partagent la même image : le premier de la réserve donne son nom.
 */
function nomsDesObjets(): Map<number, string> {
  const rows = getDb()
    .prepare(
      `SELECT image_item_id AS i, nom FROM objet
        WHERE session_id = ? AND image_item_id IS NOT NULL ORDER BY ord DESC, id DESC`
    )
    .all(activeSessionId()) as { i: number; nom: string }[]
  return new Map(rows.map((r) => [r.i, r.nom]))
}

/**
 * La taille d'un pion, en pour cent de la largeur **de la carte**, comme la
 * table la montre. À la table, elle se compte en largeur d'écran : quand la
 * carte n'occupe pas toute la largeur (des bandes à gauche et à droite), un
 * pion y pèse plus lourd par rapport à elle.
 */
export function pionSurLaCarte(pourcentEcran: number, w: number | null, h: number | null): number {
  if (!w || !h) return pourcentEcran
  const part = Math.min(1, w / h / display.ratioEcran())
  return pourcentEcran / part
}

function lieuVu(id: number): {
  id: number
  nom: string
  plan: string | null
  w: number | null
  h: number | null
  pion: number
  metres: number
} {
  const r = getDb()
    .prepare(
      `SELECT p.name, COALESCE(ai.rel_path, i.rel_path) AS plan, i.width AS w, i.height AS h
         FROM place p LEFT JOIN item i ON i.id = p.map_item_id
         /* L'apparence que montre le plan — celle de l'étage, pour une pièce.
            Les dimensions restent celles de la carte : c'est le repère des murs. */
         LEFT JOIN place porteur ON porteur.id = ? AND porteur.map_item_id = p.map_item_id
         LEFT JOIN place_apparence a ON a.id = porteur.apparence_id
         LEFT JOIN item ai ON ai.id = a.item_id
        WHERE p.id = ?`
    )
    .get(planDe(id), id) as { name: string; plan: string | null; w: number | null; h: number | null } | undefined
  /*
   * La taille du plan, telle que le graveur l'a mesurée.
   *
   * Le téléphone en a besoin avant même d'avoir chargé l'image : c'est elle
   * qui donne ses proportions au cadre, et c'est dans ce repère-là que les
   * murs sont écrits. Sans elle, le cadre serait au petit bonheur et l'ombre
   * tomberait à côté de la carte.
   */
  return {
    id,
    nom: r?.name ?? 'Lieu',
    plan: httpMedia(r?.plan ?? null),
    w: r?.w ?? null,
    h: r?.h ?? null,
    pion: pionSurLaCarte(echelleDe(id).pionPourcent, r?.w ?? null, r?.h ?? null),
    /* La largeur du plan en mètres : la portée de ramassage s'y mesure. */
    metres: chasse.metresDuLieu(id)
  }
}

/**
 * Le repère dans lequel on calcule : les pixels du plan.
 *
 * Jamais les fractions — une carte n'est presque jamais carrée, et en
 * fractions un angle droit ne l'est plus : un pion glisserait le long d'un mur
 * en biais. Faute de mesure, un carré de mille : la géométrie reste juste pour
 * une carte carrée, et approchée pour les autres, ce qui vaut mieux que rien.
 */
export function repereDuPlan(placeId: number): { w: number; h: number } {
  const l = lieuVu(placeId)
  return l.w && l.h ? { w: l.w, h: l.h } : { w: 1000, h: 1000 }
}

/**
 * Les deux repères d'un pion. Il est **rangé** en fractions de l'écran des
 * joueurs (voir `display.ratioEcran`) ; le téléphone, lui, montre la carte
 * seule et parle en fractions de la carte — comme les murs, les portes et les
 * passages. On traduit à la frontière, dans les deux sens : sans cela, sur un
 * plan qui n'a pas les proportions de l'écran, le pion n'est pas au même
 * endroit à la table et dans la main du joueur.
 */
/** Ce qui arrête un pas, sans les lampes, les objets ni les pièces du calque complet. */
const mursEtPortes = (placeId: number): Pick<ReturnType<typeof calqueDe>, 'murs' | 'ouvertures'> => ({
  murs: listMurs(placeId),
  ouvertures: ouvertures.listOuvertures(placeId)
})

export function pionVersPlan(placeId: number, p: { x: number; y: number }): { x: number; y: number } {
  const { w, h } = repereDuPlan(placeId)
  return pionSurPlan(p, w / h, display.ratioEcran())
}
export function planVersPionDuLieu(placeId: number, p: { x: number; y: number }): { x: number; y: number } {
  const { w, h } = repereDuPlan(placeId)
  const q = planVersPion(p, w / h, display.ratioEcran())
  return { x: Math.max(0, Math.min(1, q.x)), y: Math.max(0, Math.min(1, q.y)) }
}

function portraitDe(itemId: number | null): string | null {
  if (itemId == null) return null
  const r = getDb().prepare(`SELECT rel_path FROM item WHERE id = ?`).get(itemId) as
    | { rel_path: string }
    | undefined
  return r?.rel_path ?? null
}

/** `jdr://media/x/y.png` redevient `x/y.png` : le téléphone ne connaît pas ce protocole. */
function relDeUrl(url: string | null): string | null {
  if (!url) return null
  const m = /^jdr:\/\/media\/(.*)$/.exec(url)
  return m ? decodeURIComponent(m[1]) : null
}

const httpMedia = (rel: string | null): string | null =>
  rel ? `/media/${rel.split('/').map(encodeURIComponent).join('/')}` : null

/** Un objet tel que le téléphone l'affiche : son image en adresse http, pas en numéro d'item. */
function avecImage<T extends { imageItemId: number | null; imageCadre: CadreCarre | null }>(
  o: T
): Omit<T, 'imageItemId' | 'imageCadre'> & { image: string | null; cadre: CadreCarre | null } {
  const { imageItemId, imageCadre, ...reste } = o
  return { ...reste, image: httpMedia(portraitDe(imageItemId)), cadre: imageCadre }
}

/**
 * La vignette gravée d'un document, pour le téléphone.
 *
 * Un PDF et une vidéo n'ont rien à montrer d'eux-mêmes dans une liste : c'est
 * l'examen qui leur a tiré une image (voir `examen.ts`), et elle dort à côté
 * de la base, hors de la bibliothèque. D'où une route à elle, jumelle de
 * l'hôte `jdr://vignette` que servent les fenêtres de l'application.
 *
 * La date de gravure suit, comme là-bas : sans elle, un téléphone garderait
 * l'ancienne image d'un fichier qui a changé.
 */
const httpVignette = (id: number, thumbAt: string | null): string | null =>
  thumbAt ? `/vignette/${id}.jpg?v=${encodeURIComponent(thumbAt)}` : null

/* ============================================================
   Les routes
   ============================================================ */

function router(req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'local'}`)
  const chemin = url.pathname

  /*
   * En production, la page du téléphone vient de ce serveur : même origine,
   * rien à autoriser. En développement elle vient de Vite, sur un autre port,
   * et le navigateur refuserait les appels sans un mot de notre part. On
   * n'ouvre donc CORS que là, jamais dans l'application livrée.
   */
  if (!app.isPackaged) {
    res.setHeader('access-control-allow-origin', '*')
    res.setHeader('access-control-allow-headers', 'content-type')
    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }
  }

  try {
    if (chemin === '/' || chemin === '/index.html') return pageMobile(res, url)
    if (chemin.startsWith('/media/')) return media(res, chemin.slice(7), req)
    if (chemin.startsWith('/vignette/')) return vignette(res, chemin.slice(10), req)
    if (chemin === '/api/table') return table(res, url)
    if (chemin === '/api/pair') return void lireJson(req, res, (b) => pair(res, url, b))
    if (chemin === '/api/stream') return stream(req, res, url)
    if (chemin === '/api/roll') return void lireJson(req, res, (b) => roll(res, url, b))
    if (chemin === '/api/competence/montrer') return void lireJson(req, res, (b) => montrerCompetence(res, url, b))
    if (chemin === '/api/competence/retirer') return void lireJson(req, res, () => retirerCompetence(res, url))
    if (chemin === '/api/roll/supprimer') return void lireJson(req, res, (b) => supprimerJet(res, url, b))
    if (chemin === '/api/preparation') return void lireJson(req, res, (b) => preparer(res, url, b))
    if (chemin === '/api/calque') return calque(res, url)
    /* L'heure du poste, demandée à part : les animations du livre et de la
       planche partent de ses instants à lui. Dans l'état, elle ferait de chaque
       diffusion un envoi neuf vers chaque téléphone. */
    if (chemin === '/api/heure') return json(res, 200, { t: Date.now() })
    if (chemin === '/api/pion') return void lireJson(req, res, (b) => pion(res, url, b))
    if (chemin === '/api/porte') return void lireJson(req, res, (b) => basculerPorte(res, url, b))
    if (chemin === '/api/fouiller') return void lireJson(req, res, (b) => demanderFouille(res, url, b))
    if (chemin === '/api/passage') return void lireJson(req, res, (b) => repondrePassage(res, url, b))
    if (chemin === '/api/ping') return void lireJson(req, res, (b) => ping(res, url, b))
    if (chemin === '/api/couleur') return void lireJson(req, res, (b) => couleur(res, url, b))
    if (chemin === '/api/decor') return void lireJson(req, res, (b) => decorerDes(res, url, b))
    if (chemin === '/api/pochette/montrer') return void lireJson(req, res, (b) => montrerDocument(res, url, b))
    if (chemin === '/api/pochette/retirer') return void lireJson(req, res, () => retirerDocument(res, url))
    if (chemin === '/api/pochette/lu') return void lireJson(req, res, (b) => pocheLu(res, url, b))
    if (chemin === '/api/pochette/favori') return void lireJson(req, res, (b) => pocheFavori(res, url, b))
    if (chemin === '/api/mot/lu') return void lireJson(req, res, (b) => motLu(res, url, b))
    if (chemin === '/api/carnet') return void lireJson(req, res, (b) => marquerCarnet(res, url, b))
    if (chemin === '/api/equiper') return void lireJson(req, res, (b) => equiper(res, url, b))
    if (chemin === '/api/poser') return void lireJson(req, res, (b) => poserRamasser(res, url, b, chasse.poserObjet, 'posé', true))
    if (chemin === '/api/ramasser') return void lireJson(req, res, (b) => poserRamasser(res, url, b, chasse.ramasserObjet, 'ramassé'))
    if (chemin === '/api/donner') return void lireJson(req, res, (b) => proposerDon(res, url, b))
    if (chemin === '/api/donner/repondre') return void lireJson(req, res, (b) => repondreDon(res, url, b))
    if (chemin === '/api/donner/annuler') return void lireJson(req, res, (b) => annulerDon(res, url, b))
    if (chemin === '/api/allumer') return void lireJson(req, res, (b) => allumer(res, url, b))
    if (chemin === '/api/prendre') return void lireJson(req, res, (b) => prendre(res, url, b))
    if (chemin === '/api/remettre') return void lireJson(req, res, (b) => remettre(res, url, b))
    if (chemin === '/api/oublier') return void lireJson(req, res, () => oublier(res, url))
    if (chemin.startsWith('/assets/')) return statique(res, chemin, req)
    /* Le manifeste et les icônes de l'écran d'accueil. */
    if (chemin.startsWith('/portable/')) return statique(res, chemin, req)
    json(res, 404, { erreur: 'Rien ici.' })
  } catch (e) {
    console.error('[portable]', e)
    json(res, 500, { erreur: String(e) })
  }
}

function json(res: ServerResponse, code: number, charge: unknown): void {
  const corps = JSON.stringify(charge)
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  })
  res.end(corps)
}

function lireJson(
  req: IncomingMessage,
  res: ServerResponse,
  suite: (corps: any) => void
): void {
  if (req.method !== 'POST') return json(res, 405, { erreur: 'Méthode refusée.' })
  let brut = ''
  req.on('data', (c) => {
    brut += c
    /* Un téléphone n'envoie que quelques dizaines d'octets. Au-delà, on coupe. */
    if (brut.length > 8192) req.destroy()
  })
  req.on('end', () => {
    try {
      suite(brut ? JSON.parse(brut) : {})
    } catch {
      json(res, 400, { erreur: 'Requête illisible.' })
    }
  })
}

const jeton = (url: URL): string | null => url.searchParams.get('t')

/**
 * L'appareil qui appelle, s'il est reconnu. Un spectateur ne passe que là où
 * l'on lit (`lecture`) : partout ailleurs — jet, pion, sac, couleur, « lu » —
 * il est refusé, quoi que son écran ait laissé passer.
 */
function exige(
  res: ServerResponse,
  url: URL,
  lecture = false
): { id: number; playerId: number; spectateur: boolean } | null {
  const ap = appareilDe(jeton(url))
  if (!ap) {
    json(res, 401, { erreur: 'Cet appareil n’est plus reconnu.' })
    return null
  }
  if (ap.spectateur && !lecture) {
    json(res, 403, { erreur: 'Spectateur : lecture seule.' })
    return null
  }
  return ap
}

/* ---------------- la page ---------------- */

/**
 * En développement, l'application du téléphone est servie par Vite : on y
 * renvoie, HMR compris. Une fois empaquetée, elle vit dans `out/renderer` et
 * c'est nous qui la servons.
 */
function pageMobile(res: ServerResponse, url: URL): void {
  const dev = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
  if (dev) {
    const ip = adresseLocale()
    const vite = new URL(process.env.ELECTRON_RENDERER_URL!)
    /* Chez Vite, la page ne sait plus sur quel port nous joindre : on le lui dit. */
    const q = new URLSearchParams(url.search)
    q.set('p', String(PORT()))
    const cible = `http://${ip ?? vite.hostname}:${vite.port}/mobile.html?${q}`
    res.writeHead(302, { location: cible })
    res.end()
    return
  }
  envoyer(res, join(__dirname, '../renderer/mobile.html'))
}

function statique(res: ServerResponse, chemin: string, req: IncomingMessage): void {
  const f = join(__dirname, '../renderer', normalize(chemin).replace(/^([/\\])+/, ''))
  if (!f.startsWith(join(__dirname, '../renderer'))) return json(res, 403, { erreur: 'Interdit.' })
  envoyer(res, f, req)
}

/*
 * Ce qu'on sait nommer. Le reste part en `application/octet-stream`, et un
 * navigateur **télécharge** toujours ça au lieu de l'ouvrir : c'est la seule
 * chose qui manquait pour qu'un PDF de la pochette s'affiche sur un téléphone.
 *
 * La table couvre donc tout ce que la pochette peut porter — et aussi les sons,
 * qu'un lieu diffuse : il n'y a aucune raison de tenir une liste plus courte
 * que celle des fichiers que la campagne accepte (voir `kinds.ts`).
 */
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.opus': 'audio/opus',
  '.woff2': 'font/woff2'
}


/**
 * Servir un fichier du disque.
 *
 * Trois choses s'y jouent, et chacune a coûté une déconvenue :
 *
 *  — **le type.** Sans lui, `application/octet-stream`, et le navigateur
 *    télécharge au lieu d'ouvrir.
 *  — **« en place ».** `content-disposition: inline` le dit explicitement, et
 *    porte le nom du fichier : c'est celui que le lecteur de PDF affiche en
 *    titre, et celui que le téléphone proposera si le joueur l'enregistre.
 *  — **par morceaux.** Un iPhone ne joue une vidéo que si le serveur sait
 *    répondre à une demande de plage d'octets ; sans `accept-ranges`, la
 *    lecture ne démarre pas du tout. Le lecteur de PDF s'en sert aussi pour
 *    n'aller chercher que les pages qu'il affiche.
 */
function envoyer(res: ServerResponse, abs: string, req?: IncomingMessage, nomAffiche?: string): void {
  if (!existsSync(abs) || !statSync(abs).isFile()) return json(res, 404, { erreur: 'Introuvable.' })

  const taille = statSync(abs).size
  const ext = extname(abs).toLowerCase()
  const type = TYPES[ext] ?? 'application/octet-stream'
  /* Une copie réduite porte un numéro pour nom : le joueur voit celui de l'original. */
  const nom = nomAffiche ?? abs.split(/[/\\]/).pop() ?? 'fichier'
  const enTetes: Record<string, string | number> = {
    'content-type': type,
    /* Le nom en clair pour les navigateurs anciens, et encodé pour les accents. */
    'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(nom)}`,
    'accept-ranges': 'bytes'
  }

  const plage = plageDemandee(req?.headers.range, taille)

  if (plage === false) {
    res.writeHead(416, { 'content-range': `bytes */${taille}` })
    return void res.end()
  }
  if (plage) {
    res.writeHead(206, {
      ...enTetes,
      'content-range': `bytes ${plage.debut}-${plage.fin}/${taille}`,
      'content-length': plage.fin - plage.debut + 1
    })
    return void createReadStream(abs, { start: plage.debut, end: plage.fin }).pipe(res)
  }

  res.writeHead(200, { ...enTetes, 'content-length': taille })
  createReadStream(abs).pipe(res)
}

/** Les images de la campagne, servies en lecture et jamais hors du dossier. */
function media(res: ServerResponse, rel: string, req: IncomingMessage): void {
  let abs: string
  try {
    abs = absOf(decodeURIComponent(rel))
  } catch {
    return json(res, 404, { erreur: 'Aucune campagne ouverte.' })
  }
  if (!insideRoot(abs)) return json(res, 403, { erreur: 'Interdit.' })
  /* Un grand plan part en copie réduite : l'original, c'est des dizaines de
     mégaoctets par le Wi-Fi, et une image qu'un téléphone ne sait pas décoder. */
  const copie = copieReduite(decodeURIComponent(rel), 'portable')
  if (copie) return envoyer(res, copie, req, `${basename(abs, extname(abs))}.webp`)
  envoyer(res, abs, req)
}

/** Les vignettes gravées, en lecture seule et par leur seul numéro. */
function vignette(res: ServerResponse, nom: string, req: IncomingMessage): void {
  const dir = vignettesDir()
  /* Le nom ne peut être qu'un nombre suivi de `.jpg` : rien à assainir, rien
     qui puisse remonter d'un dossier. */
  if (!dir || !/^\d+\.jpg$/.test(nom)) return json(res, 404, { erreur: 'Introuvable.' })
  envoyer(res, join(dir, nom), req)
}

/* ---------------- l'appairage ---------------- */

/** Qui joue à cette table — la seule chose qu'on montre sans jeton. */
/**
 * Les joueurs de la séance : ceux dont le personnage est à la table. Un absent
 * n'a pas à tenter un téléphone qui passe, ni à retenir sa couleur. Une séance
 * où personne n'est noté présent rend tout le monde, plutôt que de laisser la
 * table devant une liste vide.
 */
function joueursDeLaSeance(): ReturnType<typeof players.listPlayers> {
  const presents = new Set(chars.listJoueurs().map((c) => c.id))
  const tous = players.listPlayers()
  const ici = tous.filter((p) => p.characterId != null && presents.has(p.characterId))
  return ici.length ? ici : tous
}

function table(res: ServerResponse, url: URL): void {
  if (!isDbOpen()) return json(res, 503, { erreur: 'Aucune campagne ouverte sur le poste du MJ.' })

  /* Un appareil déjà appairé n'a pas à repasser par le QR. */
  const ap = appareilDe(jeton(url))
  if (ap) return json(res, 200, { appaire: true, etat: etatPour(ap) })

  if (!invite) return json(res, 403, { erreur: 'ferme' })
  /* Sans QR (un PC, par exemple), l'appareil arrive sans code : on le lui
     demande plutôt que de lui dire que l'accès est fermé. */
  const code = url.searchParams.get('i')
  if (code !== invite) return json(res, 403, { erreur: code ? 'code-faux' : 'code' })

  json(res, 200, {
    appaire: false,
    campagne: nomCampagne(),
    joueurs: joueursDeLaSeance().map((p) => {
      const perso = p.characterId != null ? chars.getCharacter(p.characterId) : null
      return {
        id: p.id,
        nom: p.name,
        couleur: p.color,
        perso: perso?.name ?? null,
        appareils: listDevices().filter((d2) => d2.playerId === p.id && !d2.spectateur).length
      }
    })
  })
}

function pair(res: ServerResponse, url: URL, corps: any): void {
  if (!invite || (url.searchParams.get('i') ?? corps.invite) !== invite) {
    return json(res, 403, { erreur: 'L’accès est refermé. Demande au MJ de le rouvrir.' })
  }
  const playerId = Number(corps.playerId)
  const joueur = players.getPlayer(playerId)
  if (!joueur) return json(res, 404, { erreur: 'Ce joueur n’existe plus.' })
  /* Un spectateur suit ce joueur sans jouer : il ne prend pas l'une de ses places. */
  const spectateur = corps.spectateur === true

  /* Le même téléphone qui revient ne compte pas deux fois. Changer de joueur,
     c'est oublier son jeton — sa ligne, elle, doit céder la place à la
     nouvelle, fût-elle rangée chez quelqu'un d'autre. */
  const cle = cleAppareil(corps.appareil)
  const revenant = cle ? appareilParCle(cle) : null
  if (revenant) supprimerAppareil(revenant.id)

  const siens = listDevices().filter((d) => d.playerId === playerId && !d.spectateur)
  if (!spectateur && siens.length >= MAX_APPAREILS()) {
    return json(res, 409, {
      erreur: `${joueur.name} a déjà ses ${MAX_APPAREILS()} appareils. Déconnecte-en un, ou demande au MJ.`
    })
  }

  const token = randomUUID().replace(/-/g, '') + randomBytes(8).toString('hex')
  const label = spectateur ? 'spectateur' : siens.length === 0 ? 'téléphone' : 'tablette'
  getDb()
    .prepare(
      `INSERT INTO mobile_device (player_id, token, label, device_key, spectateur) VALUES (?, ?, ?, ?, ?)`
    )
    .run(playerId, token, label, cle, spectateur ? 1 : 0)

  prevenirMj()
  json(res, 200, { token, etat: etatPour({ playerId, spectateur }) })
}

/**
 * « Je l'ai ouvert. »
 *
 * Le téléphone le dit quand le joueur déplie un document, et le MJ voit sa
 * pastille se remplir. Le dépôt ne croit pas l'appareil sur parole : il
 * vérifie que ce document était bien pour lui avant d'en prendre note.
 */
function pocheLu(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const id = Number(corps.id)
  if (!Number.isFinite(id)) return json(res, 400, { erreur: 'Document illisible.' })
  poche.marquerLu(id, ap.playerId)
  /* Le MJ regarde la pochette pendant que ça se lit : sa page doit bouger. */
  versMj('pochette:changee', null)
  json(res, 200, { lu: true })
}

/**
 * Son étoile sur un document. Le téléphone envoie l'état voulu, jamais « l'inverse » :
 * un envoi répété ne la fait pas clignoter. Elle n'est qu'à lui.
 */
function pocheFavori(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const id = Number(corps.id)
  if (!Number.isFinite(id) || typeof corps.favori !== 'boolean')
    return json(res, 400, { erreur: 'Document illisible.' })
  if (!poche.setFavori(id, ap.playerId, corps.favori))
    return json(res, 404, { erreur: 'Ce document n’est plus dans ta pochette.' })
  /* Ses autres appareils la voient aussi. */
  broadcast()
  json(res, 200, { ok: true })
}

/**
 * Il a ouvert le mot du MJ. Même garde que pour la pochette : le dépôt vérifie
 * que ce mot lui était bien envoyé avant d'en prendre note.
 */
function motLu(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const id = Number(corps.id)
  if (!Number.isFinite(id)) return json(res, 400, { erreur: 'Mot illisible.' })
  if (motsRepo.marquerLu(id, ap.playerId)) {
    versMj('mots:changes', null)
    /* Ses autres appareils éteignent leur bandeau eux aussi. */
    broadcast()
  }
  json(res, 200, { lu: true })
}

/**
 * Une marque du carnet : le téléphone envoie l'état voulu (entouré, barré, ou
 * rien), jamais « au suivant » — un envoi répété ne fait pas tourner deux fois.
 * La marque est celle de son personnage ; sans personnage, pas de carnet.
 */
function marquerCarnet(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const characterId = players.getPlayer(ap.playerId)?.characterId ?? null
  if (characterId == null) return json(res, 403, { erreur: 'Aucun personnage ne t’est attribué.' })
  if (!carnetChasse.estPresent(characterId))
    return json(res, 403, { erreur: 'Ton personnage n’est pas noté à la séance.' })
  const elementId = Number(corps.elementId)
  const etat = corps.etat === 'entoure' || corps.etat === 'barre' ? corps.etat : corps.etat == null ? null : undefined
  if (!Number.isFinite(elementId) || etat === undefined || !carnetChasse.marquer(characterId, elementId, etat))
    return json(res, 400, { erreur: 'Indice inconnu.' })
  carnetChange()
  json(res, 200, { ok: true })
}

/**
 * Le téléphone rend son jeton.
 *
 * Sans cette route, « changer de joueur » n'effaçait le jeton que dans le
 * navigateur : la ligne restait en base, et l'appareil finissait par se voir
 * refuser sa propre place. Oublier ne se refuse pas — un jeton déjà périmé a
 * obtenu ce qu'il demandait.
 */
function oublier(res: ServerResponse, url: URL): void {
  const ap = appareilDe(jeton(url))
  if (ap && supprimerAppareil(ap.id)) prevenirMj()
  json(res, 200, { oublie: true })
}

/* ---------------- le flux ---------------- */

function stream(req: IncomingMessage, res: ServerResponse, url: URL): void {
  const ap = exige(res, url, true)
  if (!ap) return
  const token = jeton(url)!

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-store',
    connection: 'keep-alive'
  })
  /* `v=2` : la page sait recevoir les seules rubriques qui changent. Une page
     plus ancienne, restée ouverte sur un téléphone, reçoit l'état entier. */
  const abonne = new AbonneSse(res, { patchs: url.searchParams.get('v') === '2' })
  abonne.etat(etatPour(ap))

  const branche = { res, abonne, playerId: ap.playerId }
  const liste = flux.get(token) ?? []
  liste.push(branche)
  flux.set(token, liste)
  prevenirMj()

  /* Un commentaire toutes les vingt-cinq secondes : sans lui, le téléphone en
     veille ou un routeur bavard coupe la connexion sans prévenir. Il passe
     par l'abonné : c'est aussi lui qui coupe un téléphone bloqué trop
     longtemps, même quand plus rien d'autre ne lui est envoyé. */
  const battement = setInterval(() => abonne.evenement(': .\n\n'), 25000)

  /* La requête ou la réponse : l'une ou l'autre peut se fermer la première —
     la réponse, notamment, quand l'abonné coupe un téléphone bloqué. */
  let fini = false
  const fermer = (): void => {
    if (fini) return
    fini = true
    clearInterval(battement)
    const reste = (flux.get(token) ?? []).filter((x) => x !== branche)
    if (reste.length) flux.set(token, reste)
    else flux.delete(token)
    prevenirMj()
  }
  req.on('close', fermer)
  res.on('close', fermer)
  res.on('error', fermer)
}

/* ---------------- les trois gestes du joueur ---------------- */

/**
 * Un jet noté depuis le téléphone entre au journal comme celui du MJ : on fait
 * confiance au joueur, il annonce son dé à voix haute de toute façon. Le MJ en
 * est averti — c'est la seule chose qui arrive sans qu'il l'ait demandée.
 */
/**
 * Le joueur range une de ses affaires : sur lui, ou dans son sac.
 *
 * Il ne peut toucher qu'à **ses** exemplaires — on vérifie le porteur avant
 * tout, sinon un téléphone pourrait déshabiller le voisin. Un emplacement
 * inconnu est refusé plutôt qu'écrit : la liste des endroits du corps est
 * partagée, elle ne se devine pas.
 */
function equiper(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })

  const placementId = Number(corps.placementId)
  const emplacement = corps.emplacement == null ? null : String(corps.emplacement)
  if (!Number.isInteger(placementId)) return json(res, 400, { erreur: 'Objet inconnu.' })
  if (objets.porteurDe(placementId) !== perso.id)
    return json(res, 403, { erreur: 'Cet objet n’est pas à toi.' })
  if (emplacement !== null && !EMPLACEMENTS_OBJET.some((e) => e.cle === emplacement))
    return json(res, 400, { erreur: 'Endroit du corps inconnu.' })

  try {
    if (emplacement === null) objets.desequiper(placementId)
    else objets.equiper({ characterId: perso.id, emplacement, objetId: objetDuPlacement(placementId) })
  } catch (e) {
    return refuse(res, e)
  }
  /* Une lampe prise en main, ou rangée : la table relit sa lumière. */
  display.calqueABouge()

  /* Le poste du MJ suit, et les téléphones aussi — celui du joueur, qui vient
     d'agir, et son second appareil s'il en a un. */
  versMj('objets:changes', null)
  /* Un outil de chasse pris, rangé, allumé : ce qu'il lit et fait entendre suit. */
  chasse.recalculer(false)
  broadcast()
  json(res, 200, { ok: true })
}

/**
 * Le joueur allume ou éteint sa lampe de poche. Même garde que pour ranger :
 * seulement **ses** affaires. L'écran de la table relit son calque — la
 * lumière qu'il porte en fait partie.
 */
function allumer(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })
  const placementId = Number(corps.placementId)
  if (!Number.isInteger(placementId)) return json(res, 400, { erreur: 'Objet inconnu.' })
  if (objets.porteurDe(placementId) !== perso.id)
    return json(res, 403, { erreur: 'Cet objet n’est pas à toi.' })

  objets.allumer(placementId, !!corps.allumee)
  display.calqueABouge()
  versMj('objets:changes', null)
  chasse.recalculer(false)
  broadcast()
  json(res, 200, { ok: true })
}

/**
 * Poser une de ses affaires sous son pion, ou ramasser l'objet découvert qu'on
 * a devant soi — un appareil comme n'importe quel objet. Le moteur juge
 * (porteur, distance, murs) et rend la raison d'un refus ; ici on ne garde que
 * la garde commune, la diffusion, et le mot au MJ.
 */
function poserRamasser(
  res: ServerResponse,
  url: URL,
  corps: any,
  geste: (characterId: number, placementId: number) => string | null,
  verbe: 'posé' | 'ramassé',
  siensSeulement = false
): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })
  /* Écran figé : le monde attend, comme pour un pas de pion. */
  if (display.getState().frozen) return json(res, 409, { erreur: 'gele' })
  const placementId = Number(corps.placementId)
  if (!Number.isInteger(placementId)) return json(res, 400, { erreur: 'Objet inconnu.' })
  /* Poser : seulement ses affaires, comme ranger ou allumer. */
  if (siensSeulement && objets.porteurDe(placementId) !== perso.id)
    return json(res, 403, { erreur: 'Cet objet n’est pas à toi.' })
  /* Le nom, lu avant le geste : posée d'une pile, la part qui part est une autre ligne. */
  const nom = objets.exemplaire(placementId)?.nom ?? null
  let refus: string | null
  try {
    refus = geste(perso.id, placementId)
  } catch (e) {
    return refuse(res, e)
  }
  if (refus) return json(res, 409, { erreur: refus })
  /* L'objet change de main : la table relit ses calques, le MJ son inventaire. */
  chasse.recalculer(false)
  display.calqueABouge()
  versMj('objets:changes', nom ? `${perso.name} a ${verbe} ${nom}` : null)
  broadcast()
  json(res, 200, { ok: true })
}

/* ---------------- donner à un autre joueur ---------------- */

/** Les voisins d'un personnage, les objets qu'on lui tend et ceux qu'il tend. */
function donsPour(moi: number | null): {
  voisins: { id: number; nom: string; couleur: string | null; libre: number | null; joignable: boolean }[]
  donsRecus: unknown[]
  donsFaits: { id: number; placementId: number; nom: string; a: string }[]
  donIssue: { id: number; oui: boolean; nom: string; a: string } | null
} {
  if (moi == null) return { voisins: [], donsRecus: [], donsFaits: [], donIssue: null }
  const nomDe = (id: number): string => chars.getCharacter(id)?.name ?? '?'
  const joueurs = players.listPlayers()
  const couleurDe = (id: number): string | null => joueurs.find((p) => p.characterId === id)?.color ?? null
  /* Écran figé, le monde attend : on ne donne rien non plus. */
  const pres = display.getState().frozen ? [] : chasse.voisinsDe(moi)
  /* Sans téléphone ouvert, personne ne répondrait : on le dit d'avance. */
  const ouverts = pres.length
    ? new Set(listDevices().filter((d) => d.online && !d.spectateur).map((d) => d.playerId))
    : new Set<number>()
  const offres = dons.enCours()
  const issue = dons.issueDe(moi)
  return {
    voisins: pres.map((id) => {
      const s = sacDe(id)
      const p = joueurs.find((x) => x.characterId === id)
      return {
        id,
        nom: nomDe(id),
        couleur: couleurDe(id),
        libre: s.capacite === null ? null : Math.max(0, s.capacite - s.charge),
        joignable: !!p && ouverts.has(p.id)
      }
    }),
    donsRecus: offres
      .filter((d) => d.a === moi)
      .flatMap((d) => {
        const o = objets.objetsDe(d.de).find((x) => x.placementId === d.placementId)
        return o ? [{ id: d.id, de: nomDe(d.de), couleur: couleurDe(d.de), objet: { ...avecImage(o), qte: 1 } }] : []
      }),
    donsFaits: offres
      .filter((d) => d.de === moi)
      .map((d) => ({
        id: d.id,
        placementId: d.placementId,
        nom: objets.exemplaire(d.placementId)?.nom ?? '',
        a: nomDe(d.a)
      })),
    donIssue: issue ? { id: issue.id, oui: issue.oui, nom: issue.nom, a: nomDe(issue.a) } : null
  }
}

/** Le personnage de celui qui appelle, prêt à donner ou recevoir ; sinon la réponse est partie. */
function persoQuiDonne(res: ServerResponse, url: URL): { id: number; name: string } | null {
  const ap = exige(res, url)
  if (!ap) return null
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) {
    json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })
    return null
  }
  return perso
}

/** Tendre un objet au joueur d'à côté : rien ne bouge tant qu'il n'a pas dit oui. */
function proposerDon(res: ServerResponse, url: URL, corps: any): void {
  const perso = persoQuiDonne(res, url)
  if (!perso) return
  if (display.getState().frozen) return json(res, 409, { erreur: 'L’écran est figé : rien ne part.' })
  const placementId = Number(corps.placementId)
  const a = Number(corps.a)
  if (!Number.isInteger(placementId) || !Number.isInteger(a)) return json(res, 400, { erreur: 'Objet inconnu.' })
  const refus = dons.proposer(perso.id, a, placementId)
  if (refus) return json(res, 409, { erreur: refus })
  broadcast()
  json(res, 200, { ok: true })
}

function annulerDon(res: ServerResponse, url: URL, corps: any): void {
  const perso = persoQuiDonne(res, url)
  if (!perso) return
  dons.annuler(Number(corps.id), perso.id)
  broadcast()
  json(res, 200, { ok: true })
}

function repondreDon(res: ServerResponse, url: URL, corps: any): void {
  const perso = persoQuiDonne(res, url)
  if (!perso) return
  const oui = corps.oui === true
  if (oui && display.getState().frozen) return json(res, 409, { erreur: 'L’écran est figé : attends un instant.' })
  const r = dons.repondre(Number(corps.id), perso.id, oui)
  if ('erreur' in r) {
    /* L'offre a pu tomber : les deux téléphones le voient. */
    broadcast()
    return json(res, 409, { erreur: r.erreur })
  }
  if (oui) {
    /* L'objet change de main : la table relit ses calques, le MJ son inventaire. */
    chasse.recalculer(false)
    display.calqueABouge()
    const donneur = chars.getCharacter(r.don.de)?.name ?? '?'
    versMj('objets:changes', `${donneur} a donné ${r.nom} à ${perso.name}`)
  }
  broadcast()
  json(res, 200, { ok: true })
}

/**
 * Les inventaires où ce personnage peut piocher : ouverts par le MJ, et — pour
 * ceux qui sont quelque part sur le plan, comme le camion — son pion à côté.
 */
function inventairesDe(characterId: number): Inventaire[] {
  const ouverts = objets.listInventaires().filter((i) => i.ouvert)
  if (!ouverts.some((i) => i.meubleId)) return ouverts
  const ctx = chasse.contexte()
  return ouverts.filter((i) => !i.meubleId || chasse.presDuMeuble(characterId, i.meubleId, ctx))
}

/**
 * Ce que la table connaît et n'a pas sous la main, endroit par endroit : ce qui
 * est resté dans un lieu, et le contenu des inventaires ouverts trop loin de son
 * pion. À lire seulement — pour qu'aucun objet découvert ne s'oublie.
 */
function objetsConnus(characterId: number): { ou: string; objets: unknown[] }[] {
  const par = new Map<string, unknown[]>()
  for (const { ou, ...o } of objets.objetsLaisses()) par.set(ou, [...(par.get(ou) ?? []), avecImage(o)])
  const pres = new Set(inventairesDe(characterId).map((i) => i.id))
  const loin = objets
    .listInventaires()
    .filter((i) => i.ouvert && !pres.has(i.id))
    .map((i) => ({ ou: i.nom, objets: objets.contenuInventaire(i.id).map(avecImage) }))
    .filter((g) => g.objets.length > 0)
  return [...[...par].map(([ou, liste]) => ({ ou, objets: liste })), ...loin]
}

/** Un inventaire à sa portée, ou rien : un téléphone ne touche pas à ce que le MJ a fermé. */
function inventaireOuvert(id: number | null, characterId: number): { id: number; nom: string } | null {
  if (id == null) return null
  return inventairesDe(characterId).find((i) => i.id === id) ?? null
}

/**
 * Le joueur pioche dans un inventaire ouvert : l'objet tombe dans son sac. Le
 * MJ le voit passer, sur sa réserve et dans le journal de l'inventaire.
 */
function prendre(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })

  const placementId = Number(corps.placementId)
  if (!Number.isInteger(placementId)) return json(res, 400, { erreur: 'Objet inconnu.' })
  const inv = inventaireOuvert(objets.inventaireDe(placementId), perso.id)
  if (!inv) return json(res, 409, { erreur: 'Cet objet n’est plus disponible, ou trop loin de toi.' })

  let nom: string | null
  try {
    nom = objets.prendre(placementId, perso.id)
  } catch (e) {
    return refuse(res, e)
  }
  if (!nom) return json(res, 409, { erreur: 'Cet objet n’est plus disponible.' })
  const texte = `${perso.name} a pris ${nom}`
  objets.noter(inv.id, texte)
  versMj('objets:changes', `${texte} dans ${inv.nom}`)
  chasse.recalculer(false)
  broadcast()
  json(res, 200, { ok: true })
}

/** Le joueur remet une de ses affaires dans un inventaire ouvert. */
function remettre(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })

  const placementId = Number(corps.placementId)
  if (!Number.isInteger(placementId)) return json(res, 400, { erreur: 'Objet inconnu.' })
  if (objets.porteurDe(placementId) !== perso.id)
    return json(res, 403, { erreur: 'Cet objet n’est pas à toi.' })
  const inv = inventaireOuvert(Number(corps.inventaireId), perso.id)
  if (!inv) return json(res, 409, { erreur: 'Cet inventaire est fermé, ou trop loin de toi.' })

  let nom: string | null
  try {
    nom = objets.remettre(placementId, inv.id)
  } catch (e) {
    return refuse(res, e)
  }
  if (!nom) return json(res, 409, { erreur: 'Objet inconnu.' })
  const texte = `${perso.name} a remis ${nom}`
  objets.noter(inv.id, texte)
  versMj('objets:changes', `${texte} dans ${inv.nom}`)
  chasse.recalculer(false)
  broadcast()
  json(res, 200, { ok: true })
}

/** Ce que tient le sac d'un personnage ; un sac vide n'a pas de ligne, il a quand même un fond. */
function sacDe(characterId: number): { charge: number; capacite: number | null } {
  const s = objets.sacs().get(characterId)
  if (s) return { charge: s.charge, capacite: s.capacite }
  const base = objets.capaciteSac()
  return { charge: 0, capacite: base > 0 ? base : null }
}

/** Un sac plein se dit au joueur tel quel ; le reste est une vraie panne. */
function refuse(res: ServerResponse, e: unknown): void {
  const msg = refusSac(e)
  if (msg === null) throw e
  json(res, 409, { erreur: msg })
}

/** L'objet d'un exemplaire — pour équiper, il faut dire lequel on pose. */
function objetDuPlacement(placementId: number): number {
  const r = getDb()
    .prepare(`SELECT objet_id AS objetId FROM objet_placement WHERE id = ?`)
    .get(placementId) as { objetId: number } | undefined
  return r?.objetId ?? 0
}

function roll(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })

  const fiche = chars.campaignSheet()
  /* Un jet de compétence : la carac et le seuil viennent de sa fiche, jamais
     du téléphone — et il faut l'avoir prise. */
  const comp =
    corps.competenceKey != null && !fiche.spec.sansCompetences
      ? (fiche.spec.skills.find((sk) => sk.key === String(corps.competenceKey)) ?? null)
      : null
  if (corps.competenceKey != null) {
    if (!comp || !(comp.key in perso.data.skills))
      return json(res, 400, { erreur: 'Compétence inconnue.' })
    if (!comp.caracKey || comp.seuil == null)
      return json(res, 400, { erreur: 'Cette compétence ne se lance pas.' })
    /* Les utilisations par séance : le téléphone grise déjà le bouton, le
       poste tranche quand même. */
    if (restantes(comp, perso.id) === 0)
      return json(res, 409, { erreur: 'Plus d’utilisation de cette compétence pour cette séance.' })
  }
  /* `null`, écrit en toutes lettres : un dé seul, sans carac. Une clé absente
     ou inconnue reste une erreur. */
  const deSeul = !comp && corps.caracKey === null
  const carac = deSeul
    ? null
    : (fiche.spec.stats.find((st) => st.key === String(comp ? comp.caracKey : corps.caracKey)) ?? null)
  /* « Lancer le dé » : le poste tire le d20 lui-même — le téléphone ne fait
     qu'animer le chiffre qu'on lui rend, et personne ne choisit son résultat. */
  const lance = corps.lancer === true
  /* Le dé choisi ; sans précision, et pour toute compétence, le d20. */
  const faces = comp || corps.faces == null ? 20 : Number(corps.faces)
  if (!FACES_DES.includes(faces)) return json(res, 400, { erreur: 'Dé inconnu.' })
  const de = lance ? randomInt(1, faces + 1) : Number(corps.de)
  if (!carac && !deSeul) return json(res, 400, { erreur: 'Caractéristique inconnue.' })
  if (!Number.isInteger(de) || de < 1 || de > faces) return json(res, 400, { erreur: 'Valeur de dé impossible.' })

  const nomComp = comp ? nomCompetence(comp, fiche.spec.stats) : null
  const fait = noterJet(
    perso,
    carac?.key ?? null,
    de,
    comp && nomComp ? { nom: nomComp, seuil: comp.seuil!, key: comp.key } : undefined,
    faces
  )
  if (!fait) return json(res, 400, { erreur: 'Caractéristique inconnue.' })
  /* Réussi : la compétence pose son bonus, à son nom — après le jet, qui ne
     l'use donc pas. Deux réussites, deux bonus. */
  const gain = comp && fait.reussi ? comp.reussite?.bonus : null
  if (gain && gain.valeur) {
    const frais = chars.getCharacter(perso.id)
    chars.setModifs(perso.id, [
      ...(frais?.data.modifs ?? []),
      { id: randomUUID(), valeur: gain.valeur, raison: nomComp!, caracKey: gain.caracKey, duree: gain.duree }
    ])
  }
  /* Un bonus « prochain jet » vient de s'user : la fiche du MJ et le
     téléphone doivent le perdre aussi. */
  if (fait.use || gain) {
    versMj('characters:relus', null)
    broadcast()
  } else if (comp?.usagesParSeance) broadcast() /* une utilisation de moins à afficher */

  /* Un dé lancé dans l'application tombe aussi sur l'écran de la table ; une
     valeur recopiée d'un vrai dé, toute la table l'a déjà vue rouler. */
  if (lance) {
    display.poserDe({
      joueur: joueur!.name,
      perso: perso.name,
      couleur: joueur!.color,
      carac: carac?.label ?? DE_SEUL,
      code: carac?.code ?? null,
      de,
      bonus: fait.bonus,
      total: fait.total,
      ...(faces !== 20 ? { faces } : {}),
      ...(joueur!.decorDe ? { decor: joueur!.decorDe } : {}),
      ...(comp && nomComp ? { competence: { nom: nomComp, seuil: comp.seuil!, reussi: !!fait.reussi } } : {})
    })
  }

  versMj('mobile:roll', {
    playerName: joueur!.name,
    characterName: perso.name,
    color: joueur!.color,
    label: nomComp ?? nomDuJet(carac?.label ?? DE_SEUL, faces),
    die: de,
    total: fait.total,
    ...(fait.reussi != null ? { reussi: fait.reussi } : {})
  })
  /* Le détail revient au joueur : son dé, ce qui s'y ajoute et pourquoi, et
     un 1 ou un 20 naturel dit tel quel — sinon « 17 » passait pour une réussite. */
  json(res, 200, {
    ok: true,
    /* Son numéro et son heure au journal : le joueur la voit, et peut le retirer. */
    id: fait.roll.id,
    at: fait.roll.at,
    de,
    bonus: fait.bonus,
    mod: fait.mod,
    lignes: fait.lignes,
    total: fait.total,
    naturel: naturel(de, faces),
    faces,
    lance,
    /* Un jet de compétence : le verdict, et ce que la réussite apporte. */
    ...(comp
      ? {
          reussi: !!fait.reussi,
          seuil: comp.seuil,
          texte: fait.reussi ? comp.reussite?.texte?.trim() || null : null,
          gain: gain && gain.valeur ? texteGain(gain, fiche.spec.stats) : null
        }
      : {})
  })
}

/** Le nom d'une compétence, sans l'exigence qui y est parfois écrite (« — perception ≥ 11 »). */
function nomCompetence(sk: SkillSpec, stats: StatSpec[]): string {
  return exigenceDe(sk, stats).nom
}

/** « +2 Dextérité · 3 jets » : le bonus d'une réussite, dit au joueur. */
function texteGain(g: NonNullable<NonNullable<SkillSpec['reussite']>['bonus']>, stats: StatSpec[]): string {
  const cible = g.caracKey == null ? 'tous les jets' : (stats.find((x) => x.key === g.caracKey)?.label ?? g.caracKey)
  return `${g.valeur > 0 ? '+' : '−'}${Math.abs(g.valeur)} ${cible} · ${ditDuree(g.duree)}`
}

/** Les utilisations qui restent dans la séance ; null, sans limite. */
function restantes(sk: SkillSpec, characterId: number): number | null {
  const max = sk.usagesParSeance
  if (!max || max < 1) return null
  return Math.max(0, max - rolls.usagesCompetence(characterId, sk.key))
}

/** Une compétence prise, telle que le téléphone la montre : sa fiche entière. */
function ficheCompetence(sk: SkillSpec, stats: StatSpec[], valeur: number, characterId: number) {
  const carac = sk.caracKey ? stats.find((x) => x.key === sk.caracKey) : undefined
  const g = sk.reussite?.bonus
  return {
    key: sk.key,
    label: nomCompetence(sk, stats),
    valeur,
    image: httpMedia(portraitDe(sk.imageItemId ?? null)),
    description: sk.description?.trim() || null,
    effet: sk.effet?.trim() || null,
    /* Sans carac ni seuil, la compétence se lit mais ne se lance pas. */
    caracKey: carac && sk.seuil != null ? carac.key : null,
    seuil: carac && sk.seuil != null ? sk.seuil : null,
    gain: g && g.valeur ? texteGain(g, stats) : null,
    /* Les utilisations par séance : null, sans limite. */
    usages: sk.usagesParSeance && sk.usagesParSeance > 0 ? { max: sk.usagesParSeance, restantes: restantes(sk, characterId)! } : null
  }
}

/**
 * Le joueur montre une image de sa pochette sur l'écran de la table. Le
 * téléphone n'envoie qu'un numéro : on revérifie que ce document est bien
 * pour lui, sans quoi il montrerait la lettre du voisin.
 */
function montrerDocument(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const doc = poche.pochetteDe(ap.playerId).find((x) => x.id === Number(corps.id))
  if (!joueur || !doc) return json(res, 404, { erreur: 'Ce document n’est plus dans ta pochette.' })
  if (doc.item.kind !== 'image')
    return json(res, 400, { erreur: 'Seule une image se montre à l’écran.' })
  if (display.getState().frozen)
    return json(res, 409, { erreur: 'Le maître du jeu a figé l’écran : réessaie dans un moment.' })
  const ok = display.montrerDocument(doc.item.id, {
    playerId: joueur.id,
    nom: joueur.name,
    couleur: joueur.color
  })
  if (!ok) return json(res, 409, { erreur: 'Cette image ne peut pas être montrée, ou l’est déjà.' })
  json(res, 200, { ok: true })
}

/** Le joueur retire l'image qu'il montrait. */
function retirerDocument(res: ServerResponse, url: URL): void {
  const ap = exige(res, url)
  if (!ap) return
  display.retirerDocument(ap.playerId)
  json(res, 200, { ok: true })
}

/** Le joueur montre une de ses compétences sur l'écran de la table. */
function montrerCompetence(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!joueur || !perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })
  const fiche = chars.campaignSheet()
  const sk = fiche.spec.skills.find((x) => x.key === String(corps.key))
  if (!sk || !(sk.key in perso.data.skills) || fiche.spec.sansCompetences)
    return json(res, 400, { erreur: 'Compétence inconnue.' })
  const carac = sk.caracKey ? fiche.spec.stats.find((x) => x.key === sk.caracKey) : undefined
  display.montrerCompetence({
    cle: sk.key,
    playerId: joueur.id,
    joueur: joueur.name,
    perso: perso.name,
    couleur: joueur.color,
    nom: nomCompetence(sk, fiche.spec.stats),
    description: sk.description?.trim() || null,
    effet: sk.effet?.trim() || null,
    image: mediaUrl(portraitDe(sk.imageItemId ?? null)),
    code: carac && sk.seuil != null ? (carac.code ?? carac.label) : null,
    seuil: carac && sk.seuil != null ? sk.seuil : null
  })
  json(res, 200, { ok: true })
}

/** Le joueur retire la compétence qu'il montrait. */
function retirerCompetence(res: ServerResponse, url: URL): void {
  const ap = exige(res, url)
  if (!ap) return
  display.retirerCompetence({ playerId: ap.playerId })
  json(res, 200, { ok: true })
}

/**
 * Le joueur retire un de ses jets — une valeur mal recopiée, un jet parti sur
 * la mauvaise caractéristique. Comme au poste du MJ, la ligne passe à la
 * corbeille du journal, d'où le MJ peut la rappeler.
 *
 * **Seulement ses jets à lui**, ceux de son personnage : le serveur le
 * revérifie, un téléphone ne retire pas le jet du voisin.
 */
function supprimerJet(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const id = Number(corps.id)
  const sien =
    joueur?.characterId != null &&
    Number.isInteger(id) &&
    !!getDb()
      .prepare(
        `SELECT 1 FROM roll WHERE id = ? AND campaign_id = ? AND character_id = ? AND trashed_at IS NULL`
      )
      .get(id, activeCampaignId(), joueur.characterId)
  if (!sien) return json(res, 404, { erreur: 'Ce jet n’est plus au journal.' })
  /* Un jet de compétence limitée ne se retire pas du téléphone : il rendrait
     son utilisation. Le MJ, lui, le peut. */
  const skill = (getDb().prepare(`SELECT skill_key AS k FROM roll WHERE id = ?`).get(id) as { k: string | null }).k
  const limitee = skill ? chars.campaignSheet().spec.skills.find((sk) => sk.key === skill)?.usagesParSeance : null
  if (limitee && limitee > 0)
    return json(res, 409, { erreur: 'Ce jet a utilisé ta compétence : seul le MJ peut le retirer.' })
  rolls.trashRoll(id)
  versMj('mobile:jetRetire', { playerName: joueur!.name, color: joueur!.color })
  json(res, 200, { ok: true })
}

/**
 * Le calque d'ombre du lieu à l'écran : les murs, les ouvertures, les lampes.
 *
 * **C'est la seule chose de la préparation du MJ qui parte vers un téléphone**,
 * et elle ne part que pour être soustraite : le portable s'en sert à calculer
 * l'ombre qu'il pose par-dessus sa carte, exactement comme la fenêtre des
 * joueurs. On l'envoie plutôt que de renvoyer le polygone déjà taillé parce
 * que le regard suit le pouce : vingt allers-retours par seconde pour une
 * ombre qui doit coller au doigt, le Wi-Fi de la maison ne les tiendrait pas.
 *
 * Deux gardes, les mêmes que partout ailleurs : le lieu **réellement à
 * l'écran**, et rien du tout si le MJ a gelé. Un téléphone ne peut donc pas
 * demander le calque d'un lieu que la table n'a pas encore vu.
 */
/**
 * Le joueur pose ses points, ou valide sa fiche. Seulement la sienne : le
 * personnage vient de l'appareil, jamais du corps de la requête.
 */
function preparer(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  if (joueur?.characterId == null) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })
  const stats = corps && typeof corps.stats === 'object' ? corps.stats : {}
  const skills = Array.isArray(corps?.skills) ? corps.skills : []
  const valider = corps?.valider === true
  const refus = prepa.poser(joueur.characterId, stats, skills, valider)
  if (refus) return json(res, 400, { erreur: refus })
  /* Validée, la fiche a changé : son téléphone la relit. */
  if (valider) broadcast()
  json(res, 200, { ok: true })
}

function calque(res: ServerResponse, url: URL): void {
  const ap = exige(res, url, true)
  if (!ap) return
  const d = display.getState()
  const placeId = lieuDuTelephone(d)
  if (placeId == null) return json(res, 200, null)
  const cal = calqueDe(placeId)
  /* Le nom d'une porte est une note du MJ (« Porte de la crypte ») : il ne
     part pas vers le téléphone, qui n'y verrait qu'une porte. */
  json(res, 200, {
    placeId,
    ...cal,
    /* Un mur à abattre encore debout n'est qu'un mur : le téléphone n'en
       saura rien (fermé, il arrête tout, comme le mur sans lui). Abattu, il
       part avec l'image de sa brèche, à l'adresse du serveur. */
    ouvertures: cal.ouvertures
      .filter((o) => !o.murPorte || o.ouverte)
      .map((o) => {
        const breche = o.breche ? httpMedia(relDeUrl(o.breche.url)) : null
        return { ...o, nom: null, breche: o.breche && breche ? { ...o.breche, url: breche } : null }
      }),
    objets: cal.objets.map((o) => ({ ...o, image: httpMedia(relDeUrl(o.image ?? null)) })),
    empreintes: (cal.empreintes ?? []).flatMap((e) => {
      const url = httpMedia(relDeUrl(e.url))
      return url ? [{ ...e, url }] : []
    })
  })
}

/**
 * Le joueur pilote son pion. Il ne touche qu'au sien, et seulement sur le lieu
 * réellement à l'écran : l'écran gelé ne bouge plus, sinon le gel ne voudrait
 * plus rien dire.
 *
 * Deux gestes dans la même porte, parce que c'est le même pion et la même
 * permission : `x`/`y` le fait marcher, `cap` le fait pivoter, et un message
 * peut porter les deux — c'est ce qu'envoie un pas aux flèches : le pion
 * avance d'une largeur et prend le cap de la flèche. `chemin` porte les points
 * du glissement, que l'on rejoue contre les murs.
 */
function pion(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  const perso = joueur?.characterId != null ? chars.getCharacter(joueur.characterId) : null
  if (!perso) return json(res, 409, { erreur: 'Aucun personnage ne t’est attribué.' })

  const d = display.getState()
  if (d.frozen) return json(res, 409, { erreur: 'gele' })
  if (sousLeVoile(d)) return json(res, 409, { erreur: 'L’écran est noir : attends un instant.' })
  if (d.pionsEnPause) return json(res, 409, { erreur: EN_PAUSE })
  if (d.placeId == null) return json(res, 409, { erreur: 'Aucun lieu à l’écran.' })

  const mien = listPionsVus(d.placeId).find((p) => p.characterId === perso.id)
  if (!mien) return json(res, 409, { erreur: 'Ton pion n’est pas sur ce lieu.' })

  const veutMarcher = corps.x != null && corps.y != null
  const veutTourner = corps.cap != null

  if (veutTourner) {
    const cap = Number(corps.cap)
    if (!Number.isFinite(cap)) return json(res, 400, { erreur: 'Cap illisible.' })
    tournerPion(mien.id, cap)
  }

  if (veutMarcher) {
    const x = Number(corps.x)
    const y = Number(corps.y)
    if (!Number.isFinite(x) || !Number.isFinite(y))
      return json(res, 400, { erreur: 'Position illisible.' })
    const borne = (v: number): number => Math.max(0, Math.min(1, v))
    /* Les points par où il est passé depuis le dernier envoi : on suit le
       même chemin que le téléphone, au lieu de couper les angles. Bornés, pour
       qu'un appareil bavard ne fasse pas tourner le PC pour rien. */
    const chemin: { x: number; y: number }[] = Array.isArray(corps.chemin)
      ? (corps.chemin as unknown[])
          .slice(0, 240)
          .filter((q): q is [number, number] => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1]))
          .map(([qx, qy]) => ({ x: borne(qx), y: borne(qy) }))
      : []
    chemin.push({ x: borne(x), y: borne(y) })
    /* Le pas se juge sur la carte, avec les murs ; il se range à l'écran. */
    const arrive = retenuParLesMurs(d.placeId, pionVersPlan(d.placeId, mien), chemin)
    const range = planVersPionDuLieu(d.placeId, arrive)
    /* Le MJ le faisait peut-être glisser aux flèches : le pas du joueur
       l'emporte, le glissement du poste ne doit pas l'écraser ensuite. */
    arreterVol(mien.id)
    movePion(mien.id, range.x, range.y)
    surveillerPorte(d.placeId, joueur!, perso, arrive)
    surveillerPassage(d.placeId, ap.playerId, arrive)
  }

  if (!veutMarcher && !veutTourner) return json(res, 400, { erreur: 'Rien à faire.' })

  /* `refreshPions` diffuse déjà, et sa diffusion passe par ici : un second
     `broadcast()` reconstruisait l'état de chaque téléphone pour rien, vingt
     fois par seconde pendant qu'un pouce marche. */
  pendantUnPas(() => display.refreshPions())
  remue(ap.playerId, joueur!.name)
  json(res, 200, { ok: true })
}

/**
 * Un pion ne traverse pas un mur — même poussé depuis un téléphone.
 *
 * La Régie retenait déjà le jeton qu'on lâche sur la carte, mais elle le
 * faisait dans la fenêtre du MJ : un pas venu du réseau entrait sans rien
 * rencontrer, et le portable était la porte dérobée du manoir. La retenue est
 * donc ici, au seuil, là où l'on ne peut pas l'oublier — et c'est la même
 * géométrie des deux côtés, `@shared/murs`, pas une seconde écriture qui
 * dériverait de la première.
 */
export function retenuParLesMurs(
  placeId: number,
  pion: { x: number; y: number },
  vers: { x: number; y: number } | { x: number; y: number }[]
): { x: number; y: number } {
  const chemin = Array.isArray(vers) ? vers : [vers]
  const cal = mursEtPortes(placeId)
  if (!cal.murs.length) return chemin[chemin.length - 1] ?? pion
  const { w, h } = repereDuPlan(placeId)
  const enPx = (q: PointMur): Pt => ({ x: q[0] * w, y: q[1] * h })
  const arrive = cheminContraint(
    barrieres(cal.murs, 'pas', enPx, cal.ouvertures),
    { x: pion.x * w, y: pion.y * h },
    chemin.map((q) => ({ x: q.x * w, y: q.y * h })),
    { w, h },
    2,
    Math.max(w, h) * RAYON_PION
  )
  return { x: arrive.x / w, y: arrive.y / h }
}

/**
 * Ce que les flèches savent du lieu : les murs, les portes, la longueur d'un
 * pas — tout en pixels de carte. `traverse` : le MJ passe à travers les murs
 * (plus de murs, mais le cadre et l'aimant des portes restent).
 */
export function terrainDuLieu(placeId: number, traverse: boolean): Terrain {
  const cal = mursEtPortes(placeId)
  const { w, h } = repereDuPlan(placeId)
  const enPx = (q: PointMur): Pt => ({ x: q[0] * w, y: q[1] * h })
  const murs = new Map(cal.murs.map((m) => [m.id, m]))
  const portes: PortePx[] = []
  for (const o of cal.ouvertures) {
    const m = porteConnue(o) ? murs.get(o.murId) : undefined
    if (!m) continue
    const { a, b } = bordsOuverture(m, o)
    portes.push({ a: enPx(a), b: enPx(b) })
  }
  return {
    murs: traverse || !cal.murs.length ? null : barrieres(cal.murs, 'pas', enPx, cal.ouvertures),
    portes,
    cadre: { w, h },
    longueur: (lieuVu(placeId).pion / 100) * w,
    marge: 2,
    rayon: Math.max(w, h) * RAYON_PION
  }
}

/** L'échelle d'un lieu avec la taille d'un pion sur la carte, pour les écrans. */
export function avecPionCarte(placeId: number, e: EchelleBrute): EchellePlan {
  const l = lieuVu(placeId)
  return { ...e, pionCarte: pionSurLaCarte(e.pionPourcent, l.w, l.h) }
}

/**
 * Montrer un point du doigt — deux tapes sur le plan.
 *
 * L'onde part à l'écran des joueurs et aux autres téléphones, et rien n'est
 * gardé : c'est un geste de table, il vaut le temps qu'il dure. Comme le pion,
 * il ne passe pas si le MJ a figé l'écran.
 */
let suitePing = 0

function ping(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const joueur = players.getPlayer(ap.playerId)
  if (!joueur) return json(res, 404, { erreur: 'Joueur inconnu.' })

  const d = display.getState()
  if (d.frozen) return json(res, 409, { erreur: 'gele' })
  if (sousLeVoile(d)) return json(res, 409, { erreur: 'L’écran est noir : attends un instant.' })

  const x = Number(corps.x)
  const y = Number(corps.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return json(res, 400, { erreur: 'Point illisible.' })

  const onde: MobilePing = {
    id: ++suitePing,
    x: Math.max(0, Math.min(1, x)),
    y: Math.max(0, Math.min(1, y)),
    color: joueur.color,
    playerName: joueur.name
  }

  /* La table et le poste du MJ rangent leurs points à l'écran, comme les pions. */
  const aLEcran = d.placeId != null ? { ...onde, ...planVersPionDuLieu(d.placeId, onde) } : onde
  display.sendPing(aLEcran)
  versMj('mobile:ping', aLEcran)
  /* Les autres téléphones la voient aussi : celui qui montre a souvent le nez
     sur son écran, pas sur celui de la table. */
  diffuserPing(onde)
  json(res, 200, { ok: true })
}

/**
 * Faire vibrer des téléphones : ceux des personnages nommés, ou tous.
 *
 * Le téléphone n'obéit qu'une fois qu'on l'a touché — c'est la règle des
 * navigateurs — et Safari, sur iPhone, ne vibre jamais pour une page web. On
 * envoie quand même : celui qui ne sait pas vibrer l'ignore.
 */
/** Faire vibrer des téléphones ; rend combien ont reçu l'ordre. */
export function vibrer(characterIds: number[] | 'tous', motif: number[]): number {
  if (flux.size === 0 || !isDbOpen() || !motif.length) return 0
  const vises =
    characterIds === 'tous'
      ? null
      : new Set(
          players
            .listPlayers()
            .filter((p) => p.characterId != null && characterIds.includes(p.characterId))
            .map((p) => p.id)
        )
  const charge = JSON.stringify(motif)
  let n = 0
  for (const [token, liste] of flux) {
    if (vises) {
      const ap = appareilDe(token)
      if (!ap || !vises.has(ap.playerId)) continue
    }
    for (const { abonne } of liste) abonne.evenement(`event: vibre\ndata: ${charge}\n\n`)
    if (liste.length) n++
  }
  return n
}

function diffuserPing(onde: MobilePing): void {
  const charge = JSON.stringify(onde)
  for (const liste of flux.values()) {
    for (const { abonne } of liste) abonne.evenement(`event: ping\ndata: ${charge}\n\n`)
  }
}

/** Le décor de ses dés : il ne regarde que lui, deux joueurs peuvent avoir le même. */
function decorerDes(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  players.decorerDes(ap.playerId, typeof corps.decor === 'string' ? corps.decor : null)
  broadcast()
  json(res, 200, { ok: true })
}

/** Sa couleur — celle de son pion et de son nom dans le journal. */
function couleur(res: ServerResponse, url: URL, corps: any): void {
  const ap = exige(res, url)
  if (!ap) return
  const teinte = String(corps.couleur ?? '')
  if (!/^[a-z]+$/.test(teinte)) return json(res, 400, { erreur: 'Couleur inconnue.' })

  /* Une couleur ne sert qu'une fois à la table — celle de la séance : un
     absent ne la retient pas. */
  const prise = joueursDeLaSeance().find((p) => p.id !== ap.playerId && p.color === teinte)
  if (prise) return json(res, 409, { erreur: `Cette couleur est déjà à ${prise.name}.` })

  players.updatePlayer(ap.playerId, { color: teinte })
  display.refreshJoueurs()
  versMj('mobile:changed', null)
  broadcast()
  json(res, 200, { ok: true })
}
