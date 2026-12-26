export function desktopManager(source, desktopOnly) {
    const changes = [
        ['const result = await api.reload()', 'const result = await api.get()'],
        ['await reloadManager(tab)', "if (tab === 'market') await loadMarket(true)"],
        ["if (result.data.installed.length) sessionStorage.setItem(checkUpdatesAfterRefreshKey, '1')", desktopOnly ? `
            if (result.data.installed.length) {
                const checked = await api.checkUpdates(true)
                if (checked.ok) setUpdates(checked.data)
                else setError(checked.error)
            } else setUpdates([])` : ''],
        ['window.location.reload()', '']
    ]
    if (!desktopOnly) {
        const native = "if (api) void run(() => api.openManager({host:true, tab:'local'}), () => {})"
        changes.push(
            ['openWidget(manifest.id, widget.id)', native],
            ['打开{widget.title}', '在原生管理器中打开{widget.title}'],
            ['onClick={() => setShowProxy(true)}', 'onClick={() => {' + native + '}}'],
            ['Github 代理', '原生管理器']
        )
    }
    for (const [target, replacement] of changes) {
        if (source.split(target).length !== 2) throw Error('Check PluginPanel integration: ' + target)
        source = source.replace(target, replacement)
    }
    return source
}
