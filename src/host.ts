import type {PluginClient} from '@host/plugin-sdk'
import type {PluginArguments, PluginEvent, PluginOperation, WindowControlsAPI} from '@host/shared/plugins'
import {emptyPluginState, PluginRuntime} from '@host/renderer/src/plugins/runtime'
import manifest from '../plugin.json'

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
        disposed = true
        stop?.()
    }
}

function service(client: PluginClient, name: string) {
    const cache = new Map<string, unknown>()
    return new Proxy({}, {
        get(_, method) {
            if (typeof method !== 'string' || method === 'then') return
            if (!cache.has(method)) {
                const key = `${name}.${method}`
                const api = method.startsWith('on')
                    ? (callback: (...args: never[]) => void) => {
                        let active = true
                        const dispose = subscription(client.on(key as PluginEvent, (...args: never[]) => {
                            if (active) callback(...args)
                        }))
                        return () => { active = false; dispose() }
                    }
                    : (...args: PluginArguments<PluginOperation>) =>
                        client.call(key as PluginOperation, ...args).catch(error => ({
                            ok: false, error: error instanceof Error ? error.message : 'FduNav 服务暂时不可用。'
                        }))
                cache.set(method, api)
            }
            return cache.get(method)
        }
    })
}

export function connectHost(client: PluginClient) {
    for (const name of manifest.permissions) {
        Object.defineProperty(window, name, {value: service(client, name), configurable: true})
    }
    const controls: WindowControlsAPI = {
        ...client.window,
        onMaximizedChanged: callback => subscription(client.window.onMaximizedChanged(callback))
    }
    window.windowControls = controls

    const runtime = new PluginRuntime(emptyPluginState)
    for (const page of client.state.pages ?? []) {
        runtime.pages.set(page.route, {
            title: page.title, icon: page.icon, surface: page.route, entry: '',
            manifest: {apiVersion: 1, id: page.pluginId, name: page.pluginName, version: '', permissions: []}
        })
    }
    return runtime
}
