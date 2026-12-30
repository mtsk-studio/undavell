# Real-world and Cinematic scenery

The full library embeds the artwork below in [scenery-data.js](../src/scenery-data.js). See [credits.txt](../credits.txt) for individual licenses, creators, links and modifications. The artwork is licensed separately from Undavell code.

## Shoreline models and materials · CC0 1.0

| Source | Contributor | Use |
| --- | --- | --- |
| [Poly Haven · Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree) | Rico Cilliers, with guidance from Rob Tuytel | Wetland channel, waterfall and tropical headlands. The three levels of detail use 11,878, 2,893 and 735 triangles. |
| [Poly Haven · Tree Stump 01](https://polyhaven.com/a/tree_stump_01) | Rob Tuytel | Flooded margin, 937 triangles. |
| [Poly Haven · Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) | Jenelle van Heerden, Rico Cilliers | Fallen wood at the swamp waterline, 1,255 triangles. |
| [Sailing Yacht](https://tevy.dev/models/sailing-yacht) | tevy | Tropical Cove. LOD1 with the sails set, a lighter wheel and no propeller, scaled to the 7.2 m mooring, 11,982 triangles. |
| [Poly Haven · Coastal Cliff 01](https://polyhaven.com/a/coastal_cliff_01) | Rob Tuytel, Rico Cilliers | Tropical Cove headlands, 3,687 triangles. |
| [Poly Haven · Rock Face 02](https://polyhaven.com/a/rock_face_02) | Dario Barresi, Rico Cilliers | Waterfall ledge, 1,545 triangles. |
| [Poly Haven · Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | Kless Gyzen | Wet bank stones 01 and 04, 510 triangles each. |
| [Poly Haven · Aerial Sand](https://polyhaven.com/a/aerial_sand) | Rob Tuytel | Oasis dunes and shore. |
| [Poly Haven · Palm Tree Bark](https://polyhaven.com/a/palm_tree_bark) | Dimitrios Savva, Rico Cilliers | Oasis palm trunks. The fronds and terrain are generated. |
| [Poly Haven · Bark Willow 02](https://polyhaven.com/a/bark_willow_02) | Charlotte Baglioni | Wetland bark. |
| [Poly Haven · Marble Cliff 02](https://polyhaven.com/a/marble_cliff_02) | Amal Kumar | Limestone and cliff relief. |
| [Poly Haven · Mossy Rock](https://polyhaven.com/a/mossy_rock) | Rob Tuytel | Moss and weathering. |

See [Poly Haven's license](https://polyhaven.com/license) and the tevy model page above. The models are used for scenery, including its visible reflection. The Open Sea trawler, water, bed elevation, fish and moving grass are generated in code.

## Underwater scenery

In a complete scene, select **Real-world** or **Cinematic**, enable the environment and choose a full dive. The terrain follows the depth map. Roughness and normal maps modulate incident light, and a second sample at another orientation breaks up repeated texture features. The **Rocks** slider controls the density of submerged objects, including wood and brain coral. **Plants** controls the moving leaves and can turn off the small moss cutouts. **Floor texture** controls the contribution of ground textures. A simple floor skips this layer.

| Scene | Objects | Default floor |
| --- | --- | --- |
| Open Sea | Submerged rock shelves, small coastal stones and rounded river stones | Coast Sand 01 and Ganges River Pebbles |
| Forest Swamp | Driftwood, roots, mossy stones, pond weed, Java fern, Vallisneria and Staurogyne repens | Brown Mud Leaves 01, Coast Sand 01 and procedural algae |
| Waterfall | Rock Moss Set 02, Moss 01, river stones and Mossy Beach Boulder Photoscan | Ganges River Pebbles and Mossy Rock |
| Tropical Cove | Coast Rocks 05, Sand Rocks Small 01, river stones, brain coral and seagrass | Coast Sand 01 |

The wood, river stone, boulder, brain coral, pond weed, aquarium plants and seagrass from Sketchfab retain [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Keep the included attribution when distributing these assets, even in a free project. The remaining scans are CC0. This applies to the actual contents of a module, even if a particular view hides the scenery. The full module embeds attribution inside the scenery block. Download **credits.txt** from Export if you distribute a minified copy.

Sixteen base meshes and their attached moss total 18,192 stored triangles before instancing. Simplification and normal generation happen offline. The 1024 × 1536 WebP sheet holds 24 padded tiles. Its 434,542 encoded bytes expand to about 8 MiB at RGBA8 with mipmaps on the first eligible dive. The renderer draws four instanced groups for rocks and wood, plus one for seagrass in the cove or four for freshwater plants in the swamp with a distance limit based on visibility and quality. It draws the original procedural bed until decoding finishes. In Open Sea the offshore floor remains available with distant land off. In deep water the renderer skips the rock and plant groups beyond the visibility range, unless you link an authored shelf or map. Scenery follows the bed but provides no separate collision geometry.

Under **Customize → Advanced → Dive**, lower **Plants** to expose more of the swamp floor. **Particles** sets the amount of drifting silt. **Particle rise** sets its motion, and **Visibility** changes how far you can see through the water. The plant roots stay fixed to the bed as the tips move. Distant plants and rocks fade into the water instead of moving through the ground. On a full dive these assets use the same texture unit as the ground. The water-only module excludes them.

Underwater atlas SHA-256 is `5cc87d5fa938768c2618f5ad1366cc4d50b660bc072f36cd7b0b6cd0016ab012`.

## Offline packaging

The original meshes were transformed into scene coordinates, simplified where needed, filtered for duplicate or collapsed faces and packed with 16-bit positions, signed UVs and variable-length index deltas. The atlas combines sixteen 384 px tiles including the models' color and cutout maps and the five materials' color and OpenGL normal maps. It occupies 12 MiB of GPU texture memory with mipmaps at RGBA8. Geometry and the atlas add about 1.65 MB to the full JavaScript library before transfer compression.

The broadleaf tree is a visual stand-in for floodplain vegetation. The trunk and branch meshes were simplified offline. Occupied volumes in the original foliage determined where to place crossed groups of leaves. Two local cutouts are assembled from the leaf colour and opacity maps. The roots, grass and shrub placements are authored in code. Trunks and stumps use the bark tile. The atlas is unchanged in resolution. The coarsest tree is reserved for the canopy and distant hills. These meshes are scenery, without individual branch colliders.

Khronos validation reported zero errors in the three Poly Haven tree files. The source warnings concern generated tangents. The renderer calculates its shading directly from world coordinates and local surface orientation. Blender mesh validation of all five packed tree and wood meshes found no repairs or zero-area faces.

The full build can decode the atlas locally on demand and draw procedural scenery during loading. The water-only build excludes the packed data. No online model service, Blender installation or third-party decoder is needed to run either build.

## Tuning Cinematic reflections

At 22:00 in Tropical Cove, pause the waves and turn from the moon toward a headland. The bright path follows the direction of the moon. A patch of water still in view should keep reflecting the same bank or cloud. Move the camera sideways to see the reflected paths shift across the waves.

* Raise `reflection` for a stronger image of the environment. Reduce `mirrorWarp` for a steadier outline of the palms or canopy.
* Use `roughness` and `ripples` to soften or break up that image. Keep `glitter` low if you want a sheen without isolated glints.
* Use `nightLift` for a more readable night exposure. A clock-driven Cinematic moon uses a lower arc in the outdoor basins. For a specific elevation, set `hour` to -1 and set `sun` manually.

In Cinematic scenes with local banks or glass walls, the Studio mirror covers a wider angle than the main camera at the same texture size. At extreme angles, rays beyond that capture blend into an estimate of the sky. This can soften reflections of nearby trees at the frame edge. Open Sea keeps the original camera angle for its mirror. The host retains its own projection in `inherit` mode.

## Looking up from a dive

In a Real-world or Cinematic complete scene, the renderer uses the idle reflection target to draw the banks from the waterline when the camera can see the sky through the surface. The moving water normal bends each viewing ray. The position correction uses a representative height for each environment, so silhouettes can shift near a bank. In Three.js the capture needs an active reflection target. A simplified bed, a downward view and a water-only integration skip this draw.

In Studio and the standalone renderer, a connected Real-world or Cinematic dive blends the two views only while the lens crosses a wave. Once submerged, views of the banks come through the refracted surface. Three.js hosts own their camera and switch views at the mean water level.

## Source fingerprints

The tevy paths below are relative to [tevy.dev](https://tevy.dev). Poly Haven filenames refer to the 1K glTF or 1K JPG variants on the linked asset pages. These SHA-256 fingerprints identify the files used to prepare the embedded artwork.

```text
ba4aa8ab4c3e3741ce3699604d6ec1607cd6b126ae2d32abbcc0d98e8edb3be4  jacaranda_tree_1k.gltf
4310d1e25db8ac63d6d345afc8154a1df7e85b301dfad228be66d85d6c52bbfc  jacaranda_tree.bin
6fe80c1f514ef690cccefb90b7e559fbd1aa9c8935fdc02523cc8ab83c22f7c2  textures/jacaranda_tree_leaves_diff_1k.jpg
e040c86c4bd9ce703244e33a6b9cf25d2ac65c618be88178b8be3297f5d41960  jacaranda_tree_leaves_alpha_1k.jpg
9c66ba87d693f35eb404acaa96e0eeff831c295b61a0a903795584cbcc3527c9  tree_stump_01_1k.gltf
b4d9ca70b3c908c4a638fbd6a23ed96c84055bbbf14cf44b89e31ad59fa21e0a  tree_stump_01.bin
b486ab1f0c7f4972e0eec97b19de53b26a34d09f07da5f9c2a70f8621f9e574c  dead_tree_trunk_02_1k.gltf
2b1b7ca07d98396ddc1987e367dcff9734df16b62e997c14837512d134687ded  dead_tree_trunk_02.bin
2110bd3e760ac645c470006885701ff05a4180c75b30e2d70b3bb83f5fe88b90  /models/sailing-yacht/v1/lod1.glb
2e6bb1f77965b314208b309ac89b94b8148c6a08ee6c9808cd71455e5475602d  coastal_cliff_01_1k.gltf
6833dfaf75e0d039e64bc09ad642c4be3361739f20048af32ad50fd8e6471a65  coastal_cliff_01.bin
6c9626fdb5550ba260b195638c8c89053faedc22005f4ca94d3be5df72ae525a  textures/coastal_cliff_01_diff_1k.jpg
ebeab82d463c89eb5f894b85807da111280a73b552d694257118f3f2d47bf760  rock_face_02_1k.gltf
cfa3dea8f0f91525b5dfe93d889acacf961d20f7174aae100eae2c6e101edf31  rock_face_02.bin
d777f2c9b598773c2143751c34913cf5eef0ae392af31fb73c28b98afab6fb7b  textures/rock_face_02_diff_1k.jpg
c36675aca9c6b2be7785c2534cf413b03ec82a5a2a5407a2b1c0cdb0346c9727  rock_moss_set_01_1k.gltf
de8360e6175879aaf02c171911069cf5f1852547f9ca7f10e440085dbcc3315e  rock_moss_set_01.bin
40cea65d8aa4ee73a93b04af19963834d061eee9779c3fc2c1cba76eef812ccc  textures/rock_moss_set_01_diff_1k.jpg
d5195c44aec087d2a30d3ca3a3fa3458a1898986e0572e9a8043f8245598557a  aerial_sand_diff_1k.jpg
cba74d670a681dfcdd72db72afbcb9879c7ec9f5854adae24cac8da2c432ad99  aerial_sand_nor_gl_1k.jpg
38da1d987ea88af120cedd66ad7d2f26ea3351d23c061e7d22bebc37ed22d9ef  palm_tree_bark_diff_1k.jpg
37fb300d7db0b3c6de701d533c6fdf0ec7a1028f244813eee63c9a63a867257d  palm_tree_bark_nor_gl_1k.jpg
95e1380566834aab220bd8ea9a5287f3bfff46910c18017fcb46ebbbe832024f  bark_willow_02_diff_1k.jpg
7d6f905fe7225d96741d191f6ee61c0681603570d28f14e7678df6a3019bc48d  bark_willow_02_nor_gl_1k.jpg
a1ca15e1b5cd7d0d03cb7abb93d44a18feb4bf6757ec3458805518f51f3ae1f1  marble_cliff_02_diff_1k.jpg
046d22b521c769de9f52fe38cf99a34ad842687da53ce782fd6f3d48475f70a6  marble_cliff_02_nor_gl_1k.jpg
4dbf37f1b0465c9c8914213163923be159716f5b97fb6946437b6c5e143ef540  mossy_rock_diff_1k.jpg
232cdd6a9fdfd01bb8bb1f8f604c53dbca79fa0d3d7995edf85c9945757aa8df  mossy_rock_nor_gl_1k.jpg
```

Embedded WebP SHA-256 is `55782974d928ef15ed42c98843f7f77113b995dd6988c9808f32c58758d43c34`.
