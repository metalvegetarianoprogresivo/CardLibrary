import { createCard } from '../src/main/db/cards'
import type { Db } from '../src/main/db/database'
import { createFolder } from '../src/main/db/folders'
import type { CardCreateRequest } from '../src/shared/schemas'

interface FolderSeed {
  key: string
  name: string
  place?: string
  parent?: string
}

const FOLDERS: FolderSeed[] = [
  { key: 'binder-magic', name: 'Binder Magic', place: 'Estante 2, segundo nivel' },
  { key: 'magic-p1', name: 'Página 1', parent: 'binder-magic' },
  { key: 'magic-p2', name: 'Página 2', parent: 'binder-magic' },
  { key: 'caja-pokemon', name: 'Caja Pokémon', place: 'Closet del cuarto' },
  { key: 'pokemon-fuego', name: 'Divisor Fuego', parent: 'caja-pokemon' },
  { key: 'pokemon-electrico', name: 'Divisor Eléctrico', parent: 'caja-pokemon' },
  { key: 'mazo-rojo', name: 'Mazo Rojo', place: 'Mochila' }
]

type CardSeed = CardCreateRequest & { folder?: string }

const CARDS: CardSeed[] = [
  {
    game: 'mtg',
    name: 'Lightning Bolt',
    name_en: 'Lightning Bolt',
    set_name: 'Alpha',
    set_code: 'LEA',
    number: '161',
    rarity: 'Common',
    lang: 'en',
    qty: 2,
    folder: 'magic-p1',
    position: 'Casilla 3'
  },
  {
    game: 'mtg',
    name: 'Rayo',
    name_en: 'Lightning Bolt',
    set_name: 'Magic 2011',
    set_code: 'M11',
    number: '149',
    rarity: 'Common',
    lang: 'es',
    folder: 'mazo-rojo'
  },
  {
    game: 'mtg',
    name: 'Lightning Helix',
    set_name: 'Ravnica: City of Guilds',
    set_code: 'RAV',
    number: '213',
    rarity: 'Uncommon',
    lang: 'en',
    finish: 'Foil',
    condition: 'LP',
    folder: 'magic-p2',
    position: 'Casilla 1'
  },
  {
    game: 'mtg',
    name: 'Jace, el Escultor Mental',
    name_en: 'Jace, the Mind Sculptor',
    set_name: 'Worldwake',
    set_code: 'WWK',
    number: '31',
    rarity: 'Mythic Rare',
    lang: 'es',
    condition: 'NM',
    folder: 'magic-p1',
    position: 'Casilla 9'
  },
  {
    game: 'mtg',
    name: 'Llamarada Ígnea',
    set_name: 'Commander Legends',
    set_code: 'CMR',
    number: '12',
    rarity: 'Rare',
    lang: 'es',
    qty: 3
  },
  {
    game: 'pokemon',
    name: 'Charizard',
    set_name: 'Base Set',
    set_code: 'BS',
    number: '4',
    rarity: 'Rare Holo',
    lang: 'en',
    finish: 'Holo',
    condition: 'MP',
    folder: 'pokemon-fuego',
    position: 'Frente'
  },
  {
    game: 'pokemon',
    name: 'Charmander',
    set_name: 'Base Set',
    set_code: 'BS',
    number: '46',
    rarity: 'Common',
    lang: 'en',
    qty: 4,
    folder: 'pokemon-fuego'
  },
  {
    game: 'pokemon',
    name: 'Pikachu',
    set_name: 'Jungle',
    set_code: 'JU',
    number: '60',
    rarity: 'Common',
    lang: 'es',
    finish: 'Reverse holo',
    folder: 'pokemon-electrico'
  },
  {
    game: 'pokemon',
    name: 'Entrenador Pokémon',
    name_en: 'Pokémon Trainer',
    set_name: 'Escarlata y Púrpura',
    set_code: 'SVI',
    number: '185',
    rarity: 'Uncommon',
    lang: 'es',
    folder: 'caja-pokemon'
  },
  {
    game: 'pokemon',
    name: 'Eevee',
    name_en: 'Eevee',
    set_name: 'Evoluciones en Paldea',
    set_code: 'PAL',
    number: '167',
    rarity: 'Common',
    lang: 'es',
    qty: 2
  },
  {
    game: 'otro',
    name: 'Blue-Eyes White Dragon',
    set_name: 'Legend of Blue Eyes',
    set_code: 'LOB',
    number: '001',
    rarity: 'Ultra Rare',
    lang: 'en',
    notes: 'Carta de otro juego de ejemplo'
  }
]

export interface SeedSummary {
  folders: number
  cards: number
}

/** Inserts sample folders and cards for both games. Call only on an empty database. */
export function seedDatabase(db: Db): SeedSummary {
  const run = db.transaction((): SeedSummary => {
    const folderIds = new Map<string, number>()
    for (const folder of FOLDERS) {
      const created = createFolder(db, {
        name: folder.name,
        place: folder.place ?? null,
        parent_id: folder.parent ? (folderIds.get(folder.parent) ?? null) : null
      })
      folderIds.set(folder.key, created.id)
    }

    for (const { folder, ...card } of CARDS) {
      createCard(db, { ...card, folder_id: folder ? (folderIds.get(folder) ?? null) : null })
    }

    return { folders: FOLDERS.length, cards: CARDS.length }
  })
  return run()
}
