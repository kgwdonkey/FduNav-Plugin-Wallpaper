import {desktopManager} from './manager.mjs'
import {buildScenes} from './scenes.mjs'
import {copyFile, readFile, writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {root, host as desktop, mobileHost, vite, desktopOnly, modern} from './host.mjs'
const {build, normalizePath} = await vite()
const output = resolve(root, desktopOnly ? 'dist-desktop' : 'dist')
const targets = [['desktop', desktop]]
if (!desktopOnly) targets.push(['mobile', mobileHost])
for (const [name, host] of targets) {
    const mobile = name === 'mobile'
    const legacyDesktop = !mobile && modern && !desktopOnly
    await build({
        root, configFile: false, base: './',
        define: {
            'import.meta.env.WALLPAPER_MOBILE': JSON.stringify(String(mobile)),
            'import.meta.env.WALLPAPER_LEGACY_DESKTOP': JSON.stringify(String(legacyDesktop))
        },
        plugins: [{
            name: 'wallpaper-navigation', enforce: 'pre',
            transform(source, id) {
                if (normalizePath(id).includes('/src/preload/')) this.error('Plugin bundles cannot load host preloads.')
                if (normalizePath(id) === normalizePath(resolve(host, 'src/renderer/src/AboutPanel.tsx'))) {
                    if (desktopOnly) return
                    if (legacyDesktop) {
                        const action = 'onClick={() => void check()}'
                        if (source.split(action).length !== 2) this.error('Check AboutPanel update action')
                        return "import {openHostAbout} from '@wallpaper/connection'\n" +
                            source.replace(action, 'onClick={() => void openHostAbout().catch(() => setError("无法打开宿主设置。"))}')
                    }
                    const guard = 'if (!updates || checking) return'
                    const refresh = '{updates && <button'
                    if (![guard, refresh, 'const updates = window.appUpdates', 'className={`about-refresh',
                        'aria-label="检查更新"', 'onClick={() => void check()}><Icon name="refresh"/>',
                        'setChecking(true)', 'setChecking(false)', '{error && <p'].every(part => source.split(part).length === 2)) {
                        this.error('FduNav AboutPanel changed. Review the native update action.')
                    }
                    return "import {hostAboutLabel, openHostAbout} from '@wallpaper/connection'\n" +
                        source.replace(refresh, '{<button title={updates ? undefined : hostAboutLabel}')
                            .replace(guard, `if (checking) return
                            if (!updates) {
                                setError('')
                                setChecking(true)
                                try {
                                    await openHostAbout()
                                } catch {
                                    setError('无法打开宿主设置，请在原生界面的「关于」中检查更新。')
                                } finally {
                                    setChecking(false)
                                }
                                return
                            }`)
                }
                if (normalizePath(id) === normalizePath(resolve(host, 'src/renderer/src/plugins/PluginPanel.tsx'))) {
                    const refresh = 'await reloadManager(tab)'
                    const widget = 'openWidget(manifest.id, widget.id)'
                    const label = '打开{widget.title}'
                    const check = '!updateApi || !installedReady'
                    const action = "if (api) void run(() => api.openManager({host:true, tab:'local'}), () => {})"
                    const button = 'onClick={checkUpdates}'
                    if (!mobile && modern) return desktopManager(source, desktopOnly)
                    const required = source.includes(button) ? [refresh, widget, label, check, button] : [refresh, widget, label]
                    if (!required.every(part => source.split(part).length === 2)) {
                        this.error('FduNav plugin manager changed. Review refresh and desktop widget handling.')
                    }
                    return source.replace(refresh, "if (tab === 'market') await loadMarket(true)")
                        .replace(
                            /useEffect\(\(\) => \{\s*void loadMarket\(true\)\s*\}, \[\]\)/,
                            `const [marketRequested, requestMarket] = useState(false)
                            useEffect(() => {
                                if (tab !== 'market' || marketRequested) return
                                requestMarket(true)
                                void loadMarket(true)
                            }, [tab, marketRequested])`
                        )
                        .replace(label, '在原生管理器中打开{widget.title}')
                        .replace(widget, action)
                        .replace('window.location.reload()', '')
                        .replace(check, '!installedReady')
                        .replace(button, `title={updateApi ? undefined : '在原生管理器检查更新'} onClick={updateApi ? checkUpdates : () => {${action}}}`)
                }
                if (normalizePath(id) !== normalizePath(resolve(host, 'src/renderer/src/App.tsx'))) return
                const start = '<nav className="app-rail" aria-label="应用导航">'
                const end = '<div className="rail-bottom">'
                if (source.split(start).length !== 2 || source.split(end).length !== 2) {
                    this.error('FduNav navigation changed. Check the sidebar integration before building.')
                }
                return "import {RailPages, WallpaperButton} from '@wallpaper/rail'\n" +
                    source.replace(start, start + '<RailPages>').replace(end, '</RailPages><WallpaperButton/>' + end)
            }
        }],
        resolve: {
            alias: [
                {find: '../../preload/mobile', replacement: resolve(root, 'src/mobileServices.ts')},
                {find: './PluginFrame', replacement: resolve(root, 'src/HostPages.tsx')},
                ...(mobile ? [{find: /^\.\/library$/, replacement: resolve(root, 'src/mobileLibrary.ts')}] : []),
                {find: '@wallpaper/session', replacement: resolve(root, desktopOnly ? 'src/desktop.ts' : 'src/connection.ts')},
                {find: '@wallpaper/connection', replacement: resolve(root, 'src/connection.ts')},
                {find: '@wallpaper/rail', replacement: resolve(root, 'src/Rail.tsx')},
                {find: '@host', replacement: resolve(host, 'src')},
                {find: 'react', replacement: resolve(host, 'node_modules/react')},
                {find: 'react-dom', replacement: resolve(host, 'node_modules/react-dom')},
                {find: /^\.\/plugins\/(?:PluginFrame|SettingsView)$/, replacement: resolve(root, 'src/HostPages.tsx')}
            ]
        },
        build: {
            target: mobile ? ['chrome110', 'safari16.4'] : 'chrome140',
            cssTarget: mobile ? ['chrome110', 'safari16.4'] : 'chrome140',
            outDir: output, emptyOutDir: !mobile,
            cssCodeSplit: false,
            rolldownOptions: {
                input: resolve(root, mobile ? 'src/mobile.ts' : 'src/main.tsx'),
                output: {
                    entryFileNames: 'assets/' + name + '.js',
                    assetFileNames: asset => asset.names.some(n => n.endsWith('.css'))
                        ? 'assets/' + name + '.css' : 'assets/[name]-[hash][extname]'
                }
            },
            license: {fileName: mobile ? 'THIRD_PARTY_MOBILE.md' : 'THIRD_PARTY.md'},
            chunkSizeWarningLimit: 2000
        }
    })
}
for (const file of ['index.html', 'start.js', 'plugin.json', 'LICENSE', 'README.md']) {
    await copyFile(resolve(root, file), resolve(output, file))
}
const versions = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
const current = JSON.parse(await readFile(resolve(output, 'plugin.json'), 'utf8'))
if (versions.version !== current.version || current.apiVersion !== 1 ||
    !/^2\.\d+\.\d+$/.test(versions.desktopVersion)) throw Error('Check release versions for desktop and universal packages')
if (desktopOnly) {
    const file = resolve(output, 'plugin.json')
    const manifest = current
    delete manifest.permissions
    manifest.apiVersion = 2
    manifest.version = versions.desktopVersion
    manifest.description = '适用于 FduNav 桌面端 API 2。' + manifest.description.replace('侧栏或底部导航', '侧栏')
    await writeFile(file, JSON.stringify(manifest, null, 2) + '\n')
}
await buildScenes(output)
