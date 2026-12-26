import {useLayoutEffect, useRef, useState} from 'react'
import {accept} from './media'
import {appearance, fits, periods, scenes, sizeText, speeds, timeText, type Settings, type Wallpaper} from './model'
import type {Studio} from './useWallpapers'

const paths = {
    photo: 'M3 6Q3 3 6 3H18Q21 3 21 6V18Q21 21 18 21H6Q3 21 3 18ZM3 17L9 11L14 16L17 13L21 17M15 8a1.3 1.3 0 1 0 .1 0Z',
    import: 'M12 16V3M7 8L12 3L17 8M4 14V18A2 2 0 0 0 6 20H18A2 2 0 0 0 20 18V14',
    next: 'M8 5L15 12L8 19', prev: 'M16 5L9 12L16 19',
    check: 'M5 12L10 17L20 7', close: 'M5 5L19 19M19 5L5 19',
    play: 'M7 4L20 12L7 20Z', pause: 'M7 5H9V19H7ZM15 5H17V19H15Z',
    clock: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L15 14',
    expand: 'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
    reset: 'M3 5V10H8M4 10A8 8 0 1 1 5 17',
    trash: 'M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17',
    monitor: 'M2 5H22V18H2ZM8 21H16M12 18V21M8 5V18',
    sliders: 'M4 7H8M12 7H20M4 17H13M17 17H20M8 7A2 2 0 1 1 12 7A2 2 0 0 1 8 7M13 17A2 2 0 1 1 17 17A2 2 0 0 1 13 17',
    shuffle: 'M3 5H6C11 5 13 19 18 19H21M18 16L21 19L18 22M3 19H6C8 19 9 17 10 15M14 9C16 6 16 5 18 5H21M18 2L21 5L18 8',
    lock: 'M5 10H19V21H5ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17'
}
export function Glyph({name}: {name: keyof typeof paths}) {
    return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={paths[name]}/>
    </svg>
}

type Props = {studio: Studio}
export function Play({studio}: Props) {
    const {settings, current, change} = studio
    const label = settings.paused ? '播放视频' : '暂停视频'
    if (current.kind !== 'video' || !settings.enabled) return null
    return <button type="button" title={label} aria-label={label} onClick={() => change({paused: !settings.paused})}>
        <Glyph name={settings.paused ? 'play' : 'pause'}/>
    </button>
}

function Tile({item, studio, ask}: Props & {item: Wallpaper; ask?: (trigger: HTMLButtonElement) => void}) {
    const active = item.id === studio.settings.current && studio.settings.enabled
    return <div className="wp-tile">
        <button type="button" className="wp-choice" aria-pressed={active} onClick={() => studio.select(item)}
                aria-label={`使用 ${item.title}`} title={item.title}>
            <span className="wp-thumbnail">
                <img src={item.thumb} alt="" loading={item.builtin ? 'eager' : 'lazy'} draggable={false}/>
                {active && <span className="wp-mark"><Glyph name="check"/></span>}
                {item.kind === 'video' && <span className="wp-duration"><Glyph name="play"/>{timeText(item.duration!)}</span>}
            </span>
            <span className="wp-name">{item.temporary && '仅本次 · '}{item.title}</span>
        </button>
        {ask && <button type="button" className="wp-delete" aria-label={`移除 ${item.title}`}
                        title="从壁纸库移除" disabled={!studio.loaded || !!studio.progress || studio.removing}
                        onClick={event => ask(event.currentTarget)}><Glyph name="trash"/></button>}
    </div>
}

