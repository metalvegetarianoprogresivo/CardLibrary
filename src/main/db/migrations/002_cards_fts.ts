export const cardsFts = `
CREATE VIRTUAL TABLE cards_fts USING fts5(
  name, name_en, set_name, set_code, number, rarity, position,
  content = 'cards',
  content_rowid = 'id',
  tokenize = 'unicode61 remove_diacritics 2',
  prefix = '2 3'
);

CREATE TRIGGER cards_fts_ai AFTER INSERT ON cards BEGIN
  INSERT INTO cards_fts(rowid, name, name_en, set_name, set_code, number, rarity, position)
  VALUES (new.id, new.name, new.name_en, new.set_name, new.set_code, new.number, new.rarity, new.position);
END;

CREATE TRIGGER cards_fts_ad AFTER DELETE ON cards BEGIN
  INSERT INTO cards_fts(cards_fts, rowid, name, name_en, set_name, set_code, number, rarity, position)
  VALUES ('delete', old.id, old.name, old.name_en, old.set_name, old.set_code, old.number, old.rarity, old.position);
END;

CREATE TRIGGER cards_fts_au AFTER UPDATE OF name, name_en, set_name, set_code, number, rarity, position ON cards BEGIN
  INSERT INTO cards_fts(cards_fts, rowid, name, name_en, set_name, set_code, number, rarity, position)
  VALUES ('delete', old.id, old.name, old.name_en, old.set_name, old.set_code, old.number, old.rarity, old.position);
  INSERT INTO cards_fts(rowid, name, name_en, set_name, set_code, number, rarity, position)
  VALUES (new.id, new.name, new.name_en, new.set_name, new.set_code, new.number, new.rarity, new.position);
END;
`
