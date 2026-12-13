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
            // The SDK opens other plugin pages in the parent window. The nested
            // copy of App must never try to run its own plugin manager or iframe.
            {find: /^\.\/plugins\/Plugin(Frame|Panel)$/, replacement: resolve(root, 'src/HostPages.tsx')}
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
