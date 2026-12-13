import {createContext, useContext, useEffect, useRef, type ReactNode} from 'react'
import {Glyph} from './Controls'

export const WallpaperContext = createContext<{
    open: () => void
    active: boolean
    ready: boolean
    error: string
} | null>(null)

export function WallpaperButton() {
    const {open, active, ready, error} = useContext(WallpaperContext)!
    return <button type="button" className={'icon-button rail-button wp-launch' + (active ? ' is-active' : '')}
                   aria-label="壁纸" title={error || '壁纸'} aria-controls="wallpaper-editor"
                   aria-expanded={active} disabled={!ready} onClick={open}>
        <Glyph name="photo"/>{error && <span className="rail-unread-dot"/>}
    </button>
}

// Extra plugin pages scroll independently of the pinned controls. On a
// bottom dock, a vertical mouse wheel must still reach the last shortcut.
export function RailPages({children}: {children: ReactNode}) {
    const ref = useRef<HTMLDivElement>(null)
    useEffect(() => {
        const el = ref.current!
        function wheel(event: WheelEvent) {
            if (event.ctrlKey || event.deltaX || !event.deltaY || el.scrollWidth <= el.clientWidth) return
            event.preventDefault()
            el.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 24 : 1)
        }
        function revealActive() {
            const active = el.querySelector('[aria-current=page]')
            active?.scrollIntoView({block:'nearest', inline:'nearest'})
        }
        const resize = new ResizeObserver(revealActive)
        resize.observe(el)
        const observer = new MutationObserver(revealActive)
        observer.observe(el, {subtree:true, childList:true, attributeFilter:['aria-current']})
        el.addEventListener('wheel', wheel, {passive:false})
        return () => {
            resize.disconnect()
            observer.disconnect()
            el.removeEventListener('wheel', wheel)
        }
    }, [])
    return <div className="wp-rail-pages" ref={ref}>{children}</div>
}
