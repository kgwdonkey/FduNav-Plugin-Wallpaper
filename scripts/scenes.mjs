// Original offline vector landscapes. All geometry is generated at build time.
import {writeFile} from 'node:fs/promises'

const palettes = [
    ['lake', 36, 831, 344, '#60b6c7', '#d7e8d8', '#ffe2a3', '#fffbdc', '#82ccbf', '#227989',
        ['#acc8ad', '#72aba1', '#488e8e', '#256b74', '#154e58', '#0b333c']],
    ['dusk', 88, 704, 472, '#857abc', '#ff9a77', '#ffcb77', '#ffedac', '#ff9672', '#8a5182',
        ['#ed947c', '#d76e71', '#a35674', '#734369', '#483660', '#2c244b']],
    ['night', 176, 999, 245, '#101639', '#495591', '#db9baf', '#f8f6e5', '#6182bd', '#132754',
        ['#8174a2', '#586798', '#394979', '#2c396a', '#1a264a', '#0a1532']]
]

function draw([name, seed, sunX, sunY, top, sky, horizon, light, lake, deep, ridges]) {
    const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647
    const round = Math.round
    const night = name === 'night'
    const gradient = (id, colors) => `<linearGradient id="${id}" x2="0%" y2="100%">${colors.map((color, i) =>
        `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080">
    <defs>${gradient('sky', [top, sky, horizon])}${gradient('lake', [lake, deep])}
    <radialGradient id="halo"><stop stop-color="${light}" stop-opacity=".75"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
    <path id="fir" d="M0 -100L-6 -78L-3 -80L-10 -64L-5 -66L-12 -54L-8 -55L-16 -39L-7 -42L-19 -25L-11 -26L-22 -11L-2 -15V0H2V-14L21 -10L10 -27L17 -25L9 -43L15 -37L7 -55L12 -52L5 -68L9 -65L3 -81L6 -78Z"/>
    <path id="bird" d="M-25 -8Q-10 -10 0 0Q9 -16 24 -13Q10 -10 1 5Q-12 -6 -25 -8"/>
    </defs><rect width="1920" height="716" fill="url(#sky)"/>
    <circle cx="${sunX}" cy="${sunY}" r="${night ? 225 : 530}" fill="url(#halo)" opacity="${night ? 0.35 : 0.85}"/>
    <circle cx="${sunX}" cy="${sunY}" r="${night ? 66 : 104}" fill="${light}"/>`
    if (night) {
        for (let i = 0; i < 275; i++) {
            const x = round(1920 * rng()), y = round(475 * rng())
            if (Math.hypot(x - sunX, y - sunY) < 80) continue
            svg += `<circle cx="${x}" cy="${y}" r="${(rng() * 1.9 + 0.4).toFixed(1)}" fill="white" opacity="${rng().toFixed(1)}"/>`
        }
        svg += '<path d="M500 60l-246 138 4 1" fill="white" opacity=".85"/>'
    } else {
        for (let i = 0; i < 27; i++) {
            const x = round(rng() * 2200 - 300), y = round(100 + rng() * 380), w = round(rng() * 350 + 50)
            svg += `<path d="M${x} ${y}q${w / 2} ${-round(rng() * 18)} ${w} -4Z" fill="${light}" opacity=".31"/>`
        }
    }
    // Midpoint displacement retains a clear valley around the light.
    function ridge(x1, y1, x2, y2, noise) {
        if (x2 - x1 < 5) return `L${round(x2)} ${round(y2)}`
        const x = (x1 + x2) / 2, y = (y1 + y2) / 2 + noise * (rng() - 0.5)
        return ridge(x1, y1, x, y, noise * .61) + ridge(x, y, x2, y2, noise * .61)
    }
    for (let j = 0; j < 4; j++) {
        const mid = sunX + round((rng() - .5) * 335)
        const left = round(205 + j * 92 + rng() * 120)
        const right = round(260 + j * 68 + rng() * 160)
        const low = 536 + 54 * j
        const path = ridge(0, left, mid, low, 300) + ridge(mid, low, 1920, right, 255)
        svg += `<path d="M0 ${left}${path}V720H0Z" fill="${ridges[j]}"/>`
    }
    svg += '<rect y="715" width="1920" height="365" fill="url(#lake)"/>'
    for (let i = 0; i < 420; i++) {
        const delta = rng()
        const x = i % 3 === 0 ? sunX + (rng() - .5) * (200 + delta * 220) : rng() * 1920
        const c = Math.abs(x - sunX) < 110 + delta * 50 ? light : rng() > .55 ? ridges[4] : lake
        svg += `<path d="M${round(x)} ${round(716 + delta * 365)}h${round(12 + rng() * 175)}" stroke="${c}" stroke-width="${1 + round(rng() * 3)}" opacity="${(.15 + rng() * .48).toFixed(2)}"/>`
    }
    function shore(side, y, width, slope, color, size) {
        svg += `<g transform="translate(${side ? 1920 : 0} ${y}) scale(${side ? -1 : 1} 1)" fill="${color}">`
        const points = []
        for (let i = 0; i < 85; i++) {
            const x = i * width / 85
            const height = round(-slope * Math.pow(1 - i / 85, 1.6) - rng() * 7)
            const scale = (.08 + (1 - i / 85) * (.25 + rng() ** 2) * size).toFixed(2)
            svg += `<use href="#fir" transform="translate(${round(x)} ${height + 6}) scale(${scale})"/>`
            points.push(`${round(x)} ${height}`)
        }
        svg += `<path d="M0 0L${points.join('L')}L${width} 5L0 36Z"/></g>`
    }
    shore(1, 744, 614, 115, ridges[4], .71)
    shore(0, 780, 795, 170, ridges[4], 1.15)
    shore(0, 844, 540, 114, ridges[5], 1.87)
    shore(1, 918, 486, 194, ridges[5], 2.26)
    if (!night) {
        for (const [x, y, size] of [[-205, -60, 1], [-257, -39, .65], [-184, -97, .5], [-332, -68, .47], [-126, -78, .62]]) {
            svg += `<use href="#bird" transform="translate(${sunX + x} ${sunY + y}) scale(${size})" fill="${ridges[5]}"/>`
        }
    }
    svg += `<path d="M0 1080V905L220 1015L655 1080ZM1920 1080V841L1715 994L1301 1080Z" fill="${ridges[5]}"/>`
    return svg + '</svg>'
}

export async function buildScenes(dir) {
    for (const palette of palettes) await writeFile(`${dir}/${palette[0]}.svg`, draw(palette))
}
