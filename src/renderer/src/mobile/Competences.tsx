/**
 * Les compétences du joueur, en fiches qu'on fait glisser une à une : l'image,
 * le nom, le jet qu'elle demande, ce qu'elle permet.
 *
 * Sous la fiche, deux gestes :
 *  — « Utiliser cette compétence » ouvre le jet : d20 + la caractéristique
 *    liée, contre le seuil de la fiche. Le joueur attrape le dé et le jette,
 *    ou touche le bouton ; le poste du MJ tire le chiffre, comme pour tout jet ; il dit réussi ou raté, et pose ce que la réussite apporte ;
 *  — « L'afficher à l'écran » la montre en grand à la table, jusqu'à ce qu'il
 *    la retire (ou le MJ).
 */
import { useEffect, useRef, useState } from 'react'
import { naturel, signe } from '@shared/jet'
import { lireDecor } from '@shared/decorDes'
import type { Roulant } from '@shared/lancer'
import { DeAuDoigt, DeJete } from '../shared/DeAuDoigt'
import { preparerMatiere } from '../shared/matieres'
import { ErreurCopiable } from '../shared/BoutonCopier'
import {
  API,
  bonusDe,
  noterMonJet,
  teinte,
  useRetourFerme,
  type Carac,
  type Comp,
  type JetFait
} from './Mobile'

