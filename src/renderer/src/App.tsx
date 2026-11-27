import { useState } from 'react'
import styles from './App.module.css'
import { Nav } from './components/Nav'
import { Ajustes } from './pages/Ajustes/Ajustes'
import { Carpetas } from './pages/Carpetas/Carpetas'
import { Coleccion } from './pages/Coleccion/Coleccion'
import { Escanear } from './pages/Escanear/Escanear'
import { Respaldo } from './pages/Respaldo/Respaldo'
import type { PageId } from './pages'

function renderPage(page: PageId) {
  switch (page) {
    case 'coleccion':
      return <Coleccion />
    case 'escanear':
      return <Escanear />
    case 'carpetas':
      return <Carpetas />
    case 'respaldo':
      return <Respaldo />
    case 'ajustes':
      return <Ajustes />
  }
}

export function App() {
  const [page, setPage] = useState<PageId>('coleccion')

  return (
    <div className={styles.shell}>
      <Nav current={page} onNavigate={setPage} />
      <main className={styles.content}>{renderPage(page)}</main>
    </div>
  )
}
