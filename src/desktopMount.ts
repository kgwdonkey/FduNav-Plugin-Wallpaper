import type {PageContext, PluginRoute} from '@host/plugin-sdk'

type Region = Parameters<PageContext['ui']['setRegion']>[0]
type Pending = {region: Region; cancel: () => void}

export function desktopMount({ui, events}: Pick<PageContext, 'ui' | 'events'>) {
    let pending: Pending | undefined

    async function open(route: PluginRoute, region: Region) {
        pending?.cancel()
        let revision = 0
        let wake: (() => void) | undefined
        const job: Pending = {region, cancel: () => { pending = undefined; wake?.() }}
        pending = job
        const settings = route.startsWith('settings.')
        const off = settings ? events.on('host:view.changed', () => { revision++; wake?.() }) : undefined
        const deadline = performance.now() + 8000
        try {
            while (pending === job) {
                const before = revision
                const target = job.region
                const result = await ui.mount(route, target)
                if (pending !== job) return
                if (result.ok) {
                    if (job.region === target) return
                    pending = undefined
                    return setRegion(job.region)
                }
                const remaining = deadline - performance.now()
                if (!settings || ui.state.setup || result.error !== '请先完成账号与消息偏好设置。' || remaining <= 0) {
                    throw new Error(result.error)
                }
                if (before !== revision) continue
                await new Promise<void>(resolve => {
                    const timer = setTimeout(() => wake?.(), remaining)
                    wake = () => {
                        clearTimeout(timer)
                        wake = undefined
                        resolve()
                    }
                })
                if (pending === job && (ui.state.setup || before === revision)) throw new Error(result.error)
            }
        } finally {
            off?.()
            if (pending === job) pending = undefined
        }
    }

    async function setRegion(region: Region) {
        if (pending) {
            pending.region = region
            return
        }
        const result = await ui.setRegion(region)
        if (!result.ok) throw new Error(result.error)
    }

    async function close() {
        pending?.cancel()
        const result = await ui.unmount()
        if (!result.ok) throw new Error(result.error)
    }

    return {open, setRegion, close}
}
