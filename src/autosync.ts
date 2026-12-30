import type {Book} from './ledger.ts'
import {accountNames, type Account} from './storage.ts'

export type PermissionStateLike = 'granted' | 'denied' | 'prompt'

export type SyncState =
  | { status: 'unsupported' }
  | { status: 'unbound' }
  | { status: 'needs-permission', fileName: string }
  | { status: 'ready', fileName: string, lastSyncedAt: number }
  | { status: 'error', fileName: string, reason: string }

export type WritableLike = {
  write(data: string): Promise<void>
  close(): Promise<void>
  abort?: () => Promise<void>
}

export type FileHandleLike = {
  readonly name: string
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionStateLike>
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionStateLike>
  createWritable(): Promise<WritableLike>
}

export type HandleStore = {
  get(account: Account): Promise<FileHandleLike | null>
  set(account: Account, handle: FileHandleLike): Promise<void>
  del(account: Account): Promise<void>
}

export type SavePickerFn = (suggestedName: string) => Promise<FileHandleLike>

export type BindResult = {
  state: SyncState
  synced: boolean
  cancelled: boolean
}

export type SyncResult = {
  state: SyncState
  synced: boolean
}

export type FileSyncDeps = {
  supported: boolean
  store: HandleStore
  pickSaveFile: SavePickerFn
  now?: () => number
}

export type FileSyncController = {
  init(account: Account): Promise<SyncState>
  bind(account: Account, book: Book): Promise<BindResult>
  sync(account: Account, book: Book, interactive?: boolean): Promise<SyncResult>
  unbind(account: Account): Promise<SyncState>
}

type SavePickerWindow = Window & {
  showSaveFilePicker?: (options?: {
    suggestedName?: string
    types?: Array<{ description?: string, accept: Record<string, string[]> }>
  }) => Promise<FileHandleLike>
}

const DB_NAME = 'yingji-file-sync'
const STORE_NAME = 'handles'
const RW_MODE = { mode: 'readwrite' as const }

function isAbortError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'AbortError'
}

function errorReason(err: unknown): string {
  if (err instanceof Error && err.message) return err.message
  if (typeof err === 'string' && err) return err
  return '写入备份文件失败'
}

function isFileHandleLike(raw: unknown): raw is FileHandleLike {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    typeof (raw as FileHandleLike).name === 'string' &&
    typeof (raw as FileHandleLike).createWritable === 'function'
  )
}

async function writeBook(handle: FileHandleLike, book: Book): Promise<void> {
  const writable = await handle.createWritable()
  try {
    await writable.write(JSON.stringify(book, null, 2))
    await writable.close()
  } catch (err) {
    try { await writable.abort?.() } catch {}
    throw err
  }
}

