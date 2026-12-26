import type {PluginClient} from '@host/plugin-sdk'
import {defaults, scenes, type Settings, type Wallpaper} from './model.ts'
import {isWallpaper, splitLibrary} from './records.ts'

type Stored = {item: Wallpaper; data: string; mime: string}
type Storage = Pick<PluginClient['storage'], 'get' | 'set'>
const budget = 4 * 1024 * 1024
const temporaryBudget = 64 * 1024 * 1024
const batchLimit = 32

export function checkMobileImport(bytes: number, batch: number) {
    if (batch > batchLimit) throw new Error('每次最多选择 32 个文件，请分批导入。')
    if (bytes > temporaryBudget) throw new Error('移动端单个文件不能超过 64 MiB。')
}

function valid(row: unknown): row is Stored {
    const entry = row as Stored | null
    return !!entry && isWallpaper(entry.item) && typeof entry.mime === 'string' &&
        /^(?:image\/(?:jpeg|png|webp|gif|avif|bmp)|video\/(?:mp4|webm|ogg))$/.test(entry.mime) &&
        entry.mime.startsWith(entry.item.kind + '/') && typeof entry.data === 'string' &&
        entry.data.length === Math.ceil(entry.item.bytes / 3) * 4 && !/[^a-z0-9+/=]/i.test(entry.data)
}

function encode(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
    })
}

export function createMobileStore(storage: Promise<Storage>) {
    let stored: Stored[] = []
    let damaged: unknown[] = []
    let previous = defaults.current
    const temporary = new Map<string, Blob>()

    async function loadLibrary() {
        const rows = await (await storage).get('library') ?? []
        if (!Array.isArray(rows)) throw new Error('无法读取本地壁纸库。')
        const {records, skipped} = splitLibrary(rows, valid, entry => entry.item.id)
        stored = records
        damaged = skipped
        return {items: records.map(entry => entry.item), skipped: skipped.length}
    }

    async function loadSettings() {
        const settings = await (await storage).get<Settings>('settings')
        previous = settings?.current ?? defaults.current
        return settings
    }

    async function saveSettings(settings: Settings) {
        const fallback = scenes.some(scene => scene.id === previous) || stored.some(entry => entry.item.id === previous)
            ? previous : stored[0]?.item.id ?? defaults.current
        const current = temporary.has(settings.current) ? fallback : settings.current
        await (await storage).set('settings', {...settings, current})
        previous = current
    }

    async function loadMedia(id: string) {
        const record = stored.find(entry => entry.item.id === id)
        if (!record) return temporary.get(id)
        const binary = atob(record.data)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
        return new Blob([bytes], {type: record.mime})
    }

    async function persist(records: Stored[]) {
        await (await storage).set('library', [...records, ...damaged])
        stored = records
    }

    async function addMedia(item: Wallpaper, blob: Blob, signal?: AbortSignal) {
        signal?.throwIfAborted()
        checkMobileImport(blob.size, 1)
        const size = stored.reduce((sum, record) => sum + record.data.length + record.item.thumb.length, 0)
        if (size + Math.ceil(blob.size / 3) * 4 + item.thumb.length <= budget) {
            const next = [...stored, {item, data: await encode(blob), mime: blob.type}]
            signal?.throwIfAborted()
            if (new Blob([JSON.stringify([...next, ...damaged])]).size <= budget) {
                try {
                    await persist(next)
                    return
                } catch (error) {
                    if (!(error instanceof Error && (error.name === 'QuotaExceededError' ||
                        error.message.includes('存储空间不足')))) throw error
                }
            }
        }
        signal?.throwIfAborted()
        const used = Array.from(temporary.values()).reduce((sum, file) => sum + file.size, 0)
        if (temporary.size >= batchLimit || used + blob.size > temporaryBudget) {
            throw new Error('临时壁纸最多 32 项、合计 64 MiB。请先移除部分临时素材。')
        }
        temporary.set(item.id, blob)
        item.temporary = true
    }

    async function deleteMedia(ids: string[]) {
        const removed = new Set(ids)
        const next = stored.filter(record => !removed.has(record.item.id))
        if (next.length !== stored.length) await persist(next)
        if (removed.has(previous)) previous = next[0]?.item.id ?? defaults.current
        for (const id of ids) temporary.delete(id)
    }

    return {loadLibrary, loadSettings, saveSettings, loadMedia, addMedia, deleteMedia}
}
