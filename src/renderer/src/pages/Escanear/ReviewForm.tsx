import { CONDITIONS, FINISHES, PROVIDER_LABELS } from '@shared/schemas'
import type { Folder } from '@shared/schemas'
import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { buildFolderPaths } from '../Coleccion/folderPath'
import { isHighlighted } from './formModel'
import type { FormField } from './formModel'
import styles from './ReviewForm.module.css'
import type { ScanState } from './scanFlow'

const GAME_OPTIONS = [
  ['mtg', 'Magic: The Gathering'],
  ['pokemon', 'Pokémon'],
  ['otro', 'Otro']
] as const

interface ReviewFormProps {
  state: ScanState
  folders: readonly Folder[]
  saving: boolean
  continuous: boolean
  panel?: ReactNode
  onEdit: (field: FormField, value: string) => void
  onSave: (another: boolean) => void
  onDiscard: () => void
}

export function ReviewForm({
  state,
  folders,
  saving,
  continuous,
  panel,
  onEdit,
  onSave,
  onDiscard
}: ReviewFormProps) {
  const { form, errors, uncertain, source } = state

  const folderOptions = useMemo(() => {
    const paths = buildFolderPaths(folders)
    return folders
      .map((folder) => ({ id: folder.id, label: paths.get(folder.id) ?? folder.name }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es'))
  }, [folders])

  function field(
    name: FormField,
    label: string,
    control: (props: ControlProps) => ReactNode,
    extra?: ReactNode
  ) {
    const error = errors[name]
    const highlighted = isHighlighted(name, uncertain)
    const id = `scan-${name}`
    const updated = state.updated.includes(name)
    const describedBy = [
      error ? `${id}-error` : null,
      highlighted ? `${id}-uncertain` : null,
      updated && !highlighted ? `${id}-updated` : null
    ]
      .filter(Boolean)
      .join(' ')
    const fieldClass = highlighted
      ? `${styles.field} ${styles.uncertain}`
      : updated
        ? `${styles.field} ${styles.updated}`
        : styles.field
    return (
      <div className={fieldClass}>
        <label htmlFor={id} className={styles.label}>
          {label}
          {extra}
        </label>
        {control({
          id,
          value: form[name],
          'aria-invalid': error ? true : undefined,
          'aria-describedby': describedBy || undefined,
          disabled: saving,
          onChange: (value) => onEdit(name, value)
        })}
        {highlighted ? (
          <p id={`${id}-uncertain`} className={styles.hint} data-testid={`uncertain-${name}`}>
            El modelo no está seguro de este dato. Verifícalo.
          </p>
        ) : null}
        {updated && !highlighted ? (
          <p id={`${id}-updated`} className={styles.hint} data-testid={`updated-${name}`}>
            Actualizado desde el catálogo.
          </p>
        ) : null}
        {error ? (
          <p id={`${id}-error`} className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    )
  }

  const text = (props: ControlProps) => (
    <input
      id={props.id}
      className={styles.input}
      type="text"
      value={props.value}
      disabled={props.disabled}
      aria-invalid={props['aria-invalid']}
      aria-describedby={props['aria-describedby']}
      onChange={(event) => props.onChange(event.target.value)}
    />
  )

  const select = (options: readonly (readonly [string, string])[], blank?: string) =>
    function Select(props: ControlProps) {
      return (
        <select
          id={props.id}
          className={styles.input}
          value={props.value}
          disabled={props.disabled}
          aria-invalid={props['aria-invalid']}
          aria-describedby={props['aria-describedby']}
          onChange={(event) => props.onChange(event.target.value)}
        >
          {blank !== undefined ? <option value="">{blank}</option> : null}
          {options.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      )
    }

  const folderControl = select(
    folderOptions.map((option) => [String(option.id), option.label] as const),
    'Sin carpeta'
  )

  return (
    <form
      className={styles.form}
      aria-label="Revisar carta"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(false)
      }}
      noValidate
    >
      {panel}

      {source ? (
        <p className={styles.source} data-testid="suggestion-source">
          Sugerido por {PROVIDER_LABELS[source.provider]} · {source.model}
        </p>
      ) : (
        <p className={styles.source}>Entrada manual: completa los datos de la carta.</p>
      )}

      {state.lowConfidence ? (
        <Notice tone="warning" title="Confianza baja">
          Verifica los datos con la carta física antes de guardar.
        </Notice>
      ) : null}
      {state.saveError ? <Notice tone="error">{state.saveError}</Notice> : null}

      <div className={styles.grid}>
        {field('game', 'Juego', (props) => select(GAME_OPTIONS, 'Elige un juego')(props))}
        {field('name', 'Nombre', text)}
        {field('name_en', 'Nombre en inglés', text)}
        {field('set_name', 'Edición', text)}
        {field('set_code', 'Código de edición', text)}
        {field('number', 'Número', text)}
        {field('rarity', 'Rareza', text)}
        {field('type', 'Tipo', text)}
        {field('lang', 'Idioma', text)}
        {field('finish', 'Acabado', (props) =>
          select(FINISHES.map((value) => [value, value] as const))(props)
        )}
        {field(
          'condition',
          'Condición',
          (props) => select(CONDITIONS.map((value) => [value, value] as const))(props),
          state.estimatedCondition ? (
            <span className={styles.estimate} data-testid="condition-estimate">
              {' '}
              (estimada)
            </span>
          ) : null
        )}
        {field('qty', 'Cantidad', (props) => (
          <input
            id={props.id}
            className={styles.input}
            type="text"
            inputMode="numeric"
            value={props.value}
            disabled={props.disabled}
            aria-invalid={props['aria-invalid']}
            aria-describedby={props['aria-describedby']}
            onChange={(event) => props.onChange(event.target.value)}
          />
        ))}
        {field('folder_id', 'Carpeta', (props) => folderControl(props))}
        {field('position', 'Posición', text)}
        <div className={styles.wide}>
          {field('notes', 'Notas', (props) => (
            <textarea
              id={props.id}
              className={styles.input}
              rows={2}
              value={props.value}
              disabled={props.disabled}
              onChange={(event) => props.onChange(event.target.value)}
            />
          ))}
        </div>
      </div>

      {folders.length === 0 ? (
        <p className={styles.hint}>
          Todavía no tienes carpetas. Podrás organizar tus cartas en Carpetas más tarde.
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button
          type="button"
          variant={continuous ? 'secondary' : 'primary'}
          disabled={saving}
          onClick={() => onSave(false)}
        >
          Guardar
        </Button>
        <Button
          type="button"
          variant={continuous ? 'primary' : 'secondary'}
          disabled={saving}
          onClick={() => onSave(true)}
        >
          Guardar y escanear otra
        </Button>
        <Button type="button" variant="danger" disabled={saving} onClick={onDiscard}>
          Descartar
        </Button>
      </div>
    </form>
  )
}

interface ControlProps {
  id: string
  value: string
  disabled: boolean
  'aria-invalid': true | undefined
  'aria-describedby': string | undefined
  onChange: (value: string) => void
}
