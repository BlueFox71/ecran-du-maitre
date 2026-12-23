import { useStore } from '../store'
import { joueursDuJet, useSaisieJet } from '../modules/jet'
import { IconTrash } from './Icons'
import { ValeurDe } from './ValeurDe'
import { DE_SEUL, SANS_CARAC, signe } from '@shared/jet'
import { heureLocale } from '@shared/heure'

/**
 * Noter un jet sans quitter la page où l'on est.
 *
 * C'est le même geste que dans le module Jets de dés — qui, sur quoi, la valeur
 * annoncée — mais replié sous le rail : pendant une scène, une annonce de dé ne
 * vaut pas qu'on abandonne la carte ou la fiche qu'on avait sous les yeux. Le
 * module reste l'endroit où l'on *relit* la séance ; ici on ne fait qu'écrire.
 */
export function JetRapide(): JSX.Element {
  const s = useStore()
  const {
    perso,
    charId,
    setCharId,
    caracs,
    caracKey,
    setCaracKey,
    deSeul,
    surQuoi,
    bonusDe,
    bonus,
    lignes,
    faces,
    setFaces,
    valeur,
    setValeur,
    pret,
    enregistrer
  } = useSaisieJet()

  /* Ce bloc dit « Joueur », et il le dit exprès : un jet de PNJ se tiendrait
     ailleurs, et Jules a laissé la question ouverte. */
  const joueurs = joueursDuJet(s.characters)
  if (joueurs.length === 0) {
    return (
      <div className="jet-rapide vide" id="jet-rapide">
        Aucun personnage. Les fiches se créent dans «&nbsp;Fiches&nbsp;».
      </div>
    )
  }

  /* On garde la somme sous les yeux au moment d'écrire : c'est elle qu'on
     annonce à la table, et la seule chose qu'on ait à vérifier. */
  const total = valeur !== null ? valeur + bonus : null

  return (
    <div className="jet-rapide" id="jet-rapide">
      <div className="jr-bloc">
        <span className="eyebrow">Joueur</span>
        <div className="jr-opts" role="radiogroup" aria-label="Joueur">
          {joueurs.map((c) => (
            <label key={c.id} className="jr-opt" title={c.name}>
              <input
                type="radio"
                name="jr-joueur"
                checked={c.id === charId}
                onChange={() => setCharId(c.id)}
              />
              <span className={`pip teinte c-${c.color ?? 'neutral'}`} />
              <span className="t">{c.player?.trim() || c.name}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="jr-bloc">
        <span className="eyebrow">Caractéristique</span>
        <div className="jr-opts jr-caracs" role="radiogroup" aria-label="Caractéristique">
          {caracs.map((x) => (
            <label key={x.key} className="jr-opt" title={x.label}>
              <input
                type="radio"
                name="jr-carac"
                checked={x.key === caracKey}
                onChange={() => setCaracKey(x.key)}
              />
              <span className="t">{x.code?.trim() || x.label}</span>
              <b className="v">{signe(bonusDe(x.key))}</b>
            </label>
          ))}
          <label className="jr-opt" title="Le dé nu : ni modificateur, ni bonus, ni malus">
            <input
              type="radio"
              name="jr-carac"
              checked={deSeul}
              onChange={() => setCaracKey(SANS_CARAC)}
            />
            <span className="t">{DE_SEUL}</span>
          </label>
        </div>
      </div>

      <div className="jr-bloc">
        <ValeurDe
          nom="jr-de"
          faces={faces}
          setFaces={setFaces}
          valeur={valeur}
          setValeur={setValeur}
          classes={{ choix: 'jr-opts', option: 'jr-opt', grille: 'jr-des', case: 'jr-de' }}
        />
      </div>

      <div className="jr-fin">
        <p className="jr-som">
          {pret ? (
            <>
              {deSeul ? null : `${valeur} ${signe(bonus)} = `}
              <b>{total}</b>
              {lignes.length ? (
                <span className="dont" title={lignes.map((l) => `${signe(l.valeur)} ${l.raison}`).join(' · ')}>
                  {' '}
                  dont {signe(lignes.reduce((n, l) => n + l.valeur, 0))}
                </span>
              ) : null}
            </>
          ) : (
            <span className="pt">Joueur, carac, dé.</span>
          )}
        </p>
        <button
          className="btn btn-c btn-sm"
          disabled={!pret}
          onClick={async () => {
            /* On ne voit pas le journal d'ici : le message est la seule preuve
               que la ligne est bien partie. */
            const qui = perso?.player?.trim() || perso?.name
            const dit = `${qui} · ${surQuoi} · ${total}`
            if (await enregistrer()) s.toast(`Jet noté — ${dit}`)
          }}
        >
          Enregistrer
        </button>
      </div>

      {s.rolls.length > 0 ? (
        /* Les deux dernières lignes écrites. Elles ne remplacent pas le journal :
           elles disent seulement que la bonne ligne est partie, et offrent le
           seul geste qu'on regrette dans la minute — la reprendre. Un jet
           supprimé va en corbeille, on ne perd rien. */
        <div className="jr-derniers">
          <span className="eyebrow">Derniers jets</span>
          {s.rolls.slice(0, 2).map((r) => (
            <div className={`jr-ligne c-${r.characterColor ?? 'neutral'}`} key={r.id}>
              <span className="h">{heureLocale(r.at)}</span>
              <span className="t">
                {(r.playerName?.trim() || r.characterName || 'MJ') + ' · ' + r.label}
              </span>
              <b className="n">{r.result}</b>
              <button
                className="btn btn-ghost btn-sm btn-ico"
                title="Supprimer ce jet — il passe à la corbeille"
                aria-label={`Supprimer le jet ${r.label}`}
                onClick={async () => {
                  await window.jdr.rolls.trash(r.id)
                  await s.refreshRolls()
                }}
              >
                <IconTrash />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
