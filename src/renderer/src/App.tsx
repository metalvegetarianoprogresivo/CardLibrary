import { useCallback, useState } from 'react'
import styles from './App.module.css'
import { ConfirmDialog } from './components/ConfirmDialog'
import { Nav } from './components/Nav'
import { Ajustes } from './pages/Ajustes/Ajustes'
import { Carpetas } from './pages/Carpetas/Carpetas'
import { Coleccion } from './pages/Coleccion/Coleccion'
import { Escanear } from './pages/Escanear/Escanear'
import { Respaldo } from './pages/Respaldo/Respaldo'
import type { PageId } from './pages'

export function App() {
  const [page, setPage] = useState<PageId>('coleccion')
  const [scanDirty, setScanDirty] = useState(false)
  const [pendingPage, setPendingPage] = useState<PageId | null>(null)

  const navigate = useCallback(
    (target: PageId) => {
      if (target === page) return
      if (page === 'escanear' && scanDirty) {
        setPendingPage(target)
        return
      }
      setPage(target)
    },
    [page, scanDirty]
  )

  function renderPage() {
    switch (page) {
      case 'coleccion':
        return <Coleccion />
      case 'escanear':
        return <Escanear onNavigate={navigate} onDirtyChange={setScanDirty} />
      case 'carpetas':
        return <Carpetas />
      case 'respaldo':
        return <Respaldo />
      case 'ajustes':
        return <Ajustes />
    }
  }

  return (
    <div className={styles.shell}>
      <Nav current={page} onNavigate={navigate} />
      <main className={styles.content}>{renderPage()}</main>
      {pendingPage ? (
        <ConfirmDialog
          title="¿Descartar la captura?"
          message="La carta que estás revisando todavía no se guardó. Si sales de Escanear se perderá."
          confirmLabel="Descartar y salir"
          cancelLabel="Seguir aquí"
          onConfirm={() => {
            setScanDirty(false)
            setPage(pendingPage)
            setPendingPage(null)
          }}
          onCancel={() => setPendingPage(null)}
        />
      ) : null}
    </div>
  )
}
