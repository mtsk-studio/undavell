# Kestrel 28

The offshore workboat in Undavell 0.9.0-alpha.3 is an original procedural model. The hull, wheelhouse, console, winch, gantry, mooring equipment, running lights and fittings are constructed in `src/trawler.js`. The code uses no mesh files, textures, decoders, loaders or model services. The full edition adds lettering, rigging, panel and machinery detail. The water edition keeps the same hull, navigation lights, helm and sightlines.

Real-world, Cinematic, Game and Anime share the same Open Sea hull response, pressure wave and wake. Recipes choose different starting waves and speeds. Use **Customize → Finish** to change the appearance while holding motion fixed. Under **Boat**, adjust speed, heading, draft, stability, wake and spray. Set **Boat speed** to zero to hold position while riding the waves or disable physics to lock the boat. The **Environment** preview switch hides the boat while the simulation continues.

## Coordinates and motion

The boat faces local +Z with Y up. The nominal waterline is 1.05 m above the model origin. Its half widths at 14 stations are shared by the geometry and the strip response model. An encounter-frequency approximation filters heave, pitch and roll. With FFT crest focusing and hull inertia, the two rails also respond to the extra lift under narrowing crests. The Cinematic trawler samples 13 points across the stern for local spray and wet paint. A speed-dependent trim and bank response follow propulsion and steering. The model approximates a displacement vessel for visual simulation. The controls and instruments are for creative use.

The bow raises a pressure wave, the propellers leave a turbulent trail and the divergent wake bends with yaw rate. The spray evaluates wave rise along the moving hull at the launch time of each droplet. Short-lived particles move under gravity and wind, with a separate fine spray and mist layer. The geometry sampler includes pressure and wake height. Reflected foam and particles are visual effects.

### Inspect the waterline

In Open Sea, select **Crossing swells** and choose **Camera views → Alongside the boat**. This is a regular editable camera. Use **Across the swells** for a low view of the wave faces. Both views use the current conditions and time.

* **Hull inertia** includes the sharper crests of the long waves and the strongest Fourier modes in the damped response. Dial it up for a displacement vessel. **Stability** controls damping.
* **Hull contact** samples the surface at both ends of each of the 14 transverse strips. It uses the vertical speed of the water relative to the pitching, rolling hull to drive fresh spray, foam and wet paint. A wave lifting the boat and the water together produces less spray than a bow entering the same wave.
* The contact speed is a filtered estimate from the wave spectrum at the current heading and speed. It excludes the vessel's own wake and transient splash forces. The wet edge includes local disturbances. Three.js boats use their supplied length and beam with the reference hull proportions. A custom hull mesh does not automatically define the displacement volume.

## Piloting

On an infinite Open Sea canvas in Complete scene mode with the built-in boat and physics enabled, call `sea.helm({view:'bridge',manual:true,throttle:.5,rudder:0})`. Send partial commands, for example `sea.helm({rudder:.4})`, then centre the rudder with `sea.helm({rudder:0})`. The throttle range is 0 to 1, and rudder range is −1 to 1. Use `manual:false` for cruise, or `sea.helm(null)` to exit and resume the preview route. Views are `chase`, `bow`, `deck`, `bridge` and `free`. Read `sea.navigation` and `sea.vessel` for status. The optional Three.js adapter leaves camera and input control with the host.

Cinematic Open Sea shows Kestrel by default in Storm. Toggle **Kestrel trawler** under **Boat** to hide it or bring it into other weather. You can sail through or around the islands. **Boat → Offshore limit** sets the extra sailing room beyond the group. Cinematic Storm defaults to 300 m. The trawler slows at the perimeter and reports `sea.vessel.finished`. With the engine on, hold the rudder to turn back. On the preview route change the heading or reset the vessel. Set `sailingLimit: 0` for unrestricted sailing. This applies only to the built-in trawler with the rocky islands visible. It leaves the water, custom wake sources and host navigation unbounded. The preview uses the same island outlines for the hull and chase camera. Turn off **Rocky islands** in **Surface** for open water. A shelf or custom depth map changes the visible shallows. Your game must check clearance and handle grounding or collisions. Use `sea.sample(x,z).inside` to test the wet footprint and `sea.depthAt(x,z)` for the supplied optical depth. Island contact applies only to the built-in coastline. Custom terrain, reverse gear and calibrated ship handling require your own logic. The radar, gauge markings and chart traces are decorative. GLB exports contain the water mesh only.

## Turning and stopping

The persistent part of the wake records where the stern passed. Bubbles, foam and surface roughness spread and fade while the boat travels on. The instantaneous pressure field still responds to the current hull pose. It does not push other boats around after the source has left.

Choose **Customize → Physics → Wake trails**. To keep the previous instantaneous wash, set **Wake trail strength** to zero. Disabling physics clears the history. When driving manually, leaving the helm returns to the preview course and clears that temporary trail. Automatic playback snapshots include the visible foam history. You can also [attach a trail to a moving object](INTEGRATION.md#leave-a-wake-behind-a-moving-object).
