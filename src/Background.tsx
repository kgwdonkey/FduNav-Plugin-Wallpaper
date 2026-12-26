import {useEffect, useRef, useState} from 'react'
import type {Studio} from './useWallpapers'
import {decode, release, type MediaElement} from './media'
import {loadMedia} from './library'
import {scenes} from './model'

export function Background({studio}: {studio: Studio}) {
    const {current, settings, hidden, setMediaError, mediaAttempt} = studio
    const {speed, paused} = settings
    const enabled = settings.enabled && (studio.loaded || !!studio.storageError)
    const stage = useRef<HTMLDivElement>(null)
    const [displayed, setDisplayed] = useState<MediaElement>()
    const [fallback, setFallback] = useState('')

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
        setMediaError('')
        if (!enabled) {
            setFallback('')
            setDisplayed(undefined)
            for (const element of Array.from(layer.children)) release(element as MediaElement)
            return
        }

        function failed(reason: string) {
            if (signal.aborted) return
            const scene = current.id === scenes[0].id ? scenes[1] : scenes[0]
            setFallback(scene.thumb)
            setMediaError(reason + ' 暂时显示「' + scene.title + '」。')
            setDisplayed(undefined)
            for (const element of Array.from(layer.children)) release(element as MediaElement)
        }

        // Decode away from the DOM. Only retire the previous frame once its
        // replacement is visible, even on a fast series of selections.
        async function show() {
            const source = current.builtin ? current.thumb : await loadMedia(current.id)
            if (!source || (!current.builtin && (!(source instanceof Blob) || !source.size))) {
                throw new Error('找不到有效的本地文件，请重新导入。')
            }
            const next = await decode(current.kind, source, signal)
            if (signal.aborted) return release(next)
            next.dataset.id = current.id
            const old = layer.lastElementChild as MediaElement | null
            if (old instanceof HTMLVideoElement) old.pause()
            for (const element of Array.from(layer.children)) {
                if (element !== old) release(element as MediaElement)
            }
            next.addEventListener('error', () => failed('媒体播放失败。'), {signal, once: true})
            layer.append(next)
            setFallback('')
            setDisplayed(next)
            if (old) {
                const effect = next.animate([{opacity: 0}, {opacity: 1}], {
                    duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380, easing: 'ease-out'
                })
                effect.onfinish = () => { if (old.parentElement === layer) release(old) }
            }
        }

        void show().catch(error => failed(error instanceof Error ? error.message : '壁纸加载失败。'))
        return () => controller.abort()
    }, [current, enabled, setMediaError, mediaAttempt])

    useEffect(() => {
        if (!(displayed instanceof HTMLVideoElement)) return
        displayed.playbackRate = speed
        if (hidden || paused || !enabled || fallback) {
            displayed.pause()
            return
        }
        let active = true
        void displayed.play().then(() => {
            if (active) setMediaError('')
        }).catch(reason => {
            if (active && reason.name !== 'AbortError') setMediaError('视频未能播放，请点暂停再继续，或换一种视频编码。')
        })
        return () => { active = false }
    }, [displayed, enabled, hidden, paused, speed, fallback, setMediaError])

    return <div className="wp-background" ref={stage} aria-hidden="true" hidden={!enabled}
                style={fallback ? {backgroundImage: 'url("' + fallback + '")', backgroundSize: 'cover', backgroundPosition: 'center'} : undefined}/>
}
