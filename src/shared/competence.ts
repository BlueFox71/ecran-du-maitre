/**
 * L'effet d'une compétence s'écrit d'un bloc, raté compris (« Raté : la
 * carte reste muette. »). La fiche du MJ et le téléphone montrent l'échec à
 * part, en face de la réussite : on en détache la ligne qui le dit.
 */
const LIGNE_RATE = /^\s*(?:rat[ée]|[ée]chec)\s*:\s*/i

export function separerRate(effet: string): { effet: string; rate: string | null } {
  const lignes = effet.split('\n')
  const i = lignes.findIndex((l) => LIGNE_RATE.test(l))
  if (i < 0) return { effet: effet.trim(), rate: null }
  const rate = lignes[i].replace(LIGNE_RATE, '').trim()
  const reste = lignes.filter((_, j) => j !== i).join('\n').trim()
  return { effet: reste, rate: rate || null }
}
