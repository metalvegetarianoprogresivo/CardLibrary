export const PAGES = [
  { id: 'coleccion', label: 'Colección' },
  { id: 'escanear', label: 'Escanear' },
  { id: 'carpetas', label: 'Carpetas' },
  { id: 'respaldo', label: 'Respaldo' },
  { id: 'ajustes', label: 'Ajustes' }
] as const

export type PageId = (typeof PAGES)[number]['id']
