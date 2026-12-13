import {useCallback, useEffect, useRef, useState} from 'react'
import {addMedia, deleteMedia, loadLibrary, loadSettings, saveSettings} from './library'
import {defaults, nextItem, restore, scenes, type Settings, type Wallpaper} from './model'
import {inspect} from './media'

function message(error: unknown) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') return '本地空间不足，请先移除部分壁纸。'
    return error instanceof Error ? error.message : '操作失败，请重试。'
}

export function useWallpapers(editing: boolean) {
    const [personal, setPersonal] = useState<Wallpaper[]>([])
    const [settings, setSettings] = useState(defaults)
    const [loaded, setLoaded] = useState(false)
    const [storageError, setStorageError] = useState('')
    const [error, setError] = useState('')
    const [progress, setProgress] = useState('')
    const [hidden, setHidden] = useState(document.hidden)
    const importing = useRef<AbortController | null>(null)
    const current = personal.find(item => item.id === settings.current)
        ?? scenes.find(item => item.id === settings.current) ?? scenes[0]
    const group = current.builtin ? scenes : personal

    useEffect(() => {
        let active = true
        function visibility() { setHidden(document.hidden) }
        document.addEventListener('visibilitychange', visibility)
        void Promise.all([loadLibrary(), loadSettings()]).then(([items, options]) => {
            if (!active) return
            setPersonal(items.sort((a, b) => a.created - b.created))
            setSettings(restore(options, [...items, ...scenes]))
            setLoaded(true)
        }).catch(() => {
            if (active) setStorageError('无法读取本地壁纸库。仍可预览内置壁纸，请重启 FduNav 后重试。')
        })
        return () => {
            active = false
            document.removeEventListener('visibilitychange', visibility)
            importing.current?.abort()
        }
    }, [])

    useEffect(() => {
        if (!loaded) return
        void saveSettings(settings).then(() => setStorageError(''), reason => {
            setStorageError('设置未保存。' + message(reason))
        })
    }, [loaded, settings])

    const change = useCallback((patch: Partial<Settings>) => {
        setSettings(previous => ({...previous, ...patch}))
    }, [])

    const select = useCallback((item: Wallpaper) => {
        setError('')
        change({current: item.id, enabled: true, paused: false})
    }, [change])

    const step = useCallback((offset = 1, auto = false) => {
        if (group.length > 1) select(nextItem(group, current.id, auto && settings.shuffle, offset))
    }, [current, group, select, settings.shuffle])

    useEffect(() => {
        if (!settings.interval || !settings.enabled || hidden || editing || group.length < 2 || progress) return
        const timer = window.setTimeout(() => step(1, true), settings.interval * 1000)
        return () => clearTimeout(timer)
    }, [step, group.length, settings.interval, settings.enabled, hidden, editing, progress])

    async function importFiles(files: File[]) {
        if (importing.current || !files.length || !loaded) return
        const controller = new AbortController()
        importing.current = controller
        setError('')
        const errors: string[] = []
        let first: Wallpaper | undefined
        try {
            for (const [index, file] of files.entries()) {
                if (controller.signal.aborted) break
                setProgress(`正在导入 ${index + 1} / ${files.length}`)
                try {
                    const {item, blob} = await inspect(file, controller.signal)
                    if (controller.signal.aborted) break
                    await addMedia(item, blob)
                    setPersonal(list => [...list, item])
                    if (!first) {
                        first = item
                        select(item)
                    }
                } catch (error) {
                    if (!controller.signal.aborted) errors.push(file.name + ' · ' + message(error))
                }
            }
            if (errors.length) setError(errors.length > 1 ? `${errors.length} 个文件未导入。${errors[0]}` : errors[0])
        } finally {
            setProgress('')
            importing.current = null
        }
    }

    async function remove(ids: string[]) {
        if (importing.current || !ids.length) return
        try {
            await deleteMedia(ids)
            const remaining = personal.filter(item => !ids.includes(item.id))
            setPersonal(remaining)
            if (ids.includes(current.id)) {
                const replacement = remaining[0] ?? scenes[0]
                change({current: replacement.id, paused: false, interval: remaining.length ? settings.interval : 0})
            }
            setError('')
        } catch (reason) {
            setError('移除失败。' + message(reason))
        }
    }

    return {
        settings, current, personal, group, change, select, step, loaded, hidden, progress, error, setError, storageError,
        importFiles, remove, cancel: () => importing.current?.abort()
    }
}

export type Studio = ReturnType<typeof useWallpapers>
