const {app} = require('electron')
const {basename, join} = require('node:path')
if (!basename(process.env.FDUNAV_USER_DATA_DIR || '').startsWith('fdunav-wallpaper-')) throw Error('Expected isolated profile')
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('host-resolver-rules','MAP * ~NOTFOUND, EXCLUDE 127.0.0.1')
app.on('browser-window-created',(_,win)=>{
    win.setOpacity(0)
    win.setSkipTaskbar(true)
    win.show=()=>win.showInactive()
    win.focus=()=>{}
})
require(join(process.env.FDUNAV_ROOT,'out/main/index.js'))
