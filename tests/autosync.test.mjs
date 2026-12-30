import test from 'node:test'
import assert from 'node:assert/strict'
import {createFileSyncController} from '../src/autosync.ts'
import {emptyBook, calculate} from '../src/ledger.ts'
import {example} from '../src/demo.ts'

function createMemoryStore(initial = {}){
  const map = new Map(Object.entries(initial))
  return {
    map,
    async get(account){ return map.get(account) ?? null },
    async set(account, handle){ map.set(account, handle) },
    async del(account){ map.delete(account) }
  }
}

function createFakeHandle({
  name = '盈记-我的账本-自动备份.json',
  permission = 'granted',
  nextPermission = 'granted',
  failWrite = null
} = {}){
  let currentPermission = permission
  let content = ''
  let closedCount = 0
  let abortedCount = 0
  let requestCalls = 0

  const handle = {
    name,
    async queryPermission(){
      return currentPermission
    },
    async requestPermission(){
      requestCalls += 1
      currentPermission = nextPermission
      return currentPermission
    },
    async createWritable(){
      let buffer = ''
      return {
        async write(data){
          if(failWrite) throw failWrite
          buffer += data
        },
        async close(){
          content = buffer
          closedCount += 1
        },
        async abort(){
          abortedCount += 1
        }
      }
    }
  }

  return {
    handle,
    get content(){ return content },
    get closedCount(){ return closedCount },
    get abortedCount(){ return abortedCount },
    get requestCalls(){ return requestCalls },
    setPermission(p){ currentPermission = p },
    setNextPermission(p){ nextPermission = p },
    setFailWrite(err){ failWrite = err }
  }
}

test('不支持 File System Access API 的浏览器优雅降级为 unsupported', async () => {
  const store = createMemoryStore()
  let pickerCalled = false
  const ctrl = createFileSyncController({
    supported: false,
    store,
    pickSaveFile: async () => {
      pickerCalled = true
      return createFakeHandle().handle
    }
  })

  assert.deepEqual(await ctrl.init('mine'), {status: 'unsupported'})
  assert.deepEqual(await ctrl.bind('mine', emptyBook()), {
    state: {status: 'unsupported'},
    synced: false,
    cancelled: false
  })
  assert.deepEqual(await ctrl.sync('mine', emptyBook(), true), {
    state: {status: 'unsupported'},
    synced: false
  })
  assert.equal(pickerCalled, false)
})

test('绑定本地文件立即写入有效 JSON 并持久化句柄；取消文件选择不视为错误', async () => {
  const store = createMemoryStore()
  const book = example('2026-12-29')
  const fake = createFakeHandle({name: 'my-ledger.json'})
  let cancelOnce = true
  let suggested = ''

  const ctrl = createFileSyncController({
    supported: true,
    store,
    now: () => 1700000001000,
    pickSaveFile: async (name) => {
      suggested = name
      if(cancelOnce){
        cancelOnce = false
        const err = new Error('User cancelled')
        err.name = 'AbortError'
        throw err
      }
      return fake.handle
    }
  })

  assert.deepEqual(await ctrl.init('mine'), {status: 'unbound'})

  const cancelled = await ctrl.bind('mine', book)
  assert.deepEqual(cancelled, {
    state: {status: 'unbound'},
    synced: false,
    cancelled: true
  })
  assert.equal(fake.closedCount, 0)
  assert.equal(store.map.size, 0)

  const bound = await ctrl.bind('mine', book)
  assert.match(suggested, /我的账本.*\.json$/)
  assert.deepEqual(bound, {
    state: {status: 'ready', fileName: 'my-ledger.json', lastSyncedAt: 1700000001000},
    synced: true,
    cancelled: false
  })
  assert.equal(fake.closedCount, 1)
  assert.equal(store.map.get('mine'), fake.handle)

  const written = JSON.parse(fake.content)
  assert.deepEqual(written, book)
  assert.doesNotThrow(() => calculate(written, '2026-12-29'))

  // 演示账本与我的账本句柄完全隔离
  assert.deepEqual(await ctrl.init('demo'), {status: 'unbound'})
})

test('已授权时静默自动同步写入最新账本；权限为 prompt 时切换为 needs-permission 且不弹窗', async () => {
  const fake = createFakeHandle({name: 'shop-backup.json', permission: 'granted'})
  const store = createMemoryStore({mine: fake.handle})
  let tick = 1000

  const ctrl = createFileSyncController({
    supported: true,
    store,
    now: () => (tick += 500),
    pickSaveFile: async () => fake.handle
  })

  // 模拟重启恢复已授权句柄
  assert.deepEqual(await ctrl.init('mine'), {
    status: 'ready',
    fileName: 'shop-backup.json',
    lastSyncedAt: 0
  })

  const bookV1 = emptyBook()
  bookV1.products.push({
    id: 'p1', cat: 'phone', name: '测试机', spec: '256G', color: '黑', unit: '台',
    tracked: true, warning: 1, price: 399900
  })

  const first = await ctrl.sync('mine', bookV1, false)
  assert.deepEqual(first, {
    state: {status: 'ready', fileName: 'shop-backup.json', lastSyncedAt: 1500},
    synced: true
  })
  assert.deepEqual(JSON.parse(fake.content), bookV1)

  // 模拟浏览器重启后权限回落为 prompt
  fake.setPermission('prompt')
  const second = await ctrl.sync('mine', emptyBook(), false)
  assert.deepEqual(second, {
    state: {status: 'needs-permission', fileName: 'shop-backup.json'},
    synced: false
  })
  assert.equal(fake.requestCalls, 0)
  // 原文件内容保持未被覆盖
  assert.deepEqual(JSON.parse(fake.content), bookV1)
})

