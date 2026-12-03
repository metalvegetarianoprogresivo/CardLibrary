import { describe, expect, it } from 'vitest'
import { headerIndexMap, parseCsv, parseCsvLine } from './csv-parse'

describe('parseCsv', () => {
  it('parses quoted commas and doubled quotes', () => {
    const table = parseCsv('Name,Qty\n"Bolt, the","2"\n"Say ""Hi""",1\n')
    expect(table.headers).toEqual(['Name', 'Qty'])
    expect(table.rows).toEqual([
      ['Bolt, the', '2'],
      ['Say "Hi"', '1']
    ])
  })

  it('strips a leading sep=, line', () => {
    const table = parseCsv('sep=,\nA,B\n1,2\n')
    expect(table.headers).toEqual(['A', 'B'])
    expect(table.rows).toEqual([['1', '2']])
  })

  it('parses a single line with embedded commas', () => {
    expect(parseCsvLine('a,"b,c",d')).toEqual(['a', 'b,c', 'd'])
  })

  it('builds a case-insensitive header index', () => {
    const map = headerIndexMap(['Count', 'Name'])
    expect(map.get('count')).toBe(0)
    expect(map.get('name')).toBe(1)
  })
})