export function Library({studio}: Props) {
    const input = useRef<HTMLInputElement>(null)
    const upload = useRef<HTMLButtonElement>(null)
    const dialog = useRef<HTMLDialogElement>(null)
    const trigger = useRef<HTMLButtonElement | null>(null)
    const [pending, setPending] = useState<{ids: string[]; label: string} | null>(null)
    const {personal, loaded, progress, removing, cancel, importFiles, remove} = studio
    const bytes = personal.reduce((sum, item) => sum + item.bytes, 0)

    function ask(button: HTMLButtonElement, item?: Wallpaper) {
        if (pending || removing || progress) return
        trigger.current = button
        setPending(item ? {ids: [item.id], label: `「${item.title}」`} :
            {ids: personal.map(value => value.id), label: `全部 ${personal.length} 项`})
    }

    useLayoutEffect(() => {
        const node = dialog.current
        if (pending && node) {
            node.showModal()
            return () => node.close()
        }
        if (!removing && trigger.current) {
            const button = trigger.current.isConnected ? trigger.current : upload.current
            button?.focus({preventScroll: true})
            trigger.current = null
        }
    }, [pending, removing])

    return <>
        <input type="file" hidden ref={input} aria-label="导入本地文件" multiple accept={accept}
               onChange={event => {
                   const files = Array.from(event.target.files ?? [])
                   event.target.value = ''
                   void importFiles(files)
               }}/>
        <button type="button" className="wp-upload" ref={upload} disabled={!loaded || !!pending || removing}
                onClick={() => progress ? cancel() : input.current?.click()}>
            <span><Glyph name="import"/></span>
            <strong>{progress || '导入图片或视频'}</strong>
            <small>{progress ? '点击停止后续导入' : import.meta.env.WALLPAPER_MOBILE === 'true'
                ? '每次最多选择 32 项' : '可多选，也可将文件拖到这里'}</small>
        </button>
        {studio.importResult && <p className="wp-session" role="status">{studio.importResult}</p>}
        <div className="wp-line wp-heading">
            <h3>我的壁纸 <small>{personal.length}</small></h3>
            {!!personal.length && <button type="button" className="wp-link" disabled={!loaded || !!progress || removing}
                                          onClick={event => ask(event.currentTarget)}>清空 · {sizeText(bytes)}</button>}
        </div>
        {pending && <dialog className="wp-confirm" ref={dialog} aria-labelledby="wp-remove-question"
                           onCancel={event => { event.preventDefault(); setPending(null) }}>
            <p id="wp-remove-question">从壁纸库移除{pending.label}？原文件会保留。</p>
            <div className="wp-line">
                <button type="button" onClick={() => setPending(null)}>取消</button>
                <button type="button" onClick={() => {
                    void remove(pending.ids)
                    setPending(null)
                }}>确认移除</button>
            </div>
        </dialog>}
        {studio.skipped > 0 && <p className="wp-session" role="status">
            已跳过 {studio.skipped} 条异常记录，清空时也会保留这些记录。
        </p>}
        {!personal.length && <p className="wp-empty">导入后会自动应用第一项。</p>}
        {personal.some(item => item.temporary) &&
            <p className="wp-session" role="status">移动端壁纸库空间有限，标为「仅本次」的素材会在重载后移除。</p>}
        <div className="wp-grid">{personal.map(item =>
            <Tile key={item.id} studio={studio} item={item} ask={button => ask(button, item)}/>)}</div>
        <div className="wp-line wp-heading"><h3>内置风景</h3></div>
        <div className="wp-grid wp-scenes">{scenes.map(item =>
            <Tile key={item.id} studio={studio} item={item}/>)}</div>
        <p className="wp-local"><Glyph name="lock"/>素材仅保存在本机，不会上传</p>
    </>
}

export function Rotation({studio}: Props) {
    const {settings, current, group, change} = studio
    return <div className="wp-rotation">
        <div className="wp-line">
            <label htmlFor="wp-interval"><Glyph name="clock"/>自动轮换</label>
            <select id="wp-interval" value={settings.interval} onChange={e => change({interval: Number(e.target.value)})}>
                {periods.map(n => <option key={n} value={n}>{n === 0 ? '关闭' : n < 60 ? n + ' 秒' : n / 60 + ' 分钟'}</option>)}
            </select>
            <button type="button" className="wp-square" aria-label="随机顺序" title="随机顺序"
                    aria-pressed={settings.shuffle} onClick={() => change({shuffle: !settings.shuffle})}>
                <Glyph name="shuffle"/>
            </button>
        </div>
        {!!settings.interval && <small>{!settings.enabled ? '壁纸已关闭，重新开启后恢复轮换。' :
            group.length < 2 ? '再导入一个文件即可轮换。' :
            `关闭面板后，${settings.shuffle ? '随机' : '依次'}播放${current.builtin ? '内置风景' : '我的壁纸'}中的 ${group.length} 项。`}</small>}
    </div>
}

export function Adjust({studio}: Props) {
    const {settings, change, current} = studio
    function slider(key: 'x' | 'y' | 'veil' | 'panels' | 'blur', title: string, min = 0, max = 100) {
        return <label className="wp-slider">
            <span>{title}</span>
            <input type="range" min={min} max={max} value={settings[key]} aria-label={title}
                   style={{backgroundSize: `${(settings[key] - min) * 100 / (max - min)}% 100%`}}
                   onChange={event => change({[key]: event.currentTarget.valueAsNumber})}/>
            <output>{settings[key]}{key === 'blur' ? ' px' : '%'}</output>
        </label>
    }
    return <>
        <div className="wp-line wp-heading">
            <h3>画面适配</h3>
            <button type="button" className="wp-link" onClick={() => change(appearance)}><Glyph name="reset"/>重置画面</button>
        </div>
        <div className="wp-modes">{(Object.keys(fits) as Settings['fit'][]).map(fit =>
            <button type="button" key={fit} aria-pressed={settings.fit === fit} onClick={() => change({fit})}>
                {fits[fit]}
            </button>)}</div>
        {settings.fit === 'cover' && <>
            {slider('x', '水平位置')}{slider('y', '垂直位置')}
            <p className="wp-hint">位置调节仅影响超出窗口的部分。</p>
        </>}
        <div className="wp-line wp-heading"><h3>界面效果</h3></div>
        {slider('blur', '背景模糊', 0, 24)}
        {slider('veil', '遮罩浓度', 0, 95)}
        {slider('panels', '面板不透明度', 10)}
        <p className="wp-hint">浅色主题提亮背景，深色主题压暗背景。</p>
        {current.kind === 'video' && <div className="wp-line wp-speed">
            <label htmlFor="wp-speed">视频速度</label>
            <select id="wp-speed" value={settings.speed} onChange={e => change({speed: Number(e.target.value)})}>
                {speeds.map(rate => <option key={rate} value={rate}>{rate} ×</option>)}
            </select>
            <Play studio={studio}/>
        </div>}
    </>
}
