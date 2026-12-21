// Assemble the owned modules into one browser ESM file and an offline studio.
// Only the project's static, single-line imports are supported.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {leanModule} from './src/lean.js'
const read=async name=>(await readFile(new URL(name,import.meta.url),'utf8')).replaceAll('\r\n','\n')
const out=new URL('./dist/',import.meta.url)
await mkdir(out,{recursive:true})
const parts=[]
const names=['zones','trails','transport','timeline','ramp','bathymetry','shore','tools','fourier','art-direction','surface','blend','mesh','catalog','integration','world','trawler','maritime','shot','sketch-sky','game-water','passage','optics','terrain','habitat','volume','dive','dynamics','renderer','three','page','index']
const bakeNames=['map-files','bake','channel','section']
names.unshift('scenery-data','scenery')
const baker=[]
for(const id of [...names,...bakeNames]){
  const exported=[]
  const body=(await read('src/'+id+'.js'))
    .replace(/^import (.+) from '\.\/([\w-]+)\.js'$/gm,(_,what,dep)=>{
      if(names.indexOf(dep)<0||(!bakeNames.includes(id)&&names.indexOf(dep)>=names.indexOf(id)))throw Error('Unexpected import '+dep)
      return 'const '+what.replace('* as ','')+'=module_'+dep.replaceAll('-','_')
    })
    .replace(/^export \{.*\} from .*$/gm,'')
    .replace(/^export (function|const) (\w+)/gm,(_,kind,name)=>{
      exported.push(name)
      return kind+' '+name
    })
  if(!exported.length||/^(?:import|export) /m.test(body))throw Error('Unresolved module '+id)
  let part='const module_'+id.replaceAll('-','_')+'=(()=>{\n'+body+'\nreturn {'+exported.join(',')+'}\n})()'
  if(id==='trawler')part='/* Undavell vessel data */\n'+part+'\n/* End vessel data */'
  if(bakeNames.includes(id))baker.push(part)
  else parts.push(part)
}
// Share the core modules in the offline editor. A separate authoring import
// keeps encoders and map sampling out of both live water downloads.
const sectionCore=baker[3]+'\nconst {waterSection,sectionCSV}=module_section\n'
const channelCore=baker[2]+'\nconst {waterChannel,channelPath,channelSegments}=module_channel,{zonePoint,zoneFraction}=module_zones\n'
const extraMaps=baker.slice(0,2).join('\n')+'\nconst {waterMaps,mapGrid}=module_bake,{mapInfo,encodeWaterMap,checksum}=module_map_files\n'
const bakeCore=['timeline','zones','ramp','bathymetry','fourier','surface','mesh'].map(id=>parts[names.indexOf(id)]).join('\n')
const notice="/*! Undavell by MTSK Studio | https://github.com/mtsk-studio/undavell | Commercial projects require credit. See https://github.com/mtsk-studio/undavell/blob/main/LICENSE */\n"
const bakeESM=notice+bakeCore+'\n'+extraMaps+channelCore+sectionCore+'export {waterSection,sectionCSV,waterMaps,mapGrid,encodeWaterMap,mapInfo,waterChannel,channelPath,channelSegments}\n'
await writeFile(new URL('undavell-bake.js',out),bakeESM)
parts.push('const {rampColor,waterRamps}=module_ramp, {waterMaterials,blendWater}=module_blend, {waterTools}=module_tools, {presets,ranges,choices,activeWaveModel,timelineKeys,timelineFrame}=module_surface, {oceanGLB}=module_mesh, {water,defaultView,frameTank}=module_index, {standalone}=module_page, {addWater}=module_three, {stylePatch,conditionPatch,conditionKey,weatherPatch,timePatch,dayTimes,recipe,oceanLooks,gameLooks,gamePatch,gameLookKey,scenes,waterTypes,conditions}=module_catalog, {inspectScene,mountControls,waterPatch}=module_integration,{terrainDepth,shapeBanks}=module_shore')
const source=notice+parts.join('\n\n')+'\n'
const esm=source+'export {rampColor,waterRamps,waterMaterials,blendWater,waterTools,oceanGLB,water,presets,ranges,choices,activeWaveModel,timelineKeys,timelineFrame,defaultView,frameTank,addWater,recipe,stylePatch,oceanLooks,gameLooks,gamePatch,gameLookKey,scenes,waterTypes,conditions,conditionKey,weatherPatch,timePatch,dayTimes,inspectScene,mountControls,waterPatch,terrainDepth,shapeBanks}\n'
await writeFile(new URL('undavell.js',out),esm)
const waterEsm=leanModule(esm)
await writeFile(new URL('undavell-water.js',out),waterEsm)
await writeFile(new URL('studio/undavell.js',import.meta.url),esm)
const mapJob=await read('studio/map-job.js')
const mapWorker=[bakeCore,extraMaps,await read('studio/movie.js'),mapJob,await read('studio/map-worker.js')]
  .join('\n').replace(/^export (?:async )?function /gm,v=>v.slice(7)).replace(/^import .*\n/gm,'')
