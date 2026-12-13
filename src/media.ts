import type {Wallpaper} from './model'

export const accept = '.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.mp4,.m4v,.webm,.mov,.ogv'

// Use the container signature, including for files dragged from apps with no MIME type.
// Do not load arbitrary HTML, SVG, Web files or external URLs.
export function mediaType(bytes: Uint8Array) {
    const header = String.fromCharCode(...bytes.slice(0, 64))
    if (header.startsWith('\xff\xd8\xff')) return 'image/jpeg'
    if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
    if (/^GIF8[79]a/.test(header)) return 'image/gif'
    if (header.startsWith('BM')) return 'image/bmp'
    if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'image/webp'
    if (header.startsWith('\x1aE\xdf\xa3')) return 'video/webm'
    if (header.startsWith('OggS')) return 'video/ogg'
    if (header.slice(4, 8) === 'ftyp') return /avif|avis/.test(header) ? 'image/avif' : 'video/mp4'
    throw new Error('不支持此格式，请使用常见图片、MP4 或 WebM。')
}

export type MediaElement = HTMLImageElement | HTMLVideoElement

export function release(element: MediaElement) {
    const url = element.getAttribute('src')
    element.remove()
    if (element instanceof HTMLVideoElement) element.pause()
    element.removeAttribute('src')
    if (element instanceof HTMLVideoElement) element.load()
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
}

export async function decode(kind: Wallpaper['kind'], source: string | Blob, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const node = document.createElement(kind === 'video' ? 'video' : 'img')
    const video = node instanceof HTMLVideoElement
    if (video) {
        node.muted = true
        node.defaultMuted = true
        node.preload = 'auto'
        node.loop = true
        node.playsInline = true
        node.disablePictureInPicture = true
    } else {
        node.alt = ''
        node.decoding = 'async'
    }
    const ready = video ? 'loadeddata' : 'load'
    try {
        await new Promise<void>((resolve, reject) => {
            const done = () => finish()
            const failed = () => finish(new Error(video ?
                '无法解码视频，可尝试 WebM（VP9）或 MP4（H.264）。' : '图片损坏或当前版本无法解码。'))
            const aborted = () => finish(new DOMException('已取消', 'AbortError'))
            const timer = window.setTimeout(() => finish(new Error('加载超时，请检查文件。')), 20000)
            function finish(error?: Error) {
                clearTimeout(timer)
                node.removeEventListener(ready, done)
                node.removeEventListener('error', failed)
                signal?.removeEventListener('abort', aborted)
                if (error) reject(error)
                else resolve()
            }
            signal?.addEventListener('abort', aborted)
            node.addEventListener(ready, done)
            node.addEventListener('error', failed)
            node.src = typeof source === 'string' ? source : URL.createObjectURL(source)
        })
        if (video && (!node.videoWidth || !node.videoHeight || !Number.isFinite(node.duration))) {
            throw new Error('需要有画面且时长有效的视频。')
        }
        return node
    } catch (error) {
        release(node)
        throw error
    }
}

export async function inspect(file: File, signal: AbortSignal) {
    if (!file.size) throw new Error('文件为空。')
    const mime = mediaType(new Uint8Array(await file.slice(0, 64).arrayBuffer()))
    const blob = file.slice(0, file.size, mime)
    const kind = mime.startsWith('video/') ? 'video' : 'image'
    const media = await decode(kind, blob, signal)
    try {
        const video = media instanceof HTMLVideoElement
        const width = video ? media.videoWidth : media.naturalWidth
        const height = video ? media.videoHeight : media.naturalHeight
        const scale = Math.min(1, 480 / width, 320 / height)
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(width * scale))
        canvas.height = Math.max(1, Math.round(height * scale))
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('无法生成缩略图。')
        ctx.drawImage(media, 0, 0, canvas.width, canvas.height)
        const item: Wallpaper = {
            id: crypto.randomUUID(), title: file.name, kind, width, height,
            thumb: canvas.toDataURL('image/webp', 0.8), created: Date.now(),
            bytes: file.size, duration: video ? media.duration : undefined
        }
        return {item, blob}
    } finally {
        release(media)
    }
}
