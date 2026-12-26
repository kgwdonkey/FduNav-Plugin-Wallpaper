// Measure the real layout inside a sandbox with simulated campus data.
const assert = require('node:assert/strict')
const {writeFileSync, mkdirSync} = require('node:fs')
const {join} = require('node:path')
const screens = [
    ['dashboard','仪表盘','.dashboard-page'], ['daily','日报','.daily-page'], ['notices','通知','.notices-page'],
    ['chat','聊天','.chat-workspace'], ['mail','邮箱','.mailbox-workspace'], ['calendar','日历','.calendar-page'],
    ['todos','待办','.todos-page']
]
const tabs = ['general','daily','notifications','account','messages','sources','llm','research','mail','plugins','about']
const sizes = [[360,420],[600,540],[680,610],[685,425],[720,460],[1000,700],[1280,800]]
const scale = process.env.WALLPAPER_TEST_SCALE || '1'

function measure(root) {
    const rect = el => el.getBoundingClientRect()
    const overflow = [], outside = []
    const info = el => (el.className || el.id || el.localName).toString().split(' ')[0]
    for (const el of root.querySelectorAll('div, main, aside, section, article, nav, form, fieldset, header, footer, label, button, ul, li')) {
        const b = rect(el)
        if (!b.width || b.height < 2) continue
        if (el.scrollWidth > el.clientWidth + 2 && !el.closest('.calendar-time-scroll, .calendar-view, .chat-markdown') &&
            getComputedStyle(el).textOverflow !== 'ellipsis') overflow.push(info(el) + '+' + (el.scrollWidth - el.clientWidth))
    }
    const rail = root.querySelector('.app-rail')
    const launcher = rail.querySelector('.wp-launch')
    const dock = rail.querySelector('.rail-bottom')
    if (launcher.nextElementSibling !== dock || innerWidth > 680 && rect(launcher).bottom > rect(dock).top ||
        innerWidth <= 680 && rect(launcher).right > rect(dock).left) outside.push('divider')
    const editor = root.querySelector('.wp-editor')
    if (editor && rect(editor).left < rect(rail).right && rect(editor).bottom > rect(rail).top) outside.push('editor overlaps nav')
    if (root.querySelector('.window-titlebar [aria-label="壁纸"]')) outside.push('titlebar')
    const title = root.querySelector('.window-titlebar')
    const media = root.querySelector('.wp-background > :last-child')
    if (getComputedStyle(title).backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        getComputedStyle(title).backgroundImage !== 'none' || !media || rect(media).top !== 0 ||
        Math.abs(rect(media).width - innerWidth) > 1 || Math.abs(rect(media).height - innerHeight) > 1) {
        outside.push('wallpaper does not reach the top edge')
    }
    for (const el of root.querySelectorAll('.rail-button,.window-button,.wp-switch,.wp-rotation select,.wp-panel header button,.wp-nav button,.wp-float button,.plugins-tab')) {
        const b = rect(el)
        if (!b.width || getComputedStyle(el).visibility !== 'visible') continue
        if (b.left < -1 || b.right > innerWidth+1 || b.top < -1 || b.bottom > innerHeight+1) outside.push(el.ariaLabel || info(el))
        if (!el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))) outside.push('obstructed '+ (el.ariaLabel||el.innerText||info(el)))
    }
    for (const strip of root.querySelectorAll('.calendar-time-scroll,.calendar-view')) {
        if (strip.scrollWidth > strip.clientWidth+2) overflow.push(info(strip))
    }
    const region = s => {
        const el = root.querySelector(s)
        if (!el || !rect(el).width) return
        return [Math.round(rect(el).width), Math.round(rect(el).height)]
    }
    return {width:innerWidth,height:innerHeight,dpr:devicePixelRatio,overflow:[...new Set(overflow)],outside,
        rail:region('.app-rail'), content:region('main'), editor:region('.wp-scroll'), calendar:region('.calendar-time-scroll'),
        chat:region('.chat-messages'), scrollX:document.documentElement.scrollWidth-innerWidth,
        scrollY:document.documentElement.scrollHeight-innerHeight}
}

