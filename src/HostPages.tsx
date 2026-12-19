import {createContext, useContext, type ComponentProps} from 'react'
import {SettingsView as StockSettings} from '@host/renderer/src/plugins/SettingsView'
import {SettingSlot, useFrameRegion} from './SettingSlot'
import type {PluginClient} from '@host/plugin-sdk'
import type {PluginFrameSpec} from '@host/renderer/src/plugins/runtime'

export const Host = createContext<{client: PluginClient; covered: boolean} | null>(null)

export function SettingsView(props: ComponentProps<typeof StockSettings>) {
    const {client, covered} = useContext(Host)!
    if (!props.session.tabAllowed(props.id)) return null
    return <SettingSlot key={props.id} client={client} route={`settings.${props.id}`} active={!covered}>
        <StockSettings {...props}/>
    </SettingSlot>
}

export function PluginFrame({spec}: {spec: PluginFrameSpec}) {
    const {client, covered} = useContext(Host)!
    const {ref, failed, retry} = useFrameRegion(client, spec.surface as `plugin.${string}`,
        covered || !spec.surface.startsWith('plugin.') ? undefined : spec.manifest.id)
    return <div ref={ref} style={{height: '100%'}}>
        {failed && <button type="button" className="secondary-button" onClick={retry}>重新载入插件页面</button>}
    </div>
}
