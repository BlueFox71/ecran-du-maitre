/**
 * Le carnet des chasseurs : sur son téléphone, chaque joueur entoure un indice
 * qu'il a constaté et barre ce qu'il a écarté — et fait de même avec les types
 * d'entités, comme dans le journal de Phasmophobia.
 *
 * Un pense-bête, rien de plus. Le carnet ne croise rien, ne barre rien tout
 * seul et ne compte rien : c'est en lisant le livre des fantômes que la table
 * trouve l'entité. C'est le cœur de la demande, et la raison pour laquelle ce
 * module ne porte aucune table « entité × indices ».
 */

export type GenreCarnet = 'indice' | 'entite'
export type EtatMarque = 'entoure' | 'barre'

/** Une ligne du carnet : un indice ou un type d'entité, propre à la campagne. */
export interface ElementCarnet {
  id: number
  genre: GenreCarnet
  nom: string
}

/** Ce qu'un personnage a fait d'une ligne, pour la séance en cours. */
export interface MarqueCarnet {
  characterId: number
  elementId: number
  etat: EtatMarque
}

/** Qui a marqué : de quoi dessiner sa pastille, à la couleur de son pion. */
export interface JoueurCarnet {
  characterId: number
  nom: string
  color: string
  initiales: string
}

/**
 * Ce qu'un téléphone et le MJ reçoivent : les lignes, les marques de la séance
 * (des personnages présents seulement), et qui est qui.
 */
export interface CarnetVu {
  elements: ElementCarnet[]
  marques: MarqueCarnet[]
  joueurs: JoueurCarnet[]
}

/**
 * Les indices de départ, tirés du livre des fantômes de la séance 5 et
 * choisis par Jules le 26/11/2026. « Apparition visible », « Chute rapide de
 * santé mentale », puis (27/11) « Détecteur de mouvement », « Voix et
 * murmures », « Objets manipulés ou lancés » et « Polaroïd / miroir » en ont
 * été écartés exprès.
 */
export const INDICES_DEPART: readonly string[] = [
  'EMF élevé',
  'Spirit Box',
  'Températures glaciales',
  'Empreintes UV',
  'Traces dans le sel',
  'Orbes sur caméra',
  'Écriture automatique',
  'Planche Ouija'
]

/** Les entités du livre, dans son ordre. */
export const ENTITES_DEPART: readonly string[] = [
  'Fantôme',
  'Esprit',
  'Poltergeist',
  'Ombre',
  'Revenant',
  'Banshee',
  'Spectre',
  'Djinn',
  'Yurei',
  'Oni',
  'Yokai',
  'Hantu',
  'Goryo',
  'Onryo',
  'Les Jumeaux',
  'Obake',
  'Deogen',
  'Démon'
]

/* ============================================================
   Le grimoire du MJ — qui laisse quel indice, et avec quel outil
   ============================================================ */

/**
 * Les outils de chasse du MJ (l'écran « Outils de chasse »). Un indice peut
 * en désigner un : c'est par là qu'une entité « concerne » un outil.
 */
export type OutilIndice = 'emf' | 'thermometre' | 'spirit' | 'planche' | 'tarot' | 'livre'

export const OUTILS_INDICE: readonly { id: OutilIndice; nom: string }[] = [
  { id: 'emf', nom: 'EMF' },
  { id: 'thermometre', nom: 'Thermomètre' },
  { id: 'spirit', nom: 'Spirit Box' },
  { id: 'planche', nom: 'Planche' },
  { id: 'tarot', nom: 'Tarot' },
  { id: 'livre', nom: 'Livre d’écriture' }
]

export const estOutilIndice = (v: unknown): v is OutilIndice => OUTILS_INDICE.some((o) => o.id === v)

/** L'outil qu'un indice de départ désigne d'office. Les autres n'en ont pas. */
export const OUTIL_DEPART: Readonly<Record<string, OutilIndice>> = {
  'EMF élevé': 'emf',
  'Températures glaciales': 'thermometre',
  'Spirit Box': 'spirit',
  'Planche Ouija': 'planche',
  'Écriture automatique': 'livre'
}

/**
 * Les indices de chaque entité, relevés le 27/11/2026 dans la rubrique
 * « Identifier » du livre des fantômes de la séance 5. Seuls y figurent les
 * indices que le carnet connaît (ceux de départ, plus « Voix et murmures » et
 * « Détecteur de mouvement ») : polaroïd, miroir ou objets lancés n'en sont
 * pas. Un nom que la campagne n'a pas est simplement ignoré.
 */
