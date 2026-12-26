// Playwright holds browser focus, so run this check in plain Electron.
// The caller supplies the temporary profile with the selected WebM.
const {app} = require('electron')
const assert = require('node:assert/strict')
const {setTimeout: wait} = require('node:timers/promises')
const {basename, resolve} = require('node:path')
assert.match(basename(process.env.FDUNAV_USER_DATA_DIR || ''), /^fdunav-wallpaper-/)

async function check(window) {
    const state = async () => {
        const frame = window.webContents.mainFrame.frames.find(f => f.url.startsWith('fdunav-plugin:'))
        if (!frame) return null
        return frame.executeJavaScript(`(() => {
            const video = document.querySelector('.wp-background video')
            if (!video || video.readyState < 2) return null
            return [document.hidden, video.paused]
        })()`)
    }
    async function expectState(expected) {
        let result
        for (let i = 0; i < 50; i++) {
            await wait(200)
            result = await state()
            if (String(result) === String(expected)) break
        }
        console.log('visible:', window.isVisible(), 'hidden/paused:', result)
        assert.deepEqual(result, expected)
    }
    // Windows can report a fully occluded, unminimized window as hidden.
    // Bring only this temporary test window forward, keeping visibility
    // tracking enabled so minimize, restore and hide exercise real events.
    const background=process.env.WALLPAPER_BACKGROUND==='1'
    if (!background && process.platform === 'win32') {
        window.setAlwaysOnTop(true)
    }
    function show() {
        if (background) return window.showInactive()
        window.show()
        if (process.platform === 'win32') {
            window.moveTop()
            window.focus()
        }
    }
    show()
    await expectState([false, false])
    if (process.platform === 'win32') {
        window.minimize()
        await expectState([true, true])
        // Do not race the native minimize animation when restoring.
        await wait(500)
        window.restore()
        show()
        await expectState([false, false])
        console.log('PASS native minimize and restore')
    }
    window.hide()
    await expectState([true, true])
    show()
    await expectState([false, false])
    console.log('PASS native hide and resume')
    const frame = window.webContents.mainFrame.frames.find(f => f.url.startsWith('fdunav-plugin:'))
    await frame.executeJavaScript(`document.querySelector('.wp-launch').click()`)
    await wait(250)
    await frame.executeJavaScript(`document.querySelector('.wp-transport [aria-label="暂停视频"]').click()`)
    await expectState([false, true])
    window.hide()
    await expectState([true, true])
    show()
    await expectState([false, true])
    await frame.executeJavaScript(`document.querySelector('.wp-transport [aria-label="播放视频"]').click()`)
    await expectState([false, false])
    await frame.executeJavaScript(`document.querySelector('[aria-label="关闭面板"]').click()`)
    console.log('PASS manual pause survives hide and show')
}

app.once('browser-window-created', (_, window) => {
    window.webContents.once('did-finish-load', () => {
        check(window).then(() => app.quit(), err => { console.error(err); app.exit(1) })
    })
})
const host = process.env.FDUNAV_ROOT || resolve(__dirname, '../../FduNav-Desktop')
if (process.env.WALLPAPER_BACKGROUND==='1') require('./background.cjs')
else require(resolve(host, 'out/main/index.js'))
