import {connectPlugin} from '@host/plugin-sdk'

export let hostAboutLabel = '在宿主检查更新'
export const connection = connectPlugin().then(client => {
    if (!client.capabilities?.settings) hostAboutLabel = '打开原生设置后选择「关于」'
    return client
})

export async function openHostAbout() {
    const client = await connection
    if (client.capabilities?.settings) return client.settings.open('settings.about')
    return client.window.openPluginManager()
}
