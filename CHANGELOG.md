# GitHub previews

## Unreleased

- Customize opens on Essentials with up to seven controls for the current scene. Advanced groups the full editor into five categories. Pins, search, undo and existing section links work across the new layout.
- Open Sea presets give incoming swell and local wind waves different directions. A slower default cruise reduces camera drift while following the boat. Tropical Cove also has a wider spread of incoming waves.
- Tropical Cove, Waterfall, Forest Swamp, Palm Oasis and Glass Tank have new starting settings in Real-world, Cinematic, Game and Anime. Each Game look now adjusts its detail, depth shading and foam for the scene. Switching back to Lagoon restores the local finish.
- Existing saved settings still take precedence over the new preset values.

## 0.9.0-alpha.3

[Try North Sea](https://mtsk-studio.github.io/undavell/?scene=ocean&look=northSea&weather=overcast&hour=17&quality=balanced) · [Download this preview](https://github.com/mtsk-studio/undavell/releases/tag/v0.9.0-alpha.3)

- North Sea adds five editable JONSWAP wave bands and a Sky softness control. The existing Wind sea look remains the default for Real-world Open Sea.
- The hosted Studio loads sound recordings and the map worker on demand. The offline editor keeps both inside the HTML.
- The starter library uses captures of its default views and waits for a scene selection before drawing the full canvas. Customized previews still render from their settings.
- Auto reuses the ocean shader when it reduces the drawing budget. The loader waits for the first frame, and the FPS counter counts elapsed intervals.
- Hosts can suspend automatic rendering behind a menu with `sea.setRenderingEnabled(false)`. Animated and mixed lighting grades retain live controls.
- The integration guide covers all nine transfer scopes and how they handle painted regions.

## 0.9.0-alpha.2

[Open Water Studio](https://mtsk-studio.github.io/undavell/) · [Download this preview](https://github.com/mtsk-studio/undavell/releases/tag/v0.9.0-alpha.2)

### Water and scenery

- Real-world Open Sea has a daylight wind sea with crossing swells, shorter surface ripples and angle-dependent highlights. Cinematic water keeps its own weather and lighting.
- Inspect a boat from above, change its wake, and follow how the foam spreads and fades. Set hull dimensions and attach a vessel from your own project.
- Explore underwater scenery, depth transitions and weather-dependent lighting. Studio sound uses field recordings. See [asset credits](credits.txt) for sources and licenses.

### Tools and integration

- Paint regions for bioluminescence and flow. Layer wave bands and material adjustments, then animate controls on the timeline.
- Build channels and bounded water, inspect sections and export maps. Try the [workshop](docs/WORKSHOP.md) or [JavaScript examples](examples/workshop.mjs).
- The renderer prepares shader variants according to active features. First load and sustained frame rate depend on the browser, GPU, resolution and enabled effects.

### Updating a project

Back up your project JSON. Use matching versions of the runtime, settings schema and baking tools. The hosted modules track the live Studio. For reproducible builds, [install the versioned package](INTEGRATION.md#install-a-fixed-preview). Keep the license and applicable artwork notices with your distribution.

## 0.9.0-alpha.1

[First GitHub preview](https://github.com/mtsk-studio/undavell/releases/tag/v0.9.0-alpha.1) with an offline Studio and installable package.
