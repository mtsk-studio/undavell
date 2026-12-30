// Release contract shared by local builds and Pages. No graphics device required.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as source from 'undavell'
import * as full from 'undavell/standalone'
import * as water from 'undavell/water'
import * as bake from 'undavell/bake'
import * as packedBake from './dist/undavell-bake.js'

const examples = await import('./examples/workshop.mjs')
const fork = examples.fork()
assert.ok(fork.depthPaint)
for (const patch of [fork, examples.beach, examples.channels, examples.storm, examples.graphic, examples.pool, examples.tank]) {
  const preset = water.recipe('ocean', 'natural', 'day', patch)
  const restored = full.waterPatch(JSON.stringify(preset), 'scene')
  assert.equal(restored.scene, preset.scene)
  if (patch.waveLayers) assert.equal(restored.waveLayers.length, patch.waveLayers.length)
}

// Exercise every public import scope with a file containing both spatial data
// and animation. Check that the published guide covers the same choices.
const readSource = path => readFile(new URL(path, import.meta.url), 'utf8')
const types = await readSource('./src/index.d.ts')
const guide = await readSource('./INTEGRATION.md')
const scopes = types.match(/^export type TransferScope = (.+)$/m)[1].match(/\w+/g).sort()
const scopeGuide = guide.split('### Choose what to import')[1].split('\n## ')[0]
const documented = [...scopeGuide.matchAll(/^\| `(\w+)` \|/gm)].map(row => row[1]).sort()
assert.deepEqual(documented, scopes, 'Keep the import guide in sync with TransferScope')
const basin = source.recipe('ocean', 'natural', 'day', {
  ...fork, ...examples.storm, ...examples.pool, ...examples.channels
})
const saved = JSON.stringify(basin)
for (const scope of scopes) {
  const expected = source.waterPatch(saved, scope)
  for (const mod of [water, full]) assert.deepEqual(mod.waterPatch(saved, scope), expected, scope)
}
for (const mod of [source, water, full]) {
  const host = mod.recipe('ocean', 'natural', 'day')
  for (const scope of ['water', 'finish']) {
    const patch = mod.waterPatch(host, scope)
    assert.equal(patch.regions, null)
    delete patch.regions
    assert.deepEqual(mod.waterPatch({ ...basin, ...patch }, 'scene').regions, basin.regions)
  }
}