const runtime=[extraMaps,channelCore,sectionCore,mapJob,await read('studio/map-dialog.js'),'const {trackValue,manualChannels}=module_timeline,{resolve,climate}=module_surface,{validatePlayback,capturePlayback}=module_transport,{normalizePaint,depthAt,paintGrid}=module_bathymetry',await read('studio/depth-files.js'),await read('studio/movie.js'),await read('studio/render.js'),await read('studio/render-dialog.js'),await read('studio/project-file.js'),await read('studio/studies.js'),await read('studio/projects.js'),await read('src/lean.js'),await read('studio/keys.js'),await read('studio/curve.js'),await read('studio/sequence.js'),await read('studio/library.js'),await read('studio/brush.js'),await read('studio/projection.js'),await read('studio/section-inspector.js'),await read('studio/viewport.js'),await read('studio/channel-tools.js'),await read('studio/channel-view.js'),await read('studio/channel-dialog.js'),await read('studio/layout.js'),'const {normalizeRamp,rampRange}=module_ramp',await read('studio/ramp-editor.js'),await read('studio/compare.js'),await read('studio/editor.js'),await read('studio/zones.js'),await read('studio/inspector.js'),await read('studio/audio.js'),await read('studio/mercury.js'),await read('studio/blender.js'),await read('studio/studio.js')]
  .join('\n').replace(/^export (?:async )?function /gm,v=>v.slice(7)).replace(/^import .*\n/gm,'')
const styles=[await read('studio/studio.css'),await read('studio/brush.css'),await read('studio/inspector.css'),await read('studio/zones.css'),await read('studio/sequence.css'),await read('studio/projects.css'),await read('studio/editor.css'),await read('studio/map-dialog.css'),await read('studio/channel.css'),await read('studio/layout.css'),await read('studio/ramp.css'),await read('studio/section.css')].join('\n')
const mercuryImage=(await readFile(new URL('studio/mercury.webp',import.meta.url))).toString('base64')
const mercuryName=(await readFile(new URL('studio/wordmark.webp',import.meta.url))).toString('base64')
const page=(await read('studio/index.html'))
  .replace('src="/studio/wordmark.webp"', 'src="data:image/webp;base64,'+mercuryName+'"')
  .replace('src="/studio/mercury.webp"', 'src="data:image/webp;base64,'+mercuryImage+'"')
  .replace('<link rel="stylesheet" href="/studio/channel.css">','')
  .replace('<link rel="stylesheet" href="/studio/layout.css">','')
  .replace('<link rel="stylesheet" href="/studio/ramp.css">','')
  .replace('<link rel="stylesheet" href="/studio/section.css">','')
  .replace('<link rel="stylesheet" href="/studio/map-dialog.css">','')
  .replace('</body>',()=>'<script type="text/plain" id="mapJobSource">'+mapWorker+'</script>\n</body>')
  .replace('<link rel="stylesheet" href="/studio/zones.css">','')
  .replace('<link rel="stylesheet" href="/studio/inspector.css">','')
  .replace('<link rel="stylesheet" href="/studio/brush.css">','')
  .replace('<link rel="stylesheet" href="/studio/sequence.css">','')
  .replace('<link rel="stylesheet" href="/studio/projects.css">','')
  .replace('<link rel="stylesheet" href="/studio/editor.css">','')
  .replace('<link rel="stylesheet" href="/studio/studio.css">',()=>'<style>'+styles+'</style>')
  .replace('<script type="module" src="/studio/studio.js"></script>',()=>'<script type="module" id="runtime">\n'+esm+'// Studio entry\n'+runtime+'\n</script>')
