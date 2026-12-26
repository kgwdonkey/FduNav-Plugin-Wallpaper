import {watchAccount} from './session'
import type {PluginClient as Legacy} from '@host/plugin-sdk'
import {pluginApiVersion, type PluginServices, type WindowControlsAPI} from '@host/shared/plugins'
import {emptyPluginState, PluginRuntime} from '@host/renderer/src/plugins/runtime'
import manifest from '../plugin.json'

export type Client = Pick<Legacy, 'pluginId' | 'state' | 'capabilities' | 'pages' | 'settings' | 'window' | 'onState'> &
    ({host: PluginServices} | Legacy)
type PluginEvent = Parameters<Legacy['on']>[0]
type PluginOperation = Parameters<Legacy['call']>[0]
type Arguments = Parameters<Legacy['call']> extends [PluginOperation, ...infer T] ? T : never

// The stock renderer expects subscriptions to return a synchronous disposer.
// A component can unmount before the SDK acknowledges its subscription.
export function subscription(start: Promise<() => void>) {
    let disposed = false
    let stop: (() => void) | undefined
    void start.then(unsubscribe => {
        if (disposed) unsubscribe()
        else stop = unsubscribe
    }, error => console.warn('FduNav 订阅失败', error))
    return () => {
        if (disposed) return
        disposed = true
        stop?.()
    }
}

function service(client: Legacy, name: string) {
    const cache = new Map<string, unknown>()
    return new Proxy({}, {
        get(_, method) {
            if (typeof method !== 'string' || method === 'then') return
            if (!cache.has(method)) {
                const key = `${name}.${method}`
                if (name === 'accounts' && (method === 'onChanged' || method === 'onThemeChanged')) {
                    return (notify: (value: unknown) => void) => watchAccount(client, method === 'onThemeChanged', notify)
                }
                const api = method.startsWith('on')
                    ? (callback: (...args: never[]) => void) => {
                        let active = true
                        const dispose = subscription(client.on(key as PluginEvent, (...args: never[]) => {
                            if (active) callback(...args)
                        }))
                        return () => { active = false; dispose() }
                    }
                    : (...args: Arguments) =>
                        client.call(key as PluginOperation, ...args).catch(error => ({
                            ok: false, error: error instanceof Error ? error.message : 'FduNav 服务暂时不可用。'
                        }))
                cache.set(method, api)
            }
            return cache.get(method)
        }
    })
}

export function connectHost(client: Client) {
    const modern = Number(pluginApiVersion) === 2
    const host = 'host' in client ? client.host : Object.fromEntries(manifest.permissions.map(name => [
        modern && name === 'appInfo' ? 'app' : name, service(client, name)
    ]))
    const controls: WindowControlsAPI = {
        ...client.window,
        onMaximizedChanged: callback => subscription(client.window.onMaximizedChanged(callback))
    }
    if (modern) {
        Object.defineProperty(window, 'fdunav', {value: {host, window: controls}, configurable: true})
    } else {
        for (const [name, value] of Object.entries(host)) Object.defineProperty(window, name, {value, configurable: true})
        Object.defineProperty(window, 'windowControls', {value: controls, configurable: true})
    }
    const runtime = new PluginRuntime(emptyPluginState)
    for (const page of client.state.pages ?? []) {
        runtime.pages.set(page.route, {
            title: page.title, icon: page.icon, surface: page.route, entry: '',
            manifest: {apiVersion: 1, id: page.pluginId, name: page.pluginName, version: '', permissions: []}
        })
    }
    return runtime
}
