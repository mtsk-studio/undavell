// Assemble the owned modules into one browser ESM file and an offline studio.
// Only the project's static, single-line imports are supported.
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises'
import {leanModule} from './src/lean.js'
const read=async name=>(await readFile(new URL(name,import.meta.url),'utf8')).replaceAll('\r\n','\n')
const out=new URL('./dist/',import.meta.url)
await mkdir(out,{recursive:true})
const artworkCredits=await read('credits.txt')
await writeFile(new URL('credits.txt',out),artworkCredits)
const parts=[]
const names=['zones','fields','flume','layers','bloom','finish','sheet','trails','transport','timeline','ramp','bathymetry','shore','tools','fourier','art-direction','surface','blend','mesh','catalog','integration','world','trawler','maritime','shot','sketch-sky','game-water','passage','optics','terrain','habitat','volume','dive','dynamics','frame-cost','renderer','three','page','index']
const bakeNames=['map-files','bake','channel','section','volume-bake']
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
const sectionCore=baker[4]+'\nconst {bakeFlume,readVolume}=module_volume_bake\n'+baker[3]+'\nconst {waterSection,sectionCSV}=module_section\n'
const channelCore=baker[2]+'\nconst {joinChannel,waterChannel,channelPath,channelSegments}=module_channel,{zonePoint,zoneFraction}=module_zones\n'
const extraMaps=baker.slice(0,2).join('\n')+'\nconst {waterMaps,mapGrid}=module_bake,{mapInfo,encodeWaterMap,checksum}=module_map_files\n'
const bakeCore=['timeline','zones','fields','flume','layers','ramp','bathymetry','fourier','surface','mesh'].map(id=>parts[names.indexOf(id)]).join('\n')
const notice="/*! Undavell by MTSK Studio | https://github.com/mtsk-studio/undavell | Commercial projects require credit. See https://github.com/mtsk-studio/undavell/blob/main/LICENSE */\n"
const bakeESM=notice+bakeCore+'\n'+extraMaps+channelCore+sectionCore+'export {bakeFlume,readVolume,waterSection,sectionCSV,waterMaps,mapGrid,encodeWaterMap,mapInfo,joinChannel,waterChannel,channelPath,channelSegments}\n'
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
const recordings=await read('studio/recordings.js')
const studioBank=recordings.split('export const fieldRecordings=')[1].trim()
const recordedAudio=await read('studio/audio.js')
const runtime=[extraMaps,channelCore,sectionCore,mapJob,await read('studio/map-dialog.js'),'const {trackValue,manualChannels}=module_timeline,{resolve,climate}=module_surface,{validatePlayback,capturePlayback}=module_transport,{normalizePaint,depthAt,paintGrid}=module_bathymetry',await read('studio/depth-files.js'),await read('studio/movie.js'),await read('studio/render.js'),await read('studio/render-dialog.js'),await read('studio/project-file.js'),await read('studio/studies.js'),await read('studio/projects.js'),await read('src/lean.js'),await read('studio/keys.js'),await read('studio/curve.js'),await read('studio/sequence.js'),await read('studio/preview-spec.js'),await read('studio/library.js'),await read('studio/brush.js'),await read('studio/projection.js'),await read('studio/section-inspector.js'),await read('studio/viewport.js'),await read('studio/channel-tools.js'),await read('studio/channel-view.js'),await read('studio/channel-dialog.js'),await read('studio/layout.js'),'const {normalizeRamp,rampRange}=module_ramp',await read('studio/ramp-editor.js'),await read('studio/compare.js'),await read('studio/editor.js'),await read('studio/zones.js'),await read('studio/inspector.js'),'const {flumeDefaults,flumeRanges}=module_flume,{bioDefaults,bioChoices,bioRanges,readRegions,fieldKinds,layerPoint,paintAtlas}=module_fields,{readLayers,layerInputs,layerOutputs,nodeLimits,bandLimits}=module_layers',await read('studio/effects.js'),recordedAudio,await read('studio/mercury.js'),await read('studio/blender.js'),await read('studio/studio.js')]
  .join('\n').replace(/^export (?:async )?function /gm,v=>v.slice(7)).replace(/^import .*\n/gm,'')
