import styles from './Nav.module.css'
import { PAGES } from '../pages'
import type { PageId } from '../pages'

interface NavProps {
  current: PageId
  onNavigate: (page: PageId) => void
}

export function Nav({ current, onNavigate }: NavProps) {
  return (
    <nav className={styles.nav} aria-label="Navegación principal">
      <div className={styles.brand}>Card Inventory</div>
      <ul className={styles.list}>
        {PAGES.map((page) => (
          <li key={page.id}>
            <button
              type="button"
              className={page.id === current ? `${styles.item} ${styles.active}` : styles.item}
              aria-current={page.id === current ? 'page' : undefined}
              onClick={() => onNavigate(page.id)}
            >
              {page.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
