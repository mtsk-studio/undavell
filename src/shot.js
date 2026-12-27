import {clearArm} from './maritime.js'
// Supply elapsed simulation seconds, sea.settings and sea.vessel. The result
// goes straight into sea.look(), including when sampling a frame offline.
export function seaShot(seconds,settings,vessel,aspect=16/9){
  const rad=Math.PI/180
  const phase=2*Math.PI*(seconds%16)/16
  const sweep=(1-Math.cos(phase))/2
  // Lag the crane behind the orbit. We pass the stern near sea level, then
  // see the wake open out as we rise and pull back on the return leg.
  const lift=((1-Math.cos(phase-1.01))/2)**2
  const altitude=4.1+8.7*lift
  const fov=46
  // Match cameraFrame's wider portrait lens. Leave space for the bow, aft
  // gantry and roll even when this view is taller than it is wide.
  const width=aspect/Math.min(1,Math.max(.65,aspect))
  let range=Math.max(34,7+43/width)+11*lift
  const {heading,x,z}=vessel
  const azimuth=(heading-63+69*sweep)*rad
  if(settings.land)range*=clearArm(vessel,-range*Math.sin(azimuth),-range*Math.cos(azimuth))
  // Give the bow a little leading room and keep the glitter beside the hull.
  const lead=4.2*Math.min(1,width/1.55)*Math.sin(heading*rad-azimuth)
  const yaw=azimuth/rad+lead
  const pitch=Math.atan2(altitude-3.15,range)/rad
  // The runtime adds voyage displacement and its own portrait compensation
  // when following. Subtract both here instead of modifying the user's toggle.
  const follow=settings.followBoat
  const portraitX=Math.min(.66,Math.max(0,(.97-aspect)*1.09))
  const portraitZ=Math.min(29,Math.max(0,(1.1-aspect)*35))
  return {altitude,fov,yaw,pitch,
    x:(follow?settings.shipX*(1-portraitX):x)-range*Math.sin(azimuth),
    z:(follow?settings.shipZ+portraitZ:z)-range*Math.cos(azimuth)}
}
