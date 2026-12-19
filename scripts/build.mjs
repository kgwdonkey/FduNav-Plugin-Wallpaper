import {buildScenes} from './scenes.mjs'
import {copyFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {root, host as desktop, mobileHost, vite} from './host.mjs'
const {build, normalizePath} = await vite()
for (const [name, host] of [['desktop', desktop], ['mobile', mobileHost]]) {
    const mobile = name === 'mobile'
    await build({
        root, configFile: false, base: './',
        define: {'import.meta.env.WALLPAPER_MOBILE': JSON.stringify(String(mobile))},
        plugins: [{
            name: 'wallpaper-navigation', enforce: 'pre',
            transform(source, id) {
                if (normalizePath(id).includes('/src/preload/')) this.error('Plugin bundles cannot load host preloads.')
                if (normalizePath(id) === normalizePath(resolve(host, 'src/renderer/src/AboutPanel.tsx'))) {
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
                    if (![refresh, widget, label, check, button].every(part => source.split(part).length === 2)) {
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
            emptyOutDir: !mobile,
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
    await copyFile(resolve(root, file), resolve(root, 'dist', file))
}
await buildScenes(resolve(root, 'dist'))
