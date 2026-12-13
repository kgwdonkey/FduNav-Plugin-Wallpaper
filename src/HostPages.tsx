import {createContext, useContext, useEffect, useRef, useState} from 'react'
import type {PluginClient} from '@host/plugin-sdk'
import type {PluginFrameSpec} from '@host/renderer/src/plugins/runtime'

export const Host = createContext<{client: PluginClient; covered: boolean} | null>(null)

// PluginFrame and PluginPanel replace only App.tsx's two host-only imports at build time.
export function PluginFrame({spec}: {spec: PluginFrameSpec}) {
    const {client, covered} = useContext(Host)!
    const slot = useRef<HTMLDivElement>(null)
    const [error, setError] = useState('')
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

export function PluginPanel() {
    const {client} = useContext(Host)!
    const [error, setError] = useState(false)
    return <>
        <h2 className="settings-panel-title">插件</h2>
        <button type="button" className="secondary-button" onClick={() => {
            void client.window.openPluginManager().catch(() => setError(true))
        }}>打开 FduNav 插件管理</button>
        <p className="section-description">可在插件管理中安装插件、恢复默认界面，或按 Esc 返回。</p>
        {error && <p role="alert">无法打开插件管理，请从 FduNav 托盘菜单进入。</p>}
    </>
}
