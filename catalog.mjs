import {previewPlan} from './studio/preview-spec.js'
import {presets,scenes,waterTypes,conditions,oceanLooks,gameLooks,ranges,choices,waterTools} from './studio/undavell.js'

const origin='https://mtsk-studio.github.io/undavell/'
const hints={
  height:'Wave height',scale:'Wave scale',chop:'Crest sharpness',wind:'Wind direction in degrees',
  foam:'Whitecaps',reflection:'Reflected light',roughness:'Surface roughness',glitter:'Sun glints',
  deep:'Deep water color',shoal:'Shallow water color',hour:'Local hour, or -1 for manual lighting',
  ripples:'Small ripples',quality:'Use balanced for a fixed preview quality'
}
function controls(){
  const fields={}
  for(const [key,sample] of Object.entries(presets['blue-water'])){
    const [label,unit,tip]=waterTools[key]||[hints[key]]
    const description=Object.hasOwn(ranges,key)?{range:ranges[key]}:
      Object.hasOwn(choices,key)?{choices:choices[key]}:
      {type:typeof sample==='boolean'?'boolean':key==='bioSource'?'string':
        typeof sample==='string'&&sample.startsWith('#')?'#RRGGBB':'structured'}
    fields[key]={...description,label,unit:unit||undefined,tip:tip||undefined}
  }
  return {rangeOrder:['min','max','step'],structured:origin+'undavell.schema.json',fields}
}
// Generate from the shipped runtime on each build. No separate preset database.
export function agentFiles(thumbnails){
  const files={'controls.json':controls()}
  function group(name,source,make){
    const list={}
    for(const key of Object.keys(source)){
      const spec=make(key),{settings}=previewPlan(spec)
      const filename='ai/'+name+'/'+key+'.json'
      files[filename]=settings
      list[key]={scene:settings.scene,style:settings.style,settings:origin+filename,
        preview:origin+'preview.html?'+new URLSearchParams(spec)}
    }
    return list
  }
  const images={}
  for(const type of Object.keys(waterTypes)){
    images[type]={}
    for(const scene of Object.keys(scenes)){
      const name=thumbnails.find(file=>file.startsWith('previews/1-'+type+'-'+scene+'-'))
      if(!name)throw Error('Missing gallery image for '+scene+' / '+type)
      images[type][scene]=origin+name
    }
  }
  files['ai.json']={
    name:'Undavell Water Studio',version:1,guide:origin+'AI.md',controls:origin+'controls.json',
    schema:origin+'undavell.schema.json',module:origin+'undavell.js',preview:origin+'preview.html',
    instructions:[
      'Choose a preview URL or set scene, type and weather. Add scalar query parameters, e.g. &height=0.42&foam=0.22&hour=17.',
      'In WebGL 2 wait for body[data-state="ready"], inspect img#frame, edit textarea#recipe and click #render. Wait for the next data-revision. Errors appear in #status.',
      'Return the preview URL, #studio link and #resolved settings. Without a browser use settings files and representative images only.'
    ],
    camera:{angle:['scene','waterline','drone','dive'],tSeconds:[0,8],custom:['x','z','yaw','pitch','fov','altitude']},
    types:Object.fromEntries(Object.entries(waterTypes).map(([k,v])=>[k,v[1]])),
    scenes:Object.fromEntries(Object.entries(scenes).map(([k,v])=>[k,v[0]])),
    conditions:Object.keys(conditions),weather:choices.weather,
    presets:group('presets',presets,preset=>({preset})),
    looks:group('looks',oceanLooks,look=>({look,quality:'balanced'})),
    game:group('game',gameLooks,game=>({game,quality:'balanced'})),
    imageNote:'Studio gallery examples by style and scene. These do not change with edits.',images
  }
  return files
}
