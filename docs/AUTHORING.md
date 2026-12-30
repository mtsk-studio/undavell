# Build and reuse a water look

Start with **Game → Open Sea → Clear** at noon. Open **Customize**.

- **Essentials** shows up to seven controls for the scene. Try raising **Swell amplitude**, then adjust **Fine ripples** and **Reflections**. Waterfall puts flow here instead of fine ripples.
- **Advanced** opens the full editor. Choose a **Section** to work on appearance, waves and physics, depth and local edits, the environment or the Studio project. To compare finishes on the same waves, enable **Keep waves and course** in **Surface** before changing styles.
- **Pins** gathers your starred controls and lists your changes. Select a changed value to jump to its original section or reset that one setting.

Try **Game → Bubble reef → Forest swamp**, then switch to **Tropical cove** with the scene picker. The pattern, depth shading and foam adapt to the new scene. To keep your own pattern size across scenes, search for `gameScale` in **Advanced** and change it before switching. Selecting **Lagoon** again restores the scene's starting Game finish.

All three tabs edit the same water. With a tab focused, press Left or Right to switch tabs, or Home or End to jump to the first or last tab.

- Press `/` with the panel open and the cursor outside a text or number field. Search by label or setting name, such as `glintLimit`. Enter jumps to the first result. Escape clears the search. Results follow the current scene, lighting and wave model.
- Type a value beside a slider and press Enter. Studio shows percentages where the API uses ratios, so 75% becomes `0.75`.
- Use the undo and redo arrows or Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z. History keeps up to 40 settings edits in this session. A slider drag counts as one edit. Camera moves and playback time are separate.

On a wide display, drag the divider or focus it and press Left or Right. Hold Shift for a larger step. Press Enter or double-click to reset the width. Use the button beside **My looks** to float the inspector over a full-width view. The browser remembers the layout locally when storage is available. On compact screens, expand the drawer for long lists.

## Adjust the direction of the sea

