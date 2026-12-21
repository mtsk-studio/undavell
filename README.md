# Undavell Water Studio

Design animated water in the browser, then use it on a page or in your own Three.js world. Undavell runs on WebGL 2. The standalone canvas and editor need no external runtime packages.

**[Open Water Studio](https://mtsk-studio.github.io/undavell/)** · [Download the first preview](https://github.com/mtsk-studio/undavell/releases/tag/v0.9.0-alpha.1) · [Integration guide](INTEGRATION.md) · [Usage and credits](LICENSE)

[![Tropical cove open in Water Studio with the library, clock, dive and export controls](docs/studio.webp)](https://mtsk-studio.github.io/undavell/)

## Try a starting point

| Open in Studio | What to try |
| --- | --- |
| [Real-world · Atlantic daylight](https://mtsk-studio.github.io/undavell/?look=atlantic&hour=14.5&weather=breeze&quality=balanced) | Turn the camera across the light and vary the crossing ripples. |
| [Cinematic · Silver passage](https://mtsk-studio.github.io/undavell/?look=passage&condition=storm&hour=13&quality=balanced) | Compare the storm with and without the environment. |
| [Game · Sunlit reef](https://mtsk-studio.github.io/undavell/?scene=cove&type=game&game=paradise&quality=balanced) | Paint a shallow shelf and change its color ramp. |
| [Anime · Glass tank](https://mtsk-studio.github.io/undavell/?scene=tank&type=anime&aquarium=1&quality=balanced) | Orbit the tank and inspect the water from the side. |

Choose a style, scene and weather independently. In **Customize**, shape the waves, paint depth, draw currents or keyframe a change of light. The preview boat and landscape are optional. Save a project to continue editing, or use **Export** to take the result into your own work.

## Add water to a page

Save this as HTML and serve it over HTTP or HTTPS. Drag to look around and click the surface for ripples.

```html
<canvas id="sea" style="width:100%;height:65vh;display:block"></canvas>
<script type="module">
  import { water, recipe } from 'https://mtsk-studio.github.io/undavell/undavell.js'

  const sea = water(document.querySelector('#sea'), recipe('ocean', 'game', 'day', {
    boat: false, land: false, quality: 'balanced'
  })).controls()
</script>
```

For a no-code export, use **Save playable HTML** in Studio. For an existing Three.js scene, choose the water-only option that uses your environment, then follow the [Three.js guide](INTEGRATION.md#add-water-to-threejs). Keep your own renderer, scene, camera and frame loop.

### Install a fixed version

The hosted modules follow the live Studio. To pin a project to this preview, [download the package](https://github.com/mtsk-studio/undavell/releases/download/v0.9.0-alpha.1/undavell-0.9.0-alpha.1.tgz) into your project folder. Leave the file compressed and run this command from that folder. This works with npm configurations that block remote tarball installs.

```sh
npm install ./undavell-0.9.0-alpha.1.tgz
```

```js
import { addWater, recipe } from 'undavell/water'

const sea = addWater(THREE, scene, recipe('ocean', 'natural', 'day', {
  mode: 'inherit', boat: false, land: false, quality: 'balanced'
}))

// Inside your existing animation loop
sea.update(renderer, camera, deltaSeconds)
renderer.render(scene, camera)
```

Call `sea.dispose()` on teardown. The package includes TypeScript declarations, [the settings schema](https://mtsk-studio.github.io/undavell/undavell.schema.json) and the separate `undavell/bake` module for generating maps. For a coding assistant, share [llms.txt](https://mtsk-studio.github.io/undavell/llms.txt) with your exported settings.

### Wake trails

Register a point on the surface to leave a wake behind a moving object. World positions use metres with Y up. Return `null` while the point is out of the water.

```js
const stop = sea.addTrail(() => ({ x: paddle.position.x, z: paddle.position.z }),
  { radius: 0.25, strength: 0.7 })
// Call stop() when the paddle leaves the scene.
```

For a whole boat, see the [hull and wake guide](BOAT.md) and [attaching a boat in Three.js](INTEGRATION.md). Motion and buoyancy are visual approximations. Test performance in your target scene, especially when reflecting complex geometry.

## Run the Studio locally

Use Node.js 24 and a WebGL 2 browser.

```sh
git clone https://github.com/mtsk-studio/undavell.git
cd undavell
npm start
```

Open the URL printed by the server. `npm test` checks both runtime builds against the source recipes. `npm run build` creates the offline Studio and library in `dist/`. GitHub Pages deploys the contents of `site/` after a successful build on `main`.

[Authoring guide](docs/AUTHORING.md) · [API declarations](src/index.d.ts) · [Contribute](https://github.com/mtsk-studio/undavell/blob/main/CONTRIBUTION.md) · [Report a problem](https://github.com/mtsk-studio/undavell/issues)

## License and credit

Undavell is source-available under the [Undavell Community License](LICENSE). Personal and free noncommercial projects need no public credit. Commercial projects can use the water with this credit in their credits, About page or documentation.

> Water created with Undavell by MTSK Studio - https://github.com/mtsk-studio/undavell

Keep the supplied notices when distributing code. You may share free forks with the license intact and your changes identified. Selling the Studio, repackaged engine or a derivative water editor requires separate permission.
