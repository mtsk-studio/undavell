// Non-overlapping elapsed queries. One set belongs to one rendered frame,
// even at the waterline where we draw both sides of the surface.
export function frameCost(gl,clock=()=>performance.now()){
  const pending=[]
  let counts=null,recent=null
  let ext,enabled=false,active=null,label,start,record,last=null,submission={}
  const dispose=frame=>{for(const entry of frame)gl.deleteQuery(entry.query)}
  function reset(){
    while(pending.length)dispose(pending.pop())
    last=recent=null
    submission={}
  }
  function profile(on){
    if(on&&!ext)ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    enabled=!!on
    if(!on)reset()
    return !!(enabled&&ext)
  }
  function collect(){
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){reset();return}
    while(pending.length){
      const frame=pending[0]
      if(frame.some(({query})=>!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)))break
      const result={}
      for(const {query,name} of frame)
        result[name]=(result[name]||0)+gl.getQueryParameter(query,gl.QUERY_RESULT)*1e-6
      last=result
      dispose(pending.shift())
    }
  }
  function stage(next){
    if(!record||next===label)return
    if(label){
      if(active)gl.endQuery(ext.TIME_ELAPSED_EXT)
      record[label]=(record[label]||0)+clock()-start
    }
    label=next
    if(!label)return
    start=clock()
    if(!active)return
    const query=gl.createQuery()
    if(!query){dispose(active);active=null;return}
    gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
    active.push({query,name:label})
  }
  function count(triangles,points=0){
    if(!counts)return
    counts.calls++
    counts.triangles+=triangles
    counts.points+=points
  }
  function measure(draw,...args){
    if(!enabled||record)return draw(...args)
    if(ext){
      collect()
      if(pending.length<4&&!gl.getQuery(ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY))active=[]
    }
    record={}
    counts={calls:0,triangles:0,points:0}
    stage('setup')
    let complete=false
    try{
      const result=draw(...args)
      complete=true
      return result
    }finally{
      stage(null)
      if(active){
        if(complete)pending.push(active)
        else dispose(active)
      }
      if(complete){submission=record;recent=counts}
      counts=record=active=null
    }
  }
  function report(){
    const gpuMs=last?Object.values(last).reduce((a,b)=>a+b,0):null
    return {gpuMs,gpuPassMs:last&&{...last},submissionMs:{...submission},geometry:recent&&{...recent}}
  }
  return {measure,stage,count,profile,report,reset}
}

// Count the actual levels of a non-square texture, including its 1px tail.
export function rgbaBytes(width,height,levels=1){
  let size=0
  for(let i=0;i<levels&&width&&height;i++){
    size+=width*height*4
    if(width===1&&height===1)break
    width=Math.max(1,width>>1)
    height=Math.max(1,height>>1)
  }
  return size
}

// Sample the player's draw ticks. Offline renders, paused redraws and
// callbacks skipped by the frame limiter do not count as water frames.
export function playbackMeter(){
  let clip=null
  function cancel(reason='Measurement cancelled'){
    if(!clip)return
    const {reject,clean}=clip
    clean()
    reject(Error(reason))
  }
  function measure(seconds=10,signal){
    if(!Number.isFinite(seconds)||seconds<1||seconds>60)
      return Promise.reject(RangeError('Choose a duration from 1 to 60 seconds'))
    if(clip)return Promise.reject(Error('A measurement is already running'))
    if(signal?.aborted)return Promise.reject(Error('Measurement cancelled'))
    return new Promise((resolve,reject)=>{
      const stop=()=>cancel()
      signal?.addEventListener('abort',stop,{once:true})
      const timer=setTimeout(()=>cancel('No frames arrived. Keep Studio visible and playing.'),seconds*1000+30000)
      const clean=()=>{
        clearTimeout(timer)
        signal?.removeEventListener('abort',stop)
        clip=null
      }
      clip={seconds,start:null,intervals:[],clean,resolve,reject}
    })
  }
  function frame(now,stats){
    if(!clip)return
    const {width,height,quality}=stats
    if(clip.start===null){
      Object.assign(clip,{start:now,previous:now,width,height,quality})
      return
    }
    if(width!==clip.width||height!==clip.height||quality!==clip.quality)
      return cancel('Resolution or tier changed. Repeat at a fixed quality.')
    if(now<=clip.previous)return
    const {intervals,start,clean,resolve}=clip
    intervals.push(now-clip.previous)
    clip.previous=now
    const durationMs=now-start
    if(durationMs<clip.seconds*1000)return
    intervals.sort((a,b)=>a-b)
    const frames=intervals.length,percentile=q=>intervals[Math.ceil(q*frames)-1]
    clean()
    resolve({width,height,quality,durationMs,frames,fps:1000*frames/durationMs,
      medianMs:percentile(.5),p95Ms:percentile(.95),worstMs:intervals[frames-1]})
  }
  return {measure,cancel,frame}
}
