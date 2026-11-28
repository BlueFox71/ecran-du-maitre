/**
 * Les points de lumière — ce qui éclaire une carte.
 *
 * Une lumière n'est pas un décor : c'est elle qui décide de ce que les joueurs
 * voient. Leur regard ne porte que sur ce qui est éclairé — un couloir noir
 * reste noir même s'ils le regardent. Elle vit donc avec les murs, sur le lieu
 * qui porte la carte, et s'en va avec lui.
 *
 * Deux rayons : le **clair**, où l'on y voit comme en plein jour, et la
 * **pénombre**, jusqu'où la lueur porte encore. Le second est le bord extérieur
 * — jamais plus petit que le premier, sans quoi la lampe n'aurait pas de sens.
 */
import { activeSessionId, getDb } from "../index";
import { TEINTE_UV, type CalqueBrouillard, type Lumiere } from "@shared/types";

const SELECT = `
  SELECT l.id, l.place_id AS placeId, l.x, l.y, l.clair, l.penombre, l.allumee, l.teinte,
         l.icone, l.ouverture, l.cap, l.nom, l.image_item_id AS imageItemId
    FROM lumiere l`;

/** Une couleur qu'on accepte d'écrire : #rgb ou #rrggbb, et rien d'autre. */
const teinteSure = (v: unknown, defaut = "#ffffff"): string =>
  typeof v === "string" && /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(v.trim())
    ? v.trim().toLowerCase()
    : defaut;

/** Une image de la bibliothèque, ou rien : un id qui ne mène à aucun fichier ne s'écrit pas. */
const imageSure = (v: unknown): number | null => {
  const n = Number(v);
  if (v == null || !Number.isInteger(n)) return null;
  return getDb().prepare(`SELECT id FROM item WHERE id = ?`).get(n) ? n : null;
};

/** Les bornes d'un rayon, en part de la largeur de la carte. */
const RAYON = { min: 0.01, max: 1.5 };

const borne = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Number.isFinite(v) ? v : min));

/** Un faisceau : de 10° à 360°, ce dernier voulant dire « tout autour ». */
const faisceau = (v: unknown): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(360, Math.max(10, n)) : 360;
};

/** Un cap ramené dans [0, 360). */
const capSur = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? ((n % 360) + 360) % 360 : 0;
};

function toLumiere(r: any): Lumiere {
  const clair = borne(r.clair, RAYON.min, RAYON.max);
  return {
    id: r.id,
    placeId: r.placeId,
    x: borne(r.x, 0, 1),
    y: borne(r.y, 0, 1),
    clair,
    /* La pénombre est le bord extérieur : elle ne rentre jamais dans le clair. */
    penombre: Math.max(clair, borne(r.penombre, RAYON.min, RAYON.max)),
    allumee: !!r.allumee,
    teinte: teinteSure(r.teinte),
    icone: !!r.icone,
    ouverture: faisceau(r.ouverture),
    cap: capSur(r.cap),
    nom: typeof r.nom === "string" && r.nom.trim() ? r.nom : null,
    imageItemId: r.imageItemId ?? null,
  };
}

export function listLumieres(placeId: number | null): Lumiere[] {
  if (placeId == null) return [];
  return (
    getDb()
      .prepare(`${SELECT} WHERE l.place_id = ? ORDER BY l.id`)
      .all(placeId) as any[]
  ).map(toLumiere);
}

export function getLumiere(id: number): Lumiere | null {
  const r = getDb().prepare(`${SELECT} WHERE l.id = ?`).get(id);
  return r ? toLumiere(r) : null;
}

export function addLumiere(input: {
  placeId: number;
  x: number;
  y: number;
  clair?: number;
  penombre?: number;
  teinte?: string;
  ouverture?: number;
  cap?: number;
}): Lumiere | null {
  const lieu = getDb()
    .prepare(`SELECT id FROM place WHERE id = ?`)
    .get(input.placeId);
  if (!lieu) return null;
  const clair = borne(input.clair ?? 0.09, RAYON.min, RAYON.max);
  const info = getDb()
    .prepare(
      `INSERT INTO lumiere (place_id, x, y, clair, penombre, allumee, teinte, ouverture, cap)
       VALUES (@placeId, @x, @y, @clair, @penombre, 1, @teinte, @ouverture, @cap)`,
    )
    .run({
      placeId: input.placeId,
      x: borne(input.x, 0, 1),
      y: borne(input.y, 0, 1),
      clair,
      penombre: Math.max(
        clair,
        borne(input.penombre ?? clair * 1.8, RAYON.min, RAYON.max),
      ),
      teinte: teinteSure(input.teinte),
      ouverture: faisceau(input.ouverture ?? 360),
      cap: capSur(input.cap ?? 0),
    });
  return getLumiere(Number(info.lastInsertRowid));
}

