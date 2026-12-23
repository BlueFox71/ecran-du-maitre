import { FACES_DES } from '@shared/jet'

/**
 * Quel dé, puis ce qu'il a donné — partagé par le module Jets de dés et la
 * saisie du rail, qui n'en changent que les classes. Un d100 ferait cent
 * cases : sa valeur se tape.
 */
export function ValeurDe({
  nom,
  faces,
  setFaces,
  valeur,
  setValeur,
  classes
}: {
  /** Le nom du groupe de boutons radio, propre à chaque saisie. */
  nom: string
  faces: number
  setFaces: (f: number) => void
  valeur: number | null
  setValeur: (v: number | null) => void
  classes: { choix: string; option: string; grille: string; case: string }
}): JSX.Element {
  return (
    <>
      <span className="eyebrow">Dé</span>
      <div className={classes.choix} role="radiogroup" aria-label="Dé">
        {FACES_DES.map((f) => (
          <label key={f} className={classes.option}>
            <input type="radio" name={nom} checked={f === faces} onChange={() => setFaces(f)} />
            <span className="t">d{f}</span>
          </label>
        ))}
      </div>
      <span className="eyebrow">Valeur du dé</span>
      {faces === 100 ? (
        <input
          className="de-cent"
          type="number"
          min={1}
          max={100}
          placeholder="1 à 100"
          aria-label="Valeur du dé, de 1 à 100"
          value={valeur ?? ''}
          onChange={(e) => {
            const v = Number(e.target.value)
            setValeur(Number.isInteger(v) && v >= 1 && v <= 100 ? v : null)
          }}
        />
      ) : (
        <div className={classes.grille} role="radiogroup" aria-label="Valeur du dé">
          {Array.from({ length: faces }, (_, i) => i + 1).map((v) => (
            <button
              key={v}
              className={`${classes.case}${v === valeur ? ' de-on' : ''}`}
              role="radio"
              aria-checked={v === valeur}
              onClick={() => setValeur(v === valeur ? null : v)}
            >
              {v}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
