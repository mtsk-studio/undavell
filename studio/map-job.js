import {waterMaps,mapGrid,mapInfo,encodeWaterMap} from '../src/bake.js'
import {frameArchive} from './movie.js'

// Reserve enough space for the maps even when the data is incompressible.
// The limit includes temporary buffers and leaves room for the source look.
export function mapBudget({options:{resolution,loop},format,channels,fps,grid}){
  if(!['png','exr'].includes(format)||!Number.isInteger(resolution)||resolution<4||resolution>1024||
    !Number.isInteger(fps)||fps<1||fps>60||!Number.isFinite(loop)||loop<0||loop>60)
    throw RangeError('Check map resolution, frame rate and duration')
  if(!Array.isArray(channels)||!channels.length||new Set(channels).size!==channels.length||
      channels.some(k=>!['normal','displacement','masks','flow'].includes(k)))
    throw RangeError('Choose at least one map')
  if(loop&&!Number.isInteger(loop*fps))throw RangeError('Use a whole number of frames')
  const frames=loop?loop*fps:1
  const images=channels.reduce((total,k)=>total+(k==='flow'?1:frames),0)
  const px=resolution*resolution
  const density=Math.min(128,resolution)
  const bytes=images*((format==='png'?6.01:12)*px+resolution*16+1024)+
    (grid?32*(density+1)**2+12*density*density+1750:0)
  if(images>2048||bytes>352*1024*1024)
    throw RangeError('This set is too large. Reduce resolution, duration, frame rate or map count.')
  return {frames,images,bytes}
}

// Wrap static local flow once. Sample [0,T) without duplicating the seam.
export async function writeMaps(job,notify=()=>{}){
  const {settings,options,channels,fps,format}=job
  const {frames,images}=mapBudget(job)
  const plan=waterMaps(settings,options)
  const {metadata}=plan
  const maps={}
  function path(key,index){
    return key==='flow'||frames===1?key+'.'+format:
      key+'/'+key+'-'+String(index).padStart(5,'0')+'.'+format
  }
  for(const key of channels){
    maps[key]={...mapInfo(metadata,key,format),samples:key==='flow'?1:frames,
      first:path(key,1),last:path(key,frames)}
  }
  const manifest={
    format:'undavell-maps',version:1,encoding:format==='png'?'RGB16_UNORM':'RGB32_FLOAT',
    colorSpace:'linear data',decode:'value = sample * scale + bias',
    grid:{...metadata,xMin:metadata.x-metadata.size/2,zMin:metadata.z-metadata.size/2,
      centres:'texel (i,j) = [xMin,zMin] + step * ([i,j] + 0.5), row 0 is low Z'},
    frames,framesPerSecond:fps,repeatSeconds:metadata.loop,maps
  }
  const zip=frameArchive()
  if(job.grid){
    manifest.geometry={file:'grid.glb',segments:Math.min(128,metadata.resolution),uv:'TEXCOORD_0',displaced:false}
    await zip.add(new Blob([mapGrid(metadata)]),'grid.glb')
  }
  const text=(path,body)=>zip.add(new Blob([body]),path)
  await text('manifest.json',JSON.stringify(manifest,null,2))
  await text('water.json',JSON.stringify(settings))
  await text('README.txt',[
    'Undavell water maps',
    '',
    'Load as linear data with color conversion off. Each channel has a scale and a bias in manifest.json.',
    'Decode sampled RGB with value = sample * scale + bias. EXR already contains the physical values.',
    'This square is in metres, with +Y up. Columns run in +X. Rows run in +Z. The first sample is half a cell inside the patch.',
    'Use displacement RGB as XYZ offsets. Normal RGB represents X, Z and up. Normalize after interpolation.',
    ...(job.grid?['grid.glb is a flat UV-mapped grid. Add displacement once in the material, with no extra rotation in glTF coordinates.']:[]),
    'Use the masks channels for foam potential, optical depth in metres and wet coverage. Flow stores local X and Z velocities and a roughness multiplier.',
    'Local flow is a single static map. Apply it separately from wave displacement.',
    metadata.tile?'Repeat UVs in both directions. The periodic ocean excludes local banks, zones and area limits.':'Clamp UVs at the patch boundary. This world patch preserves local depth and flow.',
    metadata.loop?'Play the numbered maps at '+fps+' fps and wrap directly to frame 1. The final endpoint is intentionally omitted.':'This is a single sample at the chosen water time.',
    'The look is held at the chosen moment. Wave phases continue independently of clock, weather and parameter animation.',
    'These are surface data. Supply your own light, reflections, fine foam and interactions. water.json restores the source settings in Studio.'
  ].join('\n'))
  let written=0
  for(let i=0;i<(images===1?1:frames);i++){
    const fields=plan.frame(i/fps)
    for(const key of channels){
      if(i&&key==='flow')continue
      const bytes=await encodeWaterMap(metadata,fields,key,format)
      await zip.add(new Blob([bytes]),path(key,i+1))
      written++
      if(written===1||written===images||written%Math.max(1,Math.ceil(images/150))===0)
        notify({written,images})
    }
  }
  return zip.finish()
}
