import {type CSSProperties, memo, useEffect, useMemo, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {connection} from './connection'
import type {PluginClient, PluginViewState} from '@host/plugin-sdk'
import {PluginReadmes} from '@host/renderer/src/plugins/PluginReadme'
import type {WidgetNavigateEvent} from '@host/shared/plugin-widgets'
import '@host/renderer/src/styles/base.css'
import StockApp from '@host/renderer/src/App'
import {initializeTheme} from '@host/renderer/src/theme'
import {connectHost, subscription} from './host'
import {Host} from './HostPages'
import {bindForms} from './forms'
import {useWallpapers} from './useWallpapers'
import {Background} from './Background'
import {Editor, type Preview} from './Editor'
import {WallpaperContext} from './Rail'
import './wallpaper.css'
import './shell.css'

const App = memo(StockApp)

type Props = {client: PluginClient; runtime: ReturnType<typeof connectHost>}

function managerRequest(state: PluginViewState) {
    if (!state.openPlugins) return null
    return {tab: state.pluginTab ?? 'local', seq: state.managerSequence ?? 0}
}

function Window({client, runtime}: Props) {
    const [mode, setMode] = useState<Preview | 'closed'>('closed')
    const editing = mode !== 'closed'
    const expanded = editing && mode !== null
    const covered = editing && mode !== 'app'
    const host = useMemo(() => ({client, covered}), [client, covered])
    const [navigation, setNavigation] = useState<(WidgetNavigateEvent & {seq: number}) | null>(null)
    const [manager, setManager] = useState(() => managerRequest(client.state))
    const studio = useWallpapers(editing)
    const {settings, error, storageError} = studio

    // A tray/CLI request may be present in the handshake (cold start), or
    // arrive as a state update later. Repeated snapshots must not reset a tab
    // that the user selected after the request was delivered.
    useEffect(() => {
        function sync(state: PluginViewState) {
            const next = managerRequest(state)
            setManager(previous => previous?.seq === next?.seq && previous?.tab === next?.tab ? previous : next)
        }
        const stop = client.onState(sync)
        sync(client.state)
        return stop
    }, [client])

    useEffect(() => {
        if (manager) setMode('closed')
    }, [manager])

    useEffect(() => {
        client.ready()
        return subscription(client.pages.onNavigate(route => {
            setMode('closed')
            const match = /^plugin\.([^/]+)\/(.+)$/.exec(route)
            setNavigation(prev => ({
                seq: (prev?.seq ?? 0) + 1, pluginId: match?.[1] ?? client.pluginId,
                route: match ? `plugin.${match[2]}` : route
            }))
        }))
    }, [client])

    // The host owns the draggable region. Keep the original title bar clear.
    useEffect(() => {
        const controls = document.querySelector('.wp-shell .window-controls')
        if (!controls) return
        const resize = () => {
            const {left, height} = controls.getBoundingClientRect()
            const preview = expanded ? document.querySelector('.wp-float') : null
            const x = preview ? Math.ceil(preview.getBoundingClientRect().right + 6) : 0
            const regions = left > x ? [{x, y: 0, width: left - x, height}] : []
            void client.window.setDragRegions(regions).catch(() => undefined)
        }
        const observer = new ResizeObserver(resize)
        observer.observe(controls)
        window.addEventListener('resize', resize)
        return () => {
            observer.disconnect()
            window.removeEventListener('resize', resize)
        }
    }, [client, expanded])

    const style = {
        '--wp-blur': settings.blur ? 'blur(' + settings.blur + 'px)' : 'none',
        '--wp-veil': settings.veil / 100,
        '--wp-panel': settings.panels + '%',
        '--wp-fit': settings.fit,
        '--wp-position': settings.fit === 'cover' ? `${settings.x}% ${settings.y}%` : 'center'
    } as CSSProperties

    return <div className="wp-root" style={style} data-enabled={settings.enabled}>
        <Background studio={studio}/>
        <div className="wp-shell" onClickCapture={event => {
            if (editing && (event.target as Element).closest('.app-rail .rail-button:not(.wp-launch)')) setMode('closed')
        }}>
            <Host.Provider value={host}>
                <WallpaperContext.Provider value={{open: () => setMode(editing ? 'closed' : null), active: editing,
                    ready: studio.loaded || !!storageError, error: error || storageError}}>
                    <PluginReadmes initialIds={[]}>
                        <App runtime={runtime} navigateRequest={navigation} openPlugins={!!manager}
                             pluginTab={manager?.tab} managerRequest={manager}/>
                    </PluginReadmes>
                </WallpaperContext.Provider>
            </Host.Provider>
        </div>
        {editing && <Editor studio={studio} preview={mode} setPreview={setMode} close={() => setMode('closed')}/>}
    </div>
}

async function main() {
    const client = await connection
    const runtime = connectHost(client)
    bindForms()
    void initializeTheme()
    createRoot(document.getElementById('root')!).render(<Window client={client} runtime={runtime}/>)
}

void main().catch(error => console.error('壁纸界面启动失败', error))
