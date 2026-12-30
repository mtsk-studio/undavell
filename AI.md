# Undavell for AI assistants

[Open the preview editor](https://mtsk-studio.github.io/undavell/preview.html) · [Fetch the catalog](https://mtsk-studio.github.io/undavell/ai.json) · [Control ranges](https://mtsk-studio.github.io/undavell/controls.json)

Give an assistant this prompt and replace the description with your own.

> Read https://mtsk-studio.github.io/undavell/AI.md and make a calm teal cove at sunset. Choose a starting look, render it, inspect the PNG and refine it. Keep the camera fixed while comparing. Return the preview link, the live Studio link and the settings JSON. Tell me if you could not render it.

Already editing water? In Studio, choose **Export → AI → Preview exported water**. The brief also contains the link. If the settings are too large to share in a link, include the saved JSON.

## Choose a starting point

Fetch [ai.json](https://mtsk-studio.github.io/undavell/ai.json). Each entry in `presets`, `looks` and `game` has a complete JSON settings file and a browser preview URL. The `images` section links to 24 gallery captures by style and scene. Use those for orientation only. They cannot show a custom edit.

- [North Sea under cloud](https://mtsk-studio.github.io/undavell/preview.html?look=northSea&weather=overcast&hour=17&quality=balanced)
- [Cinematic cove at sunset](https://mtsk-studio.github.io/undavell/preview.html?scene=cove&type=cinematic&condition=gold&height=0.22&foam=0.11&quality=balanced)
- [Pixel Tide from above](https://mtsk-studio.github.io/undavell/preview.html?scene=cove&game=pixel&angle=drone&quality=balanced)
- [Acid bath](https://mtsk-studio.github.io/undavell/preview.html?preset=acid-bath)

## Render and refine

1. Use a browser with WebGL 2. Wait for **Frame 1 ready** and inspect the image. A plain HTTP fetch returns HTML. If you cannot render, return suggested settings and a preview link, and say they are unverified.
2. Edit **Recipe JSON** and press **Render preview**. Change one or two controls at a time. Start with `height`, `chop`, `foam`, `reflection`, `roughness`, `deep` and `shoal`. Keep quality, time and camera constant. Use **Previous** to check the difference and **Current** to return.
3. Save the PNG and JSON or copy the preview link. **Open in Studio** starts live playback with the resolved settings and camera. Check motion there. Studio advances the clock and uses the viewport size, so the live frame can differ.

Use one starting selector per recipe. Choose `preset` for a saved preset, `look` for an Open Sea look, or `scene` plus `type` for a new combination. A Game variant uses `game` with an optional scene. `cinematic` is an alias for `fantasy`. Use `condition` for a time and weather starting point, then edit `weather` or `hour`. Tank lighting is indoors. Saved settings contain `preset` and the fully resolved fields. Paste them as-is and edit fields directly.

```json
{"scene":"cove","type":"cinematic","condition":"gold","height":0.22,"foam":0.11,"quality":"balanced","angle":"scene","t":0}
```

For simple edits append URL parameters such as `&height=0.32&deep=063951`. JSON uses `"#063951"`. Numbers and booleans in JSON must keep their types. Use [controls.json](https://mtsk-studio.github.io/undavell/controls.json) for legal values and the [schema](https://mtsk-studio.github.io/undavell/undavell.schema.json) for structured fields. `angle` can be `scene`, `drone`, `waterline` or `dive` where available. `t` advances playback from 0 to 8 seconds. Camera fields and `t` are preview options, separate from the settings JSON.

## Browser automation

Wait for `body[data-state="ready"]`, inspect `img#frame`, edit `textarea#recipe` and click `#render`. Wait for a higher `data-revision` on the body. If `data-state="error"`, read `#status` and correct the input. The previous image may still be visible. Read settings from `#resolved` and the live URL from `a#studio`. A browser with script access can also use the following API on the preview page.

```js
const preview = window.undavellPreview
await preview.ready
const first = await preview.render({look: 'northSea', hour: 17, quality: 'balanced'})
const initialImage = preview.png() // PNG data URL for a vision tool
const next = await preview.tweak({foam: 0.26, height: 0.41})
const refinedImage = preview.png()
const {url, studio, settings, recipe} = preview.current()
```

Rendering runs locally. No model or API key is built in. Preview links include your settings. Share only data you intend to disclose. A large recipe can exceed the link limit. In that case save JSON and load it under **My looks** in Studio. When using host lighting, verify the result in the destination scene.

For integration read [llms.txt](https://mtsk-studio.github.io/undavell/llms.txt), the [integration guide](https://github.com/mtsk-studio/undavell/blob/main/INTEGRATION.md), [license](https://mtsk-studio.github.io/undavell/LICENSE.txt) and [credits](https://mtsk-studio.github.io/undavell/credits.txt). Use the resolved settings with the water runtime. Keep the host project's renderer and camera.
