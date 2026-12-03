import { z } from 'zod'

export const UPDATE_STATES = [
  'idle',
  'disabled',
  'checking',
  'available',
  'downloading',
  'downloaded',
  'up-to-date',
  'error'
] as const

export const UpdateStateSchema = z.enum(UPDATE_STATES)
export type UpdateState = z.infer<typeof UpdateStateSchema>

export const UpdateStatusSchema = z.object({
  state: UpdateStateSchema,
  currentVersion: z.string(),
  availableVersion: z.string().nullable(),
  error: z.string().nullable(),
  packaged: z.boolean()
})
export type UpdateStatus = z.infer<typeof UpdateStatusSchema>
