import type { ReactNode } from 'react'
import styles from './Notice.module.css'

interface NoticeProps {
  tone?: 'info' | 'error' | 'success' | 'warning'
  title?: string
  children?: ReactNode
}

export function Notice({ tone = 'info', title, children }: NoticeProps) {
  return (
    <div
      className={`${styles.notice} ${styles[tone]}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {title ? <strong className={styles.title}>{title}</strong> : null}
      {children}
    </div>
  )
}
