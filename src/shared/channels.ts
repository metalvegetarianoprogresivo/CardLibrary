export const CHANNELS = {
  folders: {
    create: 'folders:create',
    list: 'folders:list',
    get: 'folders:get',
    update: 'folders:update',
    delete: 'folders:delete',
    stats: 'folders:stats'
  },
  cards: {
    create: 'cards:create',
    get: 'cards:get',
    list: 'cards:list',
    update: 'cards:update',
    delete: 'cards:delete',
    search: 'cards:search',
    bulkMove: 'cards:bulk-move'
  },
  settings: {
    get: 'settings:get',
    setActiveProvider: 'settings:set-active-provider',
    setApiKey: 'settings:set-api-key',
    clearApiKey: 'settings:clear-api-key',
    setModel: 'settings:set-model',
    testConnection: 'settings:test-connection',
    setVerification: 'settings:set-verification'
  },
  scan: {
    identify: 'scan:identify',
    cancel: 'scan:cancel',
    save: 'scan:save'
  },
  catalog: {
    verify: 'catalog:verify',
    verifySaved: 'catalog:verify-saved',
    cancel: 'catalog:cancel',
    previewImage: 'catalog:preview-image'
  },
  camera: {
    ensureAccess: 'camera:ensure-access'
  },
  backup: {
    exportCsv: 'backup:export-csv',
    exportJson: 'backup:export-json',
    importJson: 'backup:import-json',
    importLegacy: 'backup:import-legacy'
  },
  updates: {
    getStatus: 'updates:get-status',
    check: 'updates:check',
    install: 'updates:install'
  }
} as const

type ValuesOf<T> = T extends string ? T : { [K in keyof T]: ValuesOf<T[K]> }[keyof T]

export type ChannelName = ValuesOf<typeof CHANNELS>

export function allChannels(): ChannelName[] {
  return Object.values(CHANNELS).flatMap((group) => Object.values(group)) as ChannelName[]
}
