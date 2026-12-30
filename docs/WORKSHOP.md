# Water Studio · Water authoring tools

Start with **Customize → Advanced → Effects**, **Layers**, or **Flow**. All three edit ordinary settings. Existing projects open with the new effects off. The studio and WebGL 2 player run locally. Three.js integrations use the host's own copy of Three.js.

[Try a painted bay at night](https://mtsk-studio.github.io/undavell/?scene=cove&type=cinematic&weather=clear&hour=22&glow=bay&panel=Effects&quality=balanced), or follow the steps below in the offline Studio. The example turns on a test route. Switch it off before binding a real boat.

## Make a glowing bay

1. Select **Tropical Cove**, set the clock to **22:00**, and open **Customize → Advanced → Effects**.
2. Choose **Boat inside region** for boat activity only. Choose **Paint a glowing bay** to include touch, objects, swimmers, and breaking crests. A fresh painted area begins empty.
3. In the region tools choose **Top view** or keep the current camera. Select **Paint on water** and draw across part of the route. The colored guide shows coverage. Select **Done** to release the camera. The guide disappears and unlit water stays dark.
4. Turn on **Moving test route**. The cove sailboat circles the bay. In other scenes this is a test emitter. Try **Intensity** 1.5, **Fade time** 7 s and **Trail gradient**. The starting colors are #08caff and #3165eb. Use **Restore blue-cyan** to reset the pair.
5. Turn off **Contain drifting light** to let a current carry previously emitted light outside the painted boundary. Keep it on for strict coverage. Moving the camera never moves the mask. Changes to the active mask or tracked source reset its light history.
6. Try **Glowing boat wake** for a trail anywhere. **Whole-water bloom** allows disturbances everywhere. For a persistent luminous surface turn on **Background glow** and set its strength. Setting a background strength can light undisturbed areas.
7. Save **Project** to keep the view, settings, simulation clocks and supported playback state. Use **Export → JSON** for the settings alone. JSON starts a new simulation. It does not embed host meshes, external terrain or the prior path of a moving host boat.

The demo follows a loop of about 25 seconds. Watch the boat cross the painted bay and leave. Outside that area the boat should go dark while its old trail fades. Choose **Glowing boat wake** with **Moving test route** enabled to compare continuous tracking.

### What changes the result

| Control | What to watch |
| --- | --- |
| Area and Source ID | `boat` selects the default vessel. `swimmer` follows the camera. Other IDs come from a host. In Follow mode the chosen object limits new activations. Old light stays behind. |
| Triggers | A parked boat stops leaving a speed-driven trail. A moving hull, breaking wave, swimmer, impact or rain can illuminate water with the corresponding trigger enabled. Hull contact needs a vessel and waves. |
| Visibility | Natural responds to daylight. Night suppresses daytime light. Always is useful while editing. Time window wraps midnight with softened ends. Equal start and end enable the whole day. |
| Style | Match water follows the current water type. Real-world is sparse. Cinematic adds a soft halo. Game uses the current finish, including Pixel Tide and Faceted Surf. Anime uses tapered, stepped strokes. Changing light style leaves gravity and buoyancy alone. |
| Advanced | Use minimum speed and sensitivity to control activation. Use rise time, fade, drift and decay curve to tune persistence. Adjust propeller, edges and arms separately. Underwater flecks and absorption appear from below. |
| Host light spill | Optional Three.js point light at an active parcel. Requires a material that responds to scene lights. Surface emission itself works without a host light. |
| Classic wake | Existing projects keep their original wake control. The glow quick starts clear that separate control to avoid double lighting. |

## Regions and material layers

**Layers → Regions** edits brush strokes in world metres. Choose **New region**, then set its kind. Draw, erase, lasso, fill, invert, duplicate, move, hide or lock. Use **Undo** for an unwanted stroke. X, Z, rotation and scale move the design into a host coordinate system. The first layer normally uses **Strongest**. Add, Subtract and Intersect combine with earlier layers of the same kind. Starting with Intersect or Subtract leaves an empty mask.

- **Bioluminescence** limits where light activates. **Turbidity**, **foam**, **glints**, **algae** and **calm** change local appearance. Calm reduces small surface detail. It does not flatten the physics under a hull.
- **Material input** drives the Paint input in a material node. **Reservoir**, **barrier** and **jet** affect bounded water. **Zones** still controls directional currents. **Paint** still controls bottom depth.
- Each project can hold 32 region layers, 2,048 paths per layer and 64,000 points in total. Paths are saved as coordinates. Seven visual fields share a 512 × 512 footprint packed into two RGBA pages. Very small marks can disappear when other strokes cover kilometres.
- **Layers → Material nodes** evaluates up to 12 nodes in order. Choose an input, set its start and end, invert if needed, and use Power for a nonlinear response. Start equal to End creates a hard step. Choose a two-color gradient and amount for colored outputs. Roughness and refraction change surface slopes. Refraction is a distortion approximation. Use **Save group** and **Load group** for portable finishes. Load from any existing node.
- **Layers → Wave bands** supports five bands. Each replaces three spectral components. Wavelength, amplitude, direction, spread, phase, rate, crest, fetch, wind history, wavelength spread and tilt define a band. Try a 15 m swell at 0.25 m amplitude and a 3 m band at 0.06 m amplitude crossing it by 55°. Use **Wave measurements & cost** to inspect carrier frequencies, slope, estimated height and fold margin. Open the readout and select **Store baseline**, then change one option with the same camera and quality. The panel shows FPS and the size of each active effect texture. A supported GPU timer also gives a breakdown by rendering pass. If the browser blocks GPU timing, the panel labels the time spent submitting work on the CPU. The memory estimate excludes depth attachments, scene textures, driver allocations and CPU data. This analytic bound does not diagnose all breaking in the FFT field.

### Create or reuse a wave train

In **Customize → Advanced → Layers → Wave bands**, expand **Wave studies & files** and choose **Lake ripples**, **Crossing sea** or **Storm swell**. Press **Apply study**. The study uses the scene size and current wind heading to set the individual bands. Applying a study replaces the band stack and resets **Band strength** to 1. It leaves your wind field, weather, materials, hulls, physics settings and timeline in place. Undo restores the previous stack.

For an isolated study, start with the ordinary wave height at zero and clear weather. Use **Band strength** to control the whole train from 0 to 2. Zero keeps the carrier slots reserved so waves can grow back at their original frequencies and phases. The steepness limit still applies. Unassigned wind waves, local disturbances and FFT energy can still move the surface.

For a building storm, apply **Storm swell**, open **Timeline**, add **Band strength**, and key it from 0.15 to 1 over 10 seconds. Keep the heading fixed. Animate weather and light independently. Mute the track to resume manual strength edits.

**Save bands** writes the stack and its strength to a small JSON file. **Load bands** accepts that file in any scene. Saved wavelengths, amplitudes and directions use absolute metres and degrees. For automatic sizing in a new scene, apply a study there instead. A regular Project or settings export includes the same values as `waveLayers` and `bandGain`. In a host, load the saved settings using the motion scope to retain its material.

### North Sea in Open Sea

Choose **Customize → My looks → Studio presets → North Sea**. Try overcast light at 17:00, then pan across the horizon. **Surface → Sky softness** spreads the indirect reflection across rough slopes. Set it to zero to disable filtering. Use the separate glint controls for direct sunlight.

This Real-world look starts with five editable bands from a JONSWAP spectrum with a 5.2 s peak period and peak enhancement of 3.3. **Layers → Wave bands** exposes their wavelengths, amplitudes, directions and spreads. The nominal 0.8 m significant height covers the authored bands before steepness limiting. Short wind waves and FFT energy add to it. **Band strength** scales the bank. Weather and the regular wave controls still drive the wind sea. Leave motion unlocked to load a new wave bank with the look.

For a host application, spread `oceanLooks.northSea` into the overrides of `recipe('ocean','natural','day', overrides)`. The preset ships as ordinary settings. It requires no host buoy, baked images or external assets.

## Bounded water and rivers

**Flow** is available on open surfaces. The six studies replace the local water setup. Save a project before experimenting. Choose **Two lakes**, then move **Gate opening** while watching the volume readout. Water runs from high to low. Closing the gate returns displaced water to its adjacent bank. The ledger reports volume minus starting volume and net additions. A small residual near floating point precision is expected.

The live model uses a closed 64 × 64 horizontal grid with one depth and height per cell. It supports shallow spreading, drying, barriers, reservoir head, a gate, inlet, distributed drain, vortex, surge, drag and a surface tension approximation. Resizing, replacing terrain or painting hydraulic boundaries restarts the basin. To push water around an obstacle, add a Current or Vortex layer in **Layers → Regions**. Paint the area, then change Acceleration. A current at 0° points toward positive Z and 90° points toward positive X. A vortex turns around the weighted center of its painted footprint. Negative acceleration reverses it. Changing these force fields keeps the water in the basin. Use Zones for ordinary unbounded water.

A painted inlet distributes the inflow over wettable cells. A painted reservoir replaces the straight dam. A shelf or custom depth map replaces the starting depth. Supply matching bank geometry in a host scene.

The jet and curling lip are animated meshes. Their water budget belongs to the underlying solver. They cannot model arbitrary three-dimensional overturning, air cavities, or arbitrary solid collisions. The loop control restarts the simulation. A restart can be visible. **Bake volume** records a UVF1 sequence with 12 samples per second for the selected loop, or six seconds when restart is off. Each sample contains 4,096 pairs of height and nonnegative depth in metres. Use `const clip = readVolume(buffer)` from the baking module. `clip.frame(seconds)` returns a view into recorded data. For smoother playback allocate `const pairBuffer = new Float32Array(8192)` once and use `clip.interpolate(seconds, pairBuffer, 'once')` at display rate. `once` holds the last frame, `repeat` blends the last frame into the first over one sample and `pingpong` plays in reverse on the return trip. Blending between different starting and ending volumes is an artistic choice. Use `once` to preserve one-way filling. `clip.bounds` holds minimum X, minimum Z, inverse width and grid spacing in metres. Rows run along positive Z, with X changing fastest. Lighting, particles and the extra sheets are rendered separately. Static GLB and map exports reject a live basin.

For a winding river use the channel editor. Join a branch on the same map bounds and resolution. The deeper channel wins at the confluence. The combined current paths must fit the eight-zone budget. Use painted depth and the shore controls for dry banks, shallows and wash.

## Bring it into a project

### Use a scene's material without its banks

Choose `land: false` to remove the Studio landscape and its built-in pool or island profile. For example, `recipe('oasis', 'fantasy', 'day', {land:false, boat:false})` keeps the Oasis material on open water. Supply a depth map or enable a shelf to define your own shallows. The visual depth and the bed used for diving remain separate unless you link them. The Environment switch hides the preview landscape without changing your saved settings or a custom bed.

### Preparing the canvas

For the standalone canvas player, call `await sea.prepare()` after choosing a view and applying settings. Studio uses this while its loading screen is visible. The optional callback receives the number of programs still pending. A zero means the preparation queue is empty. It does not guarantee a presented frame. The player keeps its wave clock fixed during preparation and preserves the play or pause state.

```js
const sea = water(canvas, settings)
sea.pause()
await sea.prepare(n => {
  status.textContent = n ? `Preparing water · ${n} left` : 'Drawing water…'
})
sea.render()
sea.play()
```

When the user enters an effects editor, `sea.preloadEffect('glow')` or `sea.preloadEffect('material')` can request a future surface program on a browser that supports parallel linking. This does not enable an effect, change any settings or advance the clock. A true return means the request is queued, including an existing speculative request. On activation, `await sea.prepare()` waits for the program if needed. Switching back to an already prepared surface releases the wait on the unused surface shader. Coming back to the effect reuses the link in progress. The browser may still spend time compiling it in the background. A different view or quality can require a different program.

On a Balanced Open Sea surface using dispersive ripples, no paint, no finish layers and no Game or Anime styling, the surface program already includes bioluminescence. Here `sea.preloadEffect('glow')` returns false because the current program can switch glow with uniforms. The first visible glow can still require a light history upload. Adding a region or layer, crossing the waterline or switching quality may prepare a separate program.

Browsers with parallel shader compilation can process input while programs link. Drivers without that capability can still block on first use. Synchronous `render()` and `step()` remain available for deterministic export. An independently managed Three.js renderer owns its own shader compilation and timing.

To check actual playback, open Customize → Advanced → Layers → Wave measurements & cost and select **Measure 10 seconds**. Leave the tab visible and playing. The result includes the average rendered frame rate, median interval, slowest 5% threshold (p95), worst interval and internal resolution. The test leaves the frame cap unchanged. The same measurement is available through `await sea.measurePlayback(10)`. Choose a duration from 1 to 60 seconds and optionally pass an AbortSignal as the second argument. A pause, hidden tab, tier change or resize interrupts the sample. The Studio temporarily disables its GPU timing queries during playback measurement.

For live diagnostics, call `sea.profile(true)`, let several frames run, then inspect `sea.diagnostics()`. Stop sampling with `sea.profile(false)`. The return value of `profile(true)` indicates GPU timer support. The player can still report CPU submission times if it returns false.

| Reading | How to use it |
| --- | --- |
| `gpuPassMs` | Milliseconds in each pass from one completed GPU frame. A waterline crossing adds both views to the same groups. Effects computed inside the surface shader share its cost. |
| `gpuMs` | Sum of those passes. This stays null when no reliable GPU reading exists. |
| `submissionMs` | CPU time issuing commands for the last draw. It can include driver waits. It excludes simulation time outside the renderer. |
| `geometry` | Submitted draw calls, triangles and points for the last measured frame, including instances, reflection and depth passes. |
| `textureBytes` | Approximate resident bytes for the listed render targets, depth data, FFT, wake trails and other field textures. A cached target can stay allocated after a view changes. |

Use the same view, buffer size and quality to compare an effect on and off. Timing queries add a little work. Close the readout before measuring ordinary playback.

See [the independent examples](../examples/workshop.mjs) for a beach, river junction, graphic page, tank, game ferry, animated storm and basin. Run `node build.mjs` in the source checkout first. Copy the built water module into your own project. Include the baking module only when generating terrain or reading a bake.

```js
import {addWater, waterPatch} from './undavell-water.js'

const sea = addWater(THREE, scene, {
  ...waterPatch(savedStudioJSON, 'water'),
  mode: 'inherit', boat: false, land: false,
  bioEnabled: true, bioDemo: false, bioBoat: true,
  bioArea: 'follow', bioSource: 'ferry', wakeTrail: 1
})
const detach = sea.attachBoat(ferryPivot, {
  id: 'ferry', length: 7, beam: 2,
  sections: [[-3, 1.3], [0, 2], [3, .6]]
})
// The host owns X, Z and yaw. In its existing animation loop call
// sea.update(renderer, camera, deltaSeconds) before rendering. At teardown call
// detach() and sea.dispose().
```

Use a pivot directly under the Three.js scene. Stations are longitudinal position and beam in metres. One unnamed primary hull gets the full pressure response. Additional named hulls receive heave, tilt and separate trails. For an emitter alone, call `sea.addTrail(position, {id:'tender', radius:.7})`. Detach when the object is removed.

Use `waterPatch` with `finish`, `motion`, `water`, `map`, `zones`, `regions`, `flow`, `timeline` or `scene`. The default `water` scope keeps host terrain and lighting. Both `water` and `finish` replace painted regions, including when the source has none. The `flow` scope replaces the basin bounds, depth, currents and all regions. See the [import guide](../INTEGRATION.md#choose-what-to-import) to preserve existing paint.

Validate settings against the built schema and the runtime loader. For production, check the exported scene on your target device at its actual resolution. Measure the first frame separately from sustained playback.
