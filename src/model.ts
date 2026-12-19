export type Wallpaper = {
    id: string
    title: string
    kind: 'image' | 'video'
    thumb: string
    bytes: number
    width: number
    height: number
    duration?: number
    created: number
    builtin?: boolean
    temporary?: boolean
}

function scene(id: string, title: string): Wallpaper {
    return {id, title, kind: 'image', thumb: `./${id}.svg`, bytes: 0, width: 1920, height: 1080, created: 0, builtin: true}
}
export const scenes = [scene('lake', '青岚'), scene('dusk', '橘洲'), scene('night', '星河')]
export const fits = {cover: '铺满', contain: '完整', fill: '拉伸'}
export const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2]
export const periods = [0, 30, 60, 300, 900, 1800, 3600]
export const appearance = {
    fit: 'cover' as keyof typeof fits, x: 50, y: 50, blur: 0, veil: 22, panels: 84
}
export const defaults = {
    ...appearance, current: scenes[0].id, enabled: true,
    paused: false, speed: 1, interval: 0, shuffle: false
}
export type Settings = typeof defaults

export function restore(value: unknown, items: Wallpaper[]): Settings {
    const result = {...defaults}
    if (!value || typeof value !== 'object') return result
    const input = value as Record<string, unknown>
    const range = (key: 'x' | 'y' | 'blur' | 'veil' | 'panels', min: number, max: number) => {
        const n = input[key]
        if (typeof n === 'number' && Number.isFinite(n)) result[key] = Math.min(max, Math.max(min, Math.round(n)))
    }
    range('x', 0, 100)
    range('y', 0, 100)
    range('blur', 0, 24)
    range('veil', 0, 95)
    range('panels', 10, 100)
    for (const key of ['enabled', 'paused', 'shuffle'] as const) {
        if (typeof input[key] === 'boolean') result[key] = input[key]
    }
    if (typeof input.fit === 'string' && Object.hasOwn(fits, input.fit)) result.fit = input.fit as Settings['fit']
    if (typeof input.speed === 'number' && speeds.includes(input.speed)) result.speed = input.speed
    if (typeof input.interval === 'number' && periods.includes(input.interval)) result.interval = input.interval
    if (typeof input.current === 'string' && items.some(item => item.id === input.current)) result.current = input.current
    return result
}


export function nextItem(items: Wallpaper[], id: string, shuffle = false, step = 1) {
    if (items.length < 2) return items[0]
    const i = items.findIndex(item => item.id === id)
    const offset = shuffle ? 1 + Math.floor(Math.random() * (items.length - 1)) : step
    return items[(i + offset + items.length) % items.length]
}

export function sizeText(n: number) {
    if (n < 1048576) return Math.ceil(n / 1024) + ' KB'
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB'
    return (n / 1073741824).toFixed(2) + ' GB'
}

export function timeText(duration: number) {
    const seconds = Math.floor(duration)
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
