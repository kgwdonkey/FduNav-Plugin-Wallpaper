import {buildScenes} from './scenes.mjs'
import {copyFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build, normalizePath} from '../../FduNav-Desktop/node_modules/vite/dist/node/index.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const host = resolve(root, '../FduNav-Desktop')
await build({
    root, configFile: false, base: './',
    // Keep the original nav handlers, page order and settings action. Only
    // wrap the page list and add the wallpaper action to the pinned group.
    plugins: [{
        name: 'wallpaper-navigation', enforce: 'pre',
        transform(source, id) {
            if (normalizePath(id) === normalizePath(resolve(host, 'src/renderer/src/plugins/PluginPanel.tsx'))) {
                // The parent already reloads when an installed plugin changes.
                // A normal refresh should only re-fetch the list, not restart video.
                // Only the native host may launch another plugin's desktop widget.
                const refresh = 'await reloadManager(tab)'
                const widget = 'openWidget(manifest.id, widget.id)'
                const label = '打开{widget.title}'
                if (![refresh, widget, label].every(part => source.split(part).length === 2)) {
                    this.error('FduNav plugin manager changed. Review refresh and desktop widget handling.')
                }
                return source.replace(refresh, 'await loadMarket(true)')
                    .replace(label, '在原生管理器中打开{widget.title}')
                    .replace(widget, "if (api) void run(() => api.openManager({host:true, tab:'local'}), () => {})")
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
            {find: '@wallpaper/rail', replacement: resolve(root, 'src/Rail.tsx')},
            {find: '@host', replacement: resolve(host, 'src')},
            {find: 'react', replacement: resolve(host, 'node_modules/react')},
            {find: 'react-dom', replacement: resolve(host, 'node_modules/react-dom')},
            // Bundle the stock PluginPanel. Opening the host-only manager
            // instead would unmount the entire application and the wallpaper.
            {find: /^\.\/plugins\/PluginFrame$/, replacement: resolve(root, 'src/HostPages.tsx')}
        ]
    },
    build: {
        target: 'chrome140',
        license: {fileName: 'THIRD_PARTY.md'},
        chunkSizeWarningLimit: 2000
    }
})
for (const file of ['plugin.json', 'LICENSE', 'README.md']) {
    await copyFile(resolve(root, file), resolve(root, 'dist', file))
}
await buildScenes(resolve(root, 'dist'))
