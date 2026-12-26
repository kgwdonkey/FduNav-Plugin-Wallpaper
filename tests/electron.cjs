// Run against a built, unmodified FduNav-Desktop. Only the OS file picker
// for installing the package is stubbed. No account or external data needed.
const assert = require('node:assert/strict')
const {mkdtempSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync} = require('node:fs')
const {join, resolve} = require('node:path')
const {tmpdir} = require('node:os')
const {execFileSync} = require('node:child_process')
const {_electron} = require('playwright')
const host = resolve(process.env.FDUNAV_ROOT || resolve(__dirname, '../../FduNav-Desktop'))
const profile = mkdtempSync(join(tmpdir(), 'fdunav-wallpaper-'))
const artifacts = resolve(process.env.WALLPAPER_ARTIFACTS || resolve(__dirname, '../artifacts'))
mkdirSync(artifacts, {recursive: true})
const photo = join(profile, '晨曦.png')
const clip = join(profile, '流光.webm')
const mp4 = join(profile, '日落.mp4')
const broken = join(profile, 'broken.png')
const desktop = process.argv.includes('--desktop')
const background = process.env.WALLPAPER_BACKGROUND === '1'
const gradients = process.argv.includes('--layout') || process.argv.includes('--views') ||
    execFileSync('ffmpeg', ['-hide_banner', '-filters'], {encoding:'utf8'}).includes(' gradients ')
