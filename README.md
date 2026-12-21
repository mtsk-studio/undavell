<h1 align="center">Undavell Water Studio</h1>

<p align="center">
  Design animated water in your browser. Export a playable page or add the water to your Three.js scene.
</p>

<p align="center">
  <img alt="GitHub preview version" src="https://img.shields.io/github/v/release/mtsk-studio/undavell?include_prereleases&amp;label=preview&amp;style=flat&amp;labelColor=123047&amp;color=07736b" />
  <img alt="GitHub release asset downloads" src="https://img.shields.io/github/downloads/mtsk-studio/undavell/total?label=downloads&amp;style=flat&amp;labelColor=123047&amp;color=07736b" />
  <img alt="Studio build status" src="https://img.shields.io/github/actions/workflow/status/mtsk-studio/undavell/pages.yml?branch=main&amp;label=build&amp;style=flat&amp;labelColor=123047&amp;color=07736b" />
</p>

<p align="center">
  <a href="https://mtsk-studio.github.io/undavell/"><img src="docs/open-studio.svg" width="264" alt="Open Water Studio" /></a>
</p>

![Tropical cove in Undavell, with a sailboat above a shallow reef and the editing controls around the water](docs/studio.webp)

## Create your first water scene

1. **Choose a look.** Start with Real-world, Cinematic, Game or Anime. Pick one of six scenes and set the weather.
2. **Shape the water.** Open **Customize** to adjust waves, reflections and foam. Paint shallow channels, draw currents or animate the light.
3. **Export your work.** Save playable HTML, keep your settings as JSON or copy the code for your project.

Click the scene name, water type or weather in the preview to change just that choice. **Water library** takes you through all three again.

## Use Undavell in your project

Studio runs in a WebGL 2 browser without installation. For a website, [add water to a canvas](INTEGRATION.md#add-water-to-a-page). For a game or 3D app, [connect your Three.js scene](INTEGRATION.md#add-water-to-threejs) and use its camera and lighting.

<details>
<summary><strong>Try a live ocean with the hosted module</strong></summary>

Save this as an HTML file and serve it over HTTP or HTTPS. Drag to look around and click the water to make ripples.

```html
<canvas id="sea" style="width:100%;height:65vh;display:block"></canvas>
<script type="module">
  import { water, recipe } from 'https://mtsk-studio.github.io/undavell/undavell-water.js'

  const ocean = recipe('ocean', 'game', 'day', { boat: false, land: false })
  water(document.querySelector('#sea'), ocean).controls()
</script>
```

The hosted module follows the live Studio. To keep a fixed version, [install a GitHub preview locally](INTEGRATION.md#install-a-fixed-preview).

</details>

For more control, see the [authoring guide](docs/AUTHORING.md), [boat physics guide](BOAT.md) and [Real-world scenery credits](docs/SCENERY.md). If you're using a coding assistant, give it [the integration notes](llms.txt) and your exported JSON.

## License and contributions

Undavell uses the [Undavell Community License](LICENSE). Noncommercial use requires no public credit. For commercial projects, include the following credits in your project and documentation.

> Water created with the open-source Undavell Water Studio by MTSK Studio — https://github.com/mtsk-studio/undavell

Keep the license and notices when sharing the code. Selling the Studio or a derivative water editor is not allowed.

[Contribute to Undavell](CONTRIBUTION.md) or [report an issue](https://github.com/mtsk-studio/undavell/issues).
