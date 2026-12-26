import type {PluginClient} from '@host/plugin-sdk'
import type {PluginRoute} from '@host/shared/plugins'
import type {Client} from './host'

export function listenNavigation(client: Client) {
    let listener: ((route: PluginRoute) => void) | undefined
    let pending: PluginRoute | undefined
    let closed = false
    const stop = client.pages.onNavigate(route => {
        if (closed) return
        if (listener) listener(route)
        else pending = route
    }).catch(() => undefined)
    return (receive: (route: PluginRoute) => void) => {
        listener = receive
        if (pending) receive(pending)
        pending = undefined
        if ('ready' in client) void stop.then(() => { if (!closed) client.ready() })
        return () => {
            closed = true
            listener = undefined
            void stop.then(unsubscribe => unsubscribe?.())
        }
    }
}

export function watchAccount(client: PluginClient, theme: boolean, notify: (value: unknown) => void) {
    let previous: string | undefined
    let setup = client.state.setup
    let disposed = false, pending = false, again = false
    let timer: number | undefined
    async function sync() {
        window.clearTimeout(timer)
        if (disposed || document.hidden) return
        if (pending) {
            again = true
            return
        }
        pending = true
        const result = await client.call(theme ? 'accounts.getTheme' : 'accounts.getState').catch(() => null)
        pending = false
        if (disposed) return
        if (again) {
            again = false
            return void sync()
        }
        if (document.hidden) return
        if (result?.ok && result.data) {
            const next = JSON.stringify(result.data)
            if (previous !== next) notify(result.data)
            previous = next
        }
        timer = window.setTimeout(sync, theme ? 30000 : 15000)
    }
    const unsubscribe = client.onState(state => {
        if (state.setup === setup) return
        setup = state.setup
        void sync()
    })
    void sync()
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
        disposed = true
        window.clearTimeout(timer)
        unsubscribe()
        window.removeEventListener('focus', sync)
        document.removeEventListener('visibilitychange', sync)
    }
}