export function Competences({
  comps,
  caracs,
  jeton,
  couleur,
  decor,
  montree,
  spectateur
}: {
  comps: Comp[]
  caracs: Carac[]
  jeton: string
  couleur: string | null
  /** Le décor de ses dés. */
  decor?: string | null
  /** La compétence qu'il montre à la table, par sa clé. */
  montree: string | null
  spectateur: boolean
}): JSX.Element {
  const rail = useRef<HTMLDivElement>(null)
  const [ici, setIci] = useState(0)
  const [enJet, setEnJet] = useState<Comp | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [envoi, setEnvoi] = useState(false)
  useRetourFerme(!!enJet, () => setEnJet(null))

  /* La fiche sous les yeux se lit au défilement : le doigt fait glisser, la
     pastille suit. */
  const surDefile = (): void => {
    const r = rail.current
    if (!r || !r.clientWidth) return
    setIci(Math.max(0, Math.min(comps.length - 1, Math.round(r.scrollLeft / r.clientWidth))))
  }
  const aller = (i: number): void => {
    const r = rail.current
    if (!r) return
    r.scrollTo({ left: i * r.clientWidth, behavior: 'smooth' })
  }
  /* Une compétence retirée par le MJ : on ne reste pas au-delà de la dernière. */
  useEffect(() => {
    if (ici > comps.length - 1) setIci(Math.max(0, comps.length - 1))
  }, [comps.length, ici])

  const c = comps[ici] ?? comps[0]
  const carac = c?.caracKey ? caracs.find((x) => x.key === c.caracKey) : undefined
  const seLance = !!carac && c?.seuil != null
  const epuisee = !!c?.usages && c.usages.restantes <= 0
  const estMontree = !!c && montree === c.key

  const montrer = async (): Promise<void> => {
    if (!c || envoi) return
    setEnvoi(true)
    setErreur(null)
    try {
      const r = await fetch(
        `${API}/api/competence/${estMontree ? 'retirer' : 'montrer'}?t=${encodeURIComponent(jeton)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ key: c.key })
        }
      )
      if (!r.ok) setErreur(((await r.json().catch(() => ({}))) as { erreur?: string }).erreur ?? 'Refusé.')
    } catch {
      setErreur('Le maître du jeu ne répond pas.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className="m-cpt">
      <div className="m-cpt-rail" ref={rail} onScroll={surDefile}>
        {comps.map((x) => {
          const cx = x.caracKey ? caracs.find((k) => k.key === x.caracKey) : undefined
          return (
            <article className="m-cpt-carte" key={x.key}>
              <div className="m-cpt-tete">
                {x.image ? (
                  <img className="m-cpt-img" src={API + x.image} alt="" draggable={false} />
                ) : (
                  <div className="m-cpt-img m-cpt-sans" aria-hidden="true">
                    {x.label.slice(0, 1)}
                  </div>
                )}
                <div className="m-cpt-titre">
                  <h3>{x.label}</h3>
                  {cx && x.seuil != null ? (
                    <div className="m-cpt-pastilles">
                      <span className="m-cpt-pastille">
                        {cx.code ?? cx.label} {signe(bonusDe(cx))}
                      </span>
                      <span className="m-cpt-pastille or">Réussi sur {x.seuil}+</span>
                      {x.usages ? (
                        <span className={`m-cpt-pastille${x.usages.restantes <= 0 ? ' epuisee' : ''}`}>
                          {x.usages.restantes <= 0
                            ? 'Plus d’utilisation cette séance'
                            : `${x.usages.restantes} utilisation${x.usages.restantes > 1 ? 's' : ''} restante${x.usages.restantes > 1 ? 's' : ''} sur ${x.usages.max}`}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="m-cpt-corps">
                {x.description ? <p>{x.description}</p> : null}
                {x.effet ? (
                  <div className="m-cpt-effet">
                    <span>Effet</span>
                    <p>{x.effet}</p>
                  </div>
                ) : null}
                {x.gain ? <p className="m-cpt-gain">Si c’est réussi : {x.gain}</p> : null}
              </div>
            </article>
          )
        })}
      </div>

      {comps.length > 1 ? (
        <div className="m-cpt-nav">
          <button className="m-cpt-fleche" onClick={() => aller(ici - 1)} disabled={ici === 0} aria-label="Compétence précédente">
            ‹
          </button>
          <div className="m-cpt-points" aria-hidden="true">
            {comps.map((x, i) => (
              <i key={x.key} className={i === ici ? 'on' : undefined} />
            ))}
          </div>
          <button
            className="m-cpt-fleche"
            onClick={() => aller(ici + 1)}
            disabled={ici >= comps.length - 1}
            aria-label="Compétence suivante"
          >
            ›
          </button>
        </div>
      ) : null}

      {!spectateur && c ? (
        <div className="m-cpt-gestes">
          {seLance ? (
            <button className="m-btn m-btn-brass" onClick={() => setEnJet(c)} disabled={epuisee}>
              {epuisee ? 'Épuisée' : 'Utiliser'}
            </button>
          ) : null}
          <button className="m-btn" disabled={envoi} onClick={() => void montrer()}>
            {estMontree ? 'Retirer de l’écran' : 'Afficher à l’écran'}
          </button>
        </div>
      ) : null}
      {erreur ? <ErreurCopiable message={erreur} /> : null}

      {enJet ? (
        <JetCompetence
          comp={enJet}
          carac={caracs.find((x) => x.key === enJet.caracKey) ?? null}
          jeton={jeton}
          couleur={couleur}
          decor={decor}
          onClose={() => setEnJet(null)}
        />
      ) : null}
    </div>
  )
}

/** Ce que le poste rend d'un jet de compétence. */
interface Issue {
  fait: JetFait
  lance: boolean
  reussi: boolean
  seuil: number
  texte: string | null
  gain: string | null
}

/**
 * Le jet d'une compétence, par-dessus la fiche : le calcul rappelé, le dé à
 * lancer au doigt ou au bouton (ou la valeur d'un vrai dé), puis le verdict.
 */
function JetCompetence({
  comp,
  carac,
  jeton,
  couleur,
  decor,
  onClose
}: {
  comp: Comp
  carac: Carac | null
  jeton: string
  couleur: string | null
  /** Le décor de ses dés. */
  decor?: string | null
  onClose: () => void
}): JSX.Element {
  const [de, setDe] = useState<number | null>(null)
  const [vraiDe, setVraiDe] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [issue, setIssue] = useState<Issue | null>(null)
  /* Le dé lancé tombe d'abord ; le verdict attend qu'il soit posé. */
  const [pose, setPose] = useState(false)
  /* D'où le dé part, et avec quel élan. Il roule avant même la réponse. */
  const [jete, setJete] = useState<Roulant | null>(null)
  const jeterSeul = useRef<(() => void) | null>(null)
  /* La pierre du dé se peint d'avance : au lancer, elle est prête. */
  useEffect(() => preparerMatiere(20, lireDecor(decor)), [decor])

  const bonus = carac ? bonusDe(carac) : 0
  const seuil = comp.seuil ?? 0

  /** Avec un élan, le poste tire le dé ; sans, c'est la valeur d'un vrai dé qu'on envoie. */
  const envoyer = async (jet?: Roulant): Promise<void> => {
    const lancer = !!jet
    if (envoi || (!lancer && de === null)) return
    setEnvoi(true)
    setErreur(null)
    setJete(jet ?? null)
    try {
      const r = await fetch(`${API}/api/roll?t=${encodeURIComponent(jeton)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(lancer ? { competenceKey: comp.key, lancer: true } : { competenceKey: comp.key, de })
      })
      const rep = (await r.json()) as {
        erreur?: string
        id?: number
        at?: string
        de?: number
        bonus?: number
        lignes?: JetFait['lignes']
        total: number
        reussi?: boolean
        seuil?: number
        texte?: string | null
        gain?: string | null
      }
      if (!r.ok) {
        setJete(null)
        return setErreur(rep.erreur ?? 'Refusé.')
      }
      const valeur = rep.de ?? de ?? 0
      const fait = noterMonJet({
        id: rep.id,
        at: rep.at ?? new Date().toISOString(),
        carac: comp.label,
        de: valeur,
        bonus: rep.bonus ?? bonus,
        lignes: rep.lignes ?? [],
        total: rep.total,
        naturel: naturel(valeur)
      })
      setPose(!lancer)
      setIssue({
        fait,
        lance: lancer,
        reussi: rep.reussi ?? rep.total >= seuil,
        seuil: rep.seuil ?? seuil,
        texte: rep.texte ?? null,
        gain: rep.gain ?? null
      })
    } catch {
      setJete(null)
      setErreur('Le maître du jeu ne répond pas.')
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div className={`m-cpt-volet${jete && !pose ? ' roule' : ''}`} style={teinte(couleur)}>
      <header className="m-cpt-volet-tete">
        <span className="m-eyebrow">{comp.label}</span>
        <button className="m-cpt-fermer" onClick={onClose}>
          ‹ retour
        </button>
      </header>

      {issue || jete ? (
        /* Le calcul et le verdict tiennent déjà leur place avant la réponse : le dé vise juste. */
        <div className="m-cpt-issue">
          {jete ? (
            <DeJete jet={jete} faces={20} valeur={issue?.fait.de ?? null} decor={decor} onPose={() => setPose(true)} />
          ) : null}
          <div className={`m-cpt-calcul${pose ? ' vu' : ''}`}>
            <span>
              dé {issue?.fait.de ?? '–'} {signe(issue?.fait.bonus ?? bonus)} {carac?.code ?? ''}
            </span>
            <b>{issue?.fait.total ?? '–'}</b>
            <span>seuil {issue?.seuil ?? seuil}</span>
          </div>
          <div className={`m-cpt-verdict ${issue?.reussi ? 'ok' : 'ko'}${pose ? ' vu' : ''}`} role="status">
            {!issue ? '\u00a0' : issue.reussi ? 'Réussi' : 'Raté'}
          </div>
          {pose && issue?.reussi && issue.texte ? <p className="m-cpt-texte">{issue.texte}</p> : null}
          {pose && issue?.reussi && issue.gain ? <p className="m-cpt-gain">Posé sur ta fiche : {issue.gain}</p> : null}
          {issue?.lance && pose ? <span className="m-cpt-dit">Aussi sur l’écran de la table</span> : null}
          <button className="m-btn" onClick={onClose} disabled={!pose}>
            Revenir aux compétences
          </button>
        </div>
      ) : (
        <div className="m-cpt-pret">
          {comp.image ? <img className="m-cpt-img" src={API + comp.image} alt="" draggable={false} /> : null}
          <div className="m-cpt-calcul vu">
            <span>
              d20 + {carac?.code ?? carac?.label ?? '?'} ({signe(bonus)})
            </span>
            <span>
              il faut <b>{seuil}</b> ou plus
            </span>
          </div>
          {erreur ? <ErreurCopiable message={erreur} /> : null}
          <DeAuDoigt
            className="m-tapis"
            faces={20}
            decor={decor}
            couleur={teinte(couleur)}
            inactif={envoi}
            dit="Attrape le dé et lance-le"
            seul={jeterSeul}
            onLancer={(jet) => void envoyer(jet)}
          />
          <button
            className="m-btn m-btn-brass m-lancer-bouton"
            disabled={envoi}
            onClick={() => jeterSeul.current?.()}
          >
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <polygon points="50,3 93,27 93,73 50,97 7,73 7,27" />
              <polygon points="50,22 78,68 22,68" />
            </svg>
            Lancer le dé
          </button>
          {vraiDe ? (
            <>
              <div className="m-des" role="radiogroup" aria-label="Valeur du dé">
                {Array.from({ length: 20 }, (_, i) => i + 1).map((v) => (
                  <button key={v} className="m-de" role="radio" aria-checked={v === de} onClick={() => setDe(v)}>
                    {v}
                  </button>
                ))}
              </div>
              <button className="m-btn" disabled={de === null || envoi} onClick={() => void envoyer()}>
                {de === null ? 'Choisis la valeur de ton dé' : `Envoyer : ${de} ${signe(bonus)} = ${de + bonus}`}
              </button>
            </>
          ) : (
            <button className="m-btn m-cpt-vrai" onClick={() => setVraiDe(true)}>
              Ou saisir mon vrai dé
            </button>
          )}
        </div>
      )}
    </div>
  )
}
