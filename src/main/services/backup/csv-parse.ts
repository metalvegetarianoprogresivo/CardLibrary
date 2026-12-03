/**
 * Minimal RFC 4180-style CSV parser for legacy collection exports.
 * Handles quoted fields, doubled quotes, commas, and CRLF/LF.
 */

export type CsvTable = {
  headers: string[]
  rows: string[][]
}

function normalizeNewlines(raw: string): string {
  return raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

/** Parses a full CSV string into headers + data rows (no header in `rows`). */
export function parseCsv(raw: string): CsvTable {
  const text = normalizeNewlines(raw)
  const lines = splitCsvLines(text)
  const usable = lines.filter((line, index) => {
    const trimmed = line.trim()
    if (trimmed === '') return false
    // Dragon Shield / Excel locale hint; ignore if present as first non-empty line.
    if (index === 0 && /^sep\s*=/i.test(trimmed)) return false
    return true
  })
  if (usable.length === 0) {
    return { headers: [], rows: [] }
  }

  const parsedLines = usable.map((line) => parseCsvLine(line))
  const headers = parsedLines[0]!.map((h) => h.trim())
  const rows = parsedLines.slice(1).filter((row) => row.some((cell) => cell.trim() !== ''))
  return { headers, rows }
}

/** Split on newlines that are not inside quotes. */
function splitCsvLines(text: string): string[] {
  const lines: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (ch === '"') {
      inQuotes = !inQuotes
      current += ch
      continue
    }
    if (ch === '\n' && !inQuotes) {
      lines.push(current)
      current = ''
      continue
    }
    current += ch
  }
  if (current.length > 0 || text.endsWith('\n')) lines.push(current)
  return lines
}

export function parseCsvLine(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        current += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
      continue
    }
    if (ch === ',') {
      cells.push(current)
      current = ''
      continue
    }
    current += ch
  }
  cells.push(current)
  return cells
}

/** Case-insensitive header → column index map (first wins). */
export function headerIndexMap(headers: string[]): Map<string, number> {
  const map = new Map<string, number>()
  headers.forEach((header, index) => {
    const key = header.trim().toLowerCase()
    if (key && !map.has(key)) map.set(key, index)
  })
  return map
}

export function cellAt(row: string[], index: number | undefined): string {
  if (index === undefined) return ''
  return (row[index] ?? '').trim()
}