export const LIENS_DEPART: Readonly<Record<string, readonly string[]>> = {
  Fantôme: ['Planche Ouija', 'Écriture automatique'],
  Esprit: ['Spirit Box', 'Écriture automatique', 'EMF élevé'],
  Poltergeist: ['Empreintes UV', 'Traces dans le sel'],
  Ombre: ['Détecteur de mouvement', 'Températures glaciales'],
  Revenant: ['Spirit Box', 'Planche Ouija', 'EMF élevé'],
  Banshee: ['Voix et murmures', 'Traces dans le sel'],
  Spectre: ['Voix et murmures', 'Températures glaciales', 'Traces dans le sel'],
  Djinn: ['EMF élevé', 'Empreintes UV', 'Températures glaciales'],
  Yurei: ['Orbes sur caméra', 'Températures glaciales', 'Détecteur de mouvement'],
  Oni: ['Traces dans le sel', 'EMF élevé'],
  Yokai: ['Voix et murmures', 'Spirit Box', 'Orbes sur caméra'],
  Hantu: ['Températures glaciales', 'Empreintes UV', 'Orbes sur caméra'],
  Goryo: ['Orbes sur caméra', 'EMF élevé', 'Empreintes UV'],
  Onryo: ['Spirit Box', 'Orbes sur caméra', 'Températures glaciales'],
  'Les Jumeaux': ['Spirit Box', 'EMF élevé', 'Températures glaciales'],
  Obake: ['Empreintes UV', 'EMF élevé'],
  Deogen: ['Détecteur de mouvement', 'Spirit Box', 'Écriture automatique'],
  Démon: ['Écriture automatique', 'Spirit Box', 'Planche Ouija']
}

/**
 * Le comportement de chaque entité, résumé le 27/11/2026 d'après le livre des
 * fantômes de la séance 5 (sa présentation et sa rubrique « Identifier ») :
 * ce qu'elle fait, ce qui l'énerve, ce qui l'arrête — de quoi la jouer.
 */
export const COMPORTEMENTS_DEPART: Readonly<Record<string, string>> = {
  Fantôme:
    'Le plus calme de tous. Ne s’énerve qu’en cas de manque de respect envers lui ou envers son lieu. Très discret avec la plupart des appareils ; aime l’écriture automatique et la planche Ouija.',
  Esprit:
    'Imprévisible : chacun a son caractère, inoffensif ou malfaisant. Se manifeste très rarement de façon physique et préfère communiquer à distance. Aime les lieux calmes ; laisse très peu d’empreintes.',
  Poltergeist:
    'Joueur : adore manipuler les objets et les lancer pour signaler sa présence. Rarement en colère, mais dangereux quand il lance. S’il s’ennuie, il s’énerve plus facilement — puis finit par partir.',
  Ombre:
    'Reste dans les lieux faiblement éclairés et se fond dans les ombres. Très puissante et dangereuse dans le noir, inoffensive à la lumière, qui la fait disparaître. Se tapit dans des coins d’une froideur anormale.',
  Revenant:
    'Esprit vengeur, souvent en colère : s’emporte très vite et très brutalement. Cherche à tuer ceux qu’il juge sur sa route. Aime parler par la Spirit Box et la Ouija, mais elles l’énervent facilement.',
  Banshee:
    'Son seul but est de tuer : mieux vaut fuir. Murmure des secrets pour culpabiliser et démoraliser. Marche lentement ; son cri annoncerait un décès dans l’entourage de celui qui l’entend.',
  Spectre:
    'Comme le Fantôme, mais plus colérique et dangereux. Apparence difforme, pas traînant et irrégulier. Fait chuter la température sans raison ; des voix l’accompagnent.',
  Djinn:
    'Territorial : protège le lieu qu’il considère comme le sien et puise sa force dans l’électricité. Allume et éteint les appareils seul. Très rapide quand il vous repère de loin ; lent et presque inoffensif sans courant.',
  Yurei:
    'S’attaque à l’esprit plus qu’au corps. Referme lentement les portes, toutes seules. L’encens ou la sauge l’enferme un long moment dans sa pièce.',
  Oni:
    'Massif et brutal, il ne se cache pas : il adore se montrer et faire peur. Très actif quand plusieurs personnes sont là ; lance les objets avec une force anormale. Vulnérable quand il se montre.',
  Yokai:
    'Farceur attiré par les voix humaines : parler près de lui le rend actif, et il imite celles de l’équipe. Inoffensif au repos, dangereux quand on le dérange. Le silence total le désoriente.',
  Hantu:
    'Se nourrit du froid : plus la pièce est froide, plus il est rapide et violent. Par grand froid, on voit son souffle glacé. Discret, il ne se montre presque jamais ; la chaleur le ralentit.',
  Goryo:
    'Attaché à une seule pièce, qu’il ne quitte presque jamais : toute l’activité s’y concentre. Fuit le regard des vivants et ne se montre jamais devant témoins — seulement à une caméra laissée seule.',
  Onryo:
    'Vengeur, plus dangereux encore que le Yurei. Souffle les bougies et les flammes : chaque flamme éteinte le rapproche d’une attaque. A peur du feu ; une bougie allumée près de soi le dissuade.',
  'Les Jumeaux':
    'Deux entités liées, l’une calme, l’autre bien plus agressive. Des événements ont lieu en même temps à deux endroits éloignés ; la Spirit Box répond parfois à deux voix. En libérer un seul rend l’autre fou de rage.',
  Obake:
    'Métamorphe : change d’apparence pendant qu’il se manifeste. Laisse des empreintes étranges, mains à six doigts, qui s’effacent très vite. Une forme qui n’a rien à faire là, surprise sur un polaroïd ou un miroir.',
  Deogen:
    'Sait toujours où vous êtes : se cacher est inutile. Très rapide de loin, lente quand elle est sur vous — tourner autour d’un obstacle. Près d’elle, la Spirit Box ne capte qu’une respiration lourde, presque animale.',
  Démon:
    'Colérique et destructeur : veut faire souffrir ses victimes jusqu’à l’épuisement et la mort. Manipule les vivants et les autres entités pour ne pas être découvert ; possède les vivants. Rires graves et machiavéliques. Hait les croyants, horrifié par le crucifix.'
}

