import type {Settings, Wallpaper} from './model'

let opening: Promise<IDBDatabase> | undefined

function database() {
    if (opening) return opening
    opening = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('fdunav-wallpaper', 1)
        request.onupgradeneeded = () => {
            for (const name of ['library', 'media', 'settings']) request.result.createObjectStore(name)
        }
        request.onerror = () => reject(request.error)
        request.onblocked = () => reject(new Error('请关闭其他 FduNav 窗口后重试。'))
        request.onsuccess = () => {
            const db = request.result
            db.onversionchange = () => { db.close(); opening = undefined }
            resolve(db)
        }
    })
    return opening
}

async function read<T>(store: string, key?: string) {
    const db = await database()
    return new Promise<T>((resolve, reject) => {
        const source = db.transaction(store).objectStore(store)
        const query = key === undefined ? source.getAll() : source.get(key)
        query.onsuccess = () => resolve(query.result)
        query.onerror = () => reject(query.error)
    })
}

async function write(stores: string[], perform: (tx: IDBTransaction) => void) {
    const db = await database()
    return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(stores, 'readwrite')
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error ?? new Error('写入已中断。'))
        try {
            perform(tx)
        } catch (error) {
            tx.abort()
            reject(error)
        }
    })
}

// Read metadata and small thumbnails without opening every video on startup.
export const loadLibrary = () => read<Wallpaper[]>('library')
export const loadSettings = () => read<unknown>('settings', 'current')
export const loadMedia = (id: string) => read<Blob | undefined>('media', id)
export const saveSettings = (settings: Settings) => write(['settings'], tx => {
    tx.objectStore('settings').put(settings, 'current')
})

export const addMedia = (item: Wallpaper, blob: Blob) => write(['library', 'media'], tx => {
    tx.objectStore('library').add(item, item.id)
    tx.objectStore('media').add(blob, item.id)
})

export const deleteMedia = (ids: string[]) => write(['library', 'media'], tx => {
    for (const id of ids) {
        tx.objectStore('library').delete(id)
        tx.objectStore('media').delete(id)
    }
})
