import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {Adjust, Glyph, Library, Play, Rotation} from './Controls'
import {sizeText} from './model'
import type {Studio} from './useWallpapers'

export type Preview = 'app' | 'wallpaper' | null

type EditorProps = {studio: Studio; close: () => void; preview: Preview; setPreview: (value: Preview) => void}

export function Editor({studio, close, preview, setPreview}: EditorProps) {
    const scroll = useRef<HTMLDivElement>(null)
    const offsets = useRef([0, 0])
    const previous = useRef<Preview>(null)
    const appPreview = useRef<HTMLButtonElement>(null)
    const fullscreen = useRef<HTMLButtonElement>(null)
    const [adjusting, setAdjusting] = useState(false)
    const expanded = preview !== null
    const [dragging, setDragging] = useState(false)
    const {current, settings, group, progress, error, storageError, mediaError, change, step, setError, importFiles, cancel} = studio
    const canDrop = (root: HTMLElement) => studio.loaded && !progress && !studio.removing && !root.querySelector('.wp-confirm')
    const showApp = preview === 'app'
    const stopImport = progress && <div className="wp-import-status" role="status">
        <span>{progress}</span>
        <button type="button" onClick={cancel}>停止导入</button>
    </div>

    useLayoutEffect(() => cancel, [cancel])
    useLayoutEffect(() => {
        if (preview) fullscreen.current?.focus({preventScroll: true})
        else {
            if (scroll.current) scroll.current.scrollTop = offsets.current[Number(adjusting)]
            if (previous.current) {
                const from = previous.current === 'app' ? appPreview : fullscreen
                from.current?.focus({preventScroll: true})
            }
        }
        previous.current = preview
    }, [preview, adjusting])

    function rememberScroll() {
        if (scroll.current) offsets.current[Number(adjusting)] = scroll.current.scrollTop
    }

    function openPreview(mode: Preview) {
        rememberScroll()
        setPreview(mode)
    }

    function closeEditor() {
        close()
        document.querySelector<HTMLButtonElement>('.wp-launch')?.focus({preventScroll: true})
    }

    useEffect(() => {
        function escape(event: KeyboardEvent) {
            if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing ||
                document.querySelector('dialog:modal')) return
            event.preventDefault()
            event.stopPropagation()
            if (event.repeat) return
            if (expanded) setPreview(null)
            else if (progress) cancel()
            else closeEditor()
        }
        window.addEventListener('keydown', escape, true)
        return () => window.removeEventListener('keydown', escape, true)
    }, [close, expanded, setPreview, progress, cancel])

    function switchTab(adjust: boolean) {
        rememberScroll()
        setAdjusting(adjust)
        setPreview(null)
    }

    return <section id="wallpaper-editor" className="wp-editor" aria-label="映景壁纸" data-preview={showApp}
                   data-full={expanded} data-raw={preview === 'wallpaper' || (!expanded && !adjusting)}
                   onDragOver={event => {
                       if (!event.dataTransfer.types.includes('Files')) return
                       event.preventDefault()
                       const allowed = canDrop(event.currentTarget)
                       event.dataTransfer.dropEffect = allowed ? 'copy' : 'none'
                       setDragging(allowed)
                   }}
                   onDragLeave={event => {
                       if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
                   }}
                   onDrop={event => {
                       event.preventDefault()
                       setDragging(false)
                       if (!event.dataTransfer.files.length || !canDrop(event.currentTarget)) return
                       switchTab(false)
                       void importFiles(Array.from(event.dataTransfer.files))
                   }}>
        <div className="wp-canvas">
            <div className="wp-view">
                <div className="wp-float">
                    {!expanded && !adjusting && <span className="wp-mobile"><Play studio={studio}/></span>}
                    {!expanded && <button type="button" ref={appPreview} disabled={!settings.enabled}
                                           onClick={() => openPreview('app')}>
                        <Glyph name="monitor"/>预览界面
                    </button>}
                    <button type="button" ref={fullscreen} title={expanded ? 'Esc' : '隐藏面板'} disabled={!settings.enabled && !expanded}
                            onClick={() => openPreview(expanded ? null : 'wallpaper')}>
                        <Glyph name={expanded ? 'close' : 'expand'}/>{expanded ? '退出预览' : '放大预览'}
                    </button>
                </div>
                {expanded && stopImport}
                {!expanded && adjusting && settings.enabled && <div className="wp-sample">
                    <Glyph name="photo"/><div><strong>{current.title}</strong>
                    <p>面板不透明度 {settings.panels}%</p></div>
                </div>}
                {!expanded && !adjusting && <div className="wp-now">
                    <div className="wp-details">
                        <h2>{settings.enabled ? (current.temporary ? '仅本次 · ' : '') + current.title : '壁纸已关闭'}</h2>
                        <p>{settings.enabled
                            ? [current.builtin ? '内置风景' : current.kind === 'video' ? '静音循环' : '本地图片',
                                `${current.width} × ${current.height}`, current.bytes ? sizeText(current.bytes) : null].filter(Boolean).join('  ·  ')
                            : '开启壁纸或选择素材即可应用'}</p>
                    </div>
                    {settings.enabled && <div className="wp-transport">
                        {group.length > 1 && <button type="button" aria-label="上一张" onClick={() => step(-1)}><Glyph name="prev"/></button>}
                        <Play studio={studio}/>
                        {group.length > 1 && <button type="button" aria-label="下一张" onClick={() => step()}><Glyph name="next"/></button>}
                    </div>}
                </div>}
            </div>
            {!expanded && <section className="wp-panel">
                <header className="wp-line">
                    <span className="wp-logo"><Glyph name="photo"/></span>
                    <h2>映景壁纸</h2>
                    <button type="button" role="switch" aria-label="开启壁纸" aria-checked={settings.enabled}
                            title={settings.enabled ? '关闭壁纸' : '开启壁纸'} className="wp-switch"
                            onClick={() => change({enabled: !settings.enabled})}><span/></button>
                    <button type="button" aria-label="关闭面板" title="关闭面板 (Esc)" className="wp-square"
                            onClick={closeEditor}><Glyph name="close"/></button>
                </header>
                <nav className="wp-nav" aria-label="壁纸选项">
                    <button type="button" aria-pressed={!adjusting} onClick={() => switchTab(false)}>
                        <Glyph name="photo"/>壁纸库
                    </button>
                    <button type="button" aria-pressed={adjusting} onClick={() => switchTab(true)}>
                        <Glyph name="sliders"/>显示设置
                    </button>
                </nav>
                {adjusting && stopImport}
                {(storageError || error || mediaError) && <div className="wp-problem" role="alert">
                    <span>{storageError || error || mediaError}</span>
                    {storageError ? <button type="button" disabled={!!progress || studio.removing}
                                             onClick={studio.retryStorage}>重试存储</button>
                        : error ? <button type="button" aria-label="关闭提示" onClick={() => setError('')}><Glyph name="close"/></button>
                        : <button type="button" onClick={studio.retryMedia}>重试加载</button>}
                </div>}
                <div className="wp-scroll" ref={scroll} key={String(adjusting)}>
                    {adjusting ? <Adjust studio={studio}/> : <Library studio={studio}/>}
                </div>
                <Rotation studio={studio}/>
            </section>}
        </div>
        {dragging && <div className="wp-drag"><Glyph name="import"/>松开以导入壁纸</div>}
    </section>
}