const styles=[await read('studio/studio.css'),await read('studio/brush.css'),await read('studio/inspector.css'),await read('studio/zones.css'),await read('studio/sequence.css'),await read('studio/projects.css'),await read('studio/editor.css'),await read('studio/map-dialog.css'),await read('studio/channel.css'),await read('studio/layout.css'),await read('studio/ramp.css'),await read('studio/section.css'),await read('studio/effects.css')].join('\n')
const mercuryImage=(await readFile(new URL('studio/mercury.webp',import.meta.url))).toString('base64')
const mercuryName=(await readFile(new URL('studio/wordmark.webp',import.meta.url))).toString('base64')
// Pages can fetch the monitoring bank and worker on demand. File URLs need
// both inline, so generate the portable Studio from the same template.
const template=await read('studio/index.html')
const webCards={},offlineCards={}
const previewDir=new URL('studio/previews/',import.meta.url)
for(const name of (await readdir(previewDir)).sort()){
  if(!name.endsWith('.webp'))continue
  const key=/^[01]-[a-z]+-[a-z]+-([a-z0-9]+-[a-z0-9]+)\.webp$/.exec(name)?.[1]
  if(!key)throw Error('Unexpected preview name: '+name)
  const bytes=await readFile(new URL(name,previewDir))
  if(webCards[key]&&offlineCards[key]!=='data:image/webp;base64,'+bytes.toString('base64'))throw Error('Duplicate preview: '+key)
  webCards[key]='./previews/'+name
  offlineCards[key]='data:image/webp;base64,'+bytes.toString('base64')
}
function studioPage(offline){
  const cards=offline?offlineCards:webCards
  const shell=runtime.replace('const starterPreviews={}',()=> 'const starterPreviews='+JSON.stringify(cards))
  const entry=offline
    ? shell.replace("import('./recordings.js')",()=> 'Promise.resolve({fieldRecordings:'+studioBank+'})')
    : shell
  return template
  .replace('href="/credits.txt"','href="data:text/plain;charset=utf-8;base64,'+Buffer.from(artworkCredits).toString('base64')+'"')
  .replace('src="/studio/wordmark.webp"', 'src="data:image/webp;base64,'+mercuryName+'"')
  .replace('src="/studio/mercury.webp"', 'src="data:image/webp;base64,'+mercuryImage+'"')
  .replace('<link rel="stylesheet" href="/studio/effects.css">','')
  .replace('<link rel="stylesheet" href="/studio/channel.css">','')
  .replace('<link rel="stylesheet" href="/studio/layout.css">','')
  .replace('<link rel="stylesheet" href="/studio/ramp.css">','')
  .replace('<link rel="stylesheet" href="/studio/section.css">','')
  .replace('<link rel="stylesheet" href="/studio/map-dialog.css">','')
  .replace('</body>',()=>offline?'<script type="text/plain" id="mapJobSource">'+mapWorker+'</script>\n</body>':'</body>')
  .replace('<link rel="stylesheet" href="/studio/zones.css">','')
  .replace('<link rel="stylesheet" href="/studio/inspector.css">','')
  .replace('<link rel="stylesheet" href="/studio/brush.css">','')
  .replace('<link rel="stylesheet" href="/studio/sequence.css">','')
  .replace('<link rel="stylesheet" href="/studio/projects.css">','')
  .replace('<link rel="stylesheet" href="/studio/editor.css">','')
  .replace('</head>',offline?'</head>':'<link rel="alternate" type="application/json" href="./ai.json" title="Water presets and AI preview">\n</head>')
  .replace('<link rel="stylesheet" href="/studio/studio.css">',()=>'<style>'+styles+'</style>')
  .replace('<script type="module" src="/studio/studio.js"></script>',()=>'<script type="module" id="runtime">\n'+esm+'// Studio entry\n'+entry+'\n</script>')
}
for(const [name,offline] of [['Undavell.html',true],['index.html',false]]){
  const page=studioPage(offline)
  if(page.includes('src="/studio/')||page.includes('href="/studio/'))throw Error('Unresolved studio file')
  await writeFile(new URL(name,out),page)
}
await writeFile(new URL('recordings.js',out),recordings)
await writeFile(new URL('map-worker.js',out),mapWorker)
const {presets,ranges,choices,timelineKeys}=await import('./src/surface.js')
const {rampAxes,rampModes}=await import('./src/ramp.js')
const {zoneLimits,curveLimits}=await import('./src/zones.js')
const zoneFields={name:{type:'string',minLength:1,maxLength:32},enabled:{type:'boolean'},tint:{type:'string',pattern:'^#[a-fA-F0-9]{6}$'}}
for(const [key,[minimum,maximum]] of Object.entries(zoneLimits))zoneFields[key]={type:'number',minimum,maximum}
const zoneRequired=Object.keys(zoneFields)
for(const [key,[minimum,maximum]] of Object.entries(curveLimits))zoneFields[key]={type:'number',minimum,maximum}
const {fieldKinds}=await import('./src/fields.js')
const {layerInputs,layerOutputs,nodeLimits,bandLimits}=await import('./src/layers.js')
const number=(minimum,maximum)=>({type:'number',minimum,maximum})
const toggle={type:'boolean'},shortText={type:'string',minLength:1,maxLength:48}
const layerNumbers=limits=>Object.fromEntries(Object.entries(limits).map(([k,[a,b,step]])=>[k,{...number(a,b),type:step===1?'integer':'number'}]))
const stroke={type:'object',additionalProperties:false,required:['points'],properties:{
  radius:number(.0005,8000),weight:number(0,1),soft:number(0,1),closed:toggle,erase:toggle,
  points:{type:'array',minItems:1,maxItems:64000,items:{type:'array',minItems:2,maxItems:2,items:number(-1e6,1e6)}}},
  if:{required:['closed'],properties:{closed:{const:true}}},then:{properties:{points:{minItems:3}}}}