export function createFileSyncController({
  supported,
  store,
  pickSaveFile,
  now = Date.now
}: FileSyncDeps): FileSyncController {
  const sessionHandles = new Map<Account, FileHandleLike>()
  const states = new Map<Account, SyncState>()
  const writeQueue = new Map<Account, Promise<unknown>>()
  const epochs = new Map<Account, number>()

  function getEpoch(account: Account): number {
    return epochs.get(account) ?? 0
  }

  function bumpEpoch(account: Account): number {
    const next = getEpoch(account) + 1
    epochs.set(account, next)
    return next
  }

  function setState(account: Account, next: SyncState): SyncState {
    states.set(account, next)
    return next
  }

  function enqueueWrite<T>(account: Account, task: () => Promise<T>): Promise<T> {
    const prev = writeQueue.get(account)
    const run = prev ? prev.catch(() => undefined).then(task) : task()
    writeQueue.set(account, run)
    return run.finally(() => {
      if (writeQueue.get(account) === run) writeQueue.delete(account)
    })
  }

  async function loadHandle(account: Account): Promise<FileHandleLike | null> {
    const cached = sessionHandles.get(account)
    if (cached) return cached
    try {
      const stored = await store.get(account)
      if (stored) sessionHandles.set(account, stored)
      return stored
    } catch {
      return null
    }
  }

  async function persistHandle(account: Account, handle: FileHandleLike): Promise<boolean> {
    try {
      await store.set(account, handle)
      return true
    } catch {
      return false
    }
  }

  async function clearStoredHandle(account: Account): Promise<boolean> {
    try {
      await store.del(account)
      return true
    } catch {
      return false
    }
  }

  async function queryWritePermission(handle: FileHandleLike): Promise<PermissionStateLike> {
    if (typeof handle.queryPermission !== 'function') return 'granted'
    try {
      return await handle.queryPermission(RW_MODE)
    } catch {
      return 'prompt'
    }
  }

  async function init(account: Account): Promise<SyncState> {
    if (!supported) return setState(account, { status: 'unsupported' })
    const epoch = getEpoch(account)
    const handle = await loadHandle(account)
    if (getEpoch(account) !== epoch) return states.get(account) ?? { status: 'unbound' }
    if (!handle) return setState(account, { status: 'unbound' })
    const perm = await queryWritePermission(handle)
    if (getEpoch(account) !== epoch) return states.get(account) ?? { status: 'unbound' }
    if (perm === 'granted') {
      const prev = states.get(account)
      const lastSyncedAt = prev?.status === 'ready' && prev.fileName === handle.name ? prev.lastSyncedAt : 0
      return setState(account, { status: 'ready', fileName: handle.name, lastSyncedAt })
    }
    return setState(account, { status: 'needs-permission', fileName: handle.name })
  }

  async function bind(account: Account, book: Book): Promise<BindResult> {
    if (!supported) {
      return { state: setState(account, { status: 'unsupported' }), synced: false, cancelled: false }
    }
    const suggestedName = `盈记-${accountNames[account]}-自动备份.json`
    let handle: FileHandleLike
    try {
      handle = await pickSaveFile(suggestedName)
    } catch (err) {
      if (isAbortError(err)) {
        const fallback = states.get(account) ?? { status: 'unbound' as const }
        return { state: fallback, synced: false, cancelled: true }
      }
      const next = setState(account, { status: 'error', fileName: '', reason: errorReason(err) })
      return { state: next, synced: false, cancelled: false }
    }

    const epoch = bumpEpoch(account)
    sessionHandles.set(account, handle)
    await persistHandle(account, handle)

    return enqueueWrite(account, async () => {
      if (getEpoch(account) !== epoch) {
        return { state: states.get(account) ?? { status: 'unbound' }, synced: false, cancelled: false }
      }
      try {
        await writeBook(handle, book)
        if (getEpoch(account) !== epoch) {
          return { state: states.get(account) ?? { status: 'unbound' }, synced: false, cancelled: false }
        }
        const next = setState(account, { status: 'ready', fileName: handle.name, lastSyncedAt: now() })
        return { state: next, synced: true, cancelled: false }
      } catch (err) {
        if (getEpoch(account) !== epoch) {
          return { state: states.get(account) ?? { status: 'unbound' }, synced: false, cancelled: false }
        }
        const next = setState(account, { status: 'error', fileName: handle.name, reason: errorReason(err) })
        return { state: next, synced: false, cancelled: false }
      }
    })
  }

  async function sync(account: Account, book: Book, interactive = false): Promise<SyncResult> {
    if (!supported) {
      return { state: setState(account, { status: 'unsupported' }), synced: false }
    }
    const epoch = getEpoch(account)
    const handle = await loadHandle(account)
    if (getEpoch(account) !== epoch) {
      return { state: states.get(account) ?? { status: 'unbound' }, synced: false }
    }
    if (!handle) {
      return { state: setState(account, { status: 'unbound' }), synced: false }
    }

    let perm = await queryWritePermission(handle)
    if (perm !== 'granted' && interactive && typeof handle.requestPermission === 'function') {
      try {
        perm = await handle.requestPermission(RW_MODE)
      } catch {
        perm = 'denied'
      }
    }
    if (getEpoch(account) !== epoch) {
      return { state: states.get(account) ?? { status: 'unbound' }, synced: false }
    }
    if (perm !== 'granted') {
      return { state: setState(account, { status: 'needs-permission', fileName: handle.name }), synced: false }
    }

    return enqueueWrite(account, async () => {
      if (getEpoch(account) !== epoch) {
        return { state: states.get(account) ?? { status: 'unbound' }, synced: false }
      }
      try {
        await writeBook(handle, book)
        if (getEpoch(account) !== epoch) {
          return { state: states.get(account) ?? { status: 'unbound' }, synced: false }
        }
        const next = setState(account, { status: 'ready', fileName: handle.name, lastSyncedAt: now() })
        return { state: next, synced: true }
      } catch (err) {
        if (getEpoch(account) !== epoch) {
          return { state: states.get(account) ?? { status: 'unbound' }, synced: false }
        }
        const next = setState(account, { status: 'error', fileName: handle.name, reason: errorReason(err) })
        return { state: next, synced: false }
      }
    })
  }

  async function unbind(account: Account): Promise<SyncState> {
    bumpEpoch(account)
    sessionHandles.delete(account)
    await clearStoredHandle(account)
    return setState(account, { status: 'unbound' })
  }

  return { init, bind, sync, unbind }
}

function openHandleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function createIndexedDbStore(): HandleStore {
  async function withStore<T, F>(
    mode: IDBTransactionMode,
    op: (store: IDBObjectStore) => IDBRequest<T>,
    fallback: F
  ): Promise<T | F> {
    const db = await openHandleDb()
    if (!db) return fallback
    return new Promise<T | F>(resolve => {
      let settled = false
      const finish = (value: T | F) => {
        if (settled) return
        settled = true
        try { db.close() } catch {}
        resolve(value)
      }
      try {
        const tx = db.transaction(STORE_NAME, mode)
        const req = op(tx.objectStore(STORE_NAME))
        let result: T | F = fallback
        req.onsuccess = () => { result = req.result }
        req.onerror = () => finish(fallback)
        tx.oncomplete = () => finish(result)
        tx.onerror = () => finish(fallback)
        tx.onabort = () => finish(fallback)
      } catch {
        finish(fallback)
      }
    })
  }

  return {
    async get(account) {
      const raw: unknown = await withStore('readonly', s => s.get(account), null)
      return isFileHandleLike(raw) ? raw : null
    },
    async set(account, handle) {
      await withStore('readwrite', s => s.put(handle, account), undefined)
    },
    async del(account) {
      await withStore('readwrite', s => s.delete(account), undefined)
    }
  }
}

export function isFileSyncSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as SavePickerWindow).showSaveFilePicker === 'function'
}

async function browserSavePicker(suggestedName: string): Promise<FileHandleLike> {
  const picker = typeof window !== 'undefined' ? (window as SavePickerWindow).showSaveFilePicker : undefined
  if (typeof picker !== 'function') {
    throw new Error('当前浏览器不支持本地文件直连')
  }
  return picker({
    suggestedName,
    types: [
      {
        description: '盈记 JSON 账本备份',
        accept: { 'application/json': ['.json'] }
      }
    ]
  })
}

const defaultController = createFileSyncController({
  supported: isFileSyncSupported(),
  store: createIndexedDbStore(),
  pickSaveFile: browserSavePicker
})

export const initFileSync = (account: Account) => defaultController.init(account)
export const bindBackupFile = (account: Account, book: Book) => defaultController.bind(account, book)
export const syncBackupFile = (account: Account, book: Book, interactive = false) =>
  defaultController.sync(account, book, interactive)
export const unbindBackupFile = (account: Account) => defaultController.unbind(account)