const gradient = gradients ? 'gradients=size=640x360:r=24:d=2:n=4:speed=.1:type=spiral:c0=0x254881:c1=0x9ddfd0:c2=0x789be5:c3=0x4133a3:seed=1' : 'testsrc2=s=640x360:r=24:d=2'
function generate(input, ...args) {
    execFileSync('ffmpeg', ['-loglevel','error','-f','lavfi','-i',input,'-threads','2',...args])
}
if (!process.argv.includes('--layout') && !process.argv.includes('--views')) {
    generate(gradients ? 'gradients=s=900x600:d=1:n=3:c0=0xffb561:c1=0xe87462:c2=0x74146a:seed=16' : 'testsrc=s=900x600:d=1', '-frames:v', '1', photo)
    generate(gradient, '-pix_fmt', 'yuv420p', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', clip)
    generate('testsrc2=s=1280x720:r=30:d=3,noise=alls=20:allf=t+u', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', mp4)
    writeFileSync(broken, Buffer.from([137,80,78,71,13,10,26,10,1,2,3]))
}

let app, page, frame
const errors = []
const button = (where, name) => where.getByRole('button', {name, exact: true})
const click = name => button(frame, name).click()
// Resize the actual desktop window. Emulating a wider viewport in a smaller
// Electron window can crop the controls on screen even when screenshots pass.
async function resize(width, height) {
    const target = await app.browserWindow(page)
    try {
        const [w, h] = await target.evaluate((win, size) => {
            win.setContentSize(...size)
            win.center()
            return win.getContentSize()
        }, [width, height])
        await page.waitForFunction(([w, h]) =>
            Math.abs(innerWidth - w) <= 2 && Math.abs(innerHeight - h) <= 2, [w, h])
    } finally {
        await target.dispose()
    }
}
const shot = async name => {
    await page.waitForTimeout(520)
    // The headless Linux compositor may skip the first frame on a second
    // window. Request a repaint while capture is pending and retry once.
    const target = await app.browserWindow(page)
    const invalidate = () => target.evaluate(window => window.webContents.invalidate()).catch(() => undefined)
    const timer = setInterval(invalidate, 300)
    const path = join(artifacts, name + '.png')
    try {
        await page.screenshot({timeout: 4000, path}).catch(async error => {
            if (error.name !== 'TimeoutError') throw error
            await invalidate()
            await page.screenshot({timeout: 9000, path})
        })
    } finally {
        clearInterval(timer)
        await target.dispose()
    }
}
async function launch() {
    app = await _electron.launch({
        executablePath: require(join(host, 'node_modules/electron')), cwd: host,
        args: [...(process.platform === 'linux' ? ['--ozone-platform=headless', '--disable-gpu'] : []),
            ...(process.env.WALLPAPER_TEST_SCALE ? ['--force-device-scale-factor='+process.env.WALLPAPER_TEST_SCALE] : []),
            background ? join(__dirname,'background.cjs') : '.'],
        env: {...process.env, FDUNAV_ROOT:host, FDUNAV_USER_DATA_DIR: profile, XDG_CONFIG_HOME: join(profile, 'cfg'), XDG_CACHE_HOME: join(profile, 'cache')}
    })
    page = await app.firstWindow()
    await resize(1000, 700)
    page.setDefaultTimeout(15000)
    page.on('pageerror', error => { errors.push(error.message); console.error('renderer', error) })
    page.on('console', msg => {if (msg.type() === 'error') console.warn('console', msg.text().slice(0, 300))})
}
async function install() {
    await app.evaluate(({dialog}, archive) => {
        dialog.showOpenDialog = async () => ({canceled: false, filePaths: [archive]})
    }, resolve(__dirname, desktop ? '../package-desktop.zip' : '../package.zip'))
    await page.getByRole('tab', {name: '插件', exact: true}).click()
    await button(page, '安装插件').click()
    await page.getByRole('menuitem', {name: '从压缩包安装'}).click()
    const docs = page.getByRole('dialog').filter({hasText: '映景壁纸 · 文档'})
    await docs.waitFor()
    const id = 'local.fdunav.wallpaper'
    const saved = await page.evaluate(id => (window.fdunav?.host.plugins ?? window.plugins).readme(id), id)
    assert.equal(saved.data?.markdown, readFileSync(join(__dirname, '../README.md'), 'utf8'))
    assert.match(await docs.innerText(), /使用整窗界面/)
    assert.match(await docs.innerText(), /恢复默认界面/)
    await button(docs, '关闭文档').click()
    console.log('PASS packaged README saved and displayed')
    await button(page, '启用').click()
    await button(page.getByRole('dialog', {name: '启用插件'}), '启用').click()
    await button(page, '使用整窗界面').click()
}
async function connect() {
    frame = page.frameLocator('.plugin-host-app iframe')
    await button(frame.locator('.app-rail'), '壁纸').waitFor()
    assert.equal(await frame.locator('.window-titlebar').getByRole('button', {name:'壁纸'}).count(), 0)
    await frame.locator('#account-username').waitFor()
    assert.equal(await frame.locator('html').evaluate(() => location.protocol), 'fdunav-plugin:')
}
async function checkTitlebar() {
    const bar = frame.locator('.window-titlebar')
    const controls = frame.locator('.window-controls')
    const drag = page.locator('.plugin-drag-region')
    await drag.waitFor()
    const buttons = await controls.boundingBox()
    const region = await drag.boundingBox()
    assert.equal(await controls.locator('button:enabled').count(), 3)
    assert.ok(region.y === 0 && region.x === 0 && Math.abs(region.height - buttons.height) <= 1)
    assert.ok(region.width <= buttons.x + 0.5 && region.width >= buttons.x - 1)
    // Keep the controls' filter layer intact: hiding the entire header changes
    // Chromium compositing and can introduce +/-2 levels of rounding noise.
    // Only switch the titlebar paint; the old 78% fill is a negative control.
    const clip = {x:0,y:0,width:Math.floor(buttons.x)-1,height:Math.floor(region.height)}
    const visible = await page.screenshot({clip})
    try {
        await bar.evaluate(el => el.style.setProperty('background','transparent','important'))
        const bare = await page.screenshot({clip})
        await bar.evaluate(el => el.style.setProperty('background',
            'color-mix(in srgb, var(--color-bg-canvas) 78%, transparent)','important'))
        const previous = await page.screenshot({clip})
        const comparison = await app.evaluate(({nativeImage}, images) => {
            const [actual, clear, tinted] = images.map(data =>
                nativeImage.createFromBuffer(Buffer.from(data,'base64')).toBitmap())
            let changed = 0
            for (let i=0; i<clear.length; i+=4) {
                if (Math.abs(tinted[i]-clear[i]) > 10 || Math.abs(tinted[i+1]-clear[i+1]) > 10 ||
                    Math.abs(tinted[i+2]-clear[i+2]) > 10) changed++
            }
            return {pixels:clear.length/4, matches:actual.equals(clear), changed}
        }, [visible,bare,previous].map(data=>data.toString('base64')))
        console.log('Titlebar comparison:',comparison)
        assert.ok(comparison.changed > comparison.pixels / 2, 'Old titlebar must be distinguishable')
        assert.ok(comparison.matches, 'The top edge must match the transparent reference')
    } finally {
        await bar.evaluate(el => el.style.removeProperty('background'))
    }
    console.log('PASS titlebar pixels match wallpaper, control buttons excluded from native drag region')
}
async function openFixture() {
    const opened = app.waitForEvent('window')
    const layout = process.argv.includes('--layout')
    // Electron's offscreen surface always reports 1x on Windows. Use a
    // native, hidden BrowserWindow for high-density layout measurements.
    const offscreen = layout && Number(process.env.WALLPAPER_TEST_SCALE || 1) === 1
    let channels = {}
    if (desktop) {
        const {stripTypeScriptTypes} = require('node:module')
        const source = readFileSync(join(host, 'src/shared/host.ts'), 'utf8')
        const {operations} = await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(source)).toString('base64'))
        channels = Object.fromEntries(operations)
    }
    await app.evaluate(({BrowserWindow}, {path,offscreen,layout,channels}) => {
        const fixture = new BrowserWindow({frame:false, width:1000, height:700, show:!layout,
            webPreferences: {offscreen, backgroundThrottling:!layout, sandbox:true, nodeIntegration:false, contextIsolation:true}})
        void fixture.loadFile(path, {query:{channels:JSON.stringify(channels),cold:layout?'':'1'}})
    }, {path:join(__dirname, 'fixture.html'),offscreen,layout,channels})
    page = await opened
    if (!layout && !background) await page.bringToFront()
    page.setDefaultTimeout(22000)
    page.on('pageerror', error => { errors.push(error.message); console.error(error) })
    frame = page.frameLocator('.plugin-host-app iframe')
    if (!layout) {
        await frame.locator('.chat-workspace').waitFor()
        await click('仪表盘')
        console.log('PASS navigation queued during handshake')
    }
    await frame.locator('.dashboard-page').waitFor()
    assert.equal(await frame.locator('html').getAttribute('data-theme'), 'dark')
}
async function checkPages() {
    await openFixture()
    await click('聊天')
    await frame.locator('.chat-welcome').waitFor()
    assert.equal(await frame.locator('.chat-workspace').evaluate(node => getComputedStyle(node).backgroundColor), 'rgba(0, 0, 0, 0)')
    await click('壁纸')
    await click('使用 星河')
    await click('显示设置')
    await click('重置画面')
    await frame.getByRole('slider', {name:'面板不透明度'}).press('PageDown')
    await shot('settings-dark')
    await click('关闭面板')
    await shot('chat-dark')
    const text = frame.getByRole('textbox', {name:'聊天消息'})
    await text.fill('测试输入')
    await text.press('Enter')
    await page.waitForFunction(() => window.sent.length === 1)
    assert.deepEqual(await page.evaluate(() => window.sent), ['测试输入'])
    await click('日历')
    await frame.locator('.calendar-time-scroll').waitFor()
    await shot('calendar-dark')
    await click('待办')
    await frame.locator('.todos-page').waitFor()
    console.log('PASS simulated campus account, dark theme, chat, Enter submit, calendar and to-do views')
    await click('设置')
    if (!desktop) {
        await frame.locator('#settings-tab-llm').click()
        await click('打开原生 LLM 设置')
        await page.waitForFunction(()=>window.nativeOpen==='settings.llm')
        assert.equal(await page.evaluate(()=>window.profileCalls),0)
        console.log('PASS legacy host with no extension uses native LLM settings')
    }
    await page.evaluate(()=>window.mountExtension())
    if (desktop) await frame.locator('#settings-tab-llm').click()
    await frame.locator('[data-wallpaper-mount="settings.llm"]').waitFor()
    assert.equal(await button(frame,'重新载入扩展设置').count(),0)
    console.log('PASS current LLM tab accepts a newly available extension')
    const before=await page.evaluate(()=>window.closeCount)
    await click('壁纸')
    await click('留在此页')
    assert.equal(await page.evaluate(()=>window.closeCount),before)
    await click('壁纸')
    await click('继续打开壁纸库')
    await page.waitForFunction(count=>window.closeCount===count+1,before)
    await click('关闭面板')
    console.log('PASS extension stays mounted on cancel and closes once on confirmation')
    await frame.getByRole('tab',{name:'插件',exact:true}).click()
    await click('插件市场')
    await click('Docs')
    await frame.getByRole('dialog').filter({hasText:'测试文档'}).waitFor()
    await click('关闭文档')
    await click('聊天')
    await frame.locator('.chat-workspace').waitFor()
    await frame.locator('.wp-background img[data-id="night"]').waitFor()
    console.log('PASS in-app market, README dialog and return to chat with wallpaper')
}

