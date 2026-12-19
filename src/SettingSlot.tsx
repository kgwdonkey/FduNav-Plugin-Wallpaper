import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import type {PluginClient, PluginSettingRoute, PluginViewState} from '@host/plugin-sdk'
import {isPluginSettingRoute} from '@host/shared/plugins'
import {usePluginAppearance} from './pluginAppearance'

type Props = {client: PluginClient; route: PluginSettingRoute; active: boolean; children: ReactNode}

export function useFrameRegion(client: PluginClient, route: PluginSettingRoute | `plugin.${string}`, owner?: string) {
    const ref = useRef<HTMLDivElement>(null)
    const [failed, setFailed] = useState(false)
    usePluginAppearance(failed ? undefined : owner)
    useLayoutEffect(() => {
        const node = ref.current
        if (!owner || !node || failed) return
        const actions = isPluginSettingRoute(route) ? client.settings : client.pages
        let mounted: Promise<void> | undefined
        let latest: Promise<void> | undefined
        let disposed = false, frame = 0
        let previous = ''
        function close() {
            if (mounted) void actions.close().catch(() => undefined)
            mounted = latest = undefined
            previous = ''
        }
        function update() {
            frame = 0
            if (disposed || !node) return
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
            mounted ??= request
            latest = request
            void request.catch(() => {
                if (request === mounted || request === latest) setFailed(true)
            })
        }
        function schedule() {
            if (!frame) frame = requestAnimationFrame(update)
        }
        const resize = new ResizeObserver(schedule)
        resize.observe(node)
        for (let p = node.parentElement; p; p = p.parentElement) resize.observe(p)
        window.addEventListener('resize', schedule)
        window.addEventListener('scroll', schedule, true)
        window.visualViewport?.addEventListener('resize', schedule)
        document.addEventListener('transitionend', schedule, true)
        update()
        return () => {
            disposed = true
            resize.disconnect()
            cancelAnimationFrame(frame)
            window.removeEventListener('resize', schedule)
            window.removeEventListener('scroll', schedule, true)
            window.visualViewport?.removeEventListener('resize', schedule)
            document.removeEventListener('transitionend', schedule, true)
            close()
        }
    }, [client, route, owner, failed])
    return {ref, failed, retry: () => setFailed(false)}
}

export function SettingSlot({client, route, active, children}: Props) {
    const [state, setState] = useState<PluginViewState>(client.state)
    useEffect(() => {
        const unsubscribe = client.onState(setState)
        setState(client.state)
        return unsubscribe
    }, [client])
    const owner = client.capabilities?.settings ? state.settings?.find(item => item.route === route)?.pluginId : undefined
    const {ref, failed, retry} = useFrameRegion(client, route, active ? owner : undefined)
    if (!owner || failed) return <>
        {owner && failed && <button type="button" className="secondary-button"
            onClick={retry}>重新载入扩展设置</button>}
        {children}
    </>
    return <div ref={ref} className="setting-slot" style={{height: '100%', minWidth: 0}}/>
}
