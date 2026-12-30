import {blendRamps} from './ramp.js'
import {ranges,presets} from './surface.js'

// A material always replaces a complete set of optical parameters. Returning
// to Clear therefore removes a previous film, even on a custom surface.
const materialKeys=['absorbRed','absorbGreen','absorbBlue','scatterTint','scatterPower','ior','fresnelPower',
  'mirrorTint','mirrorWarp','glintTint','glintLimit','shadowTint','lightTint','iridescence','filmWidth']
const clean=Object.fromEntries(materialKeys.map(k=>[k,presets['tropical-cove'][k]]))
export const waterMaterials=Object.freeze({
  clear:Object.freeze(clean),
  blue:Object.freeze({...clean,absorbRed:.16,absorbGreen:.045,absorbBlue:.018,scatterPower:.055,
    scatterTint:'#37bbce',mirrorTint:'#dbf2ff',mirrorWarp:.89,glintLimit:.35}),
  slate:Object.freeze({...clean,absorbRed:.08,absorbGreen:.045,absorbBlue:.04,scatterPower:.045,
    scatterTint:'#436074',mirrorTint:'#c0d3df',mirrorWarp:1.19,glintLimit:.64,shadowTint:'#93b6c8'}),
  jade:Object.freeze({...clean,absorbRed:.19,absorbGreen:.04,absorbBlue:.14,scatterPower:.11,
    scatterTint:'#49c99e',mirrorTint:'#e3f3e1',glintTint:'#f8efcc',glintLimit:.48}),
  amber:Object.freeze({...clean,absorbRed:.035,absorbGreen:.15,absorbBlue:.32,scatterPower:.095,
    scatterTint:'#bf7241',mirrorTint:'#ffe7dd',glintTint:'#ffe09d',glintLimit:.42}),
  pearl:Object.freeze({...clean,ior:1.47,mirrorWarp:.72,glintTint:'#ffedfc',shadowTint:'#a3b2fd',
    iridescence:.24,filmWidth:1.35,glintLimit:.42})
})
const finish=new Set([...materialKeys,'deep','shoal','glow','emission','waterTint','foamTint','reflection','glitter','shimmer','opacity',
  'transmission','tankRefraction','tankFade','surfaceSeal','bubbles','bubbleSize','marbling','contactFoam','splashSize','splashPigment','bankCover',
  'gameStyle','gameTint','gameLines','gameScale','gameFinish','gameCells','gameFacets','gamePixel','gameSparkle','gameFoam','gameDepth',
  'breakBias','foamScale','foamEdge','foamCover','ink','steps','inkWeight','brushScale','brushFlow','paintBreaks','skyBands','cloudInk',
  'filmGrade','roughness','waterContrast','waterChroma','facetResponse','microDetail','grainScale','gustScale','crossRipples','windGrain','rippleCoupling','rippleFilter','distantWaves','slopeMask','skySoftness','glintBreakup','glintScatter','crestLight','crestTint','crestMix','exposure','clarity',
  'bubblePlume','diveLamp','shaftSpread','causticFocus','bedGrain','shaftTint','floorTint','overheadGain','diveFalloff','causticScale','causticSpeed','caustics','shafts','visibility','particles','particleSize'])
const motion=new Set(['height','chop','ripples','scale','current','wind','swellTurn','currentTurn','foam','foamLife','foamCarry','foamTransport','hullInertia','hullContact','speed','impact',
  'bubbleSpeed','splashCrown','splashCohesion',
  'windAlignment','kelvinWake','wakeGlow','bandGain','swellBalance','swellPeriod','waveGroups','crestFocus','calmCrests','ridgeDetail','calmHeight','fftVariation','orbitalChop','swellMix','shortWaves','crossSwell','windPeak','peakShape','fftEnergy','fftSpread','oceanBand','rollerBand',
  'windBandGain','chopBand','rippleBand','gustiness','rippleDispersion','rippleSpeed','crestSpray','wakeSplit','wakeFoam','sprayAmount','wakeStrength',
  'wakeTrail','wakeDuration','wakeSpread','wakeDrift'])
const lighting=new Set(['sunColor','skyTop','sunPeak','intensity','skylight','sunSize','sunSpread','bearing','halo','stars',
  'nightLift','bloom','lensBloom','cloudDepth','cloudTower','cloudScale','cloudSpeed','cloudShadow','cloudHeight','glintSize','glintExposure',
  'stormLift','stormWindow','stormTint','mist','mistHeight','mistDrift','rainStreaks','rainSize','rainImpact','lightning','stormSwell','windResponse'])
// Blend continuous optical controls without changing emitter bindings,
// trigger switches, mask geometry or the simulation clock.
for(const key of ['bioGain','bioFade','bioFloor','bioAttack','bioSensitivity','bioDrift','bioNoise','bioDensity','bioScale','bioProp','bioHull','bioArms','bioEdge','bioBubbles','bioDepth','bioHalo','bioLimit','bioWidth','bioCurve','bioSteps','bioPixel','bioSoft','bioTempo','bioColor','bioTail'])finish.add(key)
const scopes={finish,motion,lighting,all:new Set([...finish,...motion,...lighting])}
function hue(a,b,t){
  let hex='#'
  for(const offset of [1,3,5]){
    const x=parseInt(a.slice(offset,offset+2),16),y=parseInt(b.slice(offset,offset+2),16)
    const c=Math.round(Math.pow((1-t)*x**2.2+t*y**2.2,1/2.2))
    hex+=c.toString(16).padStart(2,'0')
  }
  return hex
}
// Returns a patch. Never switch a running host's model, scene, physics,
// clock, depth map or hull. Only continuous appearance controls are mixed.
export function blendWater(a,b,t,scope='all'){
  if(!Object.hasOwn(scopes,scope)||!Number.isFinite(t)||t<0||t>1)throw RangeError('Choose a blend from 0 to 1 and a valid scope')
  const out={}
  for(const key of scopes[scope]){
    const x=a[key],y=b[key]
    if(x===undefined||y===undefined)throw TypeError('Blend two complete water settings')
    if(x===y||t===0||t===1)out[key]=t===1?y:x
    else if(typeof x==='string')out[key]=hue(x,y,t)
    else{
      const [low,high,step]=ranges[key]
      let v=x+t*(y-x)
      if(low===-180&&high===180){
        const delta=((y-x+540)%360)-180
        v=((x+t*delta+540)%360)-180
      }
      out[key]=Math.max(low,Math.min(high,step===1?Math.round(v):Number(v.toFixed(5))))
    }
  }
  if(scope==='finish'||scope==='all')Object.assign(out,blendRamps(a,b,t))
  return out
}
