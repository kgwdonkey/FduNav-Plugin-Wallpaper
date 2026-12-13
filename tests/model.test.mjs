import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults, nextItem, restore, scenes, timeText} from '../src/model.ts'
import {mediaType} from '../src/media.ts'

test('corrupt options cannot supply CSS, URLs or arbitrary playback settings', () => {
    assert.deepEqual(restore(null, scenes), defaults)
    const result = restore({
        current: 'https://invalid.test/', fit: 'constructor', paused: 1, enabled: false,
        speed: 9, blur: 300, interval: -1, x: -25, y: NaN, panels: 0, veil: Infinity
    }, scenes)
    assert.deepEqual(result, {...defaults, enabled: false, blur: 24, x: 0, panels: 10})
})

test('saved video, crop position and slideshow survive a reload', () => {
    const options = {...defaults, current:'clip', x:11, y:88, speed:1.25, paused:true, shuffle:true, interval:300}
    assert.deepEqual(restore(options, [...scenes, {id:'clip'}]), options)
    assert.equal(restore(options, scenes).current, scenes[0].id)
})

test('previous, next and shuffle wrap without an immediate repeat', () => {
    const [first, second, last] = scenes
    assert.equal(nextItem(scenes, first.id), second)
    assert.equal(nextItem(scenes, last.id), first)
    assert.equal(nextItem(scenes, first.id, false, -1), last)
    assert.equal(nextItem([first], first.id), first)
    for (let i = 0; i < 50; i++) assert.notEqual(nextItem(scenes, second.id, true), second)
    assert.equal(timeText(491.7), '8:11')
})

test('media container detection is independent of extension and declared MIME', () => {
    for (const [hex, mime] of [
        ['ffd8ff','image/jpeg'], ['89504e470d0a1a0a','image/png'],
        ['524946460100000057454250','image/webp'], ['474946383961','image/gif'],
        ['000000186674797061766966','image/avif'], ['1a45dfa3','video/webm'],
        ['000000206674797069736f6d','video/mp4'], ['4f676753','video/ogg']
    ]) assert.equal(mediaType(Buffer.from(hex, 'hex')), mime)
    for (const data of ['', '<svg/>', '<!DOCTYPE html>', 'RIFF....WAVE']) {
        assert.throws(() => mediaType(Buffer.from(data)), /不支持/)
    }
})