async function checkManager(video) {
    const original = await video.elementHandle()
    const assertLayer = async paused => {
        assert.equal(await page.locator('.plugin-host-app iframe').count(), 1)
        await button(frame,'壁纸').waitFor()
        assert.deepEqual(await original.evaluate(v => [v.isConnected, v.paused, v.playbackRate,
            getComputedStyle(v).filter, getComputedStyle(v).objectFit]), [true,paused,1.5,'blur(1px)','contain'])
        assert.equal(await page.evaluate(async () => (await (window.fdunav?.host.plugins ?? window.plugins).get()).data.application), 'local.fdunav.wallpaper')
    }
    await frame.getByRole('tab',{name:'插件',exact:true}).click()
    await frame.locator('.plugin-card').filter({hasText:'映景壁纸'}).waitFor()
    await assertLayer(false)
    await click('插件市场')
    await frame.locator('.plugins-layout.is-market').waitFor()
    await assertLayer(false)
    await click('刷新')
    await frame.locator('.plugins-panel[aria-busy="false"]').waitFor({timeout:45000})
    await assertLayer(false)
    await click('壁纸')
    await click('暂停视频')
    await click('关闭面板')
    await click('插件管理')
    await assertLayer(true)
    await page.evaluate(() => (window.fdunav?.host.plugins ?? window.plugins).openManager({tab:'market'}))
    await frame.locator('.plugins-layout.is-market').waitFor()
    await assertLayer(true)
    await page.evaluate(() => (window.fdunav?.host.plugins ?? window.plugins).openManager({tab:'local'}))
    await frame.locator('.plugins-filters').waitFor()
    await assertLayer(true)
    await frame.getByRole('tab',{name:'账号',exact:true}).click()
    await assertLayer(true)
    await click('壁纸')
    await click('播放视频')
    await click('关闭面板')
    await assertLayer(false)
    await original.dispose()
    console.log('PASS manager, market, refresh, external tab requests and return keep the same video, speed, filter and manual pause')
}

