/**
 * Le brouillon d'une chose qu'on réécrit en entier à chaque modification (une
 * table et ses lignes, un type d'effet).
 *
 * Un champ n'écrit qu'en perdant le focus : taper un titre puis cliquer
 * « + Effet » envoie deux écritures coup sur coup, avant que la première ne
 * soit revenue. Bâtie sur la valeur affichée, la seconde effacerait la
 * première. Le brouillon tient la dernière version, à jour tout de suite, et
 * chaque modification part d'elle. Ce qui revient de la base ne le remplace
 * qu'une fois tous les envois terminés.
 */
export class Brouillon<T extends object> {
  private valeur: T
  private enRoute = 0

  constructor(
    initial: T,
    private readonly envoyer: (x: T) => Promise<unknown>
  ) {
    this.valeur = initial
  }

  get courant(): T {
    return this.valeur
  }

  async modifier(p: Partial<T> | ((x: T) => T)): Promise<void> {
    this.valeur = typeof p === 'function' ? p(this.valeur) : { ...this.valeur, ...p }
    this.enRoute++
    try {
      await this.envoyer(this.valeur)
    } finally {
      this.enRoute--
    }
  }

  /** La valeur relue de la base : ignorée tant qu'un envoi est en route. */
  recevoir(x: T): void {
    if (this.enRoute === 0) this.valeur = x
  }
}
