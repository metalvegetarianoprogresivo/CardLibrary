export const initialSchema = `
CREATE TABLE folders (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL CHECK (length(trim(name)) > 0),
  place       TEXT,
  parent_id   INTEGER REFERENCES folders(id) ON DELETE RESTRICT,
  created_at  TEXT NOT NULL
);

CREATE INDEX idx_folders_parent ON folders(parent_id);

CREATE TABLE cards (
  id                  INTEGER PRIMARY KEY,
  game                TEXT NOT NULL CHECK (game IN ('mtg', 'pokemon', 'otro')),
  name                TEXT NOT NULL CHECK (length(trim(name)) > 0),
  name_en             TEXT,
  set_name            TEXT,
  set_code            TEXT,
  number              TEXT,
  rarity              TEXT,
  type                TEXT,
  lang                TEXT,
  finish              TEXT NOT NULL DEFAULT 'Normal'
                      CHECK (finish IN ('Normal', 'Foil', 'Reverse holo', 'Holo', 'Otro')),
  condition           TEXT NOT NULL DEFAULT 'NM'
                      CHECK (condition IN ('NM', 'LP', 'MP', 'HP', 'DMG')),
  qty                 INTEGER NOT NULL DEFAULT 1 CHECK (qty >= 1),
  folder_id           INTEGER REFERENCES folders(id) ON DELETE RESTRICT,
  position            TEXT,
  image_path          TEXT,
  official_image_url  TEXT,
  external_id         TEXT,
  price_ref           REAL,
  price_currency      TEXT,
  price_updated_at    TEXT,
  notes               TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE INDEX idx_cards_folder ON cards(folder_id);
CREATE INDEX idx_cards_game ON cards(game);
CREATE INDEX idx_cards_image_path ON cards(image_path);
CREATE INDEX idx_cards_identity
  ON cards(game, name, set_code, number, lang, finish, condition, folder_id, position);
`
