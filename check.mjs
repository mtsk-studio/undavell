// Release contract shared by local builds and Pages. No graphics device required.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as source from 'undavell'
import * as full from 'undavell/standalone'
import * as water from 'undavell/water'
import * as bake from 'undavell/bake'
import * as packedBake from './dist/undavell-bake.js'

const text = name => readFile(new URL('./dist/' + name, import.meta.url), 'utf8')
const html = await text('Undavell.html')
const schema = JSON.parse(await text('undavell.schema.json'))
assert.ok(html.includes(await text('undavell.js')))
assert.match(html, /id="mapJobSource"/)
assert.match(html, /id="mercuryMark"[^>]*>\s*<img src="data:image\/webp;base64,/)
assert.match(html, /id="mercuryName"[^>]*>\s*<img src="data:image\/webp;base64,/)
assert.match(html, /<progress aria-labelledby="loadingText">/)
assert.doesNotMatch(html, /(?:src|href)="\/(?:studio|src)\//)
for (const file of ['undavell.js', 'undavell-water.js', 'undavell-bake.js']) {
  const code = await text(file)
  assert.match(code, /^\/\*! Undavell by MTSK Studio/)
  assert.doesNotMatch(code, /installMercury|mercuryMark/)
}
for (const [original, bundled] of [[source, full], [source, water], [bake, packedBake]]) {
  assert.deepEqual(Object.keys(bundled), Object.keys(original))
}
assert.deepEqual(schema.properties.preset.enum, Object.keys(source.presets))
let total = 0
for (const scene of Object.keys(source.scenes)) {
  for (const style of Object.keys(source.waterTypes)) {
    for (const light of Object.keys(source.conditions)) {
      const expected = source.recipe(scene, style, light)
      if (style === 'anime') {
        assert.equal(expected.physics, 'physical')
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
const tankControls = ['tankRefraction', 'tankFade', 'surfaceSeal', 'bubbleSize', 'bubbleSpeed',
  'marbling', 'contactFoam', 'splashSize', 'splashCrown', 'splashCohesion']
for (const name of tankControls) {
  assert.ok(schema.properties[name], name + ' must appear in the settings schema')
  for (const mod of [water, full]) {
    assert.deepEqual(mod.ranges[name], source.ranges[name])
    assert.ok(mod.waterTools[name]?.[0], name + ' needs editor help')
    assert.equal(mod.presets['acid-bath'][name], source.presets['acid-bath'][name])
  }
}
const options = water.recipe('ocean', 'cinematic', 'storm', { mode: 'inherit' })
assert.equal(options.mode, 'inherit')
assert.equal(options.style, 'fantasy')
assert.equal(options.weather, 'storm')
assert.equal(typeof water.addWater, 'function')
assert.equal(typeof packedBake.waterMaps, 'function')
console.log('Checked the standalone Studio, schema, exports and', total, 'recipes in both bundles')
