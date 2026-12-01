import type { Folder } from '@shared/schemas'
import { useMemo } from 'react'
import { folderOptions } from '../folders/folderPath'
import styles from './FolderPicker.module.css'

interface FolderPickerProps {
  folders: readonly Folder[]
  value: number | null
  onChange: (folderId: number | null) => void
  /** When true, includes a null option (Sin carpeta / Raíz). */
  allowNone?: boolean
  noneLabel?: string
  excludeIds?: ReadonlySet<number>
  disabled?: boolean
  id?: string
  className?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

export function FolderPicker({
  folders,
  value,
  onChange,
  allowNone = true,
  noneLabel = 'Sin carpeta',
  excludeIds,
  disabled,
  id,
  className,
  ...aria
}: FolderPickerProps) {
  const options = useMemo(() => folderOptions(folders, excludeIds), [folders, excludeIds])

  return (
    <select
      id={id}
      className={[styles.select, className].filter(Boolean).join(' ')}
      disabled={disabled}
      value={value === null ? '' : String(value)}
      aria-label={aria['aria-label']}
      aria-invalid={aria['aria-invalid']}
      aria-describedby={aria['aria-describedby']}
      onChange={(event) => {
        const next = event.target.value
        onChange(next === '' ? null : Number(next))
      }}
    >
      {allowNone ? <option value="">{noneLabel}</option> : null}
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