export function updateLumiere(
  id: number,
  patch: {
    x?: number;
    y?: number;
    clair?: number;
    penombre?: number;
    allumee?: boolean;
    teinte?: string;
    icone?: boolean;
    ouverture?: number;
    cap?: number;
    /** null ou vide : elle redevient « Lumière ». */
    nom?: string | null;
    /** null la retire. */
    imageItemId?: number | null;
  },
): Lumiere | null {
  const av = getLumiere(id);
  if (!av) return null;
  const clair =
    patch.clair === undefined
      ? av.clair
      : borne(patch.clair, RAYON.min, RAYON.max);
  const penombre =
    patch.penombre === undefined
      ? av.penombre
      : borne(patch.penombre, RAYON.min, RAYON.max);
  getDb()
    .prepare(
      `UPDATE lumiere
          SET x = @x, y = @y, clair = @clair, penombre = @penombre,
              allumee = @allumee, teinte = @teinte, icone = @icone,
              ouverture = @ouverture, cap = @cap, nom = @nom,
              image_item_id = @image
        WHERE id = @id`,
    )
    .run({
      id,
      x: patch.x === undefined ? av.x : borne(patch.x, 0, 1),
      y: patch.y === undefined ? av.y : borne(patch.y, 0, 1),
      clair,
      penombre: Math.max(clair, penombre),
      allumee: (patch.allumee === undefined ? av.allumee : patch.allumee)
        ? 1
        : 0,
      teinte:
        patch.teinte === undefined
          ? av.teinte
          : teinteSure(patch.teinte, av.teinte),
      icone: (patch.icone === undefined ? av.icone : patch.icone) ? 1 : 0,
      ouverture:
        patch.ouverture === undefined
          ? av.ouverture
          : faisceau(patch.ouverture),
      cap: patch.cap === undefined ? av.cap : capSur(patch.cap),
      nom:
        patch.nom === undefined
          ? av.nom
          : (patch.nom ?? "").trim().slice(0, 80) || null,
      image:
        patch.imageItemId === undefined
          ? av.imageItemId
          : imageSure(patch.imageItemId),
    });
  return getLumiere(id);
}

/** La portée d'une torche ordinaire, dans la réalité. */
export const TORCHE_M = 9;
/**
 * La largeur qu'on prête à un plan dont on ignore l'échelle — ni trait, ni
 * porte. Une torche de 9 m y tient alors 15 % : ce que valait la torche
 * d'avant, quand la portée se donnait en part de la largeur.
 */
const LARGEUR_SANS_ECHELLE_M = 60;

/**
 * Les personnages qui portent de la lumière.
 *
 * Rien n'est câblé à un système de jeu : l'effet d'un objet est une ligne
 * libre, et c'est **sa tête** qu'on lit. Si elle commence par « éclair » ou
 * par « lumi », l'objet éclaire. Le détail donne la portée en mètres
 * (« 12 m »), que l'échelle du plan (`metres`, la largeur de l'image) change
 * en part de la carte ; les effets d'avant la donnaient en pour-cent
 * (« 20 % »), on les lit encore. Sans portée, c'est une torche ordinaire.
 * Un angle (« cône 30° ») en fait une lampe directive, tournée comme le
 * pion ; sans angle, elle éclaire tout autour. Sa couleur, choisie dans
 * l'effet, est à part (`teinte`) : ce n'est pas du texte qu'on lit.
 *
 * Seul ce qui est **porté** compte : une lanterne au fond d'un sac n'éclaire
 * personne : il faut qu'il occupe **un emplacement** de la poupée — en main,
 * à la ceinture. Rangé dans le sac, il reste « porté » mais n'éclaire pas ;
 * un objet qui ne s'équipe pas n'éclaire donc jamais. Éteinte, une lampe en
 * main n'éclaire pas non plus —, et un objet posé dans un lieu n'est pas encore une lampe — celles
 * du décor se posent sur le plan, dans la fiche du lieu.
 */
export function porteursDeLumiere(
  metres: number | null,
): CalqueBrouillard["porteurs"] {
  const sansAccents = (v: string): string =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();

  const lignes = getDb()
    .prepare(
      `SELECT p.character_id AS characterId, o.nom AS nom, o.effets AS effets
         FROM objet_placement p
         JOIN objet o ON o.id = p.objet_id
        WHERE p.port = 'pj' AND p.character_id IS NOT NULL AND p.etat = 'porte'
          AND p.emplacement IS NOT NULL AND p.eteinte = 0
          AND (p.session_id = ? OR p.session_id IS NULL)`,
    )
    .all(activeSessionId()) as {
    characterId: number;
    nom: string;
    effets: string | null;
  }[];

  const out: CalqueBrouillard["porteurs"] = [];
  for (const l of lignes) {
    let effets: { tete?: string; detail?: string; teinte?: string }[] = [];
    try {
      const v = JSON.parse(l.effets ?? "[]");
      if (Array.isArray(v)) effets = v;
    } catch {
      continue;
    }
    for (const e of effets) {
      const tete = sansAccents(String(e?.tete ?? ""));
      if (!tete.startsWith("eclair") && !tete.startsWith("lumi")) continue;
      const detail = String(e?.detail ?? "");
      const nombre = (v: string): number => Number(v.replace(",", "."));
      const enM = /(\d+(?:[.,]\d+)?)\s*m\b/i.exec(detail);
      const enPct = /(\d+(?:[.,]\d+)?)\s*%/.exec(detail);
      const largeur = metres && metres > 0 ? metres : LARGEUR_SANS_ECHELLE_M;
      const part = enM
        ? nombre(enM[1]) / largeur
        : enPct
          ? nombre(enPct[1]) / 100
          : TORCHE_M / largeur;
      const rayon = Math.min(1.5, Math.max(0.01, part));
      const enDeg = /(\d+)\s*°/.exec(detail);
      const ouverture = enDeg ? faisceau(enDeg[1]) : 360;
      /* La couleur choisie dans l'effet ; un effet d'avant n'en a pas : blanc,
         il garde l'allure qu'il avait. */
      const teinte = teinteSure(e?.teinte);
      out.push({
        characterId: l.characterId,
        rayon,
        ouverture,
        objet: l.nom,
        teinte,
        uv: teinte.toLowerCase() === TEINTE_UV,
      });
      break;
    }
  }
  return out;
}

export function removeLumiere(id: number): void {
  getDb().prepare(`DELETE FROM lumiere WHERE id = ?`).run(id);
}
