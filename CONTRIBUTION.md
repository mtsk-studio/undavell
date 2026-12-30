# Contributing to Undavell

Start with a [bug report or feature proposal](https://github.com/mtsk-studio/undavell/issues). Small fixes can go straight to a pull request. For a rendering change, describe what the artist needs to control and which existing settings you tried.

## Run the Studio

Use Node.js 24 and a WebGL 2 browser. Fork this repository, clone your fork and create a branch for your change. The build uses Node's built-in modules.

```sh
npm start
```

Open the local URL printed in the terminal. Restart after editing to rebuild the page. Run `npm test` before opening a pull request. It builds the distributable files and checks the package, the Studio and the settings schema. A browser pass still matters for shaders and interaction.

## Where to work

- Edit `src/` for the engine and Three.js adapter. Keep runtime work independent of the editor and preview world.
- The starter cards in `studio/previews/` are 280 × 160 WebP captures of the Studio's own preview canvas. The last two filename fields are the `previewSignature(key)` of the exact card settings in `studio/library.js`. If those settings change, capture the new preview after `drawImage` and replace the corresponding file. Identical keys share a single image. For a key shared by a type and scene, use the scene filename (`1-<style>-<scene>-<signature>.webp`) so the AI catalog can also find it. Run `node --test test/library.test.js` after building to check coverage. Custom looks fall back to the live renderer.
- Edit `studio/` for the controls and authoring flow. Keep the canvas usable on narrow touch screens.
- For a setting, update its defaults, validation, type declarations, export and editor together. Check that an older settings file still loads.
- The build joins static single-line imports in dependency order. Register new modules in `build.mjs`. Never edit the generated bundle.

## What to include

1. Describe the change and how to reproduce the original problem. A small settings JSON or Studio link helps.
2. Test the affected controls, export and reload. For visual changes, compare at the same time, camera and quality. Include a screenshot or short clip in the pull request.
3. For performance work, give the device, browser, viewport, quality and measured frame times. Try Balanced and a higher quality.
4. For any new third-party asset, verify the right to redistribute it in both the repository and exported projects. Add its title, creator, original URL, download link, license, modifications and scene usage to [credits.txt](credits.txt). Retain required notices in the exported files.
5. Send source and relevant docs. Leave generated output, private projects, reference footage, local experiments and dependencies out of the commit.

Write original implementation code. Do not paste code or include assets you have no right to contribute. By submitting a contribution you agree to the [Undavell Community License](LICENSE), including its contribution terms. Keep existing authorship and attribution notices intact.
