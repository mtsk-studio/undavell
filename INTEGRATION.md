# Using Undavell in your project

[Open Water Studio](https://mtsk-studio.github.io/undavell/) to design a look. For a web page that just needs water, use a standalone canvas. For a world with its own lights, camera and objects, use the Three.js adapter. Both use WebGL 2 and share the same settings.

The hosted ES modules below follow the live Studio. To keep behavior fixed, serve local copies from the same release as your settings. Keep the notices with the files and see [LICENSE](LICENSE) for code terms. For artwork, retain applicable notices from [credits.txt](credits.txt) in your distribution, including after minification.

## Install a fixed preview

To keep the runtime version fixed, download the [v0.9.0-alpha.3 package](https://github.com/mtsk-studio/undavell/releases/download/v0.9.0-alpha.3/undavell-0.9.0-alpha.3.tgz) into your project folder. This is a GitHub prerelease. It includes both runtime editions, declarations, the bake module and the settings schema. No registry install is required.

Leave the file compressed and run this command from your project folder.

```sh
npm install ./undavell-0.9.0-alpha.3.tgz
```

You can then import `water`, `recipe` or `addWater` from `'undavell/water'` in a bundled project. The package also includes TypeScript declarations and a separate `undavell/bake` module for generating maps.

For offline editing, download the [Web ZIP](https://github.com/mtsk-studio/undavell/releases/download/v0.9.0-alpha.3/Undavell-Web-0.9.0-alpha.3.zip), extract it and open `Undavell.html` in a WebGL 2 browser. To run exported modules on your site, serve the files over HTTP or HTTPS. If you use the full edition, include the asset credits.

The [workshop guide](docs/WORKSHOP.md) and [example settings](examples/workshop.mjs) show how to paint a glowing route, layer waves, adjust a shoreline and attach a host vessel. Export JSON to preserve the exact settings. Use a Studio project to resume editing with the same camera.

## Add water to a page

Save this as an HTML page and serve it over HTTP or HTTPS.

```html
<!doctype html>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Atlantic daylight</title>
<style>
  body { margin: 0 }
  canvas { display: block; width: 100%; height: 100dvh }
</style>
<canvas aria-label="Open sea in a light breeze"></canvas>
<script type="module">
  import { water, recipe, oceanLooks } from 'https://mtsk-studio.github.io/undavell/undavell.js'

  const sea = water(document.querySelector('canvas'), recipe('ocean', 'natural', 'day', {
    ...oceanLooks.atlantic,
    hour: 14.5, weather: 'breeze', quality: 'balanced', boat: false, land: false
  })).controls()
</script>
```

`water()` handles animation and resizing. The optional `.controls()` adds drag, wheel and tap interactions. Omit it if your app handles gestures. Use `sea.pause()` and `sea.play()` to control playback. Call `sea.dispose()` when removing the canvas.

When a full-screen menu covers the canvas, `sea.setRenderingEnabled(false)` stops automatic draws and the simulation clock while preserving your play or pause choice. Call `sea.setRenderingEnabled(true)` to resume without simulating the time spent in the menu. You can still use `prepare()`, `step()` and `render()` explicitly.

## Add water to Three.js

Use your project's Three.js namespace, scene, WebGLRenderer and perspective camera. One unit is one metre, Y is up and the mean surface is at Y = 0. Start with a camera above the water looking slightly down.

```js
import { addWater, recipe, mountControls } from 'https://mtsk-studio.github.io/undavell/undavell-water.js'

const sea = addWater(THREE, scene, recipe('ocean', 'game', 'day', {
  mode: 'inherit', boat: false, land: false, quality: 'balanced'
}))
const panel = mountControls(sea) // Optional live editor

// In your existing frame loop, after updating your objects and camera
sea.update(renderer, camera, deltaSeconds)
renderer.render(scene, camera)
```

Create the water once. Call `update` once per frame with elapsed **seconds**, or omit the third argument to use the internal timer. On teardown, call `panel.dispose()` and `sea.dispose()`. Your app retains ownership of the scene, camera and renderer.

Use `undavell-water.js` for your own environment. It skips the [embedded Real-world scenery](docs/SCENERY.md) and detailed fittings on the built-in trawler. Use `undavell.js` to match the full Studio scene. Both provide the same API.

### Tune a liquid tank and its impacts

The **Surface** panel separates the opacity of the top from the view through the glass. Raise **Side refraction** to see submerged objects bend, then adjust **Depth fade** to control how quickly they disappear. **Marbling** adds moving streaks. The bubble size and speed controls are independent of wave speed. Open **Motion** for droplet size, splash crown and drop cohesion. These settings travel with the exported water.

```js
const bath = addWater(THREE, scene, {
  preset: 'acid-bath', mode: 'inherit', physics: 'physical',
  transmission: 0.9, surfaceSeal: 0.98, tankRefraction: 1, tankFade: 0.8,
  marbling: 0.85, bubbles: 0.8, bubbleSize: 2, bubbleSpeed: 1.5,
  contactFoam: 1.5, splashSize: 4, splashCrown: 1.2, splashCohesion: 1
})

// Supply a contact point in world metres. Return null when clear of the liquid.
let contact = null
const detach = bath.addTrail(() => contact, { radius: 0.25 })
contact = { x: 0, z: 0 }
bath.ripple(contact.x, contact.z, 1.6) // Once on impact

// Update and render the bath in your frame loop as above.
// On removal, call detach() and then bath.dispose() when done.
```

Built-in floats supply contacts automatically. Tanks show up to eight simultaneous foam contacts, including stationary ones with wake trails disabled. The host owns any custom meshes, motion and collisions. Use a single impact per entry to let each splash settle.

Side refraction uses a reduced-resolution scene pass in Three.js or a framebuffer copy of the tank interior in the standalone renderer. This screen-space approximation can only sample visible objects. Leave it at zero to skip the extra pass. The crown is a temporary sheet of geometry, drawn only for sufficiently strong impacts when enabled. Drop cohesion changes the appearance of the spray, while buoyancy and drag remain separate physics controls.

### Leave a wake behind a moving object

```js
const stop = sea.addTrail(
  () => touchingWater ? { x: paddle.position.x, z: paddle.position.z } : null,
  { radius: 0.25, strength: 0.7 }
)
```

Your app supplies the paddle and the `touchingWater` flag. Call `stop()` when removing it. For a complete boat, see the [hull and wake guide](BOAT.md).

### Choose who lights the water

In **Export → Include**, choose what travels with the water. Set `mode` explicitly when passing a recipe to Three.js because the recipe already includes a mode.

| Export | Mode | What you see |
| --- | --- | --- |
| Complete scene | `complete` | Studio scenery, atmosphere and water |
| Water + atmosphere | `included` | Water and the Studio sky, sunlight and weather |
| Water only · Current scene | `current` | Studio lighting and reflections with the background hidden |
| Water only · Your scene | `inherit` | Your scene reflected in the water, with its own lighting |

In `inherit`, Three.js supplies the strongest visible directional light, ambient or hemisphere fill and a reflected view of the scene. If the highlights disappear, check the light's direction, intensity and camera layers. On a standalone canvas, supply lighting with `sea.bindEnvironment({ sun: 32, bearing: -20, sky: '#709dcc', intensity: 1 })`. The Studio **Environment** switch affects the preview only.

## Bring your look across

Use **My looks → Save JSON** for reusable settings. A Studio project also contains editor state. To apply only water settings from either file, pass the JSON text or parsed object to `waterPatch`.

```js
import { waterPatch } from 'https://mtsk-studio.github.io/undavell/undavell-water.js'

const response = await fetch('./my-look.json')
if (!response.ok) throw new Error('Could not load the water settings')
const saved = await response.json()
const patch = waterPatch(saved, 'water')
delete patch.regions // Keep the regions already painted in this world.
sea.set(patch)
// If you mounted the optional controls above, call panel.refresh() here.
```

**Painted regions travel with the look.** Both `water` and `finish` replace the destination's regions, even when the file has none. Remove the `delete` line above to bring over the file's painted glow, barriers and other regions. Check that the two worlds use the same X/Z coordinates in metres.

### Choose what to import

Use the same scope names with `waterPatch(saved, scope)` and `panel.load(saved, scope)`. The first returns a patch you can edit. The second applies it immediately.

| Scope | What it brings over |
| --- | --- |
| `water` | Finish and motion, including regions. Keeps the host's placement, clock, lighting and depth map. This is the default. |
| `finish` | Style, optics, material layers, bioluminescence and regions. Keeps the existing waves. |
| `motion` | Waves, foam and wake settings, including the wave layers and seed. |
| `regions` | All painted region layers, including habitats and barriers. |
| `zones` | Current zones and their drift strength. |
| `map` | Depth map or shelf, shoreline settings and the link to the dive floor. |
| `flow` | Bounded water simulation, bounds, depth, regions and currents. Requires an enabled basin outside a tank. |
| `timeline` | Animation tracks. The live controls restart playback at zero. |
| `scene` | All water settings, including the preset and export mode. |

Imports of regions, zones, maps and timelines require corresponding data in the file. A patch containing `preset` resets omitted settings to that preset's defaults.

## Animate and inspect settings

`recipe(scene, style, condition, overrides)` returns a complete configuration. Choose a starting condition, then edit time and weather independently. Change only the fields you need with `sea.set()`. Read `sea.settings` for the saved configuration and `sea.conditions` for the live values.

```js
sea.set({
  hour: 6 + 24 / 60, cycle: 0, weather: 'breeze', weatherCycle: false,
  timeline: {
    duration: 8, mode: 'pingpong',
    tracks: [{ key: 'foam', points: [{ time: 0, value: 0.2 }, { time: 8, value: 0.65 }] }]
  }
})
sea.playTimeline(true)
```

`sea.seekTimeline(4)` holds the track at four seconds while the waves continue. On a canvas, `sea.step(1 / 30)` pauses automatic playback, advances one frame at the configured speed and draws immediately. Call `sea.play()` to resume.

For a two-minute day with automatic weather, use `sea.set({ cycle: 120, weatherCycle: true })`. In `inherit`, drive the host sun and sky separately. To switch the finish while keeping the Open Sea wave settings and boat course, import `stylePatch` and call `sea.set(stylePatch(sea.settings, 'anime', { keepMotion: true }))`.

## Fit water to your world

- **Bounds** — Before adding water, call `inspectScene(THREE, scene, camera, region)` with a populated mesh or group. Review the returned `options`, `boundsClamped`, `position` and `target`. Apply the suggested rectangle or camera only if it fits your scene.
- **Shoreline** — Import `terrainDepth` from the runtime. Use `sea.set({ depthPaint: terrainDepth(THREE, ground, { resolution: 128 }), bedFollowsDepth: true })` for a static ground mesh. Zero depth marks dry land. `depthAt(x, z)` reports optical depth and `bedDepthAt(x, z)` reports the collision floor depth.
- **Contact** — Check `sea.sample(x, z).inside` before using its height and normal. Use `sea.ripple(x, z, 0.7)` for an impact. To float a root-level Three.js object, call `const detach = sea.addBody(mesh, { shape: 'ball', radius: 0.4, density: 520 })`. Call `detach()` to stop.
- **Boats** — For Open Sea with `boat: false`, parent a boat pivot directly to the scene, with its bow facing local +Z. Use `const detach = sea.attachBoat(pivot, { length: 8, beam: 2.5 })`. Steer X, Z and yaw before `update`. Undavell adjusts Y, pitch and roll and drives the wake. Detach before binding another hull.

## Bake geometry or textures

Use `oceanGLB` for a finite Open Sea mesh with optional morph animation. Use the separate baking module for textures, channels and cross sections. The example produces two byte arrays you can save as files.

```js
import { recipe, oceanGLB } from 'https://mtsk-studio.github.io/undavell/undavell.js'
import { waterMaps, encodeWaterMap } from 'https://mtsk-studio.github.io/undavell/undavell-bake.js'

const settings = recipe('ocean', 'natural', 'day')
const glb = oceanGLB(settings, { size: 24, segments: 64, duration: 2, fps: 12 })
const maps = waterMaps(settings, { size: 24, resolution: 128, loop: 4, tile: true })
const png = await encodeWaterMap(maps.metadata, maps.frame(0), 'normal', 'png')
```

The GLB captures geometry. Reflections, foam shading and interactive wakes require the live renderer. Tiled maps omit local depth and zones. For a four-second loop, sample from zero up to but excluding four seconds. Use `mapInfo` for channel order, scale and bias.

## Performance and API reference

Start with `quality: 'balanced'` and `waveModel: 'auto'`. For a slower device try `quality: 'low'`, `waveModel: 'standard'` or `reflectionScale: 0.5`. In Three.js, `reflection: 0` skips the mirror pass. Measure in your actual scene, since a mirror pass also draws visible host objects. Canvas users can inspect `sea.stats`.

Use [runtime types](src/index.d.ts), [baking types](src/bake.d.ts) and the [settings schema](https://mtsk-studio.github.io/undavell/undavell.schema.json) for exact fields. The runtime exports `ranges`, `choices` and `timelineKeys` for building your own controls.

## Static rocks and interior cost

```js
// After groundGroup finishes loading, once per terrain change
sea.setColliders(groundGroup, { resolution: 192, clearance: 0.05, edgeWidth: 0.7 })
sea.set({ underwater: true, simpleBed: true, bedDepth: 2 })
```

Pass only solid banks and rocks. The bake projects the highest point at each X/Z onto a static depth field, with mean water level at Y = 0. Exposed rock cuts out the water. Submerged rock leaves a shallow column. Set clearance in metres for the dry margin and edgeWidth for the transition. This temporarily replaces painted depth and enables bed following. Call `sea.setColliders(null)` to restore the previous field. Do not include bridges or moving objects. For your own terrain solver use `sea.set({depthPaint: map})` instead.

Set `underwater: false` to remove the dive pass. Constrain your own camera and player. For an undecorated flat floor use `underwater: true, simpleBed: true, bedFollowsDepth: false`. Full dive uses `simpleBed: false`. See the [Studio guide](docs/AUTHORING.md#surface-collisions-and-export) for exports, including the Blender snapshot and the AI handoff.