test('交互式重新授权（interactive=true）在用户允许后立即写入并恢复 ready，拒绝则保持 needs-permission', async () => {
  const fake = createFakeHandle({
    name: 'reauth-backup.json',
    permission: 'prompt',
    nextPermission: 'denied'
  })
  const store = createMemoryStore({mine: fake.handle})
  const ctrl = createFileSyncController({
    supported: true,
    store,
    now: () => 2026000,
    pickSaveFile: async () => fake.handle
  })

  assert.deepEqual(await ctrl.init('mine'), {
    status: 'needs-permission',
    fileName: 'reauth-backup.json'
  })

  const deniedRes = await ctrl.sync('mine', emptyBook(), true)
  assert.deepEqual(deniedRes, {
    state: {status: 'needs-permission', fileName: 'reauth-backup.json'},
    synced: false
  })
  assert.equal(fake.requestCalls, 1)
  assert.equal(fake.closedCount, 0)

  fake.setNextPermission('granted')
  const updatedBook = example('2026-12-29')
  const grantedRes = await ctrl.sync('mine', updatedBook, true)
  assert.deepEqual(grantedRes, {
    state: {status: 'ready', fileName: 'reauth-backup.json', lastSyncedAt: 2026000},
    synced: true
  })
  assert.equal(fake.requestCalls, 2)
  assert.equal(fake.closedCount, 1)
  assert.deepEqual(JSON.parse(fake.content), updatedBook)
})

test('写入失败时返回 error 状态而不抛异常，并中止脏写入流', async () => {
  const fake = createFakeHandle({name: 'disk-full.json', permission: 'granted'})
  const store = createMemoryStore({mine: fake.handle})
  const ctrl = createFileSyncController({
    supported: true,
    store,
    now: () => 3000,
    pickSaveFile: async () => fake.handle
  })

  const bookBefore = emptyBook()
  assert.equal((await ctrl.sync('mine', bookBefore, false)).synced, true)

  fake.setFailWrite(new Error('磁盘空间不足'))
  const failed = await ctrl.sync('mine', example('2026-12-29'), false)
  assert.deepEqual(failed, {
    state: {status: 'error', fileName: 'disk-full.json', reason: '磁盘空间不足'},
    synced: false
  })
  assert.equal(fake.abortedCount, 1)
  // 原先成功写入的完整备份未被破坏
  assert.deepEqual(JSON.parse(fake.content), bookBefore)
})

test('解除绑定清除句柄并回到 unbound；IndexedDB 被禁时仍支持本次会话内绑定与同步', async () => {
  const store = createMemoryStore()
  const fake = createFakeHandle({name: 'unbind-me.json'})
  const ctrl = createFileSyncController({
    supported: true,
    store,
    now: () => 4000,
    pickSaveFile: async () => fake.handle
  })

  assert.equal((await ctrl.bind('mine', emptyBook())).synced, true)
  assert.equal(store.map.has('mine'), true)

  assert.deepEqual(await ctrl.unbind('mine'), {status: 'unbound'})
  assert.equal(store.map.has('mine'), false)
  assert.deepEqual(await ctrl.sync('mine', emptyBook(), false), {
    state: {status: 'unbound'},
    synced: false
  })
  assert.equal(fake.closedCount, 1)

  // 模拟 file:// 或隐私模式下 IndexedDB 全部抛错
  const brokenStore = {
    async get(){ throw new Error('SecurityError: IDB blocked') },
    async set(){ throw new Error('SecurityError: IDB blocked') },
    async del(){ throw new Error('SecurityError: IDB blocked') }
  }
  const sessionFake = createFakeHandle({name: 'session-only.json'})
  let nowTs = 5000
  const fileOriginCtrl = createFileSyncController({
    supported: true,
    store: brokenStore,
    now: () => (nowTs += 100),
    pickSaveFile: async () => sessionFake.handle
  })

  assert.deepEqual(await fileOriginCtrl.init('mine'), {status: 'unbound'})

  const bound = await fileOriginCtrl.bind('mine', emptyBook())
  assert.deepEqual(bound, {
    state: {status: 'ready', fileName: 'session-only.json', lastSyncedAt: 5100},
    synced: true,
    cancelled: false
  })

  const nextBook = example('2026-12-29')
  const synced = await fileOriginCtrl.sync('mine', nextBook, false)
  assert.deepEqual(synced, {
    state: {status: 'ready', fileName: 'session-only.json', lastSyncedAt: 5200},
    synced: true
  })
  assert.deepEqual(JSON.parse(sessionFake.content), nextBook)

  assert.deepEqual(await fileOriginCtrl.unbind('mine'), {status: 'unbound'})
})
