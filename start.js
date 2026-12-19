const mobile = location.protocol === 'http:' && location.hostname === '127.0.0.1'
const path = mobile ? './assets/mobile' : './assets/desktop'
const style = document.createElement('link')
style.rel = 'stylesheet'
style.href = path + '.css'
document.head.appendChild(style)
const bundle = document.createElement('script')
bundle.type = 'module'
bundle.src = path + '.js'
document.head.appendChild(bundle)
