import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {listenNavigation, watchAccount} from '../src/session.ts'
import {defaults} from '../src/model.ts'
import {checkMobileImport, createMobileStore} from '../src/mobileStore.ts'
import {loadLibrary} from '../src/library.ts'
import {desktopManager} from '../scripts/manager.mjs'

for (const modern of [false, true]) test('navigation buffers the last cold route and disposes for API ' + (modern ? 2 : 1), async () => {
    let receive, ready = 0, closed = 0
    const subscription = Promise.withResolvers()
    const attach = listenNavigation({
        pages: {onNavigate(callback) { receive = callback; return subscription.promise }},
        ...modern ? {} : {ready() { ready++; receive('page.chat') }}
    })
    const events = []
    receive('page.todos')
    receive('plugin.demo.pages/detail/item?x=1')
    const detach = attach(value => events.push(value))
    assert.equal(ready, 0)
    assert.deepEqual(events, ['plugin.demo.pages/detail/item?x=1'])
    subscription.resolve(() => closed++)
    await flush()
    assert.equal(ready, modern ? 0 : 1)
    assert.equal(events.at(-1), modern ? 'plugin.demo.pages/detail/item?x=1' : 'page.chat')
    detach()
    receive('page.mail')
    await flush()
    assert.equal(closed, 1)
    assert.ok(!events.includes('page.mail'))
})

test('account polling detects same-setup changes, coalesces stale reads and stops in the background', async t => {
    const timers = new Map()
    let serial = 0, count = 0
    globalThis.window = Object.assign(new EventTarget(), {
        setTimeout(fn, ms) { timers.set(++serial, {fn, ms}); return serial },
        clearTimeout(id) { timers.delete(id) }
    })
    globalThis.document = Object.assign(new EventTarget(), {hidden: false})
    t.after(() => { delete globalThis.window; delete globalThis.document })
    let account = 'first', pending, state
    const got = []
    const dispose = watchAccount({
        state: {}, onState(fn) { state = fn; return () => { state = undefined } },
        async call(key) {
            assert.equal(key, 'accounts.getState')
            count++
            return pending ? pending.promise : {ok: true, data: {username: account}}
        }
    }, false, value => got.push(value.username))
    await flush()
    account = 'second'
    state({setup: undefined})
    const timer = [...timers.values()][0]
    assert.equal(timer.ms, 15000)
    await timer.fn()
    assert.equal(got.at(-1), 'second')
    pending = Promise.withResolvers()
    for (let i = 0; i < 4; i++) window.dispatchEvent(new Event('focus'))
    assert.equal(count, 3)
    pending.resolve({ok: true, data: {username: 'obsolete'}})
    pending = null
    account = 'third'
    await flush()
    assert.equal(count, 4)
    assert.equal(got.at(-1), 'third')
    assert.ok(!got.includes('obsolete'))
    document.hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    assert.equal(timers.size, 0)
    dispose()
    document.hidden = false
    window.dispatchEvent(new Event('focus'))
    await flush()
    assert.equal(count, 4)
    assert.equal(state, undefined)
})

const image = () => ({id: crypto.randomUUID(), title: 'fixture', width: 1, height: 1, created: 1,
    bytes: 1, kind: 'image', thumb: 'data:image/webp;base64,YQ=='})
const record = () => ({item: image(), data: 'YQ==', mime: 'image/png'})

test('IndexedDB retries opening after rejection and drops only invalid metadata', async t => {
    let calls = 0
    const item = image()
    globalThis.indexedDB = {open() {
        const request = {error: Error('busy')}
        calls++
        if (calls === 1) queueMicrotask(() => request.onerror())
        else {
            const getAll = () => {
                const query = {result: [item, null, item, {...image(), thumb: 'https://example.invalid'}]}
                queueMicrotask(() => query.onsuccess())
                return query
            }
            request.result = {transaction: () => ({objectStore: () => ({getAll})})}
            queueMicrotask(() => request.onsuccess())
        }
        return request
    }}
    t.after(() => { delete globalThis.indexedDB })
    await assert.rejects(loadLibrary(), /busy/)
    assert.deepEqual(await loadLibrary(), {items: [item], skipped: 3})
    assert.equal(calls, 2)
})

test('mobile storage isolates damaged rows and keeps them on subsequent changes', async () => {
    const good = record()
    const broken = {item: image(), data: 4}
    const rows = {library: [null, good, broken], settings: {...defaults, current: good.item.id}}
    const storage = createMobileStore(Promise.resolve({
        get: async key => rows[key], set: async (key, value) => { rows[key] = value }
    }))
    assert.deepEqual(await storage.loadLibrary(), {items: [good.item], skipped: 2})
    assert.equal(await (await storage.loadMedia(good.item.id)).text(), 'a')
    await storage.loadSettings()
    await storage.deleteMedia([good.item.id])
    assert.deepEqual(rows.library, [null, broken])
})

