<a href="https://mtsk-studio.github.io/undavell/?scene=ocean&amp;type=cinematic&amp;weather=storm&amp;hour=14&amp;quality=balanced">
  <img src="https://raw.githubusercontent.com/mtsk-studio/mtsk-studio/ed449e0f22df41b70506e46e5461659a26f3d933/assets/undavell-storm-passage-v1.webp" width="100%" alt="Undavell Water Studio — Open the Cinematic storm scene with a trawler riding swells between mountains">
</a>

<p align="center">
  Shape waves, paint currents and light a wake in your browser.<br>Export a playable page or use the water in your own Three.js scene.
</p>

<p align="center">
  <img alt="GitHub preview version" src="https://img.shields.io/github/v/release/mtsk-studio/undavell?include_prereleases&amp;label=preview&amp;style=flat&amp;labelColor=123047&amp;color=07736b" />
  <img alt="GitHub release asset downloads" src="https://img.shields.io/github/downloads/mtsk-studio/undavell/total?label=downloads&amp;style=flat&amp;labelColor=123047&amp;color=07736b" />
  <img alt="Studio build status" src="https://img.shields.io/github/actions/workflow/status/mtsk-studio/undavell/pages.yml?branch=main&amp;label=build&amp;style=flat&amp;labelColor=123047&amp;color=07736b" />
</p>

<p align="center">
  <a href="https://mtsk-studio.github.io/undavell/"><img src="docs/open-studio.svg" width="264" alt="Open Water Studio" /></a>
</p>

**Try a scene** &nbsp; [Open Sea in daylight](https://mtsk-studio.github.io/undavell/?scene=ocean&type=natural&weather=clear&hour=13&quality=balanced) · [North Sea](https://mtsk-studio.github.io/undavell/?scene=ocean&look=northSea&weather=overcast&hour=17&quality=balanced) · [Cinematic storm](https://mtsk-studio.github.io/undavell/?scene=ocean&type=cinematic&weather=storm&hour=14&quality=balanced) · [Painted bioluminescence](https://mtsk-studio.github.io/undavell/?scene=cove&type=cinematic&weather=clear&hour=22&glow=bay&panel=Effects&quality=balanced)

**Working with an AI assistant?** Share the [AI guide](https://mtsk-studio.github.io/undavell/AI.md) or [try the preview editor](https://mtsk-studio.github.io/undavell/preview.html). Choose a preset, edit its JSON and inspect a real PNG before opening it in Studio.

## Create your first water scene

1. **Choose a look.** Start with Real-world, Cinematic, Game or Anime. Pick one of six scenes and set the weather.
2. **Shape the water.** Open **Customize** to adjust waves, reflections and foam. Paint shallow channels, draw currents or animate the light.
3. **Export your work.** Save playable HTML, keep your settings as JSON or copy the code for your project.

Click the scene name, water type or weather to change just that choice. **Water library** takes you through all three again.

For a guided project, [paint a glowing bay](docs/WORKSHOP.md#make-a-glowing-bay). The wake lights up when the boat crosses the region you paint.

<details>
<summary>Preview the Studio controls</summary>

[![Real-world Open Sea in the Studio, with clear daylight on the waves and a workboat](docs/studio.webp)](https://mtsk-studio.github.io/undavell/?scene=ocean&type=natural&weather=clear&hour=13&quality=balanced)

</details>

## Testing the preview

Open [Water Studio](https://mtsk-studio.github.io/undavell/) in a WebGL 2 browser. Start with **Auto** quality for your device. The first scene may take a moment while your browser prepares the shaders. For a repeatable test, choose a fixed quality in **Customize → Surface**.

Try changing the weather, switching to Drone view and reopening your exported settings. [Report an issue](https://github.com/mtsk-studio/undavell/issues/new/choose) with your browser, device, quality setting and steps to reproduce it.

## Use Undavell in your project

Water Studio runs in a WebGL 2 browser. The canvas player has no runtime dependencies. The Three.js adapter uses your existing renderer, camera and lights.

| Start with | Use |
| --- | --- |
| A website or landing page | [Add water to a canvas](INTEGRATION.md#add-water-to-a-page) |
| A game or existing 3D world | [Connect Three.js](INTEGRATION.md#add-water-to-threejs) and [attach a boat](BOAT.md) |
| An offline project | [Download the Web ZIP](https://github.com/mtsk-studio/undavell/releases/download/v0.9.0-alpha.3/Undavell-Web-0.9.0-alpha.3.zip) and open `Undavell.html` |
| A project that needs a fixed version | [Install the 0.9.0-alpha.3 preview](INTEGRATION.md#install-a-fixed-preview) · [Release notes](CHANGELOG.md) |

<details>
<summary><strong>Try a live ocean with the hosted module</strong></summary>

Save this as an HTML file and serve it over HTTP or HTTPS. Drag to look around and click the water to make ripples.

```html
<canvas id="sea" style="width:100%;height:65vh;display:block"></canvas>
<script type="module">
  import { water, recipe, oceanLooks } from 'https://mtsk-studio.github.io/undavell/undavell-water.js'

  const ocean = recipe('ocean', 'natural', 'day', {
    ...oceanLooks.windsea, hour: 13, boat: false, land: false
  })
  water(document.querySelector('#sea'), ocean).controls()
</script>
```

The hosted module follows the live Studio. To keep a fixed version, [install a GitHub preview locally](INTEGRATION.md#install-a-fixed-preview).

</details>

See the [authoring guide](docs/AUTHORING.md), [example settings](examples/workshop.mjs) and [scenery guide](docs/SCENERY.md). For a coding assistant, share [the integration notes](llms.txt) and your exported JSON.

## License and contributions

Undavell uses the [Undavell Community License](LICENSE). Noncommercial use of the Undavell code requires no public credit. For commercial projects, include a readable credit in your project or its documentation.

> Water created with Undavell by MTSK Studio - https://github.com/mtsk-studio/undavell

Keep the license and notices when sharing the code. Selling the Studio or a derivative water editor is not allowed.

**[Asset credits and licenses](credits.txt)** lists artists, field recordings, sources, licenses and modifications. Artwork keeps its own license. If your build includes CC BY 4.0 artwork, keep its attribution even in a free project. The water-only module omits these assets.

[Contribute to Undavell](CONTRIBUTION.md) or [report an issue](https://github.com/mtsk-studio/undavell/issues).
