import {connection} from './connection'
import {defaults, type Settings, type Wallpaper} from './model'

type Stored = {item: Wallpaper; data: string; mime: string}
const budget = 4 * 1024 * 1024
let stored: Stored[] = []
let previous = defaults.current
const temporary = new Map<string, Blob>()

export async function loadLibrary() {
    const value = await (await connection).storage.get('library')
    if (value != null && (!Array.isArray(value) || !value.every(entry =>
        typeof entry?.item?.id === 'string' && typeof entry.item.thumb === 'string' &&
        typeof entry.item.title === 'string' && ['image', 'video'].includes(entry.item.kind) &&
        typeof entry.data === 'string' && typeof entry.mime === 'string' && !entry.item.builtin))) {
        throw new Error('无法读取本地壁纸库。')
    }
    stored = value ?? []
    return stored.map(record => record.item)
}

export async function loadSettings() {
    const settings = await (await connection).storage.get<Settings>('settings')
    previous = settings?.current ?? defaults.current
    return settings
}

export async function saveSettings(settings: Settings) {
    const current = temporary.has(settings.current) ? previous : settings.current
    await (await connection).storage.set('settings', {...settings, current})
    previous = current
}

export async function loadMedia(id: string) {
    const record = stored.find(entry => entry.item.id === id)
    if (!record) return temporary.get(id)
    const binary = atob(record.data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
    return new Blob([bytes], {type: record.mime})
}

function encode(blob: Blob) {
    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
    })
}

async function persist(records: Stored[]) {
    await (await connection).storage.set('library', records)
    stored = records
}

export async function addMedia(item: Wallpaper, blob: Blob) {
    const size = stored.reduce((sum, record) => sum + record.data.length + record.item.thumb.length, 0)
    if (size + Math.ceil(blob.size / 3) * 4 + item.thumb.length <= budget) {
        const next = [...stored, {item, data: await encode(blob), mime: blob.type}]
        if (new Blob([JSON.stringify(next)]).size <= budget) {
            await persist(next)
            return
        }
    }
    temporary.set(item.id, blob)
    item.temporary = true
}

export async function deleteMedia(ids: string[]) {
    const removed = new Set(ids)
    const next = stored.filter(record => !removed.has(record.item.id))
    if (next.length !== stored.length) await persist(next)
    for (const id of ids) temporary.delete(id)
}