/**
 * Ce que le MJ seul connaît : l'outil de chaque indice, les indices de chaque
 * entité, et les entités qu'il a choisies pour la séance. **Rien de tout ça
 * ne part vers un téléphone** : le carnet des joueurs ne croise toujours rien.
 */
export interface GrimoireCarnet {
  /** L'outil de chaque indice qui en a un. */
  outils: { indiceId: number; outil: OutilIndice }[]
  /** Les indices qu'une entité laisse. */
  liens: { entiteId: number; indiceId: number }[]
  /** Les entités choisies dans « Outils de chasse », pour la séance active. */
  choisies: number[]
  /** Le comportement noté pour chaque entité qui en a un. */
  comportements: { entiteId: number; texte: string }[]
}

/**
 * Pour chaque outil, les entités choisies qui le concernent — celles qui
 * laissent au moins un indice rattaché à cet outil —, dans l'ordre du livre.
 */
export function entitesParOutil(
  elements: ElementCarnet[],
  g: GrimoireCarnet
): Record<OutilIndice, ElementCarnet[]> {
  const out = Object.fromEntries(OUTILS_INDICE.map((o) => [o.id, [] as ElementCarnet[]])) as Record<
    OutilIndice,
    ElementCarnet[]
  >
  const outilDe = new Map(g.outils.map((o) => [o.indiceId, o.outil]))
  const choisies = new Set(g.choisies)
  for (const e of elements) {
    if (e.genre !== 'entite' || !choisies.has(e.id)) continue
    const siens = new Set<OutilIndice>()
    for (const l of g.liens) {
      const o = l.entiteId === e.id ? outilDe.get(l.indiceId) : undefined
      if (o) siens.add(o)
    }
    for (const o of siens) out[o].push(e)
  }
  return out
}

/**
 * Cet outil ne sert à rien ce soir : des entités sont choisies, et aucune ne
 * laisse un indice qu'il révèle. Faux tant qu'on n'en sait rien — aucune
 * entité choisie, ou aucun indice rattaché à cet outil (le tarot).
 */
export function outilSansEntite(elements: ElementCarnet[], g: GrimoireCarnet, outil: OutilIndice): boolean {
  const choisies = elements.some((e) => e.genre === 'entite' && g.choisies.includes(e.id))
  return choisies && g.outils.some((o) => o.outil === outil) && entitesParOutil(elements, g)[outil].length === 0
}

/** Un toucher : rien → entouré → barré → rien. */
export function marqueSuivante(e: EtatMarque | null): EtatMarque | null {
  return e === null ? 'entoure' : e === 'entoure' ? 'barre' : null
}
