import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import type {Client as PluginClient} from './host'
import type {PluginSettingRoute, PluginViewState} from '@host/plugin-sdk'
import {isPluginSettingRoute} from '@host/shared/plugins'
import {usePluginAppearance} from './pluginAppearance'

type Props = {client: PluginClient; route: PluginSettingRoute; active: boolean; children: ReactNode}

export function useFrameRegion(client: PluginClient, route: PluginSettingRoute | `plugin.${string}`, owner?: string) {
    const ref = useRef<HTMLDivElement>(null)
    const [failedOwner, setFailedOwner] = useState('')
    const identity = owner ? route + '/' + owner : ''
    const failed = !!identity && failedOwner === identity
    usePluginAppearance(failed ? undefined : owner)
    useLayoutEffect(() => {
        const node = ref.current
        if (failedOwner && !failed) setFailedOwner('')
        if (!owner || !node || failed) return
        const actions = isPluginSettingRoute(route) ? client.settings : client.pages
        let mounted: Promise<void> | undefined
        let latest: Promise<void> | undefined
        let disposed = false, frame = 0
        let previous = ''
        function close() {
            if (node) delete node.dataset.wallpaperMount
            if (mounted) void actions.close().catch(() => undefined)
            mounted = latest = undefined
            previous = ''
        }
        function update() {
            frame = 0
            if (disposed || !node) return
            if ('host' in client) {
                const root = document.documentElement.getBoundingClientRect()
                if (document.hidden || !root.width || !root.height) return
            }
            const rect = node.getBoundingClientRect()
            let {left, top, right, bottom} = rect
            for (let parent = node.parentElement; parent; parent = parent.parentElement) {
                const style = getComputedStyle(parent)
                if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
                const box = parent.getBoundingClientRect()
                if (style.overflowX !== 'visible') {
                    left = Math.max(left, box.left + parent.clientLeft)
                    right = Math.min(right, box.left + parent.clientLeft + parent.clientWidth)
                }
                if (style.overflowY !== 'visible') {
                    top = Math.max(top, box.top + parent.clientTop)
                    bottom = Math.min(bottom, box.top + parent.clientTop + parent.clientHeight)
                }
            }
            const guard = document.querySelector('dialog.wp-leave[open]')
            if (guard) top = Math.max(top, Math.min(bottom - 1, guard.getBoundingClientRect().bottom))
            const x = Math.ceil(Math.max(0, left)), y = Math.ceil(Math.max(0, top))
            const width = Math.floor(Math.min(innerWidth, right)) - x
            const height = Math.floor(Math.min(innerHeight, bottom)) - y
            if (width <= 0 || height <= 0) return close()
            const region = {x, y, width, height}
            const key = JSON.stringify(region)
            if (key === previous) return
            previous = key
            const request = mounted ? actions.setRegion(region) : isPluginSettingRoute(route)
                ? client.settings.mount(route, region) : client.pages.open(route, region)
            node.dataset.wallpaperMount = route
            mounted ??= request
            latest = request
            void request.catch(() => {
                if (request === mounted || request === latest) setFailedOwner(identity)
            })
        }
        function schedule() {
            if (!frame) frame = requestAnimationFrame(update)
        }
        const resize = new ResizeObserver(schedule)
        resize.observe(node)
        for (let p = node.parentElement; p; p = p.parentElement) resize.observe(p)
        window.addEventListener('resize', schedule)
        document.addEventListener('visibilitychange', schedule)
        window.addEventListener('scroll', schedule, true)
        window.visualViewport?.addEventListener('resize', schedule)
        document.addEventListener('transitionend', schedule, true)
        update()
        return () => {
            disposed = true
            resize.disconnect()
            cancelAnimationFrame(frame)
            window.removeEventListener('resize', schedule)
            document.removeEventListener('visibilitychange', schedule)
            window.removeEventListener('scroll', schedule, true)
            window.visualViewport?.removeEventListener('resize', schedule)
            document.removeEventListener('transitionend', schedule, true)
            close()
        }
    }, [client, route, owner, failed, identity])
    return {ref, failed, retry: () => setFailedOwner('')}
}

function NativeLlm({client}: {client: PluginClient}) {
    const [error, setError] = useState('')
    const supported = client.capabilities?.settings
    async function open() {
        setError('')
        try {
            if (supported) await client.settings.open('settings.llm')
            else await client.window.openPluginManager()
        } catch {
            setError('无法打开原生设置，请在托盘中选择「原生设置 → LLM」。')
        }
    }
    return <>
        <button type="button" className="secondary-button" onClick={open}>
            {supported ? '打开原生 LLM 设置' : '打开原生设置后选择「LLM」'}
        </button>
        {error && <p className="account-error" role="alert">{error}</p>}
    </>
}

export function SettingSlot({client, route, active, children}: Props) {
    const [state, setState] = useState<PluginViewState>(client.state)
    useEffect(() => {
        const unsubscribe = client.onState(setState)
        setState(client.state)
        return unsubscribe
    }, [client])
    const original = import.meta.env.WALLPAPER_LEGACY_DESKTOP === 'true' && route === 'settings.llm'
    const extension = state.settings?.find(item => item.route === route)?.pluginId
    const owner = client.capabilities?.settings ? extension ?? (original ? client.pluginId : undefined) : undefined
    const {ref, failed, retry} = useFrameRegion(client, route, active ? owner : undefined)
    if (!owner || failed) return <>
        {owner && extension && failed && <button type="button" className="secondary-button"
            onClick={retry}>重新载入扩展设置</button>}
        {original ? <NativeLlm client={client}/> : children}
    </>
    return <div ref={ref} className="setting-slot" style={{height: '100%', minWidth: 0}}/>
}