const text = name => readFile(new URL('./dist/' + name, import.meta.url), 'utf8')
const html = await text('Undavell.html')
const web = await text('index.html')
const bank = await text('recordings.js')
const worker = await text('map-worker.js')
assert.equal(bank, (await readSource('studio/recordings.js')).replaceAll('\r\n', '\n'))
assert.ok(web.includes(await text('undavell.js')))
assert.ok(web.includes("import('./recordings.js')") && web.includes("new Worker('./map-worker.js')"))
assert.ok(!web.includes('id="mapJobSource"') && !web.includes('Promise.resolve({fieldRecordings:'))
assert.ok(!html.includes("import('./recordings.js')"))
assert.ok(html.includes('id="mapJobSource">' + worker + '</script>'))
assert.ok(html.length - web.length > bank.length, 'Keep optional resources off the first load')
const cards = JSON.parse(web.match(/const starterPreviews=(\{.*\})/)[1])
const embedded = JSON.parse(html.match(/const starterPreviews=(\{.*\})/)[1])
// The four type cards reuse the same Open Sea renders as the scene grid.
// Check full coverage instead of counting duplicate settings twice.
for (const style in source.waterTypes) for (const scene in source.scenes) {
  const prefix = './previews/1-' + style + '-' + scene + '-'
  assert.ok(Object.values(cards).some(path => path.startsWith(prefix)), 'Missing preview ' + prefix)
}
assert.deepEqual(Object.keys(embedded), Object.keys(cards))
for (const [id, path] of Object.entries(cards)) {
  assert.match(path, /^\.\/previews\/[a-z0-9-]+\.webp$/)
  const image = await readFile(new URL('studio/'+path.slice(2), import.meta.url))
  assert.equal(embedded[id], 'data:image/webp;base64,' + image.toString('base64'))
}
const credits = await readFile(new URL('./credits.txt', import.meta.url), 'utf8')
assert.equal(await text('credits.txt'), credits.replaceAll('\r\n', '\n'))
assert.ok(html.includes(Buffer.from(await text('credits.txt')).toString('base64')))
const schema = JSON.parse(await text('undavell.schema.json'))
assert.ok(html.includes(await text('undavell.js')))
assert.match(html, /id="mapJobSource"/)
assert.match(html, /id="sound" aria-pressed="false"/)
assert.match(html, /id="mercuryMark"[^>]*>\s*<img src="data:image\/webp;base64,/)
assert.match(html, /id="mercuryName"[^>]*>\s*<img src="data:image\/webp;base64,/)
assert.match(html, /<progress aria-labelledby="loadingText">/)
assert.doesNotMatch(html, /(?:src|href)="\/(?:studio|src)\//)
for (const file of ['undavell.js', 'undavell-water.js', 'undavell-bake.js']) {
  const code = await text(file)
  assert.match(code, /^\/\*! Undavell by MTSK Studio/)
  assert.doesNotMatch(code, /installMercury|mercuryMark|studioAudio|AudioContext/)
}
for (const [original, bundled] of [[source, full], [source, water], [bake, packedBake]]) {
  assert.deepEqual(Object.keys(bundled), Object.keys(original))
}
assert.deepEqual(schema.properties.preset.enum, Object.keys(source.presets))
for (const id of Object.keys(source.gameLooks)) {
  const colors = new Set()
  for (const scene of Object.keys(source.scenes)) {
    const settings = source.recipe(scene, 'game', 'day')
    const look = source.gamePatch(settings, id)
    colors.add(look.deep)
    assert.equal(source.gameLookKey({...settings,...look}), id)
    assert.deepEqual(water.gamePatch(settings,id), look)
    assert.deepEqual(full.gamePatch(settings,id), look)
    assert.equal(look.physics, undefined)
    assert.equal(look.weather, undefined)
  }
  assert.equal(colors.size, Object.keys(source.scenes).length)
}
let total = 0
for (const scene of Object.keys(source.scenes)) {
  for (const style of Object.keys(source.waterTypes)) {
    for (const light of Object.keys(source.conditions)) {
      const expected = source.recipe(scene, style, light)
      assert.equal(expected.physics, 'physical')
      assert.equal(expected.gravity, 9.81)
      assert.equal(expected.bedDepth, {ocean:42, cove:9, falls:4.5, swamp:1.2, oasis:2.6, tank:4}[scene])
      if (style === 'anime' || style === 'game') {
        for (const [key, [min,, step]] of Object.entries(source.ranges)) {
          const offset = (expected[key] - min) / step
          assert.ok(Math.abs(offset - Math.round(offset)) < 1e-5, scene + ' slider ' + key)
        }
      }
      for (const module of [water, full]) {
        assert.deepEqual(module.recipe(scene, style, light), expected)
        assert.equal(module.waterPatch(JSON.stringify(expected), 'scene').scene, scene)
      }
      total++
    }
  }
}
assert.match(await text('undavell.js'), /\/\* Begin landscape \*\//)
assert.doesNotMatch(await text('undavell-water.js'), /\/\* Begin landscape \*\//)
for (const preset of Object.keys(source.oceanLooks)) {
  assert.ok(source.oceanLooks[preset])
  for (const lib of [water, full]) {
    assert.deepEqual(lib.oceanLooks[preset], source.oceanLooks[preset])
  }
}
const effectControls = [
  'swellPeriod', 'waveGroups', 'windGrain', 'fftVariation', 'orbitalChop', 'slopeMask', 'skySoftness',
  'rippleCoupling', 'rippleDispersion', 'rippleFilter', 'hullContact', 'hullInertia',
  'basinRelief', 'bankCover', 'glintBreakup', 'foamTransport',
  'rainSize', 'splashPigment', 'tankRefraction', 'tankFade', 'surfaceSeal', 'bubbleSize', 'bubbleSpeed',
  'marbling', 'contactFoam', 'splashSize', 'splashCrown', 'splashCohesion']
for (const name of effectControls) {
  assert.ok(schema.properties[name], name + ' must appear in the settings schema')
  for (const mod of [water, full]) {
    assert.deepEqual(mod.ranges[name], source.ranges[name])
    assert.ok(mod.waterTools[name]?.[0], name + ' needs editor help')
    assert.equal(mod.presets['acid-bath'][name], source.presets['acid-bath'][name])
  }
}
for (const mod of [source, water, full]) {
  const settings = mod.recipe('ocean', 'game', 'day', {splashPigment: .23, rainSize: 1.45})
  for (const id of Object.keys(mod.gameLooks)) {
    const json = JSON.stringify({...settings, ...mod.gamePatch(settings, id)})
    const finish = mod.waterPatch(json, 'water')
    assert.equal(finish.splashPigment, .23)
    assert.equal(finish.rainSize, undefined)
    assert.equal(mod.waterPatch(json, 'scene').rainSize, 1.45)
  }
}
const options = water.recipe('ocean', 'cinematic', 'storm', { mode: 'inherit' })
assert.equal(options.mode, 'inherit')
assert.equal(options.style, 'fantasy')
assert.equal(options.weather, 'storm')
assert.equal(typeof water.addWater, 'function')
assert.equal(typeof packedBake.waterMaps, 'function')
for (const mod of [source, full, water]) {
  const simple = mod.recipe('falls', 'anime', 'day', { simpleBed:true, bedDepth:2 })
  assert.equal(mod.waterPatch(JSON.stringify(simple), 'scene').simpleBed, true)
  const banks = mod.shapeBanks({ width:3, height:2, bounds:[0,0,2,1], data:[0,2,2,0,2,2] }, 1)
  assert.deepEqual(banks.data, [0,0,2,0,0,2])
}
for (const view of ['crosswind', 'alongside', 'wake']) {
  assert.ok(html.includes('data-view="' + view + '"'), view)
}
for (const control of ['copyCredit', 'artworkNotice', 'exportInterior', 'lensAngle', 'saveBrief', 'saveSceneGLB']) {
  assert.ok(html.includes('id="' + control + '"'), control)
}
console.log('Checked the standalone Studio, schema, exports and', total, 'recipes in both bundles')
