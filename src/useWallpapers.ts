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
    const [removing, setRemoving] = useState(false)
    const [hidden, setHidden] = useState(document.hidden)
    const importing = useRef<AbortController | null>(null)
    const autoApply = useRef(false)
    const saving = useRef(false)
    const requested = useRef(defaults)
    const current = personal.find(item => item.id === settings.current)
        ?? scenes.find(item => item.id === settings.current) ?? scenes[0]
    const group = current.builtin ? scenes : personal

    useEffect(() => {
        let active = true
        let covered = false
        function visibility() { setHidden(document.hidden || covered) }
        const observer = new IntersectionObserver(([entry]) => {
            covered = !entry.isIntersecting || !entry.intersectionRect.width || !entry.intersectionRect.height
            visibility()
        })
        observer.observe(document.documentElement)
        document.addEventListener('visibilitychange', visibility)
        void Promise.all([loadLibrary(), loadSettings()]).then(([items, options]) => {
            if (!active) return
            setPersonal(items.sort((a, b) => a.created - b.created))
            requested.current = restore(options, [...items, ...scenes])
            setSettings(requested.current)
            setLoaded(true)
        }).catch(() => {
            if (active) setStorageError('无法读取本地壁纸库。仍可预览内置壁纸，请重启 FduNav 后重试。')
        })
        return () => {
            active = false
            observer.disconnect()
            document.removeEventListener('visibilitychange', visibility)
            importing.current?.abort()
        }
    }, [])

    useEffect(() => {
        if (!loaded || settings === requested.current ||
            (Object.keys(settings) as (keyof Settings)[]).every(key => settings[key] === requested.current[key])) return
        async function save() {
            if (settings === requested.current) return
            requested.current = settings
            if (saving.current) return
            saving.current = true
            let next: Settings
            do {
                next = requested.current
                try {
                    await saveSettings(next)
                    setStorageError('')
                } catch (reason) {
                    if (next === requested.current) setStorageError('设置未保存。' + message(reason))
                }
            } while (next !== requested.current)
            saving.current = false
        }
        if (!editing || hidden || !(['x', 'y', 'blur', 'veil', 'panels'] as const)
            .some(key => settings[key] !== requested.current[key])) return void save()
        const timer = setTimeout(save, 180)
        window.addEventListener('pointerup', save)
        window.addEventListener('pagehide', save)
        return () => {
            clearTimeout(timer)
            window.removeEventListener('pointerup', save)
            window.removeEventListener('pagehide', save)
        }
    }, [loaded, settings, editing, hidden])

    const change = useCallback((patch: Partial<Settings>) => {
        if ('current' in patch || 'enabled' in patch || 'paused' in patch) autoApply.current = false
        setSettings(previous => (Object.keys(patch) as (keyof Settings)[]).some(key => patch[key] !== previous[key])
            ? {...previous, ...patch} : previous)
    }, [])

    const select = useCallback((item: Wallpaper) => {
        setError('')
        change({current: item.id, enabled: true, paused: false})
    }, [change])

    const step = useCallback((offset = 1, auto = false) => {
        if (group.length > 1) select(nextItem(group, current.id, auto && settings.shuffle, offset))
    }, [current, group, select, settings.shuffle])

    useEffect(() => {
        if (!settings.interval || !settings.enabled || hidden || editing || group.length < 2 || progress || removing) return
        const timer = window.setTimeout(() => step(1, true), settings.interval * 1000)
        return () => clearTimeout(timer)
    }, [step, group.length, settings.interval, settings.enabled, hidden, editing, progress, removing])

    async function importFiles(files: File[]) {
        if (importing.current || removing || !files.length || !loaded) return
        const controller = new AbortController()
        importing.current = controller
        setError('')
        const errors: string[] = []
        autoApply.current = true
        try {
            for (const [index, file] of files.entries()) {
                if (controller.signal.aborted) break
                setProgress(`正在导入 ${index + 1} / ${files.length}`)
                try {
                    const {item, blob} = await inspect(file, controller.signal)
                    if (controller.signal.aborted) break
                    await addMedia(item, blob)
                    setPersonal(list => [...list, item])
                    if (autoApply.current && !controller.signal.aborted) select(item)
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
        if (importing.current || removing || !ids.length) return
        setRemoving(true)
        try {
            await deleteMedia(ids)
            const deleted = new Set(ids)
            const remaining = personal.filter(item => !deleted.has(item.id))
            setPersonal(remaining)
            setSettings(previous => deleted.has(previous.current) ? {
                ...previous, current: (remaining[0] ?? scenes[0]).id, paused: false,
                interval: remaining.length ? previous.interval : 0
            } : previous)
            setError('')
        } catch (reason) {
            setError('移除失败。' + message(reason))
        } finally {
            setRemoving(false)
        }
    }

    return {
        settings, current, personal, group, change, select, step, loaded, hidden, progress, removing, error, setError, storageError,
        importFiles, remove, cancel: () => importing.current?.abort()
    }
}

export type Studio = ReturnType<typeof useWallpapers>
