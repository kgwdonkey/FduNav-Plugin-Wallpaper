import {createContext, useContext, useEffect, useRef, useState, type ComponentProps} from 'react'
import {SettingsView as StockSettings} from '@host/renderer/src/plugins/SettingsView'
import {SettingSlot} from './SettingSlot'
import {usePluginAppearance} from './pluginAppearance'
import type {PluginClient} from '@host/plugin-sdk'
import type {PluginFrameSpec} from '@host/renderer/src/plugins/runtime'

export const Host = createContext<{client: PluginClient; covered: boolean} | null>(null)

export function SettingsView(props: ComponentProps<typeof StockSettings>) {
    const {client, covered} = useContext(Host)!
    if (!props.session.tabAllowed(props.id)) return null
    return <SettingSlot key={props.id} client={client} route={`settings.${props.id}`} active={!covered}>
        <StockSettings {...props}/>
    </SettingSlot>
}

export function PluginFrame({spec}: {spec: PluginFrameSpec}) {
    const {client, covered} = useContext(Host)!
    const slot = useRef<HTMLDivElement>(null)
    const [error, setError] = useState('')
    usePluginAppearance(covered || error ? undefined : spec.manifest.id)
    useEffect(() => {
        const node = slot.current
        if (covered || !node || !spec.surface.startsWith('plugin.')) return
        let opened = false
        const update = () => {
            const {x, y, width, height} = node.getBoundingClientRect()
            if (!width || !height) return
            const region = {x: Math.max(0, x), y: Math.max(0, y), width, height}
            const result = opened ? client.pages.setRegion(region) :
                client.pages.open(spec.surface as `plugin.${string}`, region)
            opened = true
            void result.catch(() => setError('无法打开插件页面，请重新进入。'))
        }
        const observer = new ResizeObserver(update)
        observer.observe(node)
        window.addEventListener('resize', update)
        return () => {
            observer.disconnect()
            window.removeEventListener('resize', update)
            if (opened) void client.pages.close().catch(() => undefined)
        }
    }, [client, covered, spec])
    return <div ref={slot} style={{height: '100%'}}>{error && <p role="alert">{error}</p>}</div>
}
