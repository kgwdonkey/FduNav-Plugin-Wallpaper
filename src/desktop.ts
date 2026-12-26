import {connect, type PageContext, type Result} from '@host/plugin-sdk'
import type {Client} from './host'
import {desktopMount} from './desktopMount'

async function unwrap<T>(promise: Promise<Result<T>>) {
    const result = await promise
    if (!result.ok) throw new Error(result.error)
    return result.data
}

function desktopClient({plugin, ui, events, window, host, router}: PageContext): Client {
    const {open, close, setRegion} = desktopMount({ui, events})
    return {
        pluginId: plugin.id, host, capabilities: {settings: true},
        get state() { return ui.state },
        onState: listener => events.on('host:view.changed', listener),
        pages: {
            open, close, setRegion,
            onNavigate: async listener => events.on('host:router.open', listener)
        },
        settings: {
            close, setRegion, mount: open,
            open: route => unwrap(router.open(route)),
            showOriginal: () => unwrap(ui.showOriginal())
        },
        window: {
            minimize: () => unwrap(window.minimize()),
            toggleMaximize: () => unwrap(window.toggleMaximize()),
            close: () => unwrap(window.close()),
            isMaximized: () => unwrap(window.isMaximized()),
            setDragRegions: regions => unwrap(window.setDragRegions(regions)),
            onMaximizedChanged: async listener => events.on('host:window.maximized', listener),
            openPluginManager: () => unwrap(host.plugins.openManager({host: true}))
        }
    }
}

export const connection = connect().then(desktopClient)