async function run() {
    await launch()
    await install()
    await connect()
    if (process.argv.includes('--layout')) {
        await app.evaluate(({BrowserWindow}) => BrowserWindow.getAllWindows()[0].hide())
        await openFixture()
        await require('./layout.cjs')({app, page, frame, resize, click, shot})
        assert.deepEqual(errors, [])
        return
    }
    if (process.argv.includes('--views')) {
        await checkPages()
        assert.deepEqual(errors, [])
        return
    }
    await frame.locator('.wp-background img[data-id="lake"]').waitFor()
    console.log('PASS archive, consent, full-window SDK handshake, stock sign-in and bundled wallpaper')
    await shot('home')
    await checkTitlebar()
    await click('壁纸')
    await shot('gallery')
    await click('使用 星河')
    await frame.locator('.wp-background img[data-id="night"]').waitFor()
    const chooserPromise = page.waitForEvent('filechooser')
    await click('导入图片或视频 可多选，也可将文件拖到这里')
    const chooser = await chooserPromise
    assert.ok(chooser.isMultiple())
    await chooser.setFiles([photo, clip, broken])
    await button(frame, '使用 流光.webm').waitFor()
    await frame.locator('.wp-problem').filter({hasText:'broken.png'}).waitFor()
    await click('关闭提示')
    assert.equal(await button(frame, '使用 晨曦.png').getAttribute('aria-pressed'), 'true')
    await frame.locator('.wp-background img[src^="blob:"]').waitFor()
    const selected = frame.locator('.wp-background img[src^="blob:"]').last()
    await selected.evaluate(node=>node.dispatchEvent(new Event('error')))
    await button(frame,'重试加载').waitFor()
    const fallback = await frame.locator('.wp-background').evaluate(node=>({
        visible:!node.hidden, url:node.style.backgroundImage, count:node.children.length
    }))
    assert.ok(fallback.visible && fallback.url.includes('lake.svg') && fallback.count===0)
    await click('使用 晨曦.png')
    await selected.waitFor()
    await selected.evaluate(node=>node.dispatchEvent(new Event('error')))
    await click('重试加载')
    await selected.waitFor()
    await page.waitForTimeout(450)
    assert.equal(await frame.locator('.wp-background > *').count(),1)
    console.log('PASS same-item and explicit media retries')
    console.log('PASS PNG, WebM, broken image rejection, partial batch')
    await click('使用 流光.webm')
    const video = frame.locator('.wp-background video')
    await video.waitFor()
    await shot('video')
    await resize(360, 420)
    await shot('compact')
    assert.ok(await video.evaluate(v => v.videoWidth === 640 && v.loop && v.muted && !v.paused && v.currentTime > 0))
    await click('暂停视频')
    assert.ok(await video.evaluate(v => v.paused))
    await click('播放视频')
    await resize(1000, 700)
    await click('显示设置')
    await click('完整')
    await frame.locator('#wp-speed').selectOption('1.5')
    await frame.getByRole('slider', {name:'背景模糊'}).press('ArrowRight')
    await shot('adjust')
    assert.deepEqual(await video.evaluate(v => [getComputedStyle(v).objectFit, getComputedStyle(v).filter, v.playbackRate]), ['contain', 'blur(1px)', 1.5])
    console.log('PASS playback, pause, speed, fit, blur')
    await click('关闭面板')
    await checkManager(video)
    await app.close()
    renameSync(photo, photo + '.old')
    renameSync(clip, clip + '.old')
    execFileSync(require(join(host, 'node_modules/electron')), [
        ...(process.platform === 'linux' ? ['--no-sandbox','--ozone-platform=headless', '--disable-gpu'] : []),
        join(__dirname, 'visibility.cjs')
    ], {timeout:60000, env:{...process.env,FDUNAV_USER_DATA_DIR:profile, XDG_CONFIG_HOME:join(profile, 'cfg'),
        XDG_CACHE_HOME:join(profile, 'cache')}, stdio:['ignore','inherit','pipe']})
    await launch()
    await connect()
    const restored = frame.locator('.wp-background video')
    await restored.waitFor()
    await page.waitForTimeout(450)
    assert.ok(await restored.evaluate(v => v.currentTime > 0 && !v.paused && v.playbackRate === 1.5 && getComputedStyle(v).objectFit === 'contain'))
    console.log('PASS restart after removal of original files')
    await click('壁纸')
    await click('使用 晨曦.png')
    await frame.locator('.wp-background img[src^="blob:"]').waitFor()
    await frame.locator('.wp-background video').waitFor({state: 'detached'})
    assert.ok(statSync(mp4).size > 5 * 1024 * 1024)
    await frame.locator('input[type=file]').setInputFiles(mp4)
    await frame.locator('.wp-problem, .wp-background video').first().waitFor()
    if (await frame.locator('.wp-problem').count()) {
        console.log('MP4 rejected by runtime:', await frame.locator('.wp-problem').textContent())
        await click('关闭提示')
    } else {
        await page.waitForTimeout(420)
        assert.ok(await frame.locator('.wp-background video').evaluate(v => !v.paused && v.currentTime > 0))
        console.log('PASS MP4 / H.264, bytes:', statSync(mp4).size)
    }
    await frame.getByRole('switch', {name:'开启壁纸'}).click()
    await frame.locator('.wp-background').waitFor({state:'hidden'})
    assert.equal(await frame.locator('.wp-background > *').count(), 0)
    await frame.getByRole('switch', {name:'开启壁纸'}).click()
    await click('放大预览')
    await frame.locator('.wp-editor[data-full=true]').waitFor()
    const exitPreview = await button(frame, '退出预览').boundingBox()
    await page.waitForFunction(right => {
        const drag = document.querySelector('.plugin-drag-region')?.getBoundingClientRect()
        return drag && drag.width > 0 && drag.left >= right
    }, exitPreview.x + exitPreview.width, {timeout: 1500})
    const previewDrag = await page.locator('.plugin-drag-region').boundingBox()
    assert.ok(previewDrag.x >= exitPreview.x + exitPreview.width && previewDrag.width > 0)
    await page.keyboard.press('Escape')
    await frame.locator('.wp-editor[data-full=false]').waitFor()
    await click('预览界面')
    assert.ok(await button(frame,'退出预览').evaluate(node=>node===document.activeElement))
    await page.keyboard.press('Escape')
    await frame.locator('.wp-editor[data-full=false]').waitFor()
    assert.ok(await button(frame,'预览界面').evaluate(node=>node===document.activeElement))
    await frame.locator('.wp-upload').evaluate((zone, data) => {
        const transfer = new DataTransfer()
        transfer.items.add(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], '拖放.png', {type:'image/png'}))
        for (const type of ['dragover','drop']) {
            zone.dispatchEvent(new DragEvent(type, {bubbles:true, cancelable:true, dataTransfer:transfer}))
        }
    }, readFileSync(photo + '.old').toString('base64'))
    await button(frame, '使用 拖放.png').waitFor()
    console.log('PASS drag-and-drop import')
    await click('移除 晨曦.png')
    await frame.locator('.wp-confirm:modal').waitFor()
    assert.ok(await button(frame,'取消').evaluate(node=>node===document.activeElement))
    await page.keyboard.press('Escape')
    await frame.locator('.wp-confirm').waitFor({state:'detached'})
    assert.ok(await button(frame,'移除 晨曦.png').evaluate(node=>node===document.activeElement))
    await click('移除 晨曦.png')
    await click('确认移除')
    await button(frame, '使用 晨曦.png').waitFor({state:'detached'})
    await frame.locator('.wp-heading button').first().click()
    await click('取消')
    await button(frame, '使用 拖放.png').waitFor()
    await frame.locator('.wp-heading button').first().click()
    await click('确认移除')
    await frame.locator('.wp-empty').waitFor()
    await click('使用 青岚')
    await frame.locator('#wp-interval').selectOption('30')
    await frame.locator('#wp-interval').press('Escape')
    await frame.locator('.wp-editor').waitFor({state:'detached'})
    assert.ok(await button(frame,'壁纸').evaluate(node=>node===document.activeElement))
    console.log('PASS preview focus, cancel/confirm single and bulk deletion, Esc scope and focus return')
    await frame.locator('.wp-background img[data-id="dusk"]').waitFor({timeout: 41000})
    console.log('PASS real-time 30 second rotation')
    await click('壁纸')
    await frame.locator('#wp-interval').selectOption('0')
    await click('关闭面板')
    await frame.getByRole('tab', {name:'插件'}).click()
    await click('插件市场')
    await frame.locator('.wp-background img[data-id="dusk"]').waitFor()
    await click('恢复默认界面')
    await page.locator('.plugin-host-app').waitFor({state: 'detached'})
    assert.equal(await page.evaluate(async () => (await (window.fdunav?.host.plugins ?? window.plugins).get()).data.application), null)
    console.log('PASS off/on, preview, delete, clear, plugin manager, restore default UI')
    await checkPages()
    assert.deepEqual(errors, [])
}
run().catch(async error => {
    console.error(error)
    if (page && !page.isClosed()) {
        console.error((await page.locator('body').innerText()).slice(0, 500))
        if (page.frames()[1]) console.error((await page.frames()[1].locator('body').innerText()).slice(0, 850))
        await shot('failure')
    }
    process.exitCode = 1
}).finally(async () => { if (app) await app.close() })
