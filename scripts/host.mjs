import {existsSync, readFileSync, unlinkSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {spawnSync} from 'node:child_process'

export const root = fileURLToPath(new URL('..', import.meta.url))
export const host = resolve(process.env.FDUNAV_ROOT || join(root, '../FduNav-Desktop'))
export const mobileHost = resolve(process.env.FDUNAV_MOBILE_ROOT || join(root, '../FduNav-Mobile'))
export const desktopOnly = process.argv.includes('--desktop')
export const modern = existsSync(join(host, 'src/plugin-sdk/legacy-api.ts'))
if (desktopOnly && !modern) throw Error('请把 FDUNAV_ROOT 指向支持 API 2 的桌面主程序。')
if (!desktopOnly && !existsSync(join(mobileHost, 'src/renderer/src/touch.ts'))) {
    throw Error('请将 FDUNAV_MOBILE_ROOT 指向已安装依赖的 FduNav-Mobile 源码目录。')
}
if (!existsSync(join(host, 'src/renderer/src/useAppSetup.ts'))) {
    throw Error('请将 FDUNAV_ROOT 指向包含新版设置初始化、已安装依赖的 FduNav 源码目录。')
}

const requireHost = createRequire(join(host, 'package.json'))
export const vite = () => import(pathToFileURL(requireHost.resolve('vite')).href)

function typecheck(host) {
    const source = readFileSync(join(root, 'tsconfig.json'), 'utf8')
    const config = JSON.parse(source, (_, value) => typeof value === 'string' &&
        value.startsWith('../FduNav-Desktop/') ? resolve(host, value.slice('../FduNav-Desktop/'.length)) : value)
    config.exclude = host === mobileHost ? ['src/desktop.ts'] : ['src/mobile.ts']
    if (!desktopOnly) config.exclude.push('src/desktop.ts', 'src/desktopMount.ts')
    if (desktopOnly) config.compilerOptions.paths['@wallpaper/session'] = ['./src/desktop.ts']
    const file = join(root, '.tsconfig-' + process.pid + '.json')
    writeFileSync(file, JSON.stringify(config), {flag: 'wx'})
    try {
        const run = spawnSync(process.execPath, [join(host, 'node_modules/typescript/bin/tsc'), '-p', file],
            {stdio: 'inherit', windowsHide: true})
        if (run.error) throw run.error
        process.exitCode = run.status ?? 1
    } finally {
        unlinkSync(file)
    }
}

if (import.meta.main) {
    typecheck(host)
    if (!desktopOnly && !process.exitCode) typecheck(mobileHost)
}
