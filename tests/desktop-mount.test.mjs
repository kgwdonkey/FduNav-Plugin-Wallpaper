import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as flush} from 'node:timers/promises'
import {desktopMount} from '../src/desktopMount.ts'

const initial = {x:120, y:60, width:640, height:480}
const resized = {...initial, width:430, height:310}
const settings = 'settings.llm'
const page = 'plugin.demo.chaoxing/homework'
const ok = {ok:true}
const notReady = {ok:false, error:'请先完成账号与消息偏好设置。'}

function fixture() {
    const calls = [], responses = [], listeners = new Set()
    const ui = {
        state:{},
        async mount(route, region) {
            calls.push(['mount', route, region])
            return responses.shift() ?? ok
        },
        async setRegion(region) { calls.push(['region', region]); return ok },
        async unmount() { calls.push(['close']); return ok }
    }
    const events = {on(topic, listener) {
        assert.equal(topic, 'host:view.changed')
        listeners.add(listener)
        return () => listeners.delete(listener)
    }}
    const change = (setup = undefined) => {
        ui.state = {setup}
        for (const listener of listeners) listener(ui.state)
    }
    return {mount:desktopMount({ui, events}), calls, responses, listeners, change}
}

test('a late host setup notification retries only the pending settings mount in the most recent bounds',async () => {
    const {mount,calls,responses,listeners,change} = fixture()
    responses.push(notReady)
    const pending = mount.open(settings,initial)
    await flush()
    await mount.setRegion({...resized,width:360})
    await mount.setRegion(resized)
    assert.deepEqual(calls,[['mount',settings,initial]])
    change()
    await pending
    change()
    assert.deepEqual(calls,[['mount',settings,initial],['mount',settings,resized]])
    assert.equal(listeners.size,0)
})

test('a ready notification racing the rejection is consumed once',async () => {
    const {mount,calls,responses,change} = fixture()
    const response = Promise.withResolvers()
    responses.push(response.promise)
    const pending = mount.open(settings,initial)
    change()
    response.resolve(notReady)
    await pending
    assert.deepEqual(calls,[['mount',settings,initial],['mount',settings,initial]])
})

test('navigating away during host setup never brings back the previous extension',async () => {
    const {mount,calls,responses,listeners,change} = fixture()
    responses.push(notReady)
    const pending = mount.open(settings,initial)
    await flush()
    await mount.close()
    await mount.open(page,resized)
    change()
    await pending
    assert.deepEqual(calls,[['mount',settings,initial],['close'],['mount',page,resized]])
    assert.equal(listeners.size,0)
})

test('old acknowledgments cannot overwrite a replacement or apply a stale resize',async () => {
    const {mount,calls,responses,listeners} = fixture()
    const response = Promise.withResolvers()
    responses.push(response.promise)
    const pending = mount.open(settings,initial)
    await mount.setRegion(resized)
    await mount.close()
    await mount.open(page,initial)
    response.resolve(ok)
    await pending
    assert.deepEqual(calls,[['mount',settings,initial],['close'],['mount',page,initial]])
    assert.equal(listeners.size,0)
})

test('the first page resize waits for mount acceptance and coalesces subsequent sizes',async () => {
    const {mount,calls,responses} = fixture()
    const response = Promise.withResolvers()
    responses.push(response.promise)
    const pending = mount.open(page,initial)
    await mount.setRegion({...resized,width:450})
    await mount.setRegion(resized)
    assert.deepEqual(calls,[['mount',page,initial]])
    response.resolve(ok)
    await pending
    assert.deepEqual(calls,[['mount',page,initial],['region',resized]])
})

test('explicit setup requirements and unrelated errors never trigger a retry',async () => {
    for (const setup of ['login','preferences',undefined]) {
        const {mount,calls,responses,listeners,change} = fixture()
        change(setup)
        const response = setup ? notReady : {ok:false,error:'该设置没有可用的插件视图。'}
        responses.push(response)
        await assert.rejects(mount.open(settings,initial),{message:response.error})
        change()
        assert.equal(listeners.size,0)
        assert.equal(calls.length,1)
    }
})

test('the initialization wait is bounded and releases its subscription',async t=>{
    t.mock.timers.enable({apis:['setTimeout']})
    const {mount,calls,responses,listeners} = fixture()
    responses.push(notReady)
    const pending=assert.rejects(mount.open(settings,initial),{message:notReady.error})
    await flush()
    t.mock.timers.tick(8001)
    await pending
    assert.equal(listeners.size,0)
    assert.equal(calls.length,1)
})
