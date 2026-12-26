import type {Wallpaper} from './model'

export function isWallpaper(item: unknown): item is Wallpaper {
    const value = item as Wallpaper | null
    return !!value && !value.builtin && !value.temporary &&
        typeof value.id === 'string' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value.id) &&
        typeof value.thumb === 'string' && /^data:image\/(?:webp|png|jpeg);base64,/.test(value.thumb) &&
        typeof value.title === 'string' && Number.isFinite(value.created) &&
        [value.width, value.height, value.bytes].every(n => Number.isFinite(n) && n > 0) &&
        (value.kind === 'image' || value.kind === 'video' && Number.isFinite(value.duration))
}

export function splitLibrary<T>(rows: unknown[], valid: (row: unknown) => row is T, id: (row: T) => string) {
    const records: T[] = []
    const skipped: unknown[] = []
    const seen = new Set<string>()
    for (const row of rows) {
        if (!valid(row) || seen.has(id(row))) skipped.push(row)
        else {
            seen.add(id(row))
            records.push(row)
        }
    }
    return {records, skipped}
}