if(page.includes('src="/studio/')||page.includes('href="/studio/'))throw Error('Unresolved studio file')
await writeFile(new URL('Undavell.html',out),page)
const {presets,ranges,choices,timelineKeys}=await import('./src/surface.js')
const {rampAxes,rampModes}=await import('./src/ramp.js')
const {zoneLimits,curveLimits}=await import('./src/zones.js')
const zoneFields={name:{type:'string',minLength:1,maxLength:32},enabled:{type:'boolean'},tint:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'}}
for(const [key,[minimum,maximum]] of Object.entries(zoneLimits))zoneFields[key]={type:'number',minimum,maximum}
const zoneRequired=Object.keys(zoneFields)
for(const [key,[minimum,maximum]] of Object.entries(curveLimits))zoneFields[key]={type:'number',minimum,maximum}
const properties={preset:{type:'string',enum:Object.keys(presets)}}
for(const [key,value] of Object.entries(presets['tropical-cove'])){
  if(key==='zones')properties[key]={type:'array',maxItems:8,items:{type:'object',properties:zoneFields,required:zoneRequired,additionalProperties:false}}
  else if(key==='colorRamp')properties[key]={type:['object','null'],required:['axis','mode','min','max','stops'],additionalProperties:false,
    properties:{axis:{enum:rampAxes},mode:{enum:rampModes},min:{type:'number',minimum:-1000,maximum:1000},max:{type:'number',minimum:-1000,maximum:1000},
      stops:{type:'array',minItems:2,maxItems:8,items:{type:'object',required:['at','color'],additionalProperties:false,
        properties:{at:{type:'number',minimum:0,maximum:1},color:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'}}}}}}
  else if(key==='weatherTrack')properties[key]={type:'array',minItems:8,maxItems:8,items:{type:'string',enum:choices.weather.filter(x=>x!=='manual')}}
  else if(key==='depthPaint')properties[key]={type:['object','null'],required:['width','height','bounds','data'],additionalProperties:false,
    properties:{width:{type:'integer',minimum:2,maximum:256},height:{type:'integer',minimum:2,maximum:256},
      bounds:{type:'array',minItems:4,maxItems:4,items:{type:'number'}},
      data:{type:'array',minItems:1,maxItems:65536,items:{type:'number',minimum:0}}}}
  else if(choices[key])properties[key]={type:'string',enum:choices[key]}
  else if(ranges[key]){
    const [minimum,maximum,step]=ranges[key]
    properties[key]={type:step===1?'integer':'number',minimum,maximum}
  }else properties[key]=typeof value==='boolean'?{type:'boolean'}:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'}
}
// Group tracks with identical bounds. The runtime also checks uniqueness,
// time order and that no point falls beyond its own clip.
const channels=new Map()
for(const key of timelineKeys){
  const bounds=JSON.stringify(key==='hour'?{...properties.hour,minimum:0}:properties[key])
  if(!channels.has(bounds))channels.set(bounds,[])
  channels.get(bounds).push(key)
}
const tracks=Array.from(channels,([bounds,keys])=>({
  type:'object',required:['key','points'],additionalProperties:false,properties:{
    key:{enum:keys},muted:{type:'boolean'},points:{type:'array',minItems:1,maxItems:64,items:{
      type:'object',required:['time','value'],additionalProperties:false,properties:{
        time:{type:'number',minimum:0,maximum:600},value:JSON.parse(bounds),
        ease:{enum:['smooth','linear','hold','easeIn','easeOut']}
      }
    }}
  }
}))
properties.timeline={type:['object','null'],required:['duration','tracks'],additionalProperties:false,properties:{
  duration:{type:'number',minimum:1,maximum:600},enabled:{type:'boolean'},mode:{enum:['pingpong','once','loop']},
  tracks:{type:'array',maxItems:32,items:{oneOf:tracks}}
}}
const schema={$schema:'https://json-schema.org/draft/2020-12/schema',title:'Undavell water settings',type:'object',properties,additionalProperties:false}
await writeFile(new URL('undavell.schema.json',out),JSON.stringify(schema,null,2)+'\n')
if(!process.env.npm_config_json)console.log('Built dist/Undavell.html, three JavaScript modules and the settings schema')
