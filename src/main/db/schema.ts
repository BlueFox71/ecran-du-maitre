/** Schéma SQLite. Chaque migration est jouée une fois, dans l'ordre, et enregistrée. */

import type Database from 'better-sqlite3'
import { repartirParSeance } from './repartition'
import { comportementsDepuisLeLivre, lierDepuisLeLivre } from './liensLivre'

/** Ajoute une colonne si la table ne l'a pas encore. */
function ajouterColonne(db: Database.Database, table: string, colonne: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  if (!cols.some((c) => c.name === colonne)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${colonne} ${definition}`)
}

/** Les colonnes des deux migrations 97 (voir là-bas), posées seulement si elles manquent. */
function colonnesCroisees(db: Database.Database): void {
  ajouterColonne(db, 'objet', 'outil', 'TEXT')
  ajouterColonne(db, 'objet_placement', 'pose_par', 'INTEGER REFERENCES character(id) ON DELETE SET NULL')
  ajouterColonne(db, 'place', 'ambiance', 'TEXT')
}

/**
 * `sql` d'abord, puis `run` s'il y a un travail que le SQL seul ne sait pas
 * faire (recopier des lignes en suivant leurs liens), dans la même
 * transaction. `sauvegarde` : la migration touche aux données du MJ, on garde
 * une copie du fichier avant de la jouer.
 */
export interface Migration {
  id: number
  sql: string
  run?: (db: Database.Database) => void
  sauvegarde?: boolean
}

export const MIGRATIONS: Migration[] = [
  {
    id: 1,
    sql: `
    PRAGMA foreign_keys = ON;

    CREATE TABLE campaign (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      system      TEXT,
      active      INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE chapter (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      ord         INTEGER NOT NULL DEFAULT 0,
      title       TEXT NOT NULL,
      notes       TEXT
    );
    CREATE INDEX idx_chapter_campaign ON chapter(campaign_id, ord);

    CREATE TABLE folder (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      parent_id   INTEGER REFERENCES folder(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      ord         INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_folder_parent ON folder(campaign_id, parent_id, ord);

    CREATE TABLE place (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id       INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      name              TEXT NOT NULL,
      summary           TEXT,
      notes             TEXT,
      map_item_id       INTEGER,
      ambience_item_id  INTEGER,
      hidden            INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE item (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      folder_id   INTEGER REFERENCES folder(id) ON DELETE SET NULL,
      chapter_id  INTEGER REFERENCES chapter(id) ON DELETE SET NULL,
      place_id    INTEGER REFERENCES place(id) ON DELETE SET NULL,
      kind        TEXT NOT NULL,
      title       TEXT NOT NULL,
      body        TEXT,
      rel_path    TEXT,
      mime        TEXT,
      bytes       INTEGER,
      width       INTEGER,
      height      INTEGER,
      duration    REAL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX idx_item_campaign ON item(campaign_id);
    CREATE INDEX idx_item_folder   ON item(folder_id);
    CREATE INDEX idx_item_chapter  ON item(chapter_id);
    CREATE INDEX idx_item_place    ON item(place_id);

    CREATE TABLE tag (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      color       TEXT,
      UNIQUE(campaign_id, name)
    );

    CREATE TABLE item_tag (
      item_id INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
      tag_id  INTEGER NOT NULL REFERENCES tag(id)  ON DELETE CASCADE,
      PRIMARY KEY(item_id, tag_id)
    );

    CREATE TABLE folder_tag (
      folder_id INTEGER NOT NULL REFERENCES folder(id) ON DELETE CASCADE,
      tag_id    INTEGER NOT NULL REFERENCES tag(id)    ON DELETE CASCADE,
      PRIMARY KEY(folder_id, tag_id)
    );

    CREATE TABLE place_chapter (
      place_id   INTEGER NOT NULL REFERENCES place(id)    ON DELETE CASCADE,
      chapter_id INTEGER NOT NULL REFERENCES chapter(id)  ON DELETE CASCADE,
      PRIMARY KEY(place_id, chapter_id)
    );

    CREATE TABLE game_session (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      label       TEXT NOT NULL,
      date        TEXT NOT NULL DEFAULT (date('now')),
      notes       TEXT,
      active      INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE beat (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id  INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      ord         INTEGER NOT NULL DEFAULT 0,
      at_time     TEXT,
      title       TEXT NOT NULL,
      note        TEXT,
      done        INTEGER NOT NULL DEFAULT 0,
      chapter_id  INTEGER REFERENCES chapter(id) ON DELETE SET NULL,
      place_id    INTEGER REFERENCES place(id)   ON DELETE SET NULL
    );
    CREATE INDEX idx_beat_session ON beat(session_id, ord);

    CREATE TABLE beat_item (
      beat_id INTEGER NOT NULL REFERENCES beat(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
      ord     INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(beat_id, item_id)
    );

    CREATE TABLE sheet_template (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER REFERENCES campaign(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      spec        TEXT NOT NULL,
      builtin     INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE character (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id       INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      template_id       INTEGER NOT NULL REFERENCES sheet_template(id),
      name              TEXT NOT NULL,
      player            TEXT,
      occupation        TEXT,
      portrait_item_id  INTEGER REFERENCES item(id) ON DELETE SET NULL,
      data              TEXT NOT NULL,
      ord               INTEGER NOT NULL DEFAULT 0,
      created_at        TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE character_log (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      character_id  INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      at            TEXT NOT NULL DEFAULT (datetime('now')),
      field         TEXT NOT NULL,
      label         TEXT NOT NULL,
      delta         REAL NOT NULL,
      value         REAL NOT NULL,
      max           REAL NOT NULL,
      reason        TEXT
    );
    CREATE INDEX idx_charlog ON character_log(character_id, id DESC);

    CREATE TABLE roll (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id   INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      session_id    INTEGER REFERENCES game_session(id) ON DELETE SET NULL,
      character_id  INTEGER REFERENCES character(id) ON DELETE SET NULL,
      at            TEXT NOT NULL DEFAULT (datetime('now')),
      label         TEXT NOT NULL,
      formula       TEXT NOT NULL,
      target        INTEGER,
      result        INTEGER NOT NULL,
      detail        TEXT,
      level         TEXT NOT NULL
    );
    CREATE INDEX idx_roll_campaign ON roll(campaign_id, id DESC);

    CREATE TABLE setting (
      key   TEXT PRIMARY KEY,
      value TEXT
    );
    `
  },
  {
    id: 2,
    sql: `
    /* La campagne pointe vers un dossier réel : c'est lui qui fait foi.
       L'arborescence et les éléments n'en sont plus que le reflet, rangés
       par chemin relatif. L'application n'ajoute que le décor — icône et
       couleur de dossier — qu'elle garde pour elle. */
    ALTER TABLE campaign ADD COLUMN root_path TEXT;

    ALTER TABLE folder ADD COLUMN rel_path TEXT NOT NULL DEFAULT '';
    ALTER TABLE folder ADD COLUMN icon  TEXT;
    ALTER TABLE folder ADD COLUMN color TEXT;

    /* Les dossiers de l'ancienne version n'existaient que dans la base : sans
       équivalent sur le disque, ils n'ont plus de sens. L'arborescence est
       reconstruite au premier examen du dossier de campagne. */
    DELETE FROM folder;
    CREATE UNIQUE INDEX idx_folder_path ON folder(campaign_id, rel_path);
    CREATE UNIQUE INDEX idx_item_path   ON item(campaign_id, rel_path);

    /* Les étiquettes sont retirées : le dossier, le chapitre et le lieu
       suffisent à dire où va une chose. */
    DROP TABLE item_tag;
    DROP TABLE folder_tag;
    DROP TABLE tag;
    `
  },
  {
    id: 3,
    sql: `
    /* Les pions posés sur l'écran des joueurs appartiennent au lieu, pas à
       l'image : on change de carte, ils restent où ils étaient et reviennent
       quand on revient au lieu. Leur taille se règle lieu par lieu — une
       chambre n'a pas l'échelle d'un plan d'ensemble. */
    ALTER TABLE place ADD COLUMN pion_size REAL NOT NULL DEFAULT 6;

    CREATE TABLE pion (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id      INTEGER NOT NULL REFERENCES place(id)      ON DELETE CASCADE,
      character_id  INTEGER          REFERENCES character(id)  ON DELETE CASCADE,
      item_id       INTEGER          REFERENCES item(id)       ON DELETE CASCADE,
      label         TEXT,
      x             REAL NOT NULL,
      y             REAL NOT NULL,
      ord           INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_pion_place ON pion(place_id, ord);
    `
  },
  {
    id: 4,
    sql: `
    /* Documents annexes : les textes qu'on garde sous la main pendant toute la
       séance — règles maison, fiches de PNJ, tables de jets. Ils n'appartiennent
       à aucun moment en particulier ; on les consulte quand la table le demande.
       Le document reste un fichier de la campagne : on n'enregistre ici que le
       fait de l'avoir mis sous la main, et son rang dans la liste. */
    CREATE TABLE annexe (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      item_id     INTEGER NOT NULL REFERENCES item(id)     ON DELETE CASCADE,
      ord         INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX idx_annexe_item ON annexe(campaign_id, item_id);
    CREATE INDEX idx_annexe_ord ON annexe(campaign_id, ord);
    `
  },
  {
    id: 5,
    sql: `
    /* La fiche de compétences du joueur, en PDF. Le personnage n'en porte que
       le renvoi : le PDF reste un fichier de la campagne, ouvrable hors de
       l'application, et suit son fichier comme le portrait. Un par personnage —
       c'est la feuille que le joueur a remplie, pas les règles du jeu. */
    ALTER TABLE character ADD COLUMN sheet_item_id INTEGER REFERENCES item(id) ON DELETE SET NULL;
    `
  },
  {
    id: 6,
    sql: `
    /* Le cadrage de l'aperçu de la fiche de compétences : zoom et décalages, en
       JSON, comme en Régie. Il appartient au personnage et non au fichier — deux
       joueurs qui rempliraient la même feuille ne regardent pas le même endroit.
       NULL veut dire « telle qu'elle entre d'elle-même ». */
    ALTER TABLE character ADD COLUMN sheet_frame TEXT;
    `
  },
  {
    id: 7,
    sql: `
    /* Les lieux se rangent les uns dans les autres, sur trois étages fixes :
       un espace (le manoir), ses niveaux (les étages), leurs lieux (les pièces).
       Les trois restent des lignes de 'place' : un étage a donc sa carte, son
       ambiance, ses documents et ses pions comme n'importe quel lieu — c'est
       seulement sa place dans l'arbre qui change.

       'parent_id' se vide plutôt que d'emporter ses enfants : la suppression
       d'un contenant est décidée dans l'interface, qui sait ce qu'elle détruit. */
    ALTER TABLE place ADD COLUMN tier TEXT NOT NULL DEFAULT 'lieu';
    ALTER TABLE place ADD COLUMN parent_id INTEGER REFERENCES place(id) ON DELETE SET NULL;
    ALTER TABLE place ADD COLUMN ord INTEGER NOT NULL DEFAULT 0;

    CREATE INDEX idx_place_parent ON place(campaign_id, parent_id, ord);
    `
  },
  {
    id: 8,
    sql: `
    /* L'âge est du texte : « 26 », « la quarantaine », « on ne sait pas » — les
       fiches des joueurs disent rarement un nombre nu.

       La couleur est le nom d'un jeton (brass, moss, iris, blood, neutral), pas
       un code hexadécimal : elle doit s'accorder à la palette et sert de bordure
       au pion du personnage. NULL laisse la couleur déduite de l'identifiant,
       comme avant. */
    ALTER TABLE character ADD COLUMN age   TEXT;
    ALTER TABLE character ADD COLUMN color TEXT;
    `
  },
  {
    id: 9,
    sql: `
    /* Une couleur par joueur, et une seule : c'est a elle qu'on se reconnait
       autour de la table. Les personnages deja crees n'en avaient pas — on la
       leur donne ici, dans l'ordre de la liste, sans deux fois la meme. */
    UPDATE character SET color = (
      SELECT CASE (
        /* Le rang se compte sur la position, jamais sur 'color' : une
           sous-requete qui lit la colonne qu'on est en train d'ecrire donne
           un resultat qui depend de l'ordre des lignes, donc des doublons. */
        (SELECT COUNT(*) FROM character c2
          WHERE c2.campaign_id = character.campaign_id
            AND (c2.ord < character.ord OR (c2.ord = character.ord AND c2.id < character.id))
        ) % 10
      )
        WHEN 0 THEN 'brass'
        WHEN 1 THEN 'blood'
        WHEN 2 THEN 'iris'
        WHEN 3 THEN 'moss'
        WHEN 4 THEN 'azur'
        WHEN 5 THEN 'jade'
        WHEN 6 THEN 'olive'
        WHEN 7 THEN 'orange'
        WHEN 8 THEN 'prune'
        WHEN 9 THEN 'neutral'
      END
    )
    WHERE color IS NULL;
    `
  },
  {
    id: 10,
    sql: `
    /* Les annotations d'un lieu : la cle de lecture de sa carte, pour le MJ
       seul. Des reperes numerotes qu'on pose sur le plan — « 3 — le coffre
       sous la latte » — et des textes libres.

       Elles ne rejoignent JAMAIS l'etat de diffusion : la fenetre joueurs ne
       recoit que le canal 'display:state', et rien de cette table n'y entre.
       C'est une garantie de structure, pas un drapeau qu'on pourrait oublier. */
    CREATE TABLE annotation (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      kind     TEXT NOT NULL,
      num      INTEGER,
      texte    TEXT NOT NULL DEFAULT '',
      color    TEXT,
      x        REAL NOT NULL,
      y        REAL NOT NULL,
      ord      INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_annotation_place ON annotation(place_id, ord, id);
    `
  },
  {
    id: 11,
    sql: `
    /* Les joueurs de la campagne — les personnes, pas les personnages.

       Une personne vit dans le carnet de l'application (hors projet, voir
       carnet.ts) et s'inscrit ici à la campagne. Le projet garde une copie de
       son nom et de sa couleur : ouvert sur une autre machine, il reste
       lisible même si le carnet local ne connaît personne. C'est 'uid' qui
       permet de le rapprocher du carnet quand celui-ci le connaît.

       'character.player' n'est plus saisi à la main : il devient le reflet du
       nom du joueur lié, tenu à jour par repos/players.ts. Tout ce qui l'affiche
       déjà — la galerie, le PDF, l'écran des joueurs — continue de marcher. */
    CREATE TABLE player (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id  INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      uid          TEXT NOT NULL,
      name         TEXT NOT NULL,
      color        TEXT,
      character_id INTEGER REFERENCES character(id) ON DELETE SET NULL,
      ord          INTEGER NOT NULL DEFAULT 0,
      joined_at    TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(campaign_id, uid)
    );
    CREATE INDEX idx_player_campaign ON player(campaign_id, ord, id);

    /* Reprise de l'existant : chaque nom déjà tapé dans une fiche devient un
       joueur, qui garde la couleur de son personnage. Deux fiches au même nom
       de joueur, c'est une seule personne — elle tient la première fiche. */
    INSERT INTO player (campaign_id, uid, name, color, character_id)
    SELECT c.campaign_id, lower(hex(randomblob(8))), trim(c.player), c.color, MIN(c.id)
      FROM character c
     WHERE c.player IS NOT NULL AND trim(c.player) <> ''
     GROUP BY c.campaign_id, trim(c.player);

    UPDATE player SET ord = (
      SELECT COUNT(*) FROM player p2
       WHERE p2.campaign_id = player.campaign_id AND p2.id < player.id
    );

    /* Les fiches dont le joueur n'a pas été retenu (doublon de nom) perdent
       l'étiquette : elle mentirait sur le lien réel. */
    UPDATE character SET player = NULL
     WHERE player IS NOT NULL
       AND id NOT IN (SELECT character_id FROM player WHERE character_id IS NOT NULL);
    `
  },
  {
    id: 12,
    sql: `
    /* La corbeille des jets. Une ligne retirée du journal n'est pas effacée :
       elle est datée de sa mise au rebut et sort des listes, des statistiques
       et de l'export. On la rappelle tant qu'elle est dans la corbeille.

       C'est la DATE de mise au rebut qui ordonne la corbeille, jamais
       l'identifiant : « les vingt dernières supprimées » n'a rien à voir avec
       l'ordre où elles ont été écrites — on efface souvent une vieille ligne
       en dernier. */
    ALTER TABLE roll ADD COLUMN trashed_at TEXT;

    CREATE INDEX idx_roll_trash ON roll(session_id, trashed_at DESC, id DESC);
    `
  },
  {
    id: 13,
    sql: `
    /* ------------------------------------------------------------------
       La fiche appartient à la campagne, plus au personnage.

       Jusqu'ici chaque personnage désignait son gabarit, et rien n'empêchait
       deux joueurs de la même table de tenir des fiches qui ne se comparaient
       pas. Une campagne se joue avec UNE fiche, la même pour tous et la même
       d'une séance à l'autre : c'est elle qu'on configure, et les personnages
       n'ont plus à la choisir.

       Chaque campagne reçoit donc sa propre fiche, copiée du gabarit que ses
       personnages utilisaient déjà — le plus répandu chez eux l'emporte, à
       défaut le premier gabarit livré. Les gabarits livrés restent en base :
       ils ne sont plus des choix permanents mais des modèles de départ.
       ------------------------------------------------------------------ */
    ALTER TABLE campaign ADD COLUMN sheet_template_id INTEGER REFERENCES sheet_template(id);

    INSERT INTO sheet_template (campaign_id, name, spec, builtin)
    SELECT c.id, 'Fiche de ' || c.name,
           COALESCE(
             (SELECT t.spec
                FROM character ch JOIN sheet_template t ON t.id = ch.template_id
               WHERE ch.campaign_id = c.id
               GROUP BY t.id
               ORDER BY COUNT(*) DESC, t.id
               LIMIT 1),
             (SELECT spec FROM sheet_template WHERE builtin = 1 ORDER BY id LIMIT 1),
             '{"rollSystem":"d20-plus","gauges":[],"stats":[],"skills":[]}'
           ),
           0
      FROM campaign c;

    UPDATE campaign SET sheet_template_id = (
      SELECT t.id FROM sheet_template t
       WHERE t.campaign_id = campaign.id AND t.name = 'Fiche de ' || campaign.name
       ORDER BY t.id DESC LIMIT 1
    );

    UPDATE character SET template_id = (
      SELECT sheet_template_id FROM campaign WHERE campaign.id = character.campaign_id
    )
    WHERE (SELECT sheet_template_id FROM campaign WHERE campaign.id = character.campaign_id) IS NOT NULL;

    /* ------------------------------------------------------------------
       Les compétences ne sont plus toutes portées par tout le monde : le
       joueur choisit les siennes, et « choisie » se lit à la présence de la
       clé dans ses données. Les fiches d'avant les avaient toutes, la plupart
       à zéro — un zéro ne dit rien, on ne le prend pas pour un choix. Celles
       qui portent une vraie valeur restent, elles.
       ------------------------------------------------------------------ */
    UPDATE character SET data = json_set(
      data, '$.skills',
      COALESCE(
        (SELECT json_group_object(key, value)
           FROM json_each(character.data, '$.skills')
          WHERE value IS NOT NULL AND value <> 0),
        json('{}')
      )
    )
    WHERE json_valid(data) AND json_type(data, '$.skills') = 'object';
    `
  },
  {
    id: 14,
    sql: `
    /* Les téléphones des joueurs.

       Un appareil appartient à une personne de la campagne, pas à un
       personnage : c'est la personne qu'on reconnaît, et son personnage peut
       changer en cours de route. Le jeton est son seul mot de passe — long,
       tiré au hasard, et qui ne quitte jamais le réseau local.

       Retirer la personne de la campagne emporte ses appareils : sans elle,
       un jeton ne désigne plus rien. */
    CREATE TABLE mobile_device (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      player_id INTEGER NOT NULL REFERENCES player(id) ON DELETE CASCADE,
      token     TEXT NOT NULL UNIQUE,
      label     TEXT NOT NULL DEFAULT 'téléphone',
      paired_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen TEXT
    );
    CREATE INDEX idx_mobile_player ON mobile_device(player_id);
    `
  },
  {
    id: 15,
    sql: `
    /* Le code d'appairage appartient à la campagne, et lui survit.

       Un code qui meurt au redémarrage, c'est un QR à refaire à chaque
       ouverture — et surtout des téléphones appairés qui parlent dans le vide
       tant que le MJ n'a pas rouvert un panneau. Le code dort donc en base :
       rouvrir le projet rallume le serveur, avec le même code. */
    ALTER TABLE campaign ADD COLUMN mobile_invite TEXT;
    `
  },
  {
    id: 16,
    sql: `
    /* Un joueur n'est pas à deux endroits à la fois.

       La règle est neuve ; les campagnes déjà jouées peuvent porter le même
       personnage sur plusieurs lieux. On ne garde que son pion le plus
       récent — le dernier posé est le dernier endroit où le MJ l'a voulu —
       et l'index empêche le cas de revenir.

       Les pions d'objets, eux, ne sont pas concernés : une torche peut bien
       brûler dans deux salles. */
    DELETE FROM pion
     WHERE character_id IS NOT NULL
       AND id NOT IN (SELECT MAX(id) FROM pion WHERE character_id IS NOT NULL GROUP BY character_id);

    CREATE UNIQUE INDEX idx_pion_character ON pion(character_id) WHERE character_id IS NOT NULL;
    `
  },
  {
    id: 17,
    sql: `
    /* Le téléphone se souvient de lui-même, même quand il oublie son jeton.

       « Changer de joueur », c'est oublier son jeton et en demander un autre.
       Sans repère qui survive à cet oubli, le serveur voyait un inconnu et
       ouvrait une seconde ligne : au troisième aller-retour, l'appareil se
       heurtait à sa propre limite. La clé d'appareil, elle, dort dans le
       navigateur et ne s'efface pas avec le jeton : on retrouve la ligne et on
       la réattribue au lieu d'en créer une.

       Elle reste nulle pour les appareils appairés avant cette version : ils
       en recevront une au prochain appairage. */
    ALTER TABLE mobile_device ADD COLUMN device_key TEXT;
    CREATE INDEX idx_mobile_key ON mobile_device(device_key);
    `
  },
  {
    id: 18,
    sql: `
    /* Ce qu'on a déjà regardé, et ce qu'on en a gardé.

       Les colonnes width, height et duration existent depuis le premier jour et
       sont restées vides : rien, dans le processus principal, ne sait décoder
       une vidéo. Il y faut un navigateur, et l'application en embarque un —
       voir examen.ts.

       meta_sig retient le poids et la date du fichier au moment de l'examen.
       Elle diffère de ce que porte le disque, on regarde à nouveau ; elle est
       nulle, on n'a jamais regardé. Elle est posée même quand l'examen échoue,
       sinon un fichier que Chromium ne sait pas décoder reviendrait à chaque
       relecture du dossier.

       thumb_at dit qu'une vignette a été gravée, et quand : elle sert aussi de
       jeton de fraîcheur dans l'URL, pour que le navigateur cesse de montrer
       l'ancienne image quand le fichier a changé. */
    ALTER TABLE item ADD COLUMN meta_sig TEXT;
    ALTER TABLE item ADD COLUMN thumb_at TEXT;
    `
  },
  {
    id: 19,
    sql: `
    /* Un pion se tourne, se met devant, et parfois ne se montre pas.

       rotation est un angle en degrés. Elle fait tourner l'image **dans** le
       jeton, pas le jeton : le nom sous le pion doit rester lisible, et un
       jeton rond qui tourne ne se voit pas de toute façon. Elle sert aux pions
       d'objet — un canapé, une porte, une voiture — et à l'orientation d'un
       personnage.

       hidden est le rôdeur embusqué : le MJ le pose, le suit, le déplace, et
       les joueurs ne le voient pas. La garantie ne tient pas à ce drapeau mais
       à la forme des données — un pion caché n'entre jamais dans l'état de
       diffusion, donc la fenêtre joueurs ne peut pas l'afficher, même si
       quelqu'un l'oubliait. Voir listPionsVus() dans db/repos/pions.ts.

       Le calque, lui, existait déjà : c'est ord, qui ordonne le dessin. Mettre
       un pion devant, c'est lui donner le plus grand ; derrière, le plus
       petit. Rien à renuméroter. */
    ALTER TABLE pion ADD COLUMN rotation REAL NOT NULL DEFAULT 0;
    ALTER TABLE pion ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 20,
    sql: `
    /* Les personnages que le MJ mène lui-même.

       Jusqu'ici, tout ce que portait cette table était un personnage joueur :
       refreshJoueurs() les prenait tous et les envoyait à l'encart de l'écran
       des joueurs. Un PNJ est le même objet — mêmes jauges, mêmes
       caractéristiques, même journal, même pion — marqué d'un mot.

       Tout ce qui parle « des joueurs » filtre donc désormais sur kind. La
       valeur par défaut est pj : les personnages déjà écrits restent ce
       qu'ils étaient, sans rien à reprendre.

       notes n'existe que pour les PNJ : ce que le MJ sait d'eux, ce qu'ils
       cachent, ce qui les fait céder. Une fiche de joueur n'en a pas — ses
       notes sont sur sa propre feuille. */
    ALTER TABLE character ADD COLUMN kind TEXT NOT NULL DEFAULT 'pj';
    ALTER TABLE character ADD COLUMN notes TEXT;
    CREATE INDEX idx_character_kind ON character(campaign_id, kind, ord);
    `
  },
  {
    id: 21,
    sql: `
    /* La table de butin d'un PNJ : ce qu'on lui prend quand il tombe.

       Une liste de lignes — intitulé, quantité, et une case cochée quand les
       joueurs l'ont ramassé — rangée en JSON dans une colonne, comme le
       cadrage d'un aperçu. Une table à part se défendrait, mais rien ici ne
       se cherche ni ne se recoupe : ce butin ne se lit qu'avec la fiche qui
       le porte, et il part avec elle.

       Comme notes, la colonne n'existe que pour les PNJ et ne sort jamais
       vers les joueurs : ni DisplayState ni l'état d'un téléphone ne
       transportent d'objet qui la porte. */
    ALTER TABLE character ADD COLUMN butin TEXT;
    `
  },
  {
    id: 22,
    sql: `
    /* La pochette : ce que les joueurs ont en main sur leur téléphone.

       Deux tables, et le même principe que les annexes : le document reste un
       fichier de la campagne, on n'enregistre ici que le fait de l'avoir
       donné — à qui, quand, et dans quel rangement.

       player_id dit à qui. NULL veut dire « toute la table » : c'est le cas
       ordinaire, et c'est pour cela qu'il est le défaut. Un joueur nommé reçoit
       le document pour lui seul — la lettre que seul l'archiviste a trouvée.
       ON DELETE CASCADE : une personne retirée de la campagne n'emporte pas
       des lignes que plus personne ne pourrait lire.

       onglet_id range. NULL veut dire « dans la pile », l'état d'une pochette
       où le MJ n'a créé aucun onglet. Créer le premier onglet y verse tout ce
       qui traîne, et retirer un onglet reverse ses documents ailleurs : jamais
       un document ne doit survivre en se cachant derrière un filtre.
       ON DELETE SET NULL le garantit même si quelqu'un efface la ligne à la
       main.

       L'unicité porte sur le trio (document, joueur, campagne) : donner deux
       fois le même plan à toute la table ne fait qu'une entrée, mais le donner
       à toute la table *et* en confier une copie à quelqu'un reste deux gestes
       distincts. SQLite ne compte pas deux NULL comme égaux dans un index
       unique — d'où player_key, qui vaut -1 pour « toute la table ». */

    CREATE TABLE pochette_onglet (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      name        TEXT NOT NULL,
      ord         INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_pochette_onglet ON pochette_onglet(campaign_id, ord);

    CREATE TABLE pochette (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      item_id     INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
      player_id   INTEGER REFERENCES player(id) ON DELETE CASCADE,
      player_key  INTEGER NOT NULL DEFAULT -1,
      onglet_id   INTEGER REFERENCES pochette_onglet(id) ON DELETE SET NULL,
      ord         INTEGER NOT NULL DEFAULT 0,
      given_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX idx_pochette_unique ON pochette(campaign_id, item_id, player_key);
    CREATE INDEX idx_pochette_rang ON pochette(campaign_id, onglet_id, ord);

    /* Qui l'a ouvert. Une ligne par joueur qui a porté les yeux dessus : c'est
       la seule chose que le MJ ne peut pas voir en se penchant sur la table.
       Elle s'efface avec le document et avec la personne. */
    CREATE TABLE pochette_lu (
      pochette_id INTEGER NOT NULL REFERENCES pochette(id) ON DELETE CASCADE,
      player_id   INTEGER NOT NULL REFERENCES player(id) ON DELETE CASCADE,
      read_at     TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (pochette_id, player_id)
    );
    `
  },
  {
    id: 23,
    sql: `
    /* Les murs invisibles d'un lieu : ce qui arrete le pas, et ce qui coupe la
       vue. Le MJ les trace sur la carte, personne ne les voit jamais.

       Un trait est une polyligne — une suite de points en fractions de la
       carte, comme les reperes d'annotation, pour qu'il tienne sur l'image
       quelle que soit la taille a laquelle on la montre. Les points tiennent
       en JSON dans une colonne, comme le butin d'un PNJ : ils ne se cherchent
       ni ne se recoupent, ils ne se lisent qu'avec le trait qui les porte, et
       ils partent avec lui.

       nature dit ce que le trait arrete. mur : le pas et la vue. vitre : le
       pas seulement — la fenetre, la balustrade, le gouffre. voile : la vue
       seulement — le rideau, la tenture, la fumee. porte : tout, tant qu'elle
       est fermee.

       ouverte ne concerne que les portes. Elle vit dans la base plutot que
       dans la partie en cours : on rouvre l'application au milieu d'une
       campagne, les portes sont comme on les avait laissees.

       Comme la table annotation, rien d'ici ne rejoint l'etat de diffusion :
       la fenetre joueurs ne peut donc pas les afficher, meme par erreur. Les
       murs servent a empecher et a calculer, jamais a etre montres. */
    CREATE TABLE mur (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      nature   TEXT NOT NULL DEFAULT 'mur',
      ouverte  INTEGER NOT NULL DEFAULT 0,
      pts      TEXT NOT NULL,
      ord      INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_mur_place ON mur(place_id, ord, id);
    `
  },
  {
    id: 24,
    sql: `
    /* Un document entre dans la pochette **caché**.

       C'est la manière de toute l'application : un clic prépare, une bascule
       envoie. On prépare la lettre pendant que les joueurs discutent, on la
       montre au moment où ils la trouvent — et non à la seconde où on met la
       main sur le fichier.

       Le défaut est donc 0, y compris pour les lignes déjà écrites : une
       pochette d'avant cette colonne se retrouve cachée d'un coup. C'est le
       bon sens du doute — mieux vaut avoir à montrer ce qui l'était déjà que
       de révéler sans le vouloir ce qui ne devait pas l'être. */
    ALTER TABLE pochette ADD COLUMN visible INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 25,
    sql: `
    /* De quelle page d'un PDF on tire sa vignette.

       La première, presque toujours : c'est la page de titre, celle par
       laquelle on reconnaît un document. Mais une fiche d'aide de jeu scannée
       commence parfois par une couverture vide, et un dossier de presse par un
       sommaire — d'où ce choix, fichier par fichier.

       La colonne vaut pour tout élément, et non pour les PDF seulement : rien
       n'interdit qu'un jour une vidéo dise à quelle seconde la saisir, et ce
       serait la même idée. Elle ne sert qu'aux PDF pour l'instant.

       Changer la page n'écrit pas la vignette : cela efface la signature de
       l'examen, et le fichier rentre dans la file du graveur, qui la regrave.
       Voir changerPageVignette(), dans db/repos/library.ts — un accent grave
       dans ce commentaire refermerait le gabarit qui porte ce SQL. */
    ALTER TABLE item ADD COLUMN thumb_page INTEGER NOT NULL DEFAULT 1;
    `
  },
  {
    id: 26,
    sql: `
    /* Une porte verrouillee.

       ouverte dit l'etat de la porte ; verrouillee dit qui a le droit d'en
       changer. Les joueurs poussent les portes ordinaires ; celle-la leur
       resiste tant que le MJ ne l'accorde pas — la cave, la chambre du fond,
       la porte dont la cle est ailleurs dans la maison.

       Les deux colonnes se lisent ensemble et jamais separement : voir
       porteFranchissable(), dans shared/types.ts. Une porte verrouillee
       n'ouvre pas, meme si les deux drapeaux etaient a vrai. */
    ALTER TABLE mur ADD COLUMN verrouillee INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 27,
    sql: `
    /* Une piece est un morceau du plan de son etage.

       Jusqu'ici, montrer le salon demandait un fichier salon.jpg a cote du
       plan du rez-de-chaussee. Desormais une piece peut n'etre qu'un
       rectangle trace sur le plan de l'etage : elle garde le map_item_id de
       son niveau, et ces quatre colonnes disent quel morceau la regarde.

       Les quatre valent ensemble ou pas du tout : zone_x nul, la carte est
       entiere. Elles sont en fractions de l'image, jamais en pixels — un plan
       rescanne plus grand garde ses pieces.

       Consequence a ne pas perdre de vue : ce qui se pose sur une carte —
       murs, reperes, pions — reste en coordonnees du plan entier. Un mur
       trace dans la cuisine est un mur du rez-de-chaussee, vu de pres. */
    ALTER TABLE place ADD COLUMN zone_x REAL;
    ALTER TABLE place ADD COLUMN zone_y REAL;
    ALTER TABLE place ADD COLUMN zone_w REAL;
    ALTER TABLE place ADD COLUMN zone_h REAL;

    /* « Masque aux joueurs » devient « decouvert par les joueurs ».

       L'ancienne colonne etait une permission : elle empechait la diffusion.
       Mais on diffuse justement un lieu qu'ils n'ont jamais vu — c'est comme
       ca qu'ils le decouvrent. La nouvelle est un etat de partie : ou le
       groupe est passe, ou il n'est pas passe. Elle ne bloque rien.

       Ce qui etait masque devient « pas encore vu », le reste est repute
       connu : une campagne en cours a deja montre ses lieux. */
    ALTER TABLE place ADD COLUMN seen INTEGER NOT NULL DEFAULT 1;
    UPDATE place SET seen = 0 WHERE hidden = 1;
    ALTER TABLE place DROP COLUMN hidden;

    /* L'ordre des freres se remue a la souris : il lui faut des rangs
       distincts. Ils etaient tous a zero, et la liste tombait sur le nom. */
    UPDATE place SET ord = (
      SELECT COUNT(*) FROM place f
       WHERE f.campaign_id = place.campaign_id
         AND f.tier = place.tier
         AND (f.parent_id IS place.parent_id)
         AND (f.name < place.name OR (f.name = place.name AND f.id < place.id))
    );
    `
  },
  {
    id: 28,
    sql: `
    /* Une ouverture se pose sur un mur ; une piece est ce que les murs ferment.

       Avant, une porte et une fenetre etaient des traits a part entiere, poses
       a cote des murs. Deux ennuis : il fallait les aligner a la main, et le
       contour d'une piece se trouvait coupe la ou l'on passe — donc jamais
       ferme. Desormais le mur reste entier et l'ouverture est **dessus** :
       elle prend sa direction, on ne regle que sa largeur et sa place.

       d va de 0 a 1 le long de la polyligne du mur ; largeur est en fraction
       de la carte, comme tout le reste du calque. */
    CREATE TABLE ouverture (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      mur_id      INTEGER NOT NULL REFERENCES mur(id) ON DELETE CASCADE,
      nature      TEXT NOT NULL DEFAULT 'porte',
      d           REAL NOT NULL DEFAULT 0.5,
      largeur     REAL NOT NULL DEFAULT 0.05,
      ouverte     INTEGER NOT NULL DEFAULT 0,
      verrouillee INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_ouverture_mur ON ouverture(mur_id, id);

    /* Une porte deja tracee devient un mur, avec une ouverture dessus.

       Surtout pas un trait supprime : ces traits-la **bouchaient** le plan.
       Les effacer laisserait un trou beant a chaque seuil, et plus aucune
       piece ne se refermerait. Le trait reste donc, il change de nature, et
       l'ouverture se pose dessus sur toute sa longueur — ce qui reproduit
       exactement ce qu'il faisait avant.

       La largeur demandee est le maximum : le depot la ramene a 98 % de la
       longueur du mur qui la porte, sans qu'on ait a la calculer ici. */
    INSERT INTO ouverture (mur_id, nature, d, largeur, ouverte, verrouillee)
    SELECT v.id, v.nature, 0.5, 0.3, v.ouverte, v.verrouillee
      FROM mur v
     WHERE v.nature IN ('porte', 'vitre');

    UPDATE mur SET nature = 'mur' WHERE nature IN ('porte', 'vitre');

    /* « Voile » devient « rideau » : c'est le mot de la table, pas du logiciel. */
    UPDATE mur SET nature = 'rideau' WHERE nature = 'voile';

    /* Une piece n'est plus un rectangle mais un contour, et le lieu retient le
       point par lequel on l'a nommee : tant que ce point reste dans une forme
       fermee, le nom la suit, meme si l'on deplace une cloison. */
    ALTER TABLE place ADD COLUMN zone_pts TEXT;
    ALTER TABLE place ADD COLUMN ancre_x REAL;
    ALTER TABLE place ADD COLUMN ancre_y REAL;

    UPDATE place
       SET zone_pts = '[[' || zone_x || ',' || zone_y || '],['
                           || (zone_x + zone_w) || ',' || zone_y || '],['
                           || (zone_x + zone_w) || ',' || (zone_y + zone_h) || '],['
                           || zone_x || ',' || (zone_y + zone_h) || ']]',
           ancre_x = zone_x + zone_w / 2,
           ancre_y = zone_y + zone_h / 2
     WHERE zone_x IS NOT NULL;

    ALTER TABLE place DROP COLUMN zone_x;
    ALTER TABLE place DROP COLUMN zone_y;
    ALTER TABLE place DROP COLUMN zone_w;
    ALTER TABLE place DROP COLUMN zone_h;
    `
  },
  {
    id: 29,
    sql: `
    /* D'ou part le pion d'essai, sur cette carte.

       Le milieu du plan ne veut rien dire : une visite commence au seuil, a
       la grille du parc, au pied de l'escalier. On pose donc le depart une
       fois, et chaque essai repart de la — y compris apres avoir ferme
       l'application.

       Nul, c'est le milieu : une carte qu'on n'a pas encore reglee s'essaie
       quand meme. */
    ALTER TABLE place ADD COLUMN essai_x REAL;
    ALTER TABLE place ADD COLUMN essai_y REAL;
    `
  },
  {
    id: 30,
    sql: `
    /* Le depart du pion ne se range plus.

       On l'avait mis en base pour le poser une fois et l'oublier. A l'usage,
       c'etait un reglage de plus a comprendre : on veut simplement cliquer
       « Essayer les murs », puis cliquer par ou l'on entre. Le depart se
       choisit donc a chaque visite, et n'a plus rien a retenir. */
    ALTER TABLE place DROP COLUMN essai_x;
    ALTER TABLE place DROP COLUMN essai_y;
    `
  },
  {
    id: 31,
    sql: `
    /* La largeur des ouvertures, par carte.

       Une porte de manoir et une porte de cabane ne font pas la meme part du
       plan : sur une carte donnee, elles font toutes a peu pres la meme. On
       retient donc, pour ce lieu, la largeur qu'on vient de regler — les
       suivantes naissent a cette taille, et l'on cesse de la corriger a chaque
       fois.

       Nul, c'est la largeur d'usine (5 %). */
    ALTER TABLE place ADD COLUMN ouv_largeur REAL;
    `
  },
  {
    id: 32,
    sql: `
    /* La reserve de la campagne : ce qui se trouve, se ramasse, se porte.

       Trois tables, et une seule idee qui les tient : la reserve garde des
       MODELES, pas des exemplaires. On decrit la lanterne une fois, puis on la
       pose autant de fois qu'on veut — dans un lieu, sur un PNJ, dans le sac
       d'un joueur. Corriger sa description corrige toutes celles qui trainent
       dans la campagne.

       objet_famille est le rayon. Huit sont installes avec la campagne ; le MJ
       les renomme, en ajoute, en retire. La teinte vient de la liste des pions
       (classes c-* de slide.css) et le glyphe est dessine dans Icons.tsx : un
       objet sans photo reste reconnaissable de loin. ON DELETE SET NULL : une
       famille retiree ne fait pas disparaitre ses objets, elle les laisse au
       rayon « sans famille ».

       effets tient en JSON dans une colonne, comme le butin d'un PNJ : ces
       lignes ne se cherchent ni ne se recoupent, elles ne se lisent qu'avec
       l'objet qui les porte, et elles partent avec lui.

       valeur est un NOMBRE. L'unite — francs, pieces d'or, credits — appartient
       a la campagne et vit dans setting sous la cle 'objets.unite' : on la
       nomme une fois, chaque objet ne porte qu'un chiffre, et les totaux
       restent calculables.

       su ne sort jamais vers les joueurs : ni DisplayState ni l'etat d'un
       telephone ne transportent d'objet qui le porte. Meme promesse que les
       notes de PNJ, et elle tient a la forme des donnees. */

    CREATE TABLE objet_famille (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      nom         TEXT NOT NULL,
      teinte      TEXT NOT NULL DEFAULT 'neutral',
      glyphe      TEXT NOT NULL DEFAULT 'outils',
      ord         INTEGER NOT NULL DEFAULT 0,
      builtin     INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_objet_famille ON objet_famille(campaign_id, ord);

    CREATE TABLE objet (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id  INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      famille_id   INTEGER REFERENCES objet_famille(id) ON DELETE SET NULL,
      image_item_id INTEGER REFERENCES item(id) ON DELETE SET NULL,
      nom          TEXT NOT NULL,
      unique_piece INTEGER NOT NULL DEFAULT 1,
      qte          INTEGER NOT NULL DEFAULT 1,
      poids        TEXT,
      valeur       REAL,
      vu           TEXT NOT NULL DEFAULT '',
      su           TEXT NOT NULL DEFAULT '',
      equipable    INTEGER NOT NULL DEFAULT 0,
      emplacement  TEXT,
      charge_nom   TEXT,
      charge_max   REAL,
      effets       TEXT,
      ord          INTEGER NOT NULL DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX idx_objet_campagne ON objet(campaign_id, ord, id);
    CREATE INDEX idx_objet_famille_de ON objet(famille_id);

    /* Un exemplaire pose quelque part. Le lieu ou le personnage part, la ligne
       part avec lui : un objet ne doit pas rester range dans une piece qui
       n'existe plus. */
    CREATE TABLE objet_placement (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      objet_id     INTEGER NOT NULL REFERENCES objet(id) ON DELETE CASCADE,
      port         TEXT NOT NULL,
      place_id     INTEGER REFERENCES place(id) ON DELETE CASCADE,
      character_id INTEGER REFERENCES character(id) ON DELETE CASCADE,
      detail       TEXT,
      qte          INTEGER NOT NULL DEFAULT 1,
      etat         TEXT NOT NULL DEFAULT 'cache',
      ord          INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_objet_placement ON objet_placement(objet_id, ord, id);
    CREATE INDEX idx_placement_lieu ON objet_placement(place_id);
    CREATE INDEX idx_placement_perso ON objet_placement(character_id);

    /* Les rayons d'usine, pour les campagnes qui existaient avant la reserve.
       Un projet neuf les recoit de seed.ts, au moment ou naît sa campagne. */
    INSERT INTO objet_famille (campaign_id, nom, teinte, glyphe, ord, builtin)
      SELECT id, 'Armes', 'blood', 'armes', 0, 1 FROM campaign
      UNION ALL SELECT id, 'Protections', 'ardoise', 'protections', 1, 1 FROM campaign
      UNION ALL SELECT id, 'Outils & matériel', 'argile', 'outils', 2, 1 FROM campaign
      UNION ALL SELECT id, 'Soins & remèdes', 'moss', 'soins', 3, 1 FROM campaign
      UNION ALL SELECT id, 'Trésors & monnaie', 'brass', 'tresors', 4, 1 FROM campaign
      UNION ALL SELECT id, 'Indices & papiers', 'azur', 'indices', 5, 1 FROM campaign
      UNION ALL SELECT id, 'Clés & ouvertures', 'olive', 'cles', 6, 1 FROM campaign
      UNION ALL SELECT id, 'Curiosités', 'iris', 'curiosites', 7, 1 FROM campaign;
    `
  },
  {
    id: 33,
    sql: `
    /* Les points de lumiere.

       Le champ de vision disait jusqu'ou porte le regard ; il ne disait pas
       s'il y a de quoi voir. Une lampe pose un rond de clair — arrete par les
       memes murs que la vue — et les joueurs ne decouvrent que ce qui tombe a
       la fois dans leur regard et dans cette lumiere.

       Deux rayons, en part de la largeur de la carte : le clair, puis la
       penombre, qui est le bord exterieur de la lueur. */
    CREATE TABLE lumiere (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      x        REAL NOT NULL DEFAULT 0.5,
      y        REAL NOT NULL DEFAULT 0.5,
      clair    REAL NOT NULL DEFAULT 0.09,
      penombre REAL NOT NULL DEFAULT 0.16,
      allumee  INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX idx_lumiere_place ON lumiere(place_id, id);
    `
  },
  {
    id: 34,
    sql: `
    /* La couleur d'une lampe.

       Une bougie n'eclaire pas comme une lune, et un brasero encore moins.
       La teinte ne change rien a ce qui est vu — elle se pose sur la zone
       eclairee, pour l'ambiance. Blanc par defaut : une lampe deja posee ne
       change pas d'allure du jour au lendemain. */
    ALTER TABLE lumiere ADD COLUMN teinte TEXT NOT NULL DEFAULT '#ffffff';
    `
  },
  {
    id: 35,
    sql: `
    /* Ce qu'une lampe laisse derriere elle.

       Par defaut, ce qu'on a vu sous cette lampe s'oublie des qu'on ne le voit
       plus : la piece retombe au noir complet, comme si l'on n'y etait jamais
       entre. C'est ce qu'on veut d'une bougie qu'on emporte, d'un eclair, d'un
       couloir qu'on traverse.

       Cochee, la lampe laisse sa zone decouverte : on l'a vue une fois, elle
       reste sur la carte — l'ampoule du hall, le feu de cheminee. */
    ALTER TABLE lumiere ADD COLUMN garde INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 36,
    sql: `
    /* Ce que la lumiere laisse derriere elle : une regle de la carte.

       On l'avait posee lampe par lampe. A l'usage, ce n'est pas un reglage de
       bougie, c'est une facon de jouer : ou bien la maison se decouvre au fur
       et a mesure et reste decouverte, ou bien elle retombe au noir des qu'on
       tourne le dos. Ca vaut pour toutes les lampes du plan a la fois.

       Decoche par defaut : la piece retombe au noir complet. */
    ALTER TABLE place ADD COLUMN lum_garde INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE lumiere DROP COLUMN garde;
    `
  },
  {
    id: 37,
    sql: `
    /* La carrure du personnage, et l'endroit du corps ou il porte ses objets.

       sexe est la silhouette de sa poupee d'equipement — homme ou femme, deux
       dessins. Nul tant que le MJ n'a rien dit : la poupee prend alors celle
       d'homme, et la fiche propose le reglage. Ce n'est pas une case d'etat
       civil, c'est le corps sur lequel on pose la tete, le torse et les mains.

       objet_placement.emplacement dit OU sur la personne : 'tete', 'main-d'…
       Nul, c'est dans son sac. Equiper et ranger sont donc le meme exemplaire
       a une colonne pres, et un objet qu'on retire d'une case ne disparait
       pas — il retombe dans le sac.

       Les emplacements etaient ecrits en toutes lettres sur l'objet
       (« Main droite ») ; ils deviennent des cles, que la liste partagee
       traduit. On convertit ce qui existe plutot que de le perdre. */
    ALTER TABLE character ADD COLUMN sexe TEXT;
    ALTER TABLE objet_placement ADD COLUMN emplacement TEXT;

    UPDATE objet SET emplacement = 'main-d'   WHERE emplacement = 'Main droite';
    UPDATE objet SET emplacement = 'main-g'   WHERE emplacement = 'Main gauche';
    UPDATE objet SET emplacement = 'torse'    WHERE emplacement = 'Torse';
    UPDATE objet SET emplacement = 'tete'     WHERE emplacement = 'Tête';
    UPDATE objet SET emplacement = 'cou'      WHERE emplacement = 'Cou';
    UPDATE objet SET emplacement = 'ceinture' WHERE emplacement = 'Ceinture';
    `
  },
  {
    id: 38,
    sql: `
    /* Un objet peut aller a plusieurs endroits du corps.

       Une epee va dans l'une ou l'autre main, une bague a l'un ou l'autre
       doigt, un chale sur l'une ou l'autre epaule. Un seul emplacement par
       objet obligeait a decrire deux fois la meme chose.

       La liste tient en JSON dans une colonne, comme les effets : ces cles ne
       se cherchent ni ne se recoupent, elles ne se lisent qu'avec l'objet qui
       les porte, et elles partent avec lui. Ce qui existait devient une liste
       d'un seul element. */
    ALTER TABLE objet ADD COLUMN emplacements TEXT;
    UPDATE objet SET emplacements = '["' || emplacement || '"]' WHERE emplacement IS NOT NULL;
    ALTER TABLE objet DROP COLUMN emplacement;
    `
  },
  {
    id: 39,
    sql: `
    /* Jusqu'ou le regard porte, sur cette carte.

       Le champ de vision s'arretait aux murs, et nulle part ailleurs : dans un
       grand hall, les joueurs voyaient le fond comme en plein jour. On pose
       donc une portee, en part de la largeur du plan — au-dela, c'est trop
       loin pour qu'on distingue quoi que ce soit.

       Nul, c'est sans limite : les cartes deja tracees ne changent pas. */
    ALTER TABLE place ADD COLUMN regard_portee REAL;
    `
  },
  {
    id: 40,
    sql: `
    /* Un rideau se tire et s'ouvre.

       La colonne mur.ouverte existe depuis le premier jour des murs : elle
       disait alors l'etat d'une porte, du temps ou une porte etait un trait.
       Depuis la migration 28 les portes sont des ouvertures posees sur un mur,
       et cette colonne ne voulait plus rien dire — elle restait la, a zero,
       pour les traits qui avaient ete des portes.

       Elle reprend du service avec le meme sens qu'avant : cette chose est-
       elle ouverte ? Elle ne concerne plus que les rideaux. Tire, le rideau
       coupe la vue comme il l'a toujours fait ; ouvert, on voit au travers —
       chez le MJ, sur l'ecran des joueurs et sur les telephones, puisque tous
       lisent la meme regle (murArreteVue, dans shared/types.ts).

       On remet donc tout le monde a zero : un vieux 1 herite d'une porte
       d'avant la 28 ouvrirait un rideau que personne n'a touche. Les rideaux
       de Jules commencent tires, ce qui est l'etat qu'ils avaient hier. */
    UPDATE mur SET ouverte = 0;
    `
  },
  {
    id: 41,
    sql: `
    /* Une seance a son dossier.

       Une campagne rassemble souvent plusieurs seances sous un meme toit —
       « Seance 3 - La maison pleureuse », « Seance 4 - La scierie ». Pendant
       qu'on en joue une, les fichiers des autres encombrent : on les range
       ici, par le chemin du dossier relatif a la racine de la campagne. Nul,
       la seance voit toute la campagne, comme avant. */
    ALTER TABLE game_session ADD COLUMN folder_rel TEXT;
    `
  },
  {
    id: 42,
    sql: `
    /* Chaque seance a ses lieux, ses PNJ, et l'etat de ses personnages.

       Une campagne se joue en seances qui ne se ressemblent pas : la maison
       pleureuse n'est pas la scierie. On range donc les lieux et les PNJ dans
       la seance qui les a vus naitre ; une autre seance peut en tirer une
       copie, jamais les partager — ce qu'on abime a la scierie ne doit pas
       l'etre a la maison.

       Les personnages joueurs, eux, traversent la campagne : leur nom, leur
       joueur, leur portrait ne bougent pas. Ce qui change d'une seance a
       l'autre — jauges, caracteristiques, competences, affaires — vit dans
       character_seance et dans objet_placement.session_id. Une seance neuve
       part d'une copie de la precedente.

       Supprimer une seance ne detruit pas ses lieux ni ses PNJ : ils perdent
       leur seance et deviennent communs, visibles partout. L'etat des PJ et
       les affaires de la seance, eux, s'en vont avec elle.

       Ce qui existe deja va a la seance active de sa campagne. */
    ALTER TABLE place ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE SET NULL;
    ALTER TABLE character ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE SET NULL;
    ALTER TABLE objet_placement ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    CREATE INDEX idx_place_session ON place(session_id);
    CREATE INDEX idx_placement_session ON objet_placement(session_id, character_id);

    CREATE TABLE character_seance (
      character_id INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      session_id   INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      data         TEXT NOT NULL,
      PRIMARY KEY (character_id, session_id)
    );

    UPDATE place SET session_id = (
      SELECT s.id FROM game_session s WHERE s.campaign_id = place.campaign_id
       ORDER BY s.active DESC, s.date DESC, s.id DESC LIMIT 1);
    UPDATE character SET session_id = (
      SELECT s.id FROM game_session s WHERE s.campaign_id = character.campaign_id
       ORDER BY s.active DESC, s.date DESC, s.id DESC LIMIT 1)
     WHERE kind = 'pnj';
    UPDATE objet_placement SET session_id = (
      SELECT s.id FROM objet o JOIN game_session s ON s.campaign_id = o.campaign_id
       WHERE o.id = objet_placement.objet_id
       ORDER BY s.active DESC, s.date DESC, s.id DESC LIMIT 1);
    INSERT INTO character_seance (character_id, session_id, data)
      SELECT c.id, s.id, c.data FROM character c
        JOIN game_session s ON s.id = (
          SELECT x.id FROM game_session x WHERE x.campaign_id = c.campaign_id
           ORDER BY x.active DESC, x.date DESC, x.id DESC LIMIT 1)
       WHERE c.kind = 'pj';
    `
  },
  {
    id: 43,
    sql: `
    /* Qui manque a la seance.

       Tout le monde est la par defaut : on note l'absent, pas le present. Un
       joueur qu'on inscrit en cours de campagne est donc attendu partout, et
       une seance neuve n'a rien a cocher. L'absent sort des fiches, de la
       bande des joueurs, du jet rapide, de l'encart de l'ecran et des pions
       a poser ; il reste inscrit a la campagne. */
    CREATE TABLE seance_absent (
      session_id   INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      character_id INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      PRIMARY KEY (session_id, character_id)
    );
    `
  },
  {
    id: 44,
    sql: `
    /* Hors-jeu : le personnage ne revient plus.

       Mort, parti, remplace — il quitte la campagne a partir d'une seance, et
       seulement a partir d'elle : rouvrir une seance d'avant le montre tel
       qu'il etait, present a la table. On retient donc la seance de sa sortie,
       pas un simple drapeau. Nulle, il est en jeu. */
    ALTER TABLE character ADD COLUMN sortie_session_id INTEGER REFERENCES game_session(id) ON DELETE SET NULL;
    `
  },
  {
    id: 45,
    sql: `
    /* Les PNJ d'un moment.

       Quand la table entre dans la cuisine, c'est la cuisiniere qu'on cherche,
       pas les vingt autres. Un moment nomme les PNJ qu'il met en scene ; la
       Regie et le Pupitre les rangent devant, juste apres les joueurs, et
       gardent les autres a portee, plus discrets. */
    CREATE TABLE beat_pnj (
      beat_id      INTEGER NOT NULL REFERENCES beat(id) ON DELETE CASCADE,
      character_id INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      PRIMARY KEY (beat_id, character_id)
    );
    `
  },
  {
    id: 46,
    sql: `
    /* L'ordre des seances, pose par le MJ.

       Jusqu'ici la date faisait l'ordre, et la plus recente passait en tete.
       Une seance neuve se range desormais en bas de la liste, et le MJ la
       place avant ou apres une autre. Cet ordre est aussi celui qui dit
       « la seance d'avant » : l'etat des joueurs, le hors-jeu. On part de
       l'ordre d'hier, date puis creation. */
    ALTER TABLE game_session ADD COLUMN ord INTEGER NOT NULL DEFAULT 0;
    UPDATE game_session SET ord = (
      SELECT COUNT(*) FROM game_session g
       WHERE g.campaign_id = game_session.campaign_id
         AND (g.date < game_session.date OR (g.date = game_session.date AND g.id < game_session.id)));
    `
  },
  {
    id: 47,
    sql: `
    /* Le carre taille dans le portrait, pour le pion.

       Un portrait est souvent plus haut que large ; le pion, la face de
       l'encart et le telephone le montrent rond, et le centre tombe sur le
       menton ou le front. Le MJ y taille son carre, en fractions de l'image,
       en JSON. NULL veut dire « au centre », comme avant. Il appartient au
       personnage, comme le cadrage de sa fiche. */
    ALTER TABLE character ADD COLUMN portrait_cadre TEXT;
    `
  },
  {
    id: 48,
    sql: `
    /* L'icone d'une lumiere, montree aux joueurs ou non.

       Le MJ voit toujours ou sont ses lampes. Les joueurs, eux, ne voient que
       la lueur — sauf si le MJ decide de leur montrer l'objet : une lampe
       posee sur la table, oui ; une bougie qu'on vient d'allumer, la lueur
       suffit. 0 par defaut : rien ne change pour les lampes du decor. */
    ALTER TABLE lumiere ADD COLUMN icone INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 49,
    sql: `
    /* Un pion montre sans son nom.

       Le groupe voit qu'une silhouette se tient au fond de la salle ; il ne
       sait pas encore qui c'est. Le MJ garde le nom pour lui : il ne quitte
       pas le poste, ni vers l'ecran des joueurs ni vers les telephones.
       0 par defaut : les pions deja poses gardent leur nom. */
    ALTER TABLE pion ADD COLUMN anonyme INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 50,
    sql: `
    /* Une lumiere directive : la lampe torche, le phare, le soupirail.

       ouverture dit de combien de degres s'ouvre son faisceau ; 360 veut
       dire « tout autour », la lampe d'avant. cap dit ou il pointe, en degres,
       0 vers le haut — comme la rotation d'un pion. Les lampes deja posees
       restent rondes. */
    ALTER TABLE lumiere ADD COLUMN ouverture INTEGER NOT NULL DEFAULT 360;
    ALTER TABLE lumiere ADD COLUMN cap REAL NOT NULL DEFAULT 0;
    `
  },
  {
    id: 51,
    sql: `
    /* La lumiere du dehors : le soleil ou la lune.

       Ils sont si loin que leurs rayons arrivent paralleles : on ne les pose
       pas sur la carte, on dit d'ou vient la lumiere (astre_cap, en degres,
       0 vers le haut de l'image). Dehors, tout est eclaire ; dans les pieces,
       seul ce qui entre par les fenetres et les portes ouvertes. NULL : ni
       soleil ni lune, la carte d'avant. */
    ALTER TABLE place ADD COLUMN astre TEXT;
    ALTER TABLE place ADD COLUMN astre_cap REAL NOT NULL DEFAULT 135;
    `
  },
  {
    id: 52,
    sql: `
    /* Une categorie qui a servi dans une autre seance ne se touche plus : on
       la masque, c'est tout. masquee_depuis dit a partir de quelle seance —
       elle reste visible dans celles d'avant, ou elle a servi. NULL : visible
       partout. */
    ALTER TABLE objet_famille ADD COLUMN masquee_depuis INTEGER REFERENCES game_session(id) ON DELETE SET NULL;
    `
  },
  {
    id: 53,
    sql: `
    /* Les inventaires partages : le camion, la malle, la reserve du campement.
       Le MJ les cree, les nomme, les remplit ; ouvert, un inventaire se voit
       sur les telephones et chacun y pioche. Il vaut pour toute la campagne ;
       son contenu, comme tout exemplaire, vit dans une seance. */
    CREATE TABLE inventaire (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      nom         TEXT NOT NULL,
      ouvert      INTEGER NOT NULL DEFAULT 0,
      ord         INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_inventaire ON inventaire(campaign_id, ord);

    /* Un exemplaire range dans un inventaire : port = 'inventaire'. Supprimer
       l'inventaire rend son contenu a la reserve. */
    ALTER TABLE objet_placement ADD COLUMN inventaire_id INTEGER REFERENCES inventaire(id) ON DELETE CASCADE;
    CREATE INDEX idx_placement_inventaire ON objet_placement(inventaire_id);
    `
  },
  {
    id: 54,
    sql: `
    /* La trame de la seance : le scenario du debut a la fin, en cartes
       reliees par des fleches. Elle ne sert qu'au MJ et ne quitte jamais son
       poste. Une fleche dit « ceci ouvre la voie a cela ».

       type : ouverture, scene, objectif ou fin. regle : quand plusieurs
       fleches arrivent sur une carte, 'et' veut toutes celles d'avant faites,
       'ou' se contente d'une. fait : coche au Paravent, en cours de partie.
       x, y : la place de la carte sur le plan. Une image, un moment, un lieu
       qui disparaissent laissent la carte en place, sans eux. */
    CREATE TABLE trame_carte (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      type       TEXT NOT NULL DEFAULT 'scene',
      titre      TEXT NOT NULL DEFAULT '',
      resume     TEXT NOT NULL DEFAULT '',
      x          REAL NOT NULL DEFAULT 0,
      y          REAL NOT NULL DEFAULT 0,
      regle      TEXT NOT NULL DEFAULT 'et',
      fait       INTEGER NOT NULL DEFAULT 0,
      item_id    INTEGER REFERENCES item(id)  ON DELETE SET NULL,
      beat_id    INTEGER REFERENCES beat(id)  ON DELETE SET NULL,
      place_id   INTEGER REFERENCES place(id) ON DELETE SET NULL
    );
    CREATE INDEX idx_trame_carte ON trame_carte(session_id);

    CREATE TABLE trame_carte_pnj (
      carte_id     INTEGER NOT NULL REFERENCES trame_carte(id) ON DELETE CASCADE,
      character_id INTEGER NOT NULL REFERENCES character(id)   ON DELETE CASCADE,
      PRIMARY KEY (carte_id, character_id)
    );

    CREATE TABLE trame_lien (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      de         INTEGER NOT NULL REFERENCES trame_carte(id)  ON DELETE CASCADE,
      a          INTEGER NOT NULL REFERENCES trame_carte(id)  ON DELETE CASCADE,
      mot        TEXT NOT NULL DEFAULT '',
      UNIQUE (de, a)
    );
    CREATE INDEX idx_trame_lien ON trame_lien(session_id);
    `
  },
  {
    id: 55,
    sql: `
    /* La fiche d'un lieu : ce qui peut s'y passer et ce qui s'y trouve. Rien
       de tout cela ne part vers l'ecran ni les portables.

       lieu_scenario : les scenarios possibles des joueurs, numerotes par leur
       place (ord). lieu_carte : une decouverte ou un declencheur, « si... alors
       ... », cochable ; un declencheur peut mener a un moment. Ses objets et
       ses PNJ lies vivent a cote. lieu_pnj : les PNJ qu'on rencontre la. */
    CREATE TABLE lieu_scenario (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      ord      INTEGER NOT NULL DEFAULT 0,
      titre    TEXT NOT NULL DEFAULT '',
      info     TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX idx_lieu_scenario ON lieu_scenario(place_id, ord);

    CREATE TABLE lieu_carte (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      sorte    TEXT NOT NULL DEFAULT 'decouverte',
      titre    TEXT NOT NULL DEFAULT '',
      si       TEXT NOT NULL DEFAULT '',
      alors    TEXT NOT NULL DEFAULT '',
      fait     INTEGER NOT NULL DEFAULT 0,
      ord      INTEGER NOT NULL DEFAULT 0,
      beat_id  INTEGER REFERENCES beat(id) ON DELETE SET NULL
    );
    CREATE INDEX idx_lieu_carte ON lieu_carte(place_id, ord);

    CREATE TABLE lieu_carte_objet (
      carte_id INTEGER NOT NULL REFERENCES lieu_carte(id) ON DELETE CASCADE,
      objet_id INTEGER NOT NULL REFERENCES objet(id) ON DELETE CASCADE,
      PRIMARY KEY (carte_id, objet_id)
    );

    CREATE TABLE lieu_carte_pnj (
      carte_id     INTEGER NOT NULL REFERENCES lieu_carte(id) ON DELETE CASCADE,
      character_id INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      PRIMARY KEY (carte_id, character_id)
    );

    CREATE TABLE lieu_pnj (
      place_id     INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      character_id INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      ord          INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (place_id, character_id)
    );
    `
  },
  {
    id: 56,
    sql: `
    /* Le morceau de l'image que montre une carte de l'arborescence : un
       cadre aux proportions du bandeau, en fractions de l'image, en JSON —
       comme le carre d'un portrait. NULL : l'image au centre. */
    ALTER TABLE trame_carte ADD COLUMN image_cadre TEXT;
    `
  },
  {
    id: 57,
    sql: `
    /* Le lieu où l'on a trouvé un exemplaire avant de le donner : la fiche du
       lieu le garde en mémoire (« pris par Marie »). Posé au premier départ
       d'un lieu, il ne bouge plus ensuite. */
    ALTER TABLE objet_placement ADD COLUMN origine_place_id INTEGER REFERENCES place(id) ON DELETE SET NULL;
    `
  },
  {
    id: 58,
    sql: `
    /* L'échelle d'un plan, fixée au trait : combien de mètres fait la largeur
       de son image. NULL : pas étalonné — on l'estime d'après les portes. */
    ALTER TABLE place ADD COLUMN echelle REAL;
    /* La taille des pions, à l'échelle (0) ou réglée à la main (1). Tant
       que l'échelle est inconnue, la taille réglée sert quand même. */
    ALTER TABLE place ADD COLUMN pion_main INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 59,
    sql: `
    /* Un lieu qui n'est qu'une pièce : les murs qu'on trace sur son plan
       referment le lieu lui-même, ils n'en font pas un étage à découper. */
    ALTER TABLE place ADD COLUMN piece_unique INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 60,
    sql: `
    /* Le nord de chaque carte, et le ciel de tout un espace.

       nord dit ou pointe le nord sur l'image, en degres, 0 vers le haut, 90
       vers la droite. astre_cap se compte desormais depuis le nord : le soleil
       vient du sud-est sur toutes les cartes, chacune le tourne selon son nord.
       Les nords valent 0, les caps d'avant ne bougent pas.

       ciel et ciel_cap ne servent qu'a un espace : le soleil ou la lune de
       tous ses lieux. Pose, il prime sur ce que chaque lieu avait regle.
       NULL : chaque lieu garde le sien. */
    ALTER TABLE place ADD COLUMN nord REAL NOT NULL DEFAULT 0;
    ALTER TABLE place ADD COLUMN ciel TEXT;
    ALTER TABLE place ADD COLUMN ciel_cap REAL NOT NULL DEFAULT 135;
    `
  },
  {
    id: 61,
    sql: `
    /* D'où vient un personnage joueur et où il vit, et son histoire : trois
       textes libres de sa fiche. NULL : rien d'écrit. */
    ALTER TABLE character ADD COLUMN biographie TEXT;
    ALTER TABLE character ADD COLUMN lieu_naissance TEXT;
    ALTER TABLE character ADD COLUMN ville TEXT;
    `
  },
  {
    id: 62,
    sql: `
    /* Les émojis qui jaillissent quand on présente un joueur à l'écran :
       cinq au plus, tous différents, collés en un seul texte. NULL : aucun. */
    ALTER TABLE character ADD COLUMN emojis TEXT;
    `
  },
  {
    id: 63,
    sql: `
    /* Un PNJ montre-t-il aux joueurs qu'il est blessé ou à terre, sur son
       pion ? Choix du MJ, PNJ par PNJ ; 0 : il garde son état pour lui. */
    ALTER TABLE character ADD COLUMN etat_visible INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 64,
    sql: `
    /* Où un exemplaire a été rangé au départ — le lieu, le sac, l'inventaire
       où on l'a posé — pour l'y remettre d'un geste après la partie. Posé à la
       création de l'exemplaire, il ne suit pas les « Donner à… ». Une cible
       supprimée efface la colonne : l'emplacement initial est alors perdu.

       Et la corbeille : un exemplaire jeté a port = 'corbeille', plus aucune
       cible, mais garde son emplacement initial — on peut l'y ranger, ou le
       supprimer pour de bon.

       Ce qui existe déjà part d'où il est, sauf ce qui a quitté un lieu : il
       y retourne, pas encore découvert. */
    ALTER TABLE objet_placement ADD COLUMN init_port TEXT;
    ALTER TABLE objet_placement ADD COLUMN init_place_id INTEGER REFERENCES place(id) ON DELETE SET NULL;
    ALTER TABLE objet_placement ADD COLUMN init_character_id INTEGER REFERENCES character(id) ON DELETE SET NULL;
    ALTER TABLE objet_placement ADD COLUMN init_inventaire_id INTEGER REFERENCES inventaire(id) ON DELETE SET NULL;
    ALTER TABLE objet_placement ADD COLUMN init_emplacement TEXT;
    ALTER TABLE objet_placement ADD COLUMN init_etat TEXT;
    UPDATE objet_placement
       SET init_port = 'lieu', init_place_id = origine_place_id, init_etat = 'cache'
     WHERE origine_place_id IS NOT NULL;
    UPDATE objet_placement
       SET init_port = port, init_place_id = place_id, init_character_id = character_id,
           init_inventaire_id = inventaire_id, init_emplacement = emplacement, init_etat = etat
     WHERE origine_place_id IS NULL;
    `
  },
  {
    id: 65,
    sql: `
    /* Le prix d'un objet se dit dans les monnaies de la campagne : un nombre
       par clé de monnaie, en JSON — « {"po": 2, "pa": 5} ». L'ancienne valeur,
       un nombre dans l'unité de la campagne, passe dans la monnaie par défaut
       (clé 'piece'), qui prend le nom de cette unité tant que le MJ n'a pas
       réglé ses monnaies. La colonne valeur reste, dormante. */
    ALTER TABLE objet ADD COLUMN prix TEXT;
    UPDATE objet SET prix = json_object('piece', valeur)
     WHERE valeur IS NOT NULL AND valeur <> 0;
    `
  },
  {
    id: 66,
    sql: `
    /* Une campagne neuve n'a pas de monnaie : le réglage absent veut dire
       « pas d'argent ». Celles qui existent déjà en avaient une — l'unité de
       valeur des objets — et la gardent : on l'écrit, active, quand la base a
       déjà des personnages ou des objets. Une base neuve passe ici vide. */
    INSERT INTO setting (key, value)
    SELECT 'monnaies', '{"actif":true}'
     WHERE NOT EXISTS (SELECT 1 FROM setting WHERE key = 'monnaies')
       AND (EXISTS (SELECT 1 FROM character) OR EXISTS (SELECT 1 FROM objet));
    `
  },
  {
    id: 67,
    sql: `
    /* Le cadre taillé dans l'image d'un objet pour le bandeau de sa fiche, en
       fractions de l'image (comme le carré d'un portrait). NULL : l'image au
       centre. */
    ALTER TABLE objet ADD COLUMN image_cadre TEXT;
    `
  },
  {
    id: 68,
    sql: `
    /* Un pion montré aux joueurs seulement quand l'un d'eux le regarde : il
       est sur la carte, mais n'apparaît que dans un champ de vision. 0 : il
       se montre ou se cache comme avant. */
    ALTER TABLE pion ADD COLUMN regard INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 69,
    sql: `
    /* L'allure des pions sur ce plan : le pas le plus long qu'un pouce donne
       en une seconde, en part de la largeur de l'image. Portée par le plan,
       comme l'échelle : les pièces d'un étage la partagent. NULL : l'allure
       d'usine (12 % par seconde). Colonne conservée, plus lue depuis le
       passage aux flèches (décembre 2026). */
    ALTER TABLE place ADD COLUMN allure REAL;
    `
  },
  {
    id: 70,
    sql: `
    /* Une lampe de poche s'allume et s'eteint.

       Un objet qui eclaire (son effet « Eclaire ») n'eclaire que porte sur un
       emplacement ; on peut en plus l'eteindre sans le ranger, depuis le
       paravent ou le telephone. C'est l'exemplaire qui s'eteint, pas le
       modele : deux lampes de poche ne sont pas liees. Allumee par defaut :
       une lampe deja en main ne s'eteint pas du jour au lendemain. */
    ALTER TABLE objet_placement ADD COLUMN eteinte INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 71,
    sql: `
    /* La sonothèque : les sons de la campagne, rangés en planches.

       Un son n'est pas un fichier : c'est un nom, une nature (ambiance, nappe,
       bruitage), un volume, des fondus — et un ou plusieurs fichiers de la
       bibliothèque, dont on tire un au hasard pour qu'une porte ne grince
       jamais deux fois pareil. Le fichier qui disparaît du disque s'en va de
       la liste ; le son reste. */
    CREATE TABLE son (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      nom          TEXT NOT NULL DEFAULT '',
      emoji        TEXT,
      nature       TEXT NOT NULL DEFAULT 'bruitage'
                   CHECK (nature IN ('ambiance', 'nappe', 'bruitage')),
      volume       REAL NOT NULL DEFAULT 0.7,
      fondu_entree REAL NOT NULL DEFAULT 2,
      fondu_sortie REAL NOT NULL DEFAULT 2,
      touche       TEXT,
      planche      TEXT NOT NULL DEFAULT '',
      vibration    TEXT,
      ord          INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE son_fichier (
      id      INTEGER PRIMARY KEY AUTOINCREMENT,
      son_id  INTEGER NOT NULL REFERENCES son(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES item(id) ON DELETE CASCADE,
      ord     INTEGER NOT NULL DEFAULT 0,
      UNIQUE (son_id, item_id)
    );
    CREATE INDEX idx_son_fichier ON son_fichier(son_id, ord);

    /* Les sons posés sur un plan : un cercle, et ce qui s'y passe quand un
       pion y entre. Ils vivent sur le lieu qui porte la carte, comme les
       lampes, et le suivent quand il est repris dans une autre séance. */
    CREATE TABLE son_zone (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id   INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      son_id     INTEGER REFERENCES son(id) ON DELETE SET NULL,
      nom        TEXT NOT NULL DEFAULT '',
      x          REAL NOT NULL,
      y          REAL NOT NULL,
      rayon      REAL NOT NULL DEFAULT 0.08,
      quand      TEXT NOT NULL DEFAULT 'chaque' CHECK (quand IN ('une', 'chaque', 'proche')),
      par        TEXT NOT NULL DEFAULT 'joueurs' CHECK (par IN ('joueurs', 'pnj', 'tous')),
      temps_mort REAL NOT NULL DEFAULT 10,
      confirmer  INTEGER NOT NULL DEFAULT 0,
      vibrer     TEXT NOT NULL DEFAULT 'lui' CHECK (vibrer IN ('aucun', 'lui', 'tous'))
    );
    CREATE INDEX idx_son_zone_place ON son_zone(place_id, id);
    `
  },
  {
    id: 72,
    sql: `
    /* Un objet posé sur le plan : son point, en fractions de l'image, comme
       les murs. Il ne vaut que pour le lieu où il est rangé — qu'il change de
       lieu ou de mains, le point s'efface. NULL : rangé là, mais nulle part
       de précis. */
    ALTER TABLE objet_placement ADD COLUMN pos_x REAL;
    ALTER TABLE objet_placement ADD COLUMN pos_y REAL;
    CREATE TRIGGER objet_placement_pos_oubliee
      AFTER UPDATE OF port, place_id ON objet_placement
      WHEN NEW.port IS NOT OLD.port OR NEW.place_id IS NOT OLD.place_id
    BEGIN
      UPDATE objet_placement SET pos_x = NULL, pos_y = NULL WHERE id = NEW.id;
    END;
    `
  },
  {
    id: 73,
    sql: `
    /* Un nom pour une porte ou une lampe : « Porte de la cave », « Lustre du
       salon ». NULL : elle s'appelle comme sa nature. Le nom d'une porte
       commence toujours par « Porte » — c'est le dépôt qui y veille. */
    ALTER TABLE ouverture ADD COLUMN nom TEXT;
    ALTER TABLE lumiere ADD COLUMN nom TEXT;
    `
  },
  {
    id: 74,
    sql: `
    /* Le moment où l'on présente les joueurs : le Paravent montre alors leurs
       portraits, et un clic en présente un à l'écran. */
    ALTER TABLE beat ADD COLUMN presenter_joueurs INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 75,
    sql: `
    /* Les autres apparences d'une carte : la même pièce de nuit, en flammes,
       effondrée. Elles appartiennent au lieu qui porte le plan ; ses pièces
       les suivent. Seule l'image change, au même cadrage. */
    CREATE TABLE place_apparence (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      item_id  INTEGER NOT NULL REFERENCES item(id)  ON DELETE CASCADE,
      nom      TEXT NOT NULL,
      ord      INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_place_apparence ON place_apparence(place_id, ord);
    /* Celle qu'on montre ; NULL, la carte elle-même. */
    ALTER TABLE place ADD COLUMN apparence_id INTEGER
      REFERENCES place_apparence(id) ON DELETE SET NULL;
    `
  },
  {
    id: 76,
    sql: `
    /* Les images et vidéos à montrer dans un lieu : le Paravent les range dans
       « À montrer » quand le moment s'y passe. Une même image peut servir à
       plusieurs lieux — c'est une liste, pas le rattachement d'un fichier. */
    CREATE TABLE place_image (
      place_id INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      item_id  INTEGER NOT NULL REFERENCES item(id)  ON DELETE CASCADE,
      ord      INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (place_id, item_id)
    );
    `
  },
  {
    id: 77,
    sql: `
    /* Un inventaire passé à la Pochette : les joueurs n'y piochent pas, ils
       voient les images de ce qu'il tient, dans un onglet à son nom. Chaque
       image versée retient l'inventaire d'où elle vient : c'est ce qui permet
       de la reprendre sans toucher à ce que le MJ a donné par ailleurs. */
    ALTER TABLE inventaire ADD COLUMN en_pochette INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE inventaire ADD COLUMN pochette_onglet_id INTEGER
      REFERENCES pochette_onglet(id) ON DELETE SET NULL;
    ALTER TABLE pochette ADD COLUMN inventaire_id INTEGER
      REFERENCES inventaire(id) ON DELETE CASCADE;
    `
  },
  {
    id: 78,
    sql: `
    /* L'ordre de la pochette, posé par le MJ. Jusqu'ici le dernier donné
       passait en tête, d'après sa date ; on numérote dans cet ordre-là, pour
       que rien ne bouge — et le MJ range ensuite comme il l'entend. */
    UPDATE pochette SET ord = (
      SELECT COUNT(*) FROM pochette p2
       WHERE p2.campaign_id = pochette.campaign_id
         AND (p2.given_at > pochette.given_at
              OR (p2.given_at = pochette.given_at AND p2.id > pochette.id))
    );
    `
  },
  {
    id: 79,
    sql: `
    /* Un scénario se lie, comme une découverte : aux objets qu'il met en jeu,
       aux PNJ qu'il fait intervenir, au moment où il mène. */
    ALTER TABLE lieu_scenario ADD COLUMN beat_id INTEGER REFERENCES beat(id) ON DELETE SET NULL;
    CREATE TABLE lieu_scenario_objet (
      scenario_id INTEGER NOT NULL REFERENCES lieu_scenario(id) ON DELETE CASCADE,
      objet_id    INTEGER NOT NULL REFERENCES objet(id) ON DELETE CASCADE,
      PRIMARY KEY (scenario_id, objet_id)
    );
    CREATE TABLE lieu_scenario_pnj (
      scenario_id  INTEGER NOT NULL REFERENCES lieu_scenario(id) ON DELETE CASCADE,
      character_id INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      PRIMARY KEY (scenario_id, character_id)
    );
    `
  },
  {
    id: 80,
    sql: `
    /* Ce qui peut arriver dans un bâtiment, épinglé à tous ses lieux : ses
       découvertes, déclencheurs et scénarios se montrent aussi sur la fiche
       de chacun de ses niveaux et de ses pièces. */
    ALTER TABLE place ADD COLUMN epingle_arrivees INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 81,
    sql: `
    /* Un scénario joué se coche, comme une découverte trouvée : il se range
       avec les faits, et se masque avec eux. */
    ALTER TABLE lieu_scenario ADD COLUMN fait INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 82,
    sql: `
    /* Ce qui peut arriver ici, posé sur le plan comme un objet : le point où
       ça se passe, en fractions du plan de l'étage. NULL : pas posé. */
    ALTER TABLE lieu_carte ADD COLUMN pos_x REAL;
    ALTER TABLE lieu_carte ADD COLUMN pos_y REAL;
    ALTER TABLE lieu_scenario ADD COLUMN pos_x REAL;
    ALTER TABLE lieu_scenario ADD COLUMN pos_y REAL;
    `
  },
  {
    id: 83,
    sql: `
    /* Le sac a un fond : chaque objet y occupe des places (une par défaut,
       une demie pour une boîte de cachets) ; un sac à dos porté en ajoute. */
    ALTER TABLE objet ADD COLUMN places REAL NOT NULL DEFAULT 1;
    ALTER TABLE objet ADD COLUMN bonus_sac REAL NOT NULL DEFAULT 0;
    `
  },
  {
    id: 84,
    sql: `
    /* Tout se porte : ce qui n'avait aucun endroit du corps se prend en main. */
    UPDATE objet SET emplacements = '["main-g","main-d"]'
     WHERE emplacements IS NULL OR emplacements IN ('', '[]');
    UPDATE objet SET equipable = 1;
    `
  },
  {
    id: 85,
    sql: `
    /* Les mots secrets : ce que le MJ glisse à un seul joueur, sur son
       téléphone, sans que la table le sache.

       Un mot naît **gardé** (envoye_at nul) ou part tout de suite. Gardé, il
       attend sur le moment où il doit partir (beat_id) ; parti, il dit encore
       à quel moment il appartient. lu_at : le premier regard du joueur, la
       seule chose que le MJ ne peut pas voir en se penchant sur la table.

       Un seul sens, du MJ vers le joueur : il n'y a pas de réponse à ranger. */
    CREATE TABLE mot (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      beat_id     INTEGER REFERENCES beat(id) ON DELETE SET NULL,
      player_id   INTEGER NOT NULL REFERENCES player(id) ON DELETE CASCADE,
      texte       TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      envoye_at   TEXT,
      lu_at       TEXT
    );
    CREATE INDEX idx_mot_campagne ON mot(campaign_id, beat_id);
    CREATE INDEX idx_mot_joueur ON mot(player_id, envoye_at);
    `
  },
  {
    id: 86,
    sql: `
    /* Un mot fait vibrer le téléphone, ou arrive en silence : une vibration
       s'entend parfois à toute la table, et c'est au MJ d'en juger. */
    ALTER TABLE mot ADD COLUMN vibre INTEGER NOT NULL DEFAULT 1;
    `
  },
  {
    id: 87,
    sql: `
    /* Un mot pour plusieurs joueurs : un exemplaire chacun — chacun le lit à
       son heure —, réunis par le même lot. Le MJ, lui, n'en voit qu'un. Les
       mots d'avant étaient seuls de leur lot. */
    ALTER TABLE mot ADD COLUMN lot TEXT;
    UPDATE mot SET lot = 'm' || id WHERE lot IS NULL;
    CREATE INDEX idx_mot_lot ON mot(campaign_id, lot);
    `
  },
  {
    id: 88,
    sql: `
    /* Les événements de santé mentale : ce qui, dans une séance, peut faire
       perdre de la raison — son nom, une note, la perte, et si on la tempère
       d'un jet, pour un seul personnage ou pour tous. Chacun appartient à sa
       séance et y garde son rang ; il s'en va avec elle. */
    CREATE TABLE sm_evenement (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      session_id  INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      ord         INTEGER NOT NULL DEFAULT 0,
      nom         TEXT NOT NULL,
      note        TEXT,
      perte       INTEGER NOT NULL,
      jet         INTEGER NOT NULL DEFAULT 1,
      tous        INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_sm_evenement ON sm_evenement(session_id, ord);
    `
  },
  {
    id: 89,
    sql: `
    /* Le surligneur du Paravent : ce que le MJ a marqué « fait » dans ce qu'il
       lit. À part des textes, qui n'en savent rien ; adressé au texte
       propriétaire (cible « item:12:body »), pas à l'endroit où on le lit. */
    CREATE TABLE surlignage (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      cible       TEXT NOT NULL,
      debut       INTEGER NOT NULL,
      fin         INTEGER NOT NULL,
      cite        TEXT NOT NULL
    );
    CREATE INDEX idx_surlignage ON surlignage(campaign_id, cible);
    `
  },
  {
    id: 90,
    sql: `
    /* Un son posé « une seule fois » qui a joué s'en souvient, d'une soirée à
       l'autre : la porte ne grince pas de nouveau parce qu'on a relancé
       l'outil. « Réinitialiser la séance » (case Sons) le réarme. */
    ALTER TABLE son_zone ADD COLUMN joue INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 91,
    sql: `
    /* Un spectateur : un appareil qui suit un joueur sans jouer. Il voit tout
       ce que ce joueur voit, et ne touche à rien — ni jet, ni pion, ni sac. */
    ALTER TABLE mobile_device ADD COLUMN spectateur INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 92,
    sql: `
    /* La couleur d'un onglet de la pochette : la clé d'une teinte des pions
       (« brass », « blood »…), jamais un code — la palette reste maîtresse.
       Nulle : l'onglet n'en a pas. */
    ALTER TABLE pochette_onglet ADD COLUMN couleur TEXT;
    `
  },
  {
    id: 93,
    sql: `
    /* Le nom d'une pièce, écrit sur le plan des joueurs — l'écran de la table
       et les téléphones. Le MJ le montre pièce par pièce ; caché d'office. */
    ALTER TABLE place ADD COLUMN nom_montre INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 94,
    sql: `
    /* La construction des lieux : un plan qu'on construit au lieu de le retracer.

       La construction — sols, murs, ouvertures, meubles, en cases — est la
       seule source de verite d'un lieu bati. Son image et son calque en
       derivent a chaque enregistrement. Une ligne ici : le lieu est bati. */
    CREATE TABLE construction (
      place_id INTEGER PRIMARY KEY REFERENCES place(id) ON DELETE CASCADE,
      data     TEXT NOT NULL,
      maj      TEXT NOT NULL DEFAULT (datetime('now'))
    );

    /* Ce qui vient de la construction s'y retrouve par son id dans la
       construction : on met a jour la meme ligne plutot que d'en recreer
       une, et une porte ouverte, verrouillee ou nommee le reste. NULL : un
       trait trace a la main, que la construction ne touche jamais. */
    ALTER TABLE mur       ADD COLUMN atelier_id TEXT;
    ALTER TABLE ouverture ADD COLUMN atelier_id TEXT;
    `
  }
,
  {
    id: 95,
    sauvegarde: true,
    sql: `
    /* Chaque séance a ses objets. Jusqu'ici les fiches, les familles, les
       inventaires et la pochette valaient pour toute la campagne, et seuls
       les exemplaires vivaient dans une séance : une séance neuve héritait
       de tout. Désormais chacune a les siens, en copies indépendantes, et
       une séance neuve part vide.

       ON DELETE CASCADE : supprimer une séance emporte ce qui lui appartient,
       comme ses exemplaires avant. La répartition des lignes existantes se
       fait à la migration suivante ; l'unicité de la pochette, qui devient
       « par séance », ne peut revenir qu'après elle. */
    ALTER TABLE objet           ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    ALTER TABLE objet_famille   ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    ALTER TABLE inventaire      ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    ALTER TABLE pochette        ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    ALTER TABLE pochette_onglet ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    CREATE INDEX idx_objet_session           ON objet(session_id, ord);
    CREATE INDEX idx_objet_famille_session   ON objet_famille(session_id, ord);
    CREATE INDEX idx_inventaire_session      ON inventaire(session_id, ord);
    CREATE INDEX idx_pochette_session        ON pochette(session_id, onglet_id, ord);
    CREATE INDEX idx_pochette_onglet_session ON pochette_onglet(session_id, ord);
    DROP INDEX idx_pochette_unique;
    `
  }
,
  {
    id: 96,
    sauvegarde: true,
    /* Répartir ce qui était commun : voir repartition.ts. */
    sql: ``,
    run: repartirParSeance
  },
  {
    id: 97,
    /* Deux 97 se sont croisées : celle des outils de chasse (objet.outil,
       objet_placement.pose_par) et celle de l'ambiance des cartes
       (place.ambiance), publiée en 1.16.0. Celle-ci pose ce qui manque ;
       la 101 rattrape l'autre moitié chez qui avait déjà l'une des deux.
       Un objet peut être un outil de chasse ('emf', 'thermometre'… NULL pour
       un objet ordinaire) ; un exemplaire posé dans un lieu garde le
       personnage qui l'y a posé depuis son téléphone. */
    sql: ``,
    run: colonnesCroisees
  },
  {
    id: 98,
    sql: `
    /* Les mots du MJ appartiennent à une séance : le téléphone ne montre que
       ceux de la séance en cours, plus ceux d'une soirée passée. Un mot posé
       sur un moment prend la séance de ce moment ; un mot sans moment, écrit
       avant ce changement, n'en a pas et ne revient plus chez les joueurs. */
    ALTER TABLE mot ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    UPDATE mot SET session_id = (SELECT b.session_id FROM beat b WHERE b.id = mot.beat_id)
     WHERE beat_id IS NOT NULL;
    CREATE INDEX idx_mot_session ON mot(session_id, player_id, envoye_at);
    `
  },
  {
    id: 99,
    sql: `
    /* Les outils qui parlent : ce que le MJ prépare pour une spirit box ou un
       livre (textes, voix), en JSON sur la fiche — recopié avec l'objet quand
       on duplique une séance. Et les textes du tarot, carte par carte, pour
       la séance. */
    ALTER TABLE objet ADD COLUMN parole TEXT;
    CREATE TABLE tarot_texte (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      session_id  INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      arcane      TEXT NOT NULL,
      texte       TEXT NOT NULL,
      ord         INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_tarot_texte ON tarot_texte(session_id, arcane, ord);
    `
  },
  {
    id: 100,
    sql: `
    /* Le carnet des chasseurs : les lignes (indices, entités) appartiennent à
       la campagne ; les marques — entouré, barré — à une séance, un
       personnage et une ligne. Une séance neuve part d'un carnet vierge, et
       retirer une ligne emporte ses marques. */
    CREATE TABLE carnet_element (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      genre       TEXT NOT NULL CHECK (genre IN ('indice', 'entite')),
      nom         TEXT NOT NULL,
      ord         INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX idx_carnet_element ON carnet_element(campaign_id, genre, ord);
    CREATE TABLE carnet_marque (
      session_id   INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      character_id INTEGER NOT NULL REFERENCES character(id) ON DELETE CASCADE,
      element_id   INTEGER NOT NULL REFERENCES carnet_element(id) ON DELETE CASCADE,
      etat         TEXT NOT NULL CHECK (etat IN ('entoure', 'barre')),
      PRIMARY KEY (session_id, character_id, element_id)
    );
    `
  },
  {
    id: 101,
    /* Voir la 97 : l'autre moitié, chez qui n'avait que l'une des deux. */
    sql: ``,
    run: colonnesCroisees
  },
  {
    id: 102,
    sql: `
    /* Le grimoire du MJ, à côté du carnet : l'outil qu'un indice désigne, les
       indices qu'une entité laisse, et les entités choisies pour une séance
       dans « Outils de chasse ». Rien de tout ça ne part vers les téléphones.
       Les indices de départ reçoivent leur outil d'office. */
    ALTER TABLE carnet_element ADD COLUMN outil TEXT;
    UPDATE carnet_element SET outil = CASE nom
        WHEN 'EMF élevé' THEN 'emf'
        WHEN 'Températures glaciales' THEN 'thermometre'
        WHEN 'Spirit Box' THEN 'spirit'
        WHEN 'Planche Ouija' THEN 'planche'
        WHEN 'Écriture automatique' THEN 'livre'
      END
     WHERE genre = 'indice';
    CREATE TABLE carnet_lien (
      entite_id INTEGER NOT NULL REFERENCES carnet_element(id) ON DELETE CASCADE,
      indice_id INTEGER NOT NULL REFERENCES carnet_element(id) ON DELETE CASCADE,
      PRIMARY KEY (entite_id, indice_id)
    );
    CREATE TABLE carnet_choisie (
      session_id INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      entite_id  INTEGER NOT NULL REFERENCES carnet_element(id) ON DELETE CASCADE,
      PRIMARY KEY (session_id, entite_id)
    );
    `
  },
  {
    id: 103,
    /* Les indices de chaque entité, tels que le livre des fantômes les donne
       (voir LIENS_DEPART) — pour les entités qui n'en ont encore aucun. */
    sql: ``,
    run: lierDepuisLeLivre
  },
  {
    id: 104,
    /* Le comportement de chaque entité, une note du MJ — rien ne part vers
       les téléphones. Rempli d'après le livre là où il est encore vide. */
    sql: `ALTER TABLE carnet_element ADD COLUMN comportement TEXT;`,
    run: comportementsDepuisLeLivre
  },
  {
    id: 105,
    sauvegarde: true,
    /* Le mot « atelier » quitte l'outil : ce qui vient de la construction
       d'un plan s'y retrouve désormais par `construction_id`. */
    sql: `
    ALTER TABLE mur       RENAME COLUMN atelier_id TO construction_id;
    ALTER TABLE ouverture RENAME COLUMN atelier_id TO construction_id;
    `
  },
  {
    id: 106,
    /* Le point de départ d'un plan (un seul), et ses passages vers d'autres
       plans : l'escalier caché qui mène au sous-sol. En fractions de la carte,
       comme les pions ; le rond en part de sa largeur, comme un son posé. */
    sql: `
    CREATE TABLE passage (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id      INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      nature        TEXT    NOT NULL CHECK (nature IN ('depart', 'passage')),
      x             REAL    NOT NULL,
      y             REAL    NOT NULL,
      rayon         REAL    NOT NULL DEFAULT 0.04,
      vers_place_id INTEGER REFERENCES place(id) ON DELETE SET NULL,
      question      TEXT    NOT NULL DEFAULT ''
    );
    CREATE INDEX idx_passage_place ON passage(place_id);
    `
  },
  {
    id: 107,
    /* Une image d'illustration sur la fiche d'une lumière et d'un son posé :
       pour le MJ seul, qui reconnaît d'un coup d'œil le lustre ou la radio.
       Prise dans la bibliothèque ; le fichier parti, la fiche la perd. */
    sql: `
    ALTER TABLE lumiere  ADD COLUMN image_item_id INTEGER REFERENCES item(id) ON DELETE SET NULL;
    ALTER TABLE son_zone ADD COLUMN image_item_id INTEGER REFERENCES item(id) ON DELETE SET NULL;
    `
  },
  {
    id: 108,
    /* La même image d'illustration, sur la fiche d'un son de la sonothèque. */
    sql: `ALTER TABLE son ADD COLUMN image_item_id INTEGER REFERENCES item(id) ON DELETE SET NULL;`
  },
  {
    id: 109,
    /* Les empreintes UV : cachées dans un plan, révélées au faisceau d'une
       lampe UV si le MJ le veut (floues ou nettes), puis photographiées dans
       la pochette — `photo`, leur numéro dans la séance ; `pochette_item_id`,
       l'image déjà transposée, pour ne pas la mettre deux fois. */
    sql: `
    CREATE TABLE empreinte (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      place_id         INTEGER NOT NULL REFERENCES place(id) ON DELETE CASCADE,
      x                REAL    NOT NULL,
      y                REAL    NOT NULL,
      image_item_id    INTEGER REFERENCES item(id) ON DELETE SET NULL,
      etat             TEXT    NOT NULL DEFAULT 'cache' CHECK (etat IN ('cache', 'flou', 'net')),
      photo            INTEGER,
      pochette_item_id INTEGER REFERENCES item(id) ON DELETE SET NULL
    );
    CREATE INDEX idx_empreinte_place ON empreinte(place_id);
    `
  },
  {
    id: 110,
    sauvegarde: true,
    /* Les documents annexes passent à la séance : les règles de la scierie
       n'ont rien à faire sous la main à la maison pleureuse. Une séance neuve
       part vide, comme ses objets et sa pochette.

       Jusqu'ici la liste valait pour toute la campagne : chaque séance
       existante en reçoit sa copie, pour que rien ne disparaisse. Une
       campagne sans séance garde ses lignes sans séance ; sa première les
       adoptera (adopterCommuns). */
    sql: `
    DROP INDEX idx_annexe_item;
    DROP INDEX idx_annexe_ord;
    ALTER TABLE annexe ADD COLUMN session_id INTEGER REFERENCES game_session(id) ON DELETE CASCADE;
    INSERT INTO annexe (campaign_id, item_id, ord, session_id)
      SELECT a.campaign_id, a.item_id, a.ord, s.id
        FROM annexe a JOIN game_session s ON s.campaign_id = a.campaign_id
       WHERE a.session_id IS NULL;
    DELETE FROM annexe
     WHERE session_id IS NULL
       AND EXISTS (SELECT 1 FROM game_session s WHERE s.campaign_id = annexe.campaign_id);
    CREATE UNIQUE INDEX idx_annexe_item ON annexe(session_id, item_id);
    CREATE INDEX idx_annexe_ord ON annexe(session_id, ord);
    `
  },
  {
    id: 111,
    /* La démarche d'un pion — les pas qu'on entend quand il marche. Sur la
       fiche du personnage, pour qu'elle le suive de lieu en lieu ; sur le
       pion, pour celui qui n'a pas de fiche. Vide : la démarche normale. */
    sql: `
    ALTER TABLE character ADD COLUMN pas TEXT;
    ALTER TABLE pion ADD COLUMN pas TEXT;
    `
  },
  {
    id: 112,
    /* Le mur à abattre : une ouverture de la construction qui reste un mur
       tant qu'on ne l'a pas ouverte. breche : l'image du mur à terre et sa
       place sur la carte (JSON : rel, x, y, w, h en fractions), dessinée à
       l'enregistrement du plan. */
    sql: `
    ALTER TABLE ouverture ADD COLUMN mur_porte INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE ouverture ADD COLUMN breche TEXT;
    `
  },
  {
    id: 113,
    /* Le nom d'une pièce écrit en long, tourné d'un quart de tour : un couloir
       étroit le tient debout. Sur tous les plans, celui du MJ comme ceux des
       joueurs. */
    sql: `
    ALTER TABLE place ADD COLUMN nom_vertical INTEGER NOT NULL DEFAULT 0;
    `
  },
  {
    id: 114,
    sql: `
    /* Les tables de dés du Paravent. Les types d'effets appartiennent à la
       campagne : un « Choc » veut dire la même chose d'une séance à l'autre.
       Groupes, tables et tirages appartiennent à leur séance et s'en vont
       avec elle. Les lignes d'une table (plage, titre, description, effets)
       vivent en JSON dans la table ; sortis : les lignes déjà sorties, pour
       « Pas deux fois le même ». Un tirage garde le nom de sa table, qu'on la
       supprime ou non. */
    CREATE TABLE effet_type (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      ord         INTEGER NOT NULL DEFAULT 0,
      nom         TEXT NOT NULL,
      couleur     TEXT NOT NULL DEFAULT 'gris',
      prefixe     INTEGER NOT NULL DEFAULT 1,
      explication TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE de_groupe (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      session_id  INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      ord         INTEGER NOT NULL DEFAULT 0,
      nom         TEXT NOT NULL
    );
    CREATE INDEX idx_de_groupe ON de_groupe(session_id, ord);
    CREATE TABLE de_table (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaign(id) ON DELETE CASCADE,
      session_id  INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      groupe_id   INTEGER NOT NULL REFERENCES de_groupe(id) ON DELETE CASCADE,
      ord         INTEGER NOT NULL DEFAULT 0,
      nom         TEXT NOT NULL,
      note        TEXT NOT NULL DEFAULT '',
      faces       INTEGER NOT NULL DEFAULT 20,
      lignes      TEXT NOT NULL DEFAULT '[]',
      sortis      TEXT NOT NULL DEFAULT '[]'
    );
    CREATE INDEX idx_de_table ON de_table(groupe_id, ord);
    CREATE INDEX idx_de_table_session ON de_table(session_id);
    CREATE TABLE de_tirage (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id  INTEGER NOT NULL REFERENCES game_session(id) ON DELETE CASCADE,
      table_id    INTEGER REFERENCES de_table(id) ON DELETE SET NULL,
      table_nom   TEXT NOT NULL,
      n           INTEGER NOT NULL,
      titre       TEXT NOT NULL,
      at          TEXT NOT NULL
    );
    CREATE INDEX idx_de_tirage ON de_tirage(session_id, id);
    `
  },
  {
    /*
     * La fiche de campagne, figée par séance. Changer la liste des
     * caractéristiques (ou des jauges, des compétences, des règles) vaut pour
     * la séance ouverte et les suivantes ; les séances d'avant gardent la leur,
     * telle qu'elle était. NULL : la séance suit la fiche de la campagne.
     */
    id: 115,
    sql: `ALTER TABLE game_session ADD COLUMN sheet_spec TEXT;`
  },
  {
    /*
     * Les jets du MJ, lancés depuis le Paravent : au journal comme les autres,
     * mais jamais dans les statistiques.
     */
    id: 116,
    sql: `ALTER TABLE roll ADD COLUMN mj INTEGER NOT NULL DEFAULT 0;`
  },
  {
    /*
     * La compétence qu'un jet a utilisée : les utilisations par séance se
     * comptent sur elle, et un renommage de la compétence ne casse pas le compte.
     */
    id: 117,
    sql: `ALTER TABLE roll ADD COLUMN skill_key TEXT;
          CREATE INDEX idx_roll_skill ON roll(session_id, character_id, skill_key);`
  },
  {
    /*
     * Le décor des dés d'un joueur : « nuit/celeste/or » (voir decorDes.ts).
     * NULL : le dé uni, comme avant.
     */
    id: 118,
    sql: `ALTER TABLE player ADD COLUMN de_decor TEXT;`
  },
  {
    /*
     * Le meuble du plan où se trouve un inventaire (le camion garé) : on n'y
     * pioche que le pion à côté. C'est l'identifiant de l'objet dans la
     * construction, que les copies d'un lieu gardent. NULL : accessible partout.
     */
    id: 119,
    sql: `ALTER TABLE inventaire ADD COLUMN meuble_id TEXT;`
  },
  {
    /*
     * Les favoris de la pochette : chaque joueur met une étoile aux documents
     * qu'il veut retrouver. Une ligne par joueur, comme pour la lecture.
     */
    id: 120,
    sql: `
    CREATE TABLE pochette_favori (
      pochette_id INTEGER NOT NULL REFERENCES pochette(id) ON DELETE CASCADE,
      player_id   INTEGER NOT NULL REFERENCES player(id) ON DELETE CASCADE,
      PRIMARY KEY (pochette_id, player_id)
    );
    `
  },
  {
    /*
     * L'utilisation d'une compétence que le MJ a rendue : le jet reste au
     * journal et dans les statistiques, il ne compte plus dans la limite.
     */
    id: 121,
    sql: `ALTER TABLE roll ADD COLUMN usage_rendu INTEGER NOT NULL DEFAULT 0;`
  },
  {
    /* L'orientation d'une empreinte UV sur le plan, en degrés, sens horaire. */
    id: 122,
    sql: `ALTER TABLE empreinte ADD COLUMN rotation REAL NOT NULL DEFAULT 0;`
  },
  {
    /* Une empreinte UV retournée : une main gauche devient une main droite. */
    id: 123,
    sql: `ALTER TABLE empreinte ADD COLUMN miroir INTEGER NOT NULL DEFAULT 0;`
  },
  {
    /*
     * Un document que les joueurs ont dès le départ : réinitialiser la séance
     * ou la dupliquer le laisse montré, au lieu de le remettre en réserve.
     */
    id: 124,
    sql: `ALTER TABLE pochette ADD COLUMN par_defaut INTEGER NOT NULL DEFAULT 0;`
  },
  {
    /*
     * Un meuble à fouiller : un inventaire relié au plan, que les joueurs
     * demandent à fouiller. Fermé, il attend ; `ouvert`, le MJ a dit oui.
     */
    id: 125,
    sql: `ALTER TABLE inventaire ADD COLUMN a_fouiller INTEGER NOT NULL DEFAULT 0;`
  }
]
