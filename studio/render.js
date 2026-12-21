import {water} from './undavell.js'
import {webmTrack,frameArchive,cameraBetween} from './movie.js'

export function needsMatte(workspace){
  return !workspace.environment||['inherit','plain','current','reflection-only'].includes(workspace.settings.mode)
}

// The preview background is CSS, outside the WebGL framebuffer. Composite
// only alpha videos, leaving stills and frame archives useful as overlays.
function movieMatte(workspace,width,height,background){
  const out=Object.assign(document.createElement('canvas'),{width,height})
  const context=out.getContext('2d',{alpha:false})
  const {area,style}=workspace.settings
  if(background&&/^#[0-9a-f]{6}$/i.test(background))context.fillStyle=background
  else{
    const [x,y,near,mid,far]=!workspace.environment?[.5,.44,'#87949c','#586770','#313e49']:
      area!=='tank'?[.45,.44,'#587784','#284558','#102638']:
      style==='anime'?[.5,.46,'#497aab','#213b68','#101934']:[.48,.42,'#617f8e','#2d495d','#0e2034']
    const radius=Math.hypot(Math.max(x,1-x),Math.max(y,1-y))
    const gradient=context.createRadialGradient(x,y,0,x,y,radius)
    gradient.addColorStop(0,near)
    gradient.addColorStop(.52,mid)
    gradient.addColorStop(1,far)
    context.fillStyle=gradient
  }
  return canvas=>{
    context.setTransform(width,0,0,height,0,0)
    context.fillRect(0,0,1,1)
    context.resetTransform()
    context.drawImage(canvas,0,0)
    return out
  }
}

// Fixed-step rendering. A slow GPU increases export time without skipping
// frames in the result. The live Studio water is never used as scratch space.
export function movieRenderer(){
  const png=canvas=>new Promise((ok,fail)=>canvas.toBlob(
    blob=>blob?ok(blob):fail(Error('Could not save the image. Try a smaller size.')),'image/png'))
  const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0))
  async function encoderConfig(width,height,fps,compression){
    if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined')return null
    // Moving caustics, glints and spray are hard to predict from a previous
    // frame. Give them more bits than a mostly stationary screen capture.
    const compact=compression==='compact'
    const bitrate=Math.min(compact?22000000:52000000,Math.max(compact?1800000:3900000,
      Math.round(width*height*fps*(compact?.19:.47))))
    for(const codec of ['vp09.00.41.08','vp8']){
      const config={codec,width,height,framerate:fps,bitrate,latencyMode:'quality'}
      try{if((await VideoEncoder.isConfigSupported(config)).supported)return config}catch{}
    }
    return null
  }
  let occupied=false
  async function render(options){
    const {workspace,width,height,fps,duration,format,quality,start,end,animation,signal,progress}=options
    if(occupied)throw Error('Finish or cancel the current export first.')
    if(![width,height,fps].every(n=>Number.isInteger(n)&&n>0)||width*height>3840*2160||
      !Number.isFinite(duration)||duration<=0||duration>30||fps>60||!['png','webm','zip'].includes(format))
      throw RangeError('Choose a supported format, frame rate and size.')
    occupied=true
    const total=format==='png'?1:Math.max(1,Math.round(fps*duration))
    const canvas=Object.assign(document.createElement('canvas'),{width,height})
    let sea,encoder,movie,archive,error,gl
    const check=()=>{
      if(signal?.aborted)throw new DOMException('Render canceled.','AbortError')
      if(error)throw error
      if(gl?.isContextLost())throw Error('Graphics context lost. Try a smaller size or lower quality.')
    }
    try{
      check()
      if(format==='webm'){
        const config=await encoderConfig(width,height,fps,options.compression)
        if(!config)throw Error('WebM encoding is unavailable at this size. Choose PNG sequence or try a smaller size.')
        movie=webmTrack({width,height,fps,codec:config.codec})
        encoder=new VideoEncoder({
          output:chunk=>{try{movie.add(chunk)}catch(e){error=e}},
          error:e=>{error=e}
        })
        encoder.configure(config)
      }
      if(format==='zip')archive=frameArchive()
      const composite=encoder&&needsMatte(workspace)?movieMatte(workspace,width,height,options.background):null
      check()
      sea=water(canvas,{...workspace.settings,quality,followBoat:start.followBoat})
      sea.pause()
      gl=canvas.getContext('webgl2')
      if(gl.drawingBufferWidth!==width||gl.drawingBufferHeight!==height)
        throw RangeError('The browser reduced the image size. Choose a smaller output.')
      const aim=progress=>{
        const c=start===end?start:cameraBetween(start,end,progress)
        if(c.framing)sea.frame(c.framing)
        else sea.look(c.view)
      }
      aim(0)
      sea.setEnvironmentEnabled(workspace.environment)
      sea.restorePlayback(workspace.playback)
      if(sea.settings.timeline?.enabled){
        if(animation==='start')sea.seekTimeline(0)
        sea.playTimeline(animation!=='hold'&&format!=='png')
      }
      for(let i=0;i<total;i++){
        check()
        if(i&&start!==end)aim(i/(total-1))
        sea.step(i===0?0:1/fps)
        check()
        const output=composite?composite(canvas):canvas
        const report=i===0||i===total-1||i%3===2
        if(report&&format!=='png')progress?.(i+1,total,output)
        if(encoder){
          const timestamp=Math.round(1e6*i/fps)
          const frame=new VideoFrame(output,{timestamp,duration:Math.round(1e6*(i+1)/fps)-timestamp,alpha:'discard'})
          try{encoder.encode(frame,{keyFrame:i%(fps*2)===0})}finally{frame.close()}
          // Bound pending GPU textures even on a software encoder.
          if(encoder.encodeQueueSize>4)await encoder.flush()
        }else if(archive)await archive.add(await png(canvas))
        else return await png(canvas)
        if(report)await yieldTask()
      }
      if(encoder)await encoder.flush()
      check()
      return encoder?movie.finish(total):archive.finish()
    }finally{
      if(encoder&&encoder.state!=='closed')encoder.close()
      sea?.dispose()
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.width=canvas.height=1
      occupied=false
    }
  }
  return {render}
}