In [Real-world Open Sea](https://mtsk-studio.github.io/undavell/?scene=ocean&type=natural&weather=clear&hour=13&panel=Essentials), set **Boat speed** to zero to judge the waves from a stationary viewpoint. Open **Advanced → Motion** and search for `swellTurn` to turn the long swell relative to the local wind. Use `crossSwell` to change the spread of directions. Use `current` for water transport. A wind-driven wave can travel even with zero current.

## Cinematic scenery

Start with **Cinematic** and select a scene. Try **Clear** in Tropical cove, then switch to **Windy** to see the reflected cliffs break up. Palm oasis has warm sand and shallow jade water. The swamp holds tree reflections in much darker water. Waterfall keeps white water near the impact even on still days. Glass tank uses its own lighting and resumes your outdoor weather when you leave it.

- **Surface → Fine wind ripples** controls the small moving slopes. **Glint breakup** and **Glint scatter** control how sunlight catches those slopes. For a still reflection, reduce ripples and mirror distortion.
- **Finish → Water contrast** and **Water saturation** adjust the water independently of the shoreline. **Lighting → Lens diffusion** softens bright clusters on the standalone camera at Balanced or higher. Three.js hosts supply their own camera effects.
- Wind, rain and cloud cover change the visible finish continuously. The base settings stay editable and the physical water depth stays the same as in Real-world. For example, use `recipe('oasis','cinematic','gold',{weather:'breeze'})` to start with a warm evening pool.

## Try Stormlight

Choose **Cinematic → Open Sea → Storm**, set the time to **13:00** and select **Balanced** or higher. The Studio starts Cinematic Open Sea with **Stormlight**. Kestrel starts between the same islands in all six weather conditions. Toggle **Kestrel trawler** and **Rocky islands** to hide them independently. To reapply the wave settings, turn off **Keep waves and course** and select **Stormlight** in **My looks → Studio presets**. Set the time to 22:00 and pan past the moon to see the bright trail give way to the reflected sky. Switch to Rain to keep the same crossing swells under a softer sky.

- **Weather → Calm wave height** starts at 93% of the base height in still air. As wind rises, the waves regain their full height. Storm swell adds lift on top.
- **Motion → Calm crest sharpness** keeps 96% of the sharp ridge shape in still air. Lower it for softer Clear and Breeze conditions. Stormlight keeps both FFT bands on Auto, even at Low quality.
- **Motion → JONSWAP wind buildup** concentrates longer swells around a dominant period in Windy. Storm adds more energy across a broader band. Adjust Peak emphasis for the concentration. Both controls work on Standard and FFT. Clear keeps the base train.
- **Motion → Crest focus** starts at 85%. Lower it to round the swell crests while preserving wind ripple scale. Weather changes their height, breaking and spray without reseeding the pattern.
- **Surface → Glint scatter** starts at 89% in this storm. With **Facet lighting** enabled, wave slopes catch different parts of the light coming through the clouds. Lower scatter to concentrate the glints. Use **Glint softening** to limit the brightest flecks.
- **Lighting → Lens diffusion** starts at 54%. Lower it to keep the edges crisp. It softens the whole standalone image, including lamps and clouds. It runs above water in Complete scene and Water + atmosphere at Balanced or higher. Set it to zero to skip the extra frame copy and light filter. Three.js projects keep their own camera effects.
- **Scene sound** mixes field recordings in the Studio. Bow wash follows boat speed, distance and nearby waves. Thunder follows lightning with a short delay. Audio stays in the Studio.
- **Surface → Render resolution** trades sharpness for playback speed without changing the waves. Try 80% on integrated graphics. You can share this setting in the Studio link with `?look=stormlight&condition=storm&quality=balanced&renderScale=0.8`.

Use `recipe('ocean','cinematic','storm',{...oceanLooks.stormlight,hour:13,quality:'balanced'})`. The named look defines the swells, foam and hull response. The recipe supplies the weather and lighting. Add `land:false,boat:false` to preview it in open water. Calm wave height and Calm crest sharpness both support keyframes. A Finish transfer includes glint scatter, while a Lighting blend includes lens diffusion.

## Try Crossing swells

Start in **Real-world → Open Sea → Clear** at **11:24**. Choose **High** and leave the wave model on **Auto**. In **My looks → Studio presets**, turn off **Keep waves and course** and switch from **Offshore daylight** to **Crossing swells**. Choose **Camera views → Across the swells** for a low view over the ridges. Return to **Scene view** to see the boat. To isolate one change, stay on Crossing swells and move just that slider to zero and back.

| Control | Starting point | How to judge the effect |
| --- | ---: | --- |
| Motion → Wave groups | 84% | From above, follow a ridge as neighbouring swells bunch and separate. Changing this control rebuilds the swell pattern. Pick a seed and grouping before animating. |
| Motion → Wave variation | 96% | With FFT active, try the drone at 60 m and a wide lens. Raise this control to vary spacing and direction across the sea. At zero the original repeating FFT grid is used. |
| Motion → FFT crest shape | 100% | With FFT active, water moves sideways toward the crest. Compare the shoulders of a wave from a low camera. Steep seas have a safety limit on this displacement. |
| Surface → Ripple dispersion | 100% | Watch for small ripples overtaking each other. Their rates depend on direction, wavelength and gravity. Zero selects the lightweight packet animation. |
| Surface → Fine wind ripples | 82% | Look at the near side of a wave. Short ripples split glossy reflections into smaller flecks. At a distance they fade according to their size on screen. |
| Surface → Ripple coupling | 76% | Look down at a shaded wave face. Ripples gather and spread as the larger ridges pass. Try 30% for a quieter surface. |
| Surface → Wave shadowing | 74% | With Facet lighting enabled, look across a trough toward the sun. Sheltered facets pick up less sky. Try changing Roughness and Glint size separately. |
| Surface → Glint breakup | 92% | Face the sun with Facet lighting enabled. Increase this to divide broad reflections into small moving glints. Glint softening limits peak brightness. |
| Surface → Crest tint and Crest tint mix | `#18e3c9` at 33% | Tune the colour of light through a thin wave shoulder independently of shallow water. At zero mix the crest uses Shallow tint. |
| Surface → Foam drift | 100% | Follow the foam after a crest passes. This look uses 100% Residual foam and a 1.95 s lifetime. With FFT, the two wind bands estimate where the crest broke. |
| Boat → Hull contact | 100% | With physics on, watch the wet edge and spray as the trawler rolls. Fourteen pairs of samples follow the water around the hull. Use Hull inertia to adjust the motion itself. |

Use `recipe('ocean', 'natural', 'day', oceanLooks.crossing)` in a project. The preset leaves time, weather, camera, quality and wave model under your control. Copy **Finish** for `slopeMask`, `windGrain`, `rippleCoupling`, `glintBreakup`, `crestTint` and `crestMix`. Copy **Motion** for `waveGroups`, `orbitalChop`, `rippleDispersion`, `foamTransport` and `hullContact`. The new strengths default to zero in older saved projects.

**Geometry and rendering.** FFT crest shape affects the mesh, buoyancy queries and exported geometry. A Three.js boat registered with `attachBoat` uses an approximate hull profile. Fine ripples, glints and tint are shading effects. Keep the water settings with an exported GLB if you want to reproduce the lighting in the browser.

**Wave variation** is a spatial setting. It changes the waves under floating objects, so set it before playback. For an older project select **Open Sea → Motion → FFT** and set `fftVariation` to `0.96`. Auto uses FFT on Balanced, High and Ultra in Open Sea. Existing JSON without the setting keeps the original spacing. World maps retain the variation. Seamless tile exports disable it so opposite edges still meet.

**Cost.** FFT crest shape adds one inverse transform per active wind band. Ripple dispersion builds a shared 2 MiB phase table on first use, then uploads a mipmapped 3D texture per rendering context. Both run locally. Set these controls to zero before creating the water to skip those allocations. To keep the motion and spend less time on shading, try Balanced with Render resolution at 85%.

## Light in shallow water

Choose **Tropical cove → Shoreline** from the camera menu. Fly up to see the shelf around the island, then descend over the transition to blue water. The depth grid drives the shoreline, the shallows and the floor. In the full Dive mode, **Bubble plumes** controls rising clusters and **Dive lamp** picks out nearby particles. For the strongest backscatter, raise **Particles** in a murky scene. **Surface only** and **Simple** skip the detailed dive effects.

In a complete Real-world scene, **Floor depth** sets the depth of the bottom and **Clarity** controls how far you can see through the water. In the dive controls, adjust the size, focus and speed of caustics to shape the moving light on the bottom. The same pattern is visible through the surface. In a Real-world glass tank the aquarium controls also affect light seen through the sides, even when the fish are off.

## Tune a sheltered body of water

Start with **Shore → Basin shape** in a complete cove, waterfall, swamp or oasis. The same floor affects shallow waves, dive clearance and resting props across all four styles. Change the optical depth to recolor water without moving that floor. A painted map or a depth shelf takes priority. When integrating water alone, supply the depth of your own terrain.

**Shore → Floating plants** (`bankCover`) adds drifting clusters near shallow banks. Set it to zero for a clean surface. Try 68% on a 1.2 m marsh and face the camera toward the roots. In a full Forest Swamp dive with Physical motion, mats near the banks and submerged foliage slow horizontal swimming. You can always swim up. Turn down **Floating plants** and **Dive → Plants** to reduce the effect. It estimates resistance from local vegetation, without per-leaf collisions.

**Motion → Current** affects the speed of each wave according to its heading. **Physics → Current drift** lets loose props move with that flow, local current strokes and waterfall outflow. Keep drift at zero if the host owns horizontal motion. The physical mode uses local gravity, buoyancy, drag and a depth limit. The waterfall jet and boat response are approximations. A named look may specify its own waves and route.

| Real-world starting point | Floor depth | Clarity | What to inspect |
| --- | ---: | ---: | --- |
| Palm Oasis | 2.6 m | 2.1 m | Palm silhouettes at grazing angles and sand near the edge |
| Forest Swamp | 1.2 m | 0.6 m | Shallow banks, a winding V-shaped channel and pockets down to about 2.5 m |
| Tropical Cove | 9 m | 8.6 m | Light sand grading into a deeper channel |
| Waterfall | 4.5 m | 2.8 m | Main and side outflows, foam and underwater bubbles |
| Glass Tank | 4 m | 12 m | Refraction at the wall with Aquarium on and off |

These floor depths are editable examples for the Studio. Local depths vary across each basin.

## Compare Offshore and Pacific daylight

In **Real-world → Open Sea → Clear**, set **11:24**. Uncheck **Keep waves and course** and use **My looks → Studio presets** to switch from **Pacific daylight** to **Offshore daylight**. Both keep the 10.8 s swell period. Offshore spreads the wind waves, narrows the sun path and uses a smaller glint size. Start from a fresh scene to avoid preserving prior edits.

| Control | Offshore | What to watch |
| --- | ---: | --- |
| Surface → Distant waves | 72% | Look down from the drone. Moving slopes carry sky reflections beyond the detailed mesh. This is shading only and leaves buoyancy unchanged. |
| Surface → Residual foam | 87% | Follow a passing crest. Bubbles break into filaments. Foam lifetime is 1.05 s. With FFT on, the solver estimates recent breaking from the two wind bands. |
| Boat → Hull inertia | 100% | With the boat, physics and FFT on, compare 0% with 100%. The hull responds to incoming wave frequencies at its heading and speed. Stability controls damping. |

For a steeper test set height to 0.54, chop to 0.98, short waves to 1.25 and boat speed to 5.5 m/s. Keep the route, wave seed and camera fixed. The boat model approximates the pressure of the strongest 200 FFT components across 14 hull sections. It does not simulate hull slamming or spray forces.

Use `recipe('ocean', 'natural', 'day', oceanLooks.offshore)` for the starting settings. The look leaves the camera, boat visibility, quality and wave model to the host. `distantWaves` travels with the finish, while `foamCarry` and `hullInertia` travel with motion. All three default to zero in older projects.

## Try Pacific daylight in Open Sea

Choose **Real-world → Open Sea → Clear** and set the clock to **11:24**. Open **My looks → Studio presets → Pacific daylight**. Leave **Keep waves and course** unchecked to see the change in wave timing. Start from a fresh scene if you want the exact recipe, since Studio preserves hand edits.

- **Customize → Advanced → Motion → Minimum swell period** sets a lower bound on the longest swell in still water. At 10.8 seconds and 42 m depth its wavelength is about 167 m. Zero follows Wave scale. A lower minimum has no effect if the swell already lasts longer. Current and camera travel change how often crests pass the viewer.
- **Customize → Advanced → Surface → Distance filtering** smooths small ripples in grazing views. Try 35% at water level, then change it while looking down. The projected size of a pixel controls how much filtering applies. The setting leaves buoyancy unchanged.

Both tools work with all four Open Sea styles. Reuse the same settings in a project with `recipe('ocean', 'natural', 'day', oceanLooks.pacific)`. For a water-only transfer, use `waterPatch(settings, 'water')`. The motion group carries `swellPeriod` and the finish group carries `rippleFilter`. Use a non-tiling bake for long swells or check that your tile is large enough to represent them.

## Try a Game finish in another scene

Choose **Game**, then a finish. Use the scene name to change locations while keeping the weather and time. Each scene supplies the deep, middle, shallow and foam colors for that finish. Custom edits travel with you. **Faceted surf** uses lit planes and **Pixel tide** uses square highlights. Reduce **Facets** or **Pixel grid** to mix smooth reflections back in.

Click or tap the water to test your palette in motion. Under **Motion → Impact splashes**, raise **Splash pigment** for stronger water color or lower it for brighter foam. Adjust **Splash size** for droplets and **Splash crown** for the sheet around the impact.

Choose **Rain** or **Storm** and open **Weather → Precipitation**. **Raindrop size** changes drop width, fall speed and ring size. **Rain streaks** changes visibility in the air and **Rain ripples** changes the surface response. For a quiet shower, try 0.75× size, 65% streaks and 80% ripples.

For code, call `gamePatch` with the destination settings. For example, `const pool = recipe('falls', 'game', 'day')` followed by `sea.set({...pool, ...gamePatch(pool, 'bubble')})` sets the pool, waterfall and dive together. Save the resulting settings to keep that exact palette.

All new Studio recipes start with **Physical** motion. Open **Physics** to change buoyancy and drag, **Motion** for splash size and cohesion, and **Dive** for floor depth, visibility and swim speed. The starting floor depths in metres are 42 for Open Sea, 9 for Tropical cove, 4.5 for Waterfall, 1.2 for Forest swamp, 2.6 for Palm oasis and 4 for Glass tank. These are adjustable design depths. Bathymetry can make the local water shallower or deeper. **Basin shape** changes the strength of the banks and pools. The **Depth brush** overrides the generated basin with your own map. Enable **Depth map drives seabed** to use a painted depth map for swim limits and floor contact.

Use **Scene sound** beside Play to hear the preview. On first use Studio loads about 4 MB of locally hosted [CC0 field recordings](../credits.txt) and decodes only active tracks. It follows weather, the location and whether the camera is submerged. Pause silences it. Sound stays in Studio and is excluded from settings, library bundles and movie exports.

## Compare two finishes

1. In **Material → Optical recipe**, choose **Blue water**. In **Mix**, choose **Capture A**.
2. Switch to **Jade**. Adjust **Red absorption** for cooler depths, **Reflection warp** for reflected shapes and **Glint softening** to tame bright points. Choose **Capture B**.
3. Choose **Appearance** and try 35% B. **Use A** and **Use B** recall the selected group. **Motion** blends wave and wake settings. **Lighting** blends light and atmosphere settings. **All three groups** combines them.
4. Save the result in **My looks** or use **Save JSON** to move it between projects. Open **Compare A and B** to drag a split over two matched views or save a split PNG. Closing the comparison returns to your original playback position. Project files retain A and B. A saved look contains the resulting values.

```js
import { water, recipe, waterMaterials, blendWater } from 'undavell'

const a = recipe('ocean', 'game', 'day', { ...waterMaterials.blue, hour: 12 })
const b = { ...a, ...waterMaterials.jade, mirrorWarp: 0.8, glintLimit: 0.55 }
const sea = water(document.querySelector('canvas'), a)
sea.set(blendWater(a, b, 0.35, 'finish'))
```

`blendWater` takes two complete settings objects and returns a patch. Use 0 for A and 1 for B. Scopes are `finish`, `motion`, `lighting` and `all` (default). The patch leaves the style ID, scene, wave model, physics mode, time, weather selection, painted map and boat route unchanged. Apply a material alone with `sea.set(waterMaterials.pearl)`. Available keys are `clear` (Original), `blue`, `jade`, `slate`, `amber` and `pearl`. Original restores the optical recipe while keeping your base colors and foam controls.

## Shape the waves and weather

In **Motion**, try **Swell direction offset** at 30° and **Current direction offset** at −15°. Tune the five wave sizes from 32 m swells down to 0.5 m wavelets. Each gain runs from 0 to 2×, with 1× neutral. With FFT active, **Peak wavelength** shifts the dominant wind waves and **Peak emphasis** concentrates their energy. Keep the wave seed fixed when comparing changes.

**Weather → Daily weather schedule** has eight three-hour slots starting at midnight. Each takes a named weather condition. Try this one-minute day starting at 06:00.

```js
sea.set({
  hour: 6, cycle: 60, weatherCycle: true,
  weatherTrack: ['clear', 'breeze', 'clear', 'windy', 'rain', 'storm', 'overcast', 'clear'],
  weatherEase: 1.5, windResponse: 0.8
})
// Return to a fixed noon with clear weather.
sea.set({ hour: 12, cycle: 0, weatherCycle: false, weather: 'clear' })
```

**Transition time** scales the weather blend (0.1–8×). **Wave response** scales weather-driven wave changes (0–2×). Disable **Follow schedule** for manual weather. Setting `cycle: 0` alone stops the clock at the configured hour.

### Tune Silver passage

Choose **Cinematic → Open Sea**, **Storm** and **13:00**. In **Customize → My looks → Studio presets**, select **Silver passage** with **Keep waves and course** off. Start from an unedited scene for the exact recipe. To keep your existing swell and boat route instead, enable the lock before applying the look. Loading the preset preserves your clock and weather.

- In **Lighting → Storm lighting**, lower **Storm light offset** to **−4°**. In a full storm this places the bright opening about 6.5° above the horizon. Use **Sun direction** to move it sideways. The opening follows the storm front independently of midday sun height.
- Set **Cloud opening** to **0.47×** to concentrate the backlight. Use **Sun path width** for the width of the highlights on water and **Glint softening** under Material for the brightest individual reflections.
- Set **Sky color** to `#395569` and **Storm sky color mix** to **69%**. This tints the overcast sky and air while preserving the separate color of direct light. The mix is most visible under Storm.
- In **Weather**, set **Mist density** to **96%** and **Mist height** to **0.58×**. Lowering the layer keeps distant terrain readable above the fog. Look out across the surface to see it build up beyond 12 m.

These four settings work on every Open Sea style. They can be keyframed or blended with the Lighting scope. The first three fade with storm strength. Mist height also works in clear weather. Inherited lighting bypasses the Studio atmosphere. The settings change the light and the apparent depth of the air. They leave wave motion and the hull simulation alone.

The preset also uses a 0.46 m base swell, a +83° swell direction offset from the wind and 90% Cross ripples. Storm weather increases the live wave amplitude and whitecaps. To test the surface without the boat or rocks, disable **Kestrel trawler** and **Rocky islands**. Both are preview objects.

### Tune Atlantic daylight

Start with a fresh **Real-world → Open Sea**. In **Studio presets**, choose **Atlantic daylight**. Use **Breeze**, **14:30** and **High** to reproduce the daylight study. The preset leaves your time, weather, quality and camera alone. Switch off **Keep waves and course** if you want to load the swell settings too.

The starting values for the three extra controls are **Cross ripples 96%**, **Wind patch size 0.72×** and **Cloud height 410 m**. Try these changes one at a time in any Open Sea style.

1. In **Motion**, keep **Fine ripples** above zero. Raise **Surface → Cross ripples** to break up parallel highlights. Compare the result at a low angle.
2. From above, raise **Wind patches** in **Surface**, then adjust **Wind patch size** to spread the rougher areas across the water. Keep the wave seed fixed.
3. In Studio lighting, raise **Weather → Cloud height** above zero. Move the sun and watch the upper cloud layer cast shadows on the water. Zero restores independent shading. The projection excludes cloud towers and is inactive with inherited lighting.

These three shading controls leave the wave geometry and boat physics unchanged. The preset also changes the swell direction, amplitude and seed, so a floating boat will move differently. For a lighter preview, set **Cross ripples** and **Cloud height** to zero. The renderer skips both effects when unused. An animated Cross ripples track keeps the ripple calculation available as its value passes through zero.

## Test a moving wake

Set **Boat speed** to 9 m/s. The Stormlight wake can last up to 17 seconds and Wind sea up to 16. The foam lifetime depends on speed when released, so slowing down leaves the old trail behind.

Choose **Open Sea → Camera → Wake from above** while the boat is cruising. In **Customize → Advanced → Boat**, set **Kelvin wake** to 0% for a narrow track or 100% for two spreading pressure ridges. The full V uses a half-angle of about 19.47°. **Wake height** changes the displacement. **Wake spread** under Physics widens old foam independently. A ship turning across its previous path leaves foam on the route it actually took.

For a night test, set the time to 22:00, turn **Bioluminescent wake** up to 45% and keep **Wake trails** enabled. The blue glow follows disturbed water and fades in daylight. It starts off. In a host scene use a moving hull or a tracked point, such as a paddle tip. An anchored boat won't draw a trail.

In **Customize → Advanced → Physics → Wake trails**, start at 100% strength, 9 seconds, 1× spread and 35% drift. Try a slow turn in Open Sea with the cliffs off. Stop the boat and watch the older foam broaden. Raise drift on water with a current, or set it to zero to isolate the route.

In other scenes, choose a ball or crate in Physics. Let it settle, then drag it sideways near the surface. Lifting a prop clear of the waves breaks the trace. If physics is off, switch it on first.

Changing strength to zero clears stored trails and returns boats to their immediate wake. Lowering duration while playing retires older foam. Extending it again records a longer trail as you continue to move. Each control can be pinned, animated or blended in Motion.

Use a project to capture the existing trail on the automatic route. The camera, route and foam at the saved time can then open together. Manual steering, floating objects and external controllers restart separately. A settings export carries the controls without the route history. To follow your own character or paddle, [register a point in world coordinates](../INTEGRATION.md#leave-a-wake-behind-a-moving-object).

## Paint color by depth, crest or angle

In **Material → Color ramp**, start with **Island lagoon** for a depth map, or use **Swell crests** to color the moving water. Try **Ink bands** in Anime and turn **Ramp influence** down for softer shading. The ramp changes the water pigment before the reflection, light and foam are added. This preserves a night sky, rain, the shadowed side of a swell and the glints on top. Underwater lighting has separate controls.

1. Choose a source. **Depth** follows the optical depth in metres. Add a shelf or map to see a gradient across the water. On a tank it runs down the sides from the moving top. **Wave height** uses signed metres from the mean plane. **Slope** uses rise over run. **View angle** runs from zero looking squarely at the local surface to one at grazing angles.
2. Set **From** and **To**. Values outside this range hold the nearest endpoint. Use **Smooth**, **Linear** or **Bands**.
3. Drag a stop, select it in the menu below the strip, or type an exact position. Use **Add color** or double-click the strip to insert a color. The endpoints stay fixed. There is room for two to eight stops.
4. Change the color or type six hex digits. Choose **Reverse** to swap the order. Animate `rampAmount` in **Timeline**. Choosing **Off** removes the palette and restores the surface's usual colors.

```js
import { waterRamps, rampColor } from 'undavell'

const palette = { ...waterRamps.lagoon, max: 9 }
sea.set({ colorRamp: palette, rampAmount: 0.68 })
const swatch = rampColor(palette, 2.4) // Unlit color at 2.4 metres
```

Mix blends ramps with the same source. When switching between two different sources it fades the first out and brings the second in. Animate **Ramp influence** to vary the strength without changing the shader. Smooth and linear ramps usually use a cached gradient. Bands or any two stops closer than 2.5% of the strip select direct evaluation for sharp edges. Switching paths can compile a shader on first use. Choose **Off** to skip the surface calculation entirely.

## Draw a winding channel

Outside Glass Tank, choose **Shape a channel** in **Paint** or **Zones**. Drag a point to move a bend or drag its gold handle to change the full width. Double-click a line to add a point. Use two to nine points, each with its own depth and signed speed. Choose **Water** to preview the result. An outside depth of zero cuts out dry banks. A positive value makes shallows.

**Apply channel** replaces the painted map. Clear **Create matching currents** to keep existing zones. **Fit water to map bounds** sets a rectangular footprint. **Use this bed underwater** links the floor to the map. Save a project before replacing work you want to keep. **Save path** writes the guide by itself. The project also keeps the active guide until the grid is repainted. Undo the paint to recover its guide.

```js
import { waterChannel } from 'undavell/bake'

const inlet = waterChannel({
  points: [
    { x: -18, z: 10, width: 4, depth: 2, speed: 1.2 },
    { x:  -3, z: 18, width: 7, depth: 4, speed: 0.8 },
    { x:  16, z: 14, width: 16, depth: 9, speed: 0.4 }
  ],
  bounds: [-26, 0, 26, 32], resolution: 192,
  smooth: 0.9, bank: 0.82, background: 0.35,
  fit: true, currents: true, link: true
})
sea.set(inlet)
```

This builds the depth samples and optional current zones once. The runtime needs only the standard water settings. The surface remains horizontal on average. Provide your terrain in the host world. `shoreFade` softens the edge of a cutout in the last few centimetres of depth. It defaults to 0.065 metres. Maps with no dry samples skip that extra transparency.

## Measure water

Open **Island channel** and choose **Shore → Measure water**. A shallow-looking bank can still have a deep collision floor if **Depth map drives seabed** is off.

1. Drag a line across the water. Move A or B to adjust it, or enter exact coordinates in metres with **X / Z**. Use **Fit** to frame the line.
2. Switch between **Water depth**, **Waves**, **Current** and **Slope**. Move along the graph or focus it and press Left or Right. Compare **Optical** with **Floor**. **Column** includes the rise and fall of the waves.
3. Choose **Play** to watch the readings change or stay paused for a fixed snapshot. **CSV** saves the current 129 samples with all readings, regardless of the selected graph.

```js
import { waterSection, sectionCSV } from 'undavell/bake'

// Sample the bend in the winding channel example above.
const section = waterSection(sea, { from: [-3, 9], to: [-3, 27], samples: 129 })
if (section.shallowest) console.log(section.shallowest.depth, section.fastest.speed)
const csv = sectionCSV(section)
```

The query takes one snapshot of a running canvas or Three.js surface. It samples both endpoints and the line between them at equal intervals. Choose 2–1,025 samples, default 129. Recheck narrow features with closer spacing. Sample sparingly during playback.

| Reading | Meaning |
| --- | --- |
| `optical`, `bed` | Color depth and collision floor depth in metres below still water |
| `height`, `depth` | Signed wave elevation and current water column in metres. The column is `max(0, bed + height)` |
| `slope` | Surface tilt in degrees. The color ramp's slope source uses rise over run instead. |
| `speed`, `along`, `across` | Local zone flow in m/s. Along points toward the end. Across points along (−ΔZ, ΔX). Reversing the line flips both signs. |

Dry samples keep their positions and have blank measurement fields in CSV. The three extrema are `null` for a dry line. If `section.unresolved` is positive, some steep wave positions are approximate. Check those rows' `converged` values. The sample excludes fine shading ripples and the flow excludes wave motion.

## Light the underside of a wave

In **Project**, open **Azure reef** and try the saved underwater views. Look up to see the patch of sky change with the wave slopes. In **Dive**, raise **Caustic focus** (`causticFocus`) to concentrate light on the floor or **Beam spread** (`shaftSpread`) to widen the shafts. **Floor texture** (`bedGrain`) controls fine sediment contrast. Set **Particle rise** (`particleDrift`) to zero for suspended particles or below zero for sinking flecks. Use **Swimming speed** (`schoolSpeed`) and **School spacing** (`schoolSpread`) to direct the fish independently of wave speed.

These cues approximate refraction, depth loss and lighting. The linked floor follows the depth grid. Its fine grain is decorative. A moving camera, the sky and the sun angle affect the underwater view. A dim, deep scene may show little direct light. Check both a low sun and a bright midday before choosing the exposure.

## Paint the shallows

Outside Glass Tank, open **Paint → View from above**. Start with **Beach**, paint a channel with **Deeper**, then soften the edges with **Smooth**. Drag on the map or use arrow keys and Space. Right increases X and up increases Z. **Dry cutout** clips water at zero depth. Your project supplies the ground. **Restore** paints the base optical depth. **Clear** removes the map and returns to the shelf or constant depth.

Both renderers use bounds `[xMin, zMin, xMax, zMax]` in metres. Rows run from low to high Z with X increasing across each row. A map overrides the shelf and uses `depth` outside its bounds. Enable `bedFollowsDepth` in **Shore** to use mapped relief for the dive floor. With the link off, the separate floor depth applies. Tune `shoreRange` in metres and `shoreDamping` from 0 to 1 to reduce wave height on the bank. Global wave dispersion still uses `bedDepth`.

Use **Paint on water** to sculpt on the preview. **Map files & resolution** accepts a grayscale image or an exact depth JSON. Use JSON for round trips. PNG stores 256 gray levels and needs a matching depth scale when imported.

```js
const paint = { width: 2, height: 2, bounds: [-5, 0, 5, 10], data: [0, 1, 4, 8] }
sea.set({ depthPaint: paint }) // Saved in settings and JSON
const saved = sea.settings.depthPaint
sea.setDepthMap({ ...paint, data: new Float32Array([1, 2, 5, 8]) })
sea.set({ depthPaint: saved }) // Explicitly restore the same saved painting
```

- **Saved painting** accepts 2–256 samples per side. Studio starts at 96 × 64. Use `sea.set({depthPaint: null})` to remove it.
- **Runtime grid** accepts 1–4096 samples per side. `setDepthMap` copies its Float32Array and overrides the painting across unrelated edits. Resubmit after terrain changes. `setDepthMap(null)` clears the active grid while preserving the saved setting. Reapply `depthPaint` to display it again.

## Open a working project

Use **Customize → Advanced → Project → Try an example project**. Start with **Sunset inlet** for a lighting comparison, **Island channel** for local currents, **Azure reef** for a linked seafloor or **Storm passage** for a weather animation. These are ordinary, editable projects. The active preview quality is retained.

| What to keep | How to save it | What comes back |
| --- | --- | --- |
| Water settings | Save JSON or My looks | The resulting look, including authored depths, zones and animation tracks |
| Editable session | Project → Save project | Settings, active channel guide, reset values, current view, up to twelve named views, A and B, pins, timeline position and playback |
| A review clip | Project → Render image or clip | A still, a WebM movie or a ZIP of frames |
| A portable surface | Export → GLB | An Open Sea patch with UVs and optional animated morph targets |
| A material for another renderer | Export → Maps | Linear images, optional matching flat GLB, source settings and decoding instructions |

A project ends in `.undavell.json`. Open it in **Project**. Use **My looks** for a plain water JSON file. Draft storage is local and optional. Download a file before clearing site data or moving to another device. Temporary splashes, loose test props, manual steering and undo history restart on load. The built-in voyage, clock and weather state are saved.

Pin controls you adjust together. The **Pins** section lets you edit them in one place, review changed settings and reset a value without replacing the rest of the water.

## Animate a change

1. In **Timeline**, try a storm, sunset or tide. Choose the track you want to edit. Pause, move the playhead, add a key and change its value or drag its diamond. Set the easing for the segment departing that key.
2. Turn on automatic keying to record inspector edits to supported settings. Move the playhead between edits. Mute a track to compare against the underlying setting. **Keep this frame** turns the current track values into a static look.
3. Choose once, repeat or ping-pong playback. Changing duration scales all key times. Tracks can animate numbers and colors. A keyed weather channel takes precedence while unrelated weather channels continue to run.
4. Save two views in **Project**. Render between them at a fixed frame rate, independent of the speed of the interactive preview. A movie requires a supported WebCodecs encoder. For transparency choose PNG, including a PNG sequence if needed. WebM uses an opaque background. Long sequences use memory, so begin with a short test.

```js
import { timelineKeys } from 'undavell'

sea.set({ timeline: {
  enabled: true, duration: 8, mode: 'pingpong',
  tracks: [{ key: 'reflection', muted: false, points: [
    { time: 0, value: 0.48, ease: 'smooth' },
    { time: 8, value: 0.91, ease: 'linear' }
  ] }]
} })
sea.seekTimeline(3)
sea.playTimeline(true)
```

Use `timelineKeys` for the current list. A timeline supports 1–600 seconds, up to 32 tracks and 64 keys per track. Seeking changes the parameter animation. Wave time and live interactions have their own state. On the standalone canvas use `sea.capturePlayback()` and `sea.restorePlayback(snapshot)` with matching settings to recall a viewpoint's playback.

## Place a local current

Open **Zones** and draw a directed path. Drag the ends to place it, then adjust the bends. Set the width, fade, tint, roughness, surface foam and speed independently for each path. Stack up to eight paths. Hide or reorder them to compare their effect. **Drift props** is opt-in.

```js
sea.set({
  zones: [{
    name: 'Inlet', enabled: true, x0: -2, z0: 3, x1: 4, z1: 19,
    radius: 3.5, radius1: 5, feather: 0.6, speed: 0.85, speed1: 0.4,
    bend0: 0.55, bend1: -0.35, opacity: 0.9,
    tint: '#79d7c5', tintStrength: 0.19, roughness: 1.2, foam: 0.12
  }],
  zoneDrift: 0.5
})
const current = sea.flowAt(1, 11)
```

Endpoints and radius use world metres on the XZ plane. The zone takes a **radius**, half the **width** used by the channel guide. Optional `radius1` and `speed1` taper the end. The two bend values range from −1.5 to 1.5. With both at zero the path is straight. Positive speed runs from start to end in metres per second. Negative speed reverses it. These masks move surface detail and can drive lightweight bodies. They do not conserve volume or calculate downhill flow.

## Transfer just the parts you need

```js
import { mountControls, waterPatch, terrainDepth } from 'undavell'

// sea is a mounted Undavell canvas or Three.js water controller.
const editor = mountControls(sea)
const look = await file.text() // A selected project or water JSON
editor.load(look, 'finish')
sea.set(waterPatch(look, 'motion'))
editor.refresh()

// Three.js terrain is sampled once. Rebuild only when it changes.
const depthPaint = terrainDepth(THREE, terrain, { resolution: 128, maxDepth: 18 })
sea.set({ depthPaint, bedFollowsDepth: true, shoreDamping: 0.8, shoreRange: 3 })
console.log(sea.depthAt(1, 3), sea.bedDepthAt(1, 3))
// Call editor.dispose() when the controls are no longer needed.
```

The default transfer `water` combines `finish` and `motion` and leaves world placement, host lighting, camera, quality, physics and weather alone. Both `finish` and `water` replace painted regions, even if the source has none. To keep existing paint, get the patch with `waterPatch`, delete its `regions` property and then call `sea.set(patch)`.

Choose `regions`, `zones`, `map` or `timeline` to import those separately. Use `flow` for a bounded basin with its depth, regions and currents. Use `scene` to replace the complete water settings. Check the world coordinates before importing any spatial data.

`terrainDepth` records the highest triangle at each XZ sample relative to water at Y = 0. Pass just the terrain, omitting bridges, roofs and boats. A single height per sample cannot represent overhangs. Choose 64 or 128 samples on the long side to begin. Inspect the result near narrow banks before raising resolution to 256. The mesh remains under your control.

## Bake maps for another renderer

**Export → Maps** holds the current sea state and temporarily pauses the main preview. Play or scrub the small preview, select the images and save a ZIP. Closing Maps restores the previous playback state. A still uses the moment shown on the scrubber. A loop starts at the held settings and fits each wave's frequency to a whole number of cycles. Use a longer loop to preserve more slow motion.

- **World patch** keeps the local wet area, banks and directed flow. Use **Fit** for the painted area or specify a square by centre X, centre Z and side length in metres. Half a sample lies on either side of each pixel centre.
- **Seamless tile** repeats in X and Z. The wave directions and wavelengths adjust to the chosen size. Use a side of at least 48 metres for open sea, or try 96 metres for long swells. Local terrain and zones are deliberately omitted. The preview shows two repeats along each axis.
- **Filter fine detail** fades waves too small to resolve in the exported image. Turn it off to sample the unfiltered base waves. Large files use a smaller, labelled preview capped at 128 pixels. The export uses the chosen resolution. An EXR sequence costs roughly twice the raw memory of a PNG sequence.
- **Matching GLB grid** adds a flat square at the correct centre, with UVs spanning the patch and up to 128 segments per side. Apply the displacement once. An animated GLB from the separate GLB tab already contains moving geometry.

Start with **Island channel**, world patch, 128 pixels, still, EXR, all four maps and a grid. For a repeating asset try **Storm passage**, seamless tile, 48 m, 128 pixels, 4 seconds, 12 fps and PNG. Load images as **Non-Color** or linear data. Use `manifest.json` for the units, sample coordinates, frame timing and channel conversion. For 16-bit PNG read each normalized RGB channel as `sample * scale + bias`. EXR contains the values directly. glTF uses +Y up, U increases with X and the top row is the lowest Z. When converting the model to another coordinate system also transform its displacement vectors.

| Image | R | G | B |
| --- | --- | --- | --- |
| displacement | X offset, m | Y offset, m | Z offset, m |
| normal | X | Z | Y, up |
| masks | Foam potential | Optical depth, m | Wet coverage |
| flow | Local X velocity, m/s | Local Z velocity, m/s | Roughness multiplier |

The masks contain physical inputs for another material. Your shader supplies lighting, reflections, fine foam and moving object interactions. A sequence freezes weather, keyframed parameters and local masks at the start and advances the wave phases. There is one flow image per patch. The loop samples the interval from zero to just before its duration, with no duplicate end frame.

```js
import { waterMaps, mapInfo, encodeWaterMap, mapGrid } from 'undavell/bake'

const plan = waterMaps(sea.settings, {
  time: sea.time, x: 0, z: 0, resolution: 128, size: 48, tile: true, loop: 4
})
const frame = plan.frame(1 / 12)
const image = await encodeWaterMap(plan.metadata, frame, 'normal', 'png')
const { scale, bias } = mapInfo(plan.metadata, 'normal', 'png')
const flatGLB = mapGrid(plan.metadata)
```

Import `undavell-bake.js` directly in a browser module if you are using the portable files. Both methods keep the encoders separate from the runtime library.

## Choose a performance budget

Under **Surface**, start with Automatic and watch the FPS readout while moving. These standalone budgets assume 100% render resolution.

| Quality | Canvas budget | FFT grid per layer when active |
| --- | ---: | ---: |
| Low | 0.65 MP | 32 × 32 |
| Balanced | 1.35 MP | 64 × 64 |
| High | 2.50 MP | 128 × 128 |
| Ultra | 8.29 MP | 128 × 128 |

Automatic starts at Balanced and can reduce canvas detail under load. Ultra increases mesh and image detail over High while keeping the same FFT size. **Render resolution** (`renderScale`, 50–150%) and **Frame rate** (`frameRate`, `'auto'`, `'30'`, `'60'` or `'native'`) apply to standalone playback. Three.js owns its drawing buffer and render loop.

Both renderers support **Mirror resolution** (`reflectionScale`, 25–150%). Lower it first for expensive reflections. Try Standard waves if FFT takes too much CPU time. The standalone canvas caps at 8.29 MP and the mirror at 4.19 MP, subject to device limits. Actual frame rates depend on hardware and scene complexity.

## Surface, collisions and export

In **Customize → Advanced → Surface** or **Dive**, set **Water interior**. Full dive retains detailed underwater effects. Simple floor keeps a tinted interior and depth limit with no marine meshes or suspended particles. Set Bed depth to a short distance for a shallow swim. Surface only disables diving while keeping waves, wakes and floating objects. These options skip runtime work. The downloaded module still supports all three. The glass tank uses its own walls and aquarium switch.

In **Shore**, paint zero depth for dry land. Widen dry bank adds a margin roughly one grid interval wide. Soften shallows tapers the wet side across roughly three intervals. Both operate on your existing map and support Undo. A dry shape smaller than a grid cell may need a tighter map. Changing Shore damping and Shore range adjusts the wave response in the shallows.

Use **Camera → Save view** to keep one angle per scene for this session. **Recall** returns to it. **Field of view** changes the lens. The drone height slider follows the scene's height range. The clock buttons step one minute or one hour, including across midnight. Preview volume affects only the Studio sound mix. Enable it from the speaker.

### Which file do I need?

- JavaScript creates a canvas. Download undavell.js and run the snippet in a browser module over HTTP.
- Three.js adds water to an existing world. Put the update call inside your loop. Show live controls includes a settings panel for this integration.
- Embed gives an iframe for the matching playable HTML. Keep its file name and relative path, or change src.
- JSON is the editable settings file. It carries water configuration, painted depth, zones and timeline. Use Studio projects for saved camera and editor state.
- AI provides a local text handoff with setup and verification steps. Save the brief and settings JSON together.
- GLB is an Open Sea patch. Choose a still or a short morph animation. Maps writes normal, displacement, foam, flow and depth data for material authoring. Use non-color data and the included scale information.
- Blender gives a separate GLB still in all six scenes. Pick Complete scene to include eligible scenery and boats. Import via File → Import → glTF 2.0 and switch to Material Preview. Select the imported camera for framing. This is a finite editable approximation in metres. The top surface uses sampled heights and UVs. Terrain, foliage and waterfall sheets are simplified. The snapshot excludes the live sky, reflections, foam, wildlife, underwater decoration, sound and simulation. Build lighting and transparent materials in Blender. Use playable HTML for the live look.
- Water interior in Export is a temporary override for web output. Close Export to restore the Studio setting. Save JSON writes settings. Copy code copies the current snippet. Save undavell.js provides the runtime. Save playable HTML packs a standalone example. Use Copy credit to get the commercial credit line and see the license for the terms.
