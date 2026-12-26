import {connection} from './connection'
import {createMobileStore} from './mobileStore'

export const {loadLibrary, loadSettings, saveSettings, loadMedia, addMedia, deleteMedia} =
    createMobileStore(connection.then(client => client.storage))
