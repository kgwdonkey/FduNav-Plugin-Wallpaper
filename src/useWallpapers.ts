import {useCallback, useEffect, useRef, useState} from 'react'
import {addMedia, deleteMedia, loadLibrary, loadSettings, saveSettings} from './library'
import {defaults, nextItem, restore, scenes, type Settings, type Wallpaper} from './model'
import {inspect} from './media'
import {checkMobileImport} from './mobileStore'

function message(error: unknown) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') return '本地空间不足，请先移除部分壁纸。'
    return error instanceof Error ? error.message : '操作失败，请重试。'
}

export function useWallpapers(editing: boolean) {
    const [personal, setPersonal] = useState<Wallpaper[]>([])
    const [settings, setSettings] = useState(defaults)
    const [loaded, setLoaded] = useState(false)
    const [readError, setReadError] = useState('')
    const [saveError, setSaveError] = useState('')
    const [readAttempt, setReadAttempt] = useState(0)
    const [skipped, setSkipped] = useState(0)
    const [mediaError, setMediaError] = useState('')
    const [mediaAttempt, setMediaAttempt] = useState(0)
    const retryMedia = useCallback(() => setMediaAttempt(value => value + 1), [])
    const [error, setError] = useState('')
    const [progress, setProgress] = useState('')
    const [importResult, setImportResult] = useState('')
    const [removing, setRemoving] = useState(false)
    const [hidden, setHidden] = useState(document.hidden)
    const importing = useRef<AbortController | null>(null)
    const autoApply = useRef(false)
    const syncSelection = useRef(false)
    const saving = useRef(false)
    const requested = useRef(defaults)
    const current = personal.find(item => item.id === settings.current)
        ?? scenes.find(item => item.id === settings.current) ?? scenes[0]
    const group = current.builtin ? scenes : personal
    const cancel = useCallback(() => {
        autoApply.current = false
        importing.current?.abort()
    }, [])

    useEffect(() => {
        let covered = false
        function visibility() { setHidden(document.hidden || covered) }
        const observer = new IntersectionObserver(([entry]) => {
            covered = !entry.isIntersecting || !entry.intersectionRect.width || !entry.intersectionRect.height
            visibility()
        })
        observer.observe(document.documentElement)
        document.addEventListener('visibilitychange', visibility)
        return () => {
            observer.disconnect()
            document.removeEventListener('visibilitychange', visibility)
            importing.current?.abort()
        }
    }, [])

    useEffect(() => {
        let active = true
        void Promise.allSettled([loadLibrary(), loadSettings()]).then(([library, options]) => {
            if (!active) return
            const items = library.status === 'fulfilled' ? library.value.items : []
            if (library.status === 'fulfilled') {
                setPersonal(old => [...items, ...old.filter(item => item.temporary)].sort((a, b) => a.created - b.created))
                setSkipped(library.value.skipped)
                setLoaded(true)
            }
            if (options.status === 'fulfilled') {
                requested.current = restore(options.value, [...items, ...scenes])
                setSettings(requested.current)
            }
            setReadError(library.status === 'rejected' ? '无法读取个人壁纸库。' :
                options.status === 'rejected' ? '无法读取显示设置，当前调整仅供预览。' : '')
        })
        return () => { active = false }
    }, [readAttempt])

    const queueSave = useCallback(async (value: Settings) => {
        requested.current = value
        if (saving.current) return
        saving.current = true
        let next: Settings
        do {
            next = requested.current
            try {
                await saveSettings(next)
                setSaveError('')
            } catch (reason) {
                if (next === requested.current) setSaveError('设置未保存。' + message(reason))
            }
        } while (next !== requested.current)
        saving.current = false
    }, [])

    function retryStorage() {
        if (importing.current || removing) return
        if (readError) {
            setLoaded(false)
            setReadError('')
            setReadAttempt(value => value + 1)
        } else if (loaded) void queueSave(settings)
    }

    useEffect(() => {
        if (!loaded || readError) return
        if (syncSelection.current) {
            syncSelection.current = false
            void queueSave({...settings})
            return
        }
        if (settings === requested.current ||
            (Object.keys(settings) as (keyof Settings)[]).every(key => settings[key] === requested.current[key])) return
        function save() {
            if (settings !== requested.current) void queueSave(settings)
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
    }, [loaded, readError, settings, editing, hidden, queueSave, personal])

    const change = useCallback((patch: Partial<Settings>) => {
        if ('current' in patch || 'enabled' in patch || 'paused' in patch) autoApply.current = false
        setSettings(previous => (Object.keys(patch) as (keyof Settings)[]).some(key => patch[key] !== previous[key])
            ? {...previous, ...patch} : previous)
    }, [])

    const select = useCallback((item: Wallpaper) => {
        setError('')
        if (mediaError && current.id === item.id) retryMedia()
        change({current: item.id, enabled: true, paused: false})
    }, [change, current.id, mediaError, retryMedia])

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
        setImportResult('')
        const mobile = import.meta.env.WALLPAPER_MOBILE === 'true'
        if (mobile) {
            try { checkMobileImport(0, files.length) }
            catch (error) { setError(message(error)); return }
        }
        const controller = new AbortController()
        importing.current = controller
        setError('')
        const errors: string[] = []
        let added = 0
        autoApply.current = true
        try {
            for (const [index, file] of files.entries()) {
                if (controller.signal.aborted) break
                setProgress(`正在导入 ${index + 1} / ${files.length}`)
                try {
                    if (mobile) checkMobileImport(file.size, 1)
                    const {item, blob} = await inspect(file, controller.signal)
                    if (controller.signal.aborted) break
                    await addMedia(item, blob, controller.signal)
                    added++
                    setPersonal(list => [...list, item])
                    if (autoApply.current && !controller.signal.aborted) select(item)
                } catch (error) {
                    if (!controller.signal.aborted) errors.push(file.name + ' · ' + message(error))
                }
            }
            if (errors.length) setError(errors.length > 1 ? `${errors.length} 个文件未导入。${errors[0]}` : errors[0])
            if (controller.signal.aborted) setImportResult(`已停止导入，本批已加入 ${added} 项。`)
        } finally {
            setProgress('')
            importing.current = null
        }
    }

    async function remove(ids: string[]) {
        if (importing.current || removing || !ids.length || !loaded) return
        setImportResult('')
        setRemoving(true)
        try {
            await deleteMedia(ids)
            const deleted = new Set(ids)
            const remaining = personal.filter(item => !deleted.has(item.id))
            syncSelection.current = remaining.some(item => item.temporary)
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
        settings, current, personal, group, change, select, step, loaded, hidden, progress, removing, error, setError,
        storageError: readError || saveError, retryStorage, skipped, mediaError, setMediaError, mediaAttempt, retryMedia,
        importFiles, remove, cancel, importResult
    }
}

export type Studio = ReturnType<typeof useWallpapers>
