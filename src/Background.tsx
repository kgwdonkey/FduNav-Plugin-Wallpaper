import {useEffect, useRef, useState} from 'react'
import type {Studio} from './useWallpapers'
import {decode, release, type MediaElement} from './media'
import {loadMedia} from './library'

export function Background({studio}: {studio: Studio}) {
    const {current, settings, hidden, setError} = studio
    const {speed, paused} = settings
    const enabled = settings.enabled && (studio.loaded || !!studio.storageError)
    const stage = useRef<HTMLDivElement>(null)
    const [displayed, setDisplayed] = useState<MediaElement>()
    const [failed, setFailed] = useState('')

    useEffect(() => {
        const layer = stage.current!
        return () => {
            for (const element of Array.from(layer.children)) release(element as MediaElement)
        }
    }, [])

    useEffect(() => {
        const layer = stage.current!
        const controller = new AbortController()
        const signal = controller.signal
        setFailed('')
        if (!enabled) {
            setDisplayed(undefined)
            for (const element of Array.from(layer.children)) release(element as MediaElement)
            return
        }

        // Decode away from the DOM. Only retire the previous frame once its
        // replacement is visible, even on a fast series of selections.
        async function show() {
            const source = current.builtin ? current.thumb : await loadMedia(current.id)
            if (!source) throw new Error('找不到本地文件，请重新导入。')
            const next = await decode(current.kind, source, signal)
            if (signal.aborted) return release(next)
            next.dataset.id = current.id
            const old = layer.lastElementChild as MediaElement | null
            if (old instanceof HTMLVideoElement) old.pause()
            for (const element of Array.from(layer.children)) {
                if (element !== old) release(element as MediaElement)
            }
            next.addEventListener('error', () => {
                if (!signal.aborted) {
                    setFailed(current.id)
                    setError('播放失败，请切换壁纸或重新导入。')
                }
            }, {signal})
            layer.append(next)
            setDisplayed(next)
            if (old) {
                const effect = next.animate([{opacity: 0}, {opacity: 1}], {
                    duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380, easing: 'ease-out'
                })
                effect.onfinish = () => { if (old.parentElement === layer) release(old) }
            }
        }

        void show().catch(error => {
            if (signal.aborted) return
            setFailed(current.id)
            setError(error instanceof Error ? error.message : '壁纸加载失败，请尝试其他文件。')
            setDisplayed(undefined)
            for (const element of Array.from(layer.children)) release(element as MediaElement)
        })
        return () => controller.abort()
    }, [current, enabled, setError])

    useEffect(() => {
        if (!(displayed instanceof HTMLVideoElement)) return
        displayed.playbackRate = speed
        if (hidden || paused || !enabled || failed) {
            displayed.pause()
            return
        }
        let active = true
        void displayed.play().catch(reason => {
            if (active && reason.name !== 'AbortError') setError('视频未能播放，请点暂停再继续，或换一种视频编码。')
        })
        return () => { active = false }
    }, [displayed, enabled, hidden, paused, speed, failed, setError])

    return <div className="wp-background" ref={stage} aria-hidden="true" hidden={!enabled || !!failed}/>
}