const groups={
  regions:{name:shortText,kind:{enum:fieldKinds},blend:{enum:['max','add','intersect','subtract']},x:number(-1e6,1e6),z:number(-1e6,1e6),
    turn:number(-360,360),force:number(-4,4),heading:number(-180,180),scale:number(.01,100),amount:number(0,1),fill:number(0,1),hidden:toggle,locked:toggle,inverted:toggle,
    paths:{type:'array',maxItems:2048,items:stroke}},
  waveLayers:{name:shortText,enabled:toggle,...layerNumbers(bandLimits)},
  finishLayers:{name:shortText,group:{type:'string',maxLength:48},input:{enum:layerInputs},output:{enum:layerOutputs},
    enabled:toggle,invert:toggle,low:zoneFields.tint,high:zoneFields.tint,...layerNumbers(nodeLimits)}
}
const properties={preset:{type:'string',enum:Object.keys(presets)}}
for(const [key,value] of Object.entries(presets['tropical-cove'])){
  if(key==='bioSource')properties[key]={type:'string',maxLength:48,pattern:'^[A-Za-z0-9_.:-]+$'}
  else if(['regions','waveLayers','finishLayers'].includes(key))properties[key]={type:['array','null'],maxItems:({regions:32,waveLayers:5,finishLayers:12})[key],items:{type:'object',additionalProperties:false,properties:groups[key]}}
  else if(key==='zones')properties[key]={type:'array',maxItems:8,items:{type:'object',properties:zoneFields,required:zoneRequired,additionalProperties:false}}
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
const schema={$id:'urn:undavell:water-settings:2',$schema:'https://json-schema.org/draft/2020-12/schema',title:'Undavell water settings',type:'object',properties,additionalProperties:false}
await writeFile(new URL('undavell.schema.json',out),JSON.stringify(schema,null,2)+'\n')
console.log('Built Studio, the standalone modules and settings schema')
