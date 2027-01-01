import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { IconTrash } from './Icons'
import { naturel, nomDuJet, signe } from '@shared/jet'
import type { DemandeFouille, DemandePorte, MobileInfo } from '@shared/types'

/**
 * Les portables des joueurs — un onglet de la Régie, pas une fenêtre.
 *
 * Le code se regarde en même temps que la scène qu'on prépare : une fenêtre
 * par-dessus aurait caché l'une pour montrer l'autre, et il aurait fallu la
 * rouvrir chaque fois qu'un joueur arrive en retard.
 *
 * Deux gestes distincts, et c'est tout l'écran :
 *  — **ouvrir l'accès**, une fois, et il le reste tant que le projet l'est ;
 *  — **tendre le code à la table**, le temps que chacun scanne.
 */
export function Portables(): JSX.Element {
  const s = useStore()
  const [erreur, setErreur] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [copie, setCopie] = useState(false)
  const info = s.mobile
  const surEcran = !!s.display?.qr

  const ouvrir = async (): Promise<void> => {
    setErreur(null)
    setOccupe(true)
    try {
      s.setMobile((await window.jdr.mobile.open()).info)
    } catch (e) {
      setErreur(
        String(e instanceof Error ? e.message : e).replace(
          /^Error invoking remote method '[^']+': (Error: )?/,
          ''
        )
      )
    } finally {
      setOccupe(false)
    }
  }

  const montrer = async (on: boolean): Promise<void> => {
    s.setMobile(await window.jdr.mobile.show(on))
  }

  if (!info?.inviteOpen) {
    return (
      <div className="pt-panneau">
        <p className="pt-intro">
          Chaque joueur ouvre sa fiche sur son téléphone, note son dé et pousse son propre pion.
          Tout passe par le <b>Wi-Fi</b> de la maison — rien ne sort vers Internet.
        </p>
        {erreur ? <p className="pt-erreur">{erreur}</p> : null}
        {/* Un port pris par un autre logiciel se règle au poste : on y mène. */}
        {erreur && /déjà pris|ouvrir le port/.test(erreur) ? (
          <button
            className="btn btn-sm"
            onClick={() => window.dispatchEvent(new CustomEvent('jdr:parametres', { detail: 'portables' }))}
          >
            Changer de port dans les Paramètres
          </button>
        ) : null}
        <button className="btn btn-brass" disabled={occupe} onClick={() => void ouvrir()}>
          {occupe ? 'Ouverture…' : 'Ouvrir l’accès'}
        </button>
        <p className="pt-rien">
          Une fois ouvert, il le reste toute la séance : le même code vaut pour un joueur arrivé en
          retard ou qui change de téléphone.
        </p>
      </div>
    )
  }

  return (
    <div className="pt-panneau">
      {info.qr ? (
        <button
          className={`pt-vignette${surEcran ? ' montre' : ''}`}
          title={surEcran ? 'Retirer le code de l’écran des joueurs' : 'Montrer le code à la table'}
          onClick={() => void montrer(!surEcran)}
        >
          <img src={info.qr} alt="QR code d’appairage" />
          <span className="pt-sur">
            {surEcran ? 'à l’écran des joueurs' : 'clique pour le montrer'}
          </span>
        </button>
      ) : (
        <p className="pt-erreur">Aucune adresse réseau. Vérifie que ce poste est sur le Wi-Fi.</p>
      )}

      {info.url ? <div className="pt-url">{info.url.replace('http://', '')}</div> : null}
      {info.port !== info.portVoulu ? (
        <p className="pt-alerte">
          Le port {info.portVoulu} est pris ou réservé par Windows : l’accès passe par le <b>{info.port}</b>.
          Un téléphone qui ne se connecte plus doit rescanner le code. S’il est refusé, vide les appareils.
        </p>
      ) : null}
      {/* Le code que demande un appareil arrivé sans QR : à dicter. */}
      {info.lien ? (
        <div className="pt-url">
          code <b>{new URL(info.lien).searchParams.get('i')}</b>
        </div>
      ) : null}

      {/* Sur un PC, pas de QR à scanner : l'adresse seule ne suffit pas, il
          lui faut le code d'invitation. On copie le lien entier. */}
      {info.lien ? (
        <button
          className="btn btn-sm"
          title={info.lien}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(info.lien!)
              setCopie(true)
              setTimeout(() => setCopie(false), 2000)
            } catch {
              setErreur('Impossible de copier le lien.')
            }
          }}
        >
          {copie ? 'Lien copié ✓' : 'Copier le lien d’accès'}
        </button>
      ) : null}
      {erreur ? <p className="pt-erreur">{erreur}</p> : null}

      {/* Ce qui empêcherait le code d'arriver jusqu'à la table, dit plutôt que cherché. */}
      {surEcran && s.display?.frozen ? (
        <p className="pt-alerte">
          L’écran des joueurs est <b>figé</b> : le code ne leur parvient pas.
        </p>
      ) : null}
      {surEcran && !s.display?.playerOpen ? (
        <p className="pt-alerte">
          L’écran des joueurs est <b>fermé</b>. Ouvre-le, ou fais-leur taper l’adresse.
        </p>
      ) : null}

      <button className="btn btn-sm" onClick={() => void montrer(!surEcran)}>
        {surEcran ? 'Retirer de l’écran' : 'Montrer aux joueurs'}
      </button>

      <div className="pt-appareils">
        <div className="pt-titre">
          <span className="eyebrow">Appareils</span>
          <span className="pt-cpt">
            {info.devices.length === 0
              ? 'aucun'
              : `${info.devices.length} appairé${info.devices.length > 1 ? 's' : ''}`}
          </span>
          {info.devices.length ? (
            <button
              className="btn btn-ghost btn-sm pt-vider"
              title="Couper tous les appareils : chacun devra rescanner le code"
              onClick={async () => {
                const n = info.devices.length
                if (!confirm(`Vider les ${n > 1 ? `${n} appareils` : 'appareils'} ? Chacun devra rescanner le code.`))
                  return
                s.setMobile(await window.jdr.mobile.revokeAll())
              }}
            >
              <IconTrash />
              Vider les appareils
            </button>
          ) : null}
        </div>

        {info.devices.length === 0 ? (
          <p className="pt-rien">
            Personne encore. Deux appareils au plus par joueur — un portable et une tablette, par
            exemple.
          </p>
        ) : (
          <div className="pt-liste">
            {info.devices.map((d) => {
              /* Un spectateur ne prend pas de place au joueur qu'il suit. */
              const siens = info.devices.filter((x) => x.playerId === d.playerId && !x.spectateur)
              return (
                <div className={`pt-lig c-${d.playerColor ?? 'neutral'}`} key={d.id}>
                  <span className="pip teinte" />
                  <span className="pt-qui">
                    <span className="pt-nom">
                      {d.spectateur ? `Spectateur · suit ${d.playerName}` : d.playerName}
                    </span>
                    <span className={`pt-etat${d.online ? ' on' : ''}`}>
                      {d.online ? 'en ligne' : 'hors ligne'}
                    </span>
                  </span>
                  {siens[0]?.id === d.id ? (
                    <span className={`pt-part${siens.length >= info.maxPerPlayer ? ' plein' : ''}`}>
                      {siens.length}/{info.maxPerPlayer}
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    className="btn btn-ghost btn-sm btn-ico"
                    title="Couper cet appareil"
                    aria-label={`Couper l’appareil de ${d.playerName}`}
                    onClick={async () => {
                      if (!confirm(`Couper l’appareil de ${d.playerName} ? Il devra rescanner.`))
                        return
                      s.setMobile(await window.jdr.mobile.revoke(d.id))
                    }}
                  >
                    <IconTrash />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Refermer change le code et oblige tout le monde à rescanner : c'est un
          geste rare, il reste possible mais ne tombe pas sous la main. */}
      <button
        className="pt-fermer"
        onClick={async () => {
          if (!confirm('Refermer l’accès ? Le code changera, les nouveaux devront rescanner.'))
            return
          s.setMobile(await window.jdr.mobile.closeInvite())
        }}
      >
        fermer l’accès
      </button>
    </div>
  )
}

/**
 * Ce que la table dit au maître du jeu, en bas de l'écran.
 *
 * Deux choses seulement, et elles ne passent pas par les étiquettes ordinaires
 * — celles-ci ne montrent que les ratés, parce qu'on a jugé qu'une confirmation
 * à chaque geste ne rassurait personne. Mais un jet qui arrive d'un téléphone
 * n'est le geste de personne ici, et un pion qui glisse tout seul ressemble à
 * un bug tant qu'on ne sait pas qui le pousse. Ces deux-là, il faut les dire.
 */
export function Annonces(): JSX.Element | null {
  const s = useStore()
  const noms = s.mobileNudges.map((n) => n.playerName)
  if (s.mobileRolls.length === 0 && noms.length === 0) return null

  return (
    <div className="pt-annonces">
      {s.mobileRolls.map((r) => (
        <div className={`pt-jet c-${r.couleur ?? 'neutral'}`} key={r.id} role="status">
          <span className="pip teinte" />
          <b>{r.nom}</b>
          {r.texte}
        </div>
      ))}
      {noms.length > 0 ? (
        <div className="pt-remue" role="status">
          <span className="pt-point" />
          {noms.length === 1
            ? `${noms[0]} déplace son pion`
            : `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)} déplacent leurs pions`}
        </div>
      ) : null}
    </div>
  )
}

/**
 * « Alexis est devant la Porte de la cave. » — Ouvrir, ou la laisser fermée.
 *
 * Le pion poussé depuis un téléphone bute contre une porte verrouillée : c'est
 * au MJ de dire si elle cède. Les autres, le joueur les ouvre lui-même. La question suit le MJ partout, comme les dés, et
 * s'efface d'elle-même quand le pion s'éloigne ou que la porte s'ouvre.
 */
export function DemandesDePorte(): JSX.Element | null {
  const [demandes, setDemandes] = useState<DemandePorte[]>([])

  useEffect(() => {
    let vivant = true
    void window.jdr.mobile.portes().then((d) => vivant && setDemandes(d))
    const off = window.jdr.mobile.onPortes(setDemandes)
    return () => {
      vivant = false
      off()
    }
  }, [])

  if (!demandes.length) return null
  const repondre = (playerId: number, ouvrir: boolean): void =>
    void window.jdr.mobile.repondrePorte(playerId, ouvrir)

  return (
    <div className="pt-portes" role="region" aria-label="Pions devant une porte">
      {demandes.map((d) => (
        <div className={`pt-porte c-${d.couleur ?? 'neutral'}`} key={d.playerId} role="alert">
          <span className="pt-porte-dit">
            <span className="pip teinte" />
            <b>{d.nom}</b> est devant <b>{d.porte}</b>
            {d.verrouillee ? <em> · verrouillée</em> : null}
          </span>
          <span className="pt-porte-choix">
            <button className="btn btn-sm btn-brass" onClick={() => repondre(d.playerId, true)}>
              {d.verrouillee ? 'Déverrouiller et ouvrir' : 'Ouvrir'}
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => repondre(d.playerId, false)}>
              Laisser fermée
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * « Alexis veut fouiller Comptoir » — laisser faire, ou refuser. Ce que le
 * meuble contient se lit ici, et ici seulement : le joueur l'apprend au oui.
 */
export function DemandesDeFouille(): JSX.Element | null {
  const [demandes, setDemandes] = useState<DemandeFouille[]>([])

  useEffect(() => {
    let vivant = true
    void window.jdr.mobile.fouilles().then((d) => vivant && setDemandes(d))
    const off = window.jdr.mobile.onFouilles(setDemandes)
    return () => {
      vivant = false
      off()
    }
  }, [])

  if (!demandes.length) return null
  const repondre = (d: DemandeFouille, oui: boolean): void =>
    void window.jdr.mobile.repondreFouille(d.characterId, d.inventaireId, oui)

  return (
    <div className="pt-portes" role="region" aria-label="Demandes de fouille">
      {demandes.map((d) => (
        <div
          className={`pt-porte c-${d.couleur ?? 'neutral'}`}
          key={`${d.characterId}:${d.inventaireId}`}
          role="alert"
        >
          <span className="pt-porte-dit">
            <span className="pip teinte" />
            <span>
              <b>{d.nom}</b> veut fouiller <b>{d.meuble}</b>
              <span className="pt-fouille-dedans">
                {d.contenu.length ? `Dedans : ${d.contenu.join(', ')}` : 'Dedans : rien'}
              </span>
            </span>
          </span>
          <span className="pt-porte-choix">
            <button className="btn btn-sm btn-brass" onClick={() => repondre(d, true)}>
              Laisser fouiller
            </button>
            <button className="btn btn-sm btn-ghost" onClick={() => repondre(d, false)}>
              Refuser
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * Les d20 qu'un joueur a lancés depuis son téléphone et qui attendent, au
 * centre de l'écran de la table, que le MJ les ait lus. « Vu » les retire.
 *
 * Il suit le MJ partout — Régie, Paravent ou ailleurs : un dé oublié resterait
 * sinon planté sur l'écran des joueurs sans que rien ne le rappelle.
 */
export function DesALaTable(): JSX.Element | null {
  /* Pas de `?? []` dans le sélecteur : un tableau neuf à chaque lecture ferait
     croire au store que tout a changé, et le rendu bouclerait. */
  const des = useStore((s) => s.display?.des)
  const cartes = useStore((s) => s.display?.cartesCompetence)
  if (!des?.length && !cartes?.length) return null
  return (
    <div className="pt-des" role="region" aria-label="Dés sur l’écran de la table">
      <span className="pt-des-titre">Sur l’écran de la table</span>
      {/* Les fiches compétence montrées par les joueurs : le MJ peut les retirer d'ici. */}
      {(cartes ?? []).map((c) => (
        <div className={`pt-de c-${c.couleur ?? 'neutral'}`} key={`c${c.id}`}>
          <span className="pip teinte" />
          <span className="pt-de-qui">
            <b>{c.perso || c.joueur}</b> montre {c.nom}
          </span>
          <span className="pt-de-calc" />
          <button className="btn btn-sm btn-brass" onClick={() => void window.jdr.display.retirerCompetence(c.id)}>
            Retirer
          </button>
        </div>
      ))}
      {(des ?? []).map((d) => (
        <div className={`pt-de c-${d.couleur ?? 'neutral'}`} key={d.id}>
          <span className="pip teinte" />
          <span className="pt-de-qui">
            <b>{d.perso || d.joueur}</b> {d.competence?.nom ?? nomDuJet(d.code ?? d.carac, d.faces)}
          </span>
          <span className="pt-de-calc">
            {d.bonus || d.code ? `${d.de} ${signe(d.bonus)} = ` : null}
            <b>{d.total}</b>
            {d.competence ? (
              <em className={d.competence.reussi ? 'crit' : 'mal'}>
                {d.competence.reussi ? 'réussi' : 'raté'} ({d.competence.seuil})
              </em>
            ) : null}
            {naturel(d.de, d.faces) === 'critique' ? <em className="crit">20 naturel</em> : naturel(d.de, d.faces) === 'maladresse' ? <em className="mal">1 naturel</em> : null}
          </span>
          <button className="btn btn-sm btn-brass" onClick={() => void window.jdr.display.retirerDe(d.id)}>
            Vu
          </button>
        </div>
      ))}
      {(des?.length ?? 0) > 1 ? (
        <button className="btn btn-sm btn-ghost pt-des-tout" onClick={() => void window.jdr.display.retirerDe()}>
          Tout vu
        </button>
      ) : null}
    </div>
  )
}

/**
 * Le branchement des messages venus des téléphones. Un seul endroit s'en
 * charge, monté une fois avec l'application : un jet arrivé pendant qu'on est
 * dans la Bibliothèque doit s'annoncer quand même.
 */
export function EcouteDesPortables(): null {
  const s = useStore()

  useEffect(() => {
    const api = window.jdr.mobile
    let suite = 0
    const off = [
      api.onInfo((i: MobileInfo) => s.setMobile(i)),
      api.onNudge((n) => useStore.setState({ mobileNudges: n })),
      api.onChanged(() => void s.refreshPlayers()),
      /* L'onde arrive aussi au MJ : il doit savoir qui montre, même quand il
         a les yeux sur sa Régie et pas sur l'écran de la table. */
      window.jdr.display.onPing((p) => {
        const id = ++suite
        useStore.setState((e) => ({
          mobileRolls: [
            ...e.mobileRolls,
            { id, nom: p.playerName, texte: 'montre un point', couleur: p.color }
          ]
        }))
        setTimeout(
          () => useStore.setState((e) => ({ mobileRolls: e.mobileRolls.filter((x) => x.id !== id) })),
          3000
        )
      }),
      api.onRoll((r) => {
        const id = ++suite
        useStore.setState((e) => ({
          mobileRolls: [
            ...e.mobileRolls,
            { id, nom: r.playerName, texte: `${r.label} → ${r.total}${r.reussi == null ? '' : r.reussi ? ' · réussi' : ' · raté'}`, couleur: r.color }
          ]
        }))
        /* Six secondes : le temps de lever les yeux si on regardait ailleurs. */
        setTimeout(
          () => useStore.setState((e) => ({ mobileRolls: e.mobileRolls.filter((x) => x.id !== id) })),
          6000
        )
        void s.refreshRolls()
      }),
      /* Un joueur a pris un passage : il est déjà de l'autre côté, le MJ est
         seulement prévenu — un peu plus longtemps, il a peut-être à changer de plan. */
      api.onPassage((p) => {
        if (p.erreur) return s.toast(p.erreur, true)
        const id = ++suite
        useStore.setState((e) => ({
          mobileRolls: [...e.mobileRolls, { id, nom: p.nom, texte: `passe à « ${p.vers} »`, couleur: p.couleur }]
        }))
        setTimeout(
          () => useStore.setState((e) => ({ mobileRolls: e.mobileRolls.filter((x) => x.id !== id) })),
          8000
        )
      }),
      /* Un jet retiré par son joueur : le journal se relit, et le MJ le sait. */
      api.onJetRetire((r) => {
        const id = ++suite
        useStore.setState((e) => ({
          mobileRolls: [...e.mobileRolls, { id, nom: r.playerName, texte: 'retire un jet', couleur: r.color }]
        }))
        setTimeout(
          () => useStore.setState((e) => ({ mobileRolls: e.mobileRolls.filter((x) => x.id !== id) })),
          6000
        )
        void s.refreshRolls()
      })
    ]
    void s.refreshMobile()
    return () => off.forEach((f) => f())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}

export const IconPhone = (): JSX.Element => (
  <svg
    width="17"
    height="17"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="6" y="2.5" width="12" height="19" rx="2.6" />
    <path d="M10.5 18.6h3" />
  </svg>
)
