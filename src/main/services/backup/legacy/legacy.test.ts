import { describe, expect, it } from 'vitest'
import { AppError } from '../../../../shared/result'
import { listCards } from '../../../db/cards'
import { openDatabase } from '../../../db/database'
import { createFolder, listFolders } from '../../../db/folders'
import { detectAndMapLegacyCsv } from './detect'
import { importLegacyCsv } from './import'
import { isArchidektCsv } from './archidekt'
import { isMoxfieldCsv } from './moxfield'
import { mapCondition, mapFinish, mapLanguage } from './map'

const MOXFIELD_CSV = `Count,Tradelist Count,Name,Edition,Condition,Language,Foil,Tags,Last Modified,Collector Number,Alter,Proxy,Purchase Price
"2","0","Lightning Bolt","m10","Near Mint","English","foil","binder","2025-11-10 00:02:54.783000","146","False","False","1.25"
"1","1","Fake Proxy","lea","NM","en","","","2025-11-10 00:02:54.783000","1","False","True",""
`

const ARCHIDEKT_CSV = `Quantity,Name,Finish,Condition,Date Added,Language,Purchase Price,Tags,Edition Name,Edition Code,Multiverse Id,Scryfall ID,MTGO ID,Collector Number
4,Sol Ring,Foil,NM,2024-01-01,English,2.5,box,Commander 2011,cmd,123,aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee,45,1
1,Counterspell,Normal,LP,2024-01-02,Japanese,,,"Commander Legends",cmr,,bbbbbbbb-bbbb-cccc-dddd-eeeeeeeeeeee,,75
`

describe('legacy CSV detection', () => {
  it('detects Moxfield vs Archidekt headers', () => {
    expect(
      isMoxfieldCsv([
        'Count',
        'Tradelist Count',
        'Name',
        'Edition',
        'Collector Number',
        'Purchase Price'
      ])
    ).toBe(true)
    expect(
      isArchidektCsv([
        'Quantity',
        'Name',
        'Finish',
        'Edition Code',
        'Scryfall ID',
        'Collector Number'
      ])
    ).toBe(true)
    expect(isArchidektCsv(['Count', 'Tradelist Count', 'Name', 'Edition'])).toBe(false)
  })

  it('maps finish, condition and language helpers', () => {
    expect(mapFinish('foil', 'moxfield')).toBe('Foil')
    expect(mapFinish('etched', 'archidekt')).toBe('Otro')
    expect(mapCondition('Heavily Played')).toBe('HP')
    expect(mapLanguage('Japanese')).toBe('ja')
  })

  it('rejects unknown CSV headers', () => {
    expect(() => detectAndMapLegacyCsv('Foo,Bar\n1,2\n')).toThrow(AppError)
  })
})

describe('importLegacyCsv', () => {
  it('imports Moxfield rows and skips proxies', () => {
    const db = openDatabase(':memory:')
    const result = importLegacyCsv(db, MOXFIELD_CSV, 'merge', 'mox.csv')
    expect(result.source).toBe('moxfield')
    expect(result.cardsCreated).toBe(1)
    expect(result.cardsSkipped).toBe(1)
    const card = listCards(db)[0]!
    expect(card).toMatchObject({
      game: 'mtg',
      name: 'Lightning Bolt',
      set_code: 'm10',
      number: '146',
      finish: 'Foil',
      condition: 'NM',
      lang: 'en',
      qty: 2,
      price_ref: 1.25,
      image_path: null
    })
  })

  it('imports Archidekt rows with scryfall external_id', () => {
    const db = openDatabase(':memory:')
    const result = importLegacyCsv(db, ARCHIDEKT_CSV, 'merge', 'arch.csv')
    expect(result.source).toBe('archidekt')
    expect(result.cardsCreated).toBe(2)
    const cards = listCards(db).sort((a, b) => a.name.localeCompare(b.name))
    expect(cards[1]).toMatchObject({
      name: 'Sol Ring',
      finish: 'Foil',
      external_id: 'scryfall:aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      set_code: 'cmd',
      qty: 4
    })
    expect(cards[0]).toMatchObject({ name: 'Counterspell', lang: 'ja', condition: 'LP' })
  })

  it('merges quantities on a second import', () => {
    const db = openDatabase(':memory:')
    importLegacyCsv(db, MOXFIELD_CSV, 'merge', 'a.csv')
    const second = importLegacyCsv(db, MOXFIELD_CSV, 'merge', 'b.csv')
    expect(second.cardsMerged).toBe(1)
    expect(listCards(db)[0]!.qty).toBe(4)
  })

  it('replace wipes existing inventory', () => {
    const db = openDatabase(':memory:')
    createFolder(db, { name: 'Old', place: null, parent_id: null })
    importLegacyCsv(db, ARCHIDEKT_CSV, 'replace', 'arch.csv')
    expect(listFolders(db)).toHaveLength(0)
    expect(listCards(db)).toHaveLength(2)
  })
})