module.exports = async function layout({app,page,frame,resize}) {
    const dir = join(process.env.WALLPAPER_ARTIFACTS || join(__dirname,'../artifacts'),'layout-'+scale)
    mkdirSync(dir,{recursive:true})
    const rows = []
    const root = frame.locator('.wp-root')
    // Offscreen windows have no native pointer. The visible suite separately
    // exercises real button clicks, file selection, dragging and keyboard use.
    const activate = locator => locator.evaluate(el => {
        el.scrollIntoView({block:'nearest', inline:'nearest'})
        el.click()
    })
    const click = name => activate(frame.getByRole('button',{name,exact:true}))
    const target = await app.browserWindow(page)
    const managerOnly = process.argv.includes('--manager')
    async function save(name) {
        if (name.endsWith('-library')) {
            await frame.locator('.wp-scenes img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())))
            await page.waitForTimeout(220)
        }
        await page.waitForTimeout(85)
        const row = {name,...await root.evaluate(measure)}
        if (!rows.length) console.log('Actual renderer pixel ratio:',row.dpr)
        assert.ok(Math.abs(row.dpr-Number(scale))<0.01, 'Unexpected pixel ratio '+row.dpr)
        rows.push(row)
        if (row.overflow.length || row.outside.length || row.scrollX || row.scrollY) console.log(name,row.overflow,row.outside,row.scrollX,row.scrollY)
        if (scale !== '1') return
        const data = await target.evaluate(async win => {
            const img = await win.webContents.capturePage(undefined, {stayHidden:true})
            return img.toPNG().toString('base64')
        })
        assert.ok(data.length > 200)
        writeFileSync(join(dir,name+'.png'),Buffer.from(data,'base64'))
    }
    try {
        for (const [width,height] of sizes) {
            await resize(width,height)
            for (const theme of ['light','dark']) {
                const prefix = width+'-'+theme+'-'
                await root.evaluate((_,theme)=>document.documentElement.dataset.theme=theme,theme)
                for (const [id,label,selector] of screens) {
                    if (managerOnly) break
                    await click(label)
                    await frame.locator(selector).first().waitFor()
                    await save(prefix+id)
                    if (id === 'calendar') {
                        for (const view of ['year','month','day','agenda']) {
                            await activate(frame.locator('#calendar-tab-'+view))
                            await frame.locator('#calendar-panel-'+view).waitFor()
                            await save(prefix+'calendar-'+view)
                        }
                    }
                }
                await click('设置')
                for (const tab of tabs) {
                    if (managerOnly && tab !== 'plugins') continue
                    await activate(frame.locator('#settings-tab-'+tab))
                    await frame.locator('#settings-panel-'+tab).waitFor()
                    if (tab === 'plugins') {
                        await click('插件管理')
                        await frame.locator('.plugins-grid .plugin-card').first().waitFor()
                        await frame.locator('.settings-panel').evaluate(node=>node.scrollTop=0)
                    }
                    await save(prefix+'settings-'+tab)
                    if (tab === 'plugins') {
                        await click('插件市场')
                        await frame.locator('.plugins-layout.is-market .plugin-card').first().waitFor()
                        await save(prefix+'market')
                        await click('插件管理')
                    }
                }
                await activate(frame.locator('#settings-tab-plugins'))
                await click('壁纸')
                await save(prefix+'library')
                await click('显示设置')
                await save(prefix+'adjust')
                await click('预览界面')
                await save(prefix+'app')
                await click('退出预览')
                await click('放大预览')
                await save(prefix+'full')
                await click('聊天')
                await frame.locator('.wp-editor').waitFor({state:'detached'})
                await frame.locator('.chat-workspace').waitFor()
            }
        }
    } finally {
        writeFileSync(join(dir,'layout.json'),JSON.stringify(rows,null,2))
        await target.dispose()
    }
    assert.equal(rows.length,sizes.length*2*(managerOnly ? 6 : 27))
    console.log('Layout cases:',rows.length)
    assert.deepEqual(rows.filter(r=>r.overflow.length || r.outside.length || r.scrollX || r.scrollY).map(r=>r.name),[])
}