test('temporary selection falls back to a surviving persistent item even after a late settings write', async () => {
    const first = record(), second = record(), once = image()
    const rows = {library: [first, second], settings: {...defaults, current: first.item.id}}
    const delayed = Promise.withResolvers()
    let wait = true
    const store = createMobileStore(Promise.resolve({
        get: async key => rows[key],
        set: async (key, value) => {
            if (key === 'settings' && wait) await delayed.promise
            rows[key] = value
        }
    }))
    await store.loadLibrary()
    await store.loadSettings()
    await store.addMedia(once, {size: 5 * 1024 * 1024})
    const current = {...defaults, current: once.id}
    const pending = store.saveSettings(current)
    await store.deleteMedia([first.item.id])
    wait = false
    delayed.resolve()
    await pending
    await store.saveSettings(current)
    assert.equal(rows.settings.current, second.item.id)
    await store.deleteMedia([second.item.id])
    await store.saveSettings(current)
    assert.equal(rows.settings.current, defaults.current)
})

test('an import cancelled while encoding never writes or creates a temporary entry', async t => {
    let finish, writes = 0
    globalThis.FileReader = class {
        readAsDataURL() {
            this.result = 'data:image/png;base64,YQ=='
            finish = () => this.onload()
        }
    }
    t.after(() => { delete globalThis.FileReader })
    const storage = createMobileStore(Promise.resolve({set: async () => { writes++ }}))
    const controller = new AbortController()
    const item = image()
    const task = storage.addMedia(item, new Blob(['a']), controller.signal)
    controller.abort()
    finish()
    await assert.rejects(task, {name: 'AbortError'})
    assert.equal(writes, 0)
    assert.equal(await storage.loadMedia(item.id), undefined)
})

test('mobile quota errors use bounded temporary storage, general failures propagate', async t => {
    globalThis.FileReader = class {
        readAsDataURL() { this.result = 'data:image/png;base64,YQ=='; this.onload() }
    }
    t.after(() => { delete globalThis.FileReader })
    let denial = '插件存储空间不足。', saved
    const storage = createMobileStore(Promise.resolve({
        get: async () => null, set: async (key, value) => {
            if (key === 'settings') saved = value
            else throw Error(denial)
        }
    }))
    const item = image()
    await storage.addMedia(item, new Blob(['a']))
    assert.equal(item.temporary, true)
    await storage.saveSettings({...defaults, current: item.id})
    assert.equal(saved.current, defaults.current)
    denial = '连接中断'
    await assert.rejects(storage.addMedia(image(), new Blob(['a'])), /连接中断/)
    await storage.deleteMedia([item.id])
    assert.equal(await storage.loadMedia(item.id), undefined)
    assert.throws(() => checkMobileImport(1, 33), /32/)
    assert.throws(() => checkMobileImport(64 * 1024 * 1024 + 1, 1), /64/)
    const ids = []
    for (let i = 0; i < 16; i++) {
        const entry = image()
        ids.push(entry.id)
        await storage.addMedia(entry, {size: 4 * 1024 * 1024})
    }
    await assert.rejects(storage.addMedia(image(), {size: 4 * 1024 * 1024}), /64/)
    await storage.deleteMedia(ids)
    await storage.addMedia(image(), {size: 4 * 1024 * 1024})
})

test('desktop refresh holds busy until the update completes and rejects ambiguous source anchors', async () => {
    const source = [
        'const result = await api.reload()',
        "if (result.data.installed.length) sessionStorage.setItem(checkUpdatesAfterRefreshKey, '1')",
        'await reloadManager(tab)', 'window.location.reload()'
    ].join('\n')
    const patched = desktopManager(source, true)
    assert.throws(() => desktopManager(source + source, true), /PluginPanel/)
    const check = Promise.withResolvers(), events = []
    const refresh = new Function('api', 'setUpdates', 'setBusy', 'const tab="local"; return async () => {setBusy(true);try{\n' +
        patched + '\n}finally{setBusy(false)}}')({
        get: async () => ({data:{installed:[{}]}}), checkUpdates: () => check.promise
    }, data => events.push(data), value => events.push(value))
    const pending = refresh()
    await flush()
    assert.deepEqual(events, [true])
    check.resolve({ok:true, data:'latest'})
    await pending
    assert.deepEqual(events, [true, 'latest', false])
})
