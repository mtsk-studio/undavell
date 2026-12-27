// Studio monitoring with locally packaged CC0 recordings. Muted on startup.
const clamp=x=>Math.max(0,Math.min(1,x))

// The open tank has its own quiet interior. Outdoor weather follows the
// interpolated state so a manual slider and a moving front sound alike.
export function soundscape(cfg){
  const scene=cfg.area==='tank'?'tank':cfg.scene
  const ocean=scene==='ocean',beach=scene==='cove',forest=scene==='swamp'
  const oasis=scene==='oasis',falls=scene==='falls',tank=scene==='tank'
  const wind=tank?0:clamp(cfg.storm*cfg.windResponse)
  const rain=tank?0:clamp(cfg.rain)
  const overcast=tank?0:clamp((cfg.clouds-.42)*2.2)
  const shelter=forest?.44:oasis?.61:falls?.57:beach?.79:tank?0:1
  const leaf=forest?1:oasis?.72:beach?.19:falls?.35:0
  const roll=ocean?141:beach?337:forest?191:oasis?493:falls?218:102
  const patter=forest?1320:oasis?2410:beach?3100:falls?1810:2550
  return {scene,ocean,beach,forest,oasis,falls,tank,wind,rain,overcast,shelter,leaf,roll,patter}
}

// Motion in the immediate listening area. Use two different portions of
// a wave so a flat crest at maximum height still has a breaking shoulder.
export function localWater(sea,cfg,eye){
  const [x,,z]=eye
  const step=Math.max(.42,1.95*cfg.scale)
  const angle=cfg.wind*Math.PI/180
  const a=sea.sample(x,z),b=sea.sample(x+step*Math.sin(angle),z+step*Math.cos(angle))
  const crest=clamp(.32+.43*(a.height+.58*b.height)/Math.max(.045,cfg.height))
  const slope=clamp(2.1*Math.sqrt(Math.max(0,1-a.normal[1]*a.normal[1]))+.38*Math.abs(a.height-b.height)/step)
  const level=clamp(cfg.height*6)
  return {roll:level*(.12+.73*crest+.15*slope),breakup:level*crest*slope}
}

export function studioAudio(sea,button){
  const Context=window.AudioContext||window.webkitAudioContext
  if(!Context){button.hidden=true;return}
  let context,timer,stopTimer,enabled=false,update,master
  const icon=button.querySelector('use')
  function label(){
    icon.setAttribute('href',enabled?'#speaker':'#muted')
    button.title=enabled?'Mute scene sound':'Enable scene sound'
    button.setAttribute('aria-pressed',String(enabled))
  }
  function engine(ctx){
    // The optional bank is loaded on the first user gesture. Keep decoded
    // clips only while audible or fading, including during scene changes.
    const bank=import('./recordings.js')
    const low=ctx.createBiquadFilter(),out=ctx.createGain()
    low.type='lowpass'
    low.Q.value=-3
    low.connect(out).connect(ctx.destination)
    out.gain.value=0
    master=out.gain
    const live=new Map()
    const decode=async name=>{
      const {fieldRecordings}=await bank
      const raw=atob(fieldRecordings[name]),bytes=new Uint8Array(raw.length)
      for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
      return ctx.decodeAudioData(bytes.buffer)
    }
    const failed=error=>{
      if(ctx!==context)return
      mute()
      clearTimeout(stopTimer)
      ctx.close().catch(()=>{})
      context=master=update=null
      button.title='Recording unavailable. Click to retry.'
      console.warn('Could not play scene recording',error)
    }
    bank.catch(failed)
    function layer(name,amount){
      const gain=Math.max(0,amount)
      let channel=live.get(name)
      if(!channel){
        if(gain<.003)return
        const bus=ctx.createGain()
        bus.gain.value=0
        bus.connect(low)
        channel={bus,amount:gain,quiet:0}
        live.set(name,channel)
        decode(name).then(buffer=>{
          if(ctx!==context||live.get(name)!==channel)return
          const node=ctx.createBufferSource()
          node.buffer=buffer
          node.loop=true
          node.connect(bus)
          node.start(0,ctx.currentTime%buffer.duration)
          channel.node=node
          bus.gain.setTargetAtTime(channel.amount,ctx.currentTime,.23)
        }).catch(failed)
      }
      if(gain<.003){
        if(!channel.quiet)channel.quiet=ctx.currentTime
        else if(ctx.currentTime-channel.quiet>1.8){
          channel.node?.stop()
          channel.bus.disconnect()
          live.delete(name)
          return
        }
      }else channel.quiet=0
      if(channel.amount!==gain){
        channel.amount=gain
        channel.bus.gain.setTargetAtTime(gain,ctx.currentTime,name==='bow'?.085:.26)
      }
    }
    let lastTime=-1,lastScene='',strikeSlot=-1,clap=null,generation=0
    function silenceClap(){
      generation++
      if(clap){clap.stop();clap=null}
    }
    function mix(){
      const cfg=sea.conditions,t=sea.time
      const active=enabled&&!document.hidden&&sea.playing&&cfg.speed>0&&sea.environmentEnabled&&
        !document.querySelector('#gallery[open]')&&(cfg.area==='tank'||cfg.mode!=='plain')
      if(!active){
        silenceClap()
        lastTime=-1
        out.gain.setTargetAtTime(0,ctx.currentTime,.032)
        return
      }
      const {scene,tank,ocean,beach,forest,oasis,falls,wind,rain,overcast,shelter}=soundscape(cfg)
      const eye=sea.cameraBasis.eye
      const altitude=Math.max(0,eye[1])
      const water=tank?{roll:0,breakup:0}:localWater(sea,cfg,eye)
      const wet=tank?0:clamp(.46-eye[1]*1.55)
      const distance=1/Math.sqrt(1+altitude*.046)
      const air=(1-.88*wet)*distance, fair=1-.58*wind-.25*rain
      const night=clamp((2-cfg.sun)/8)
      const hull=ocean?sea.vessel:null
      const near=hull?1/Math.sqrt(1+.003*(Math.max(0,Math.hypot(eye[0]-hull.x,eye[2]-hull.z)-13)**2)):0
      const thrust=near*clamp((hull?.speed||0)/8)
      const level=.72+.3*water.roll+.32*water.breakup
      const current=falls?Math.min(1.4,Math.sqrt(Math.max(0,cfg.flow)))/(1+.029*Math.hypot(eye[0],eye[2]-19)):0
      // Each track is an actual recording. Crossfade live gain instead
      // of restarting the sound when a slider or the weather changes.
      layer('waves',ocean?air*level*(.15+.29*wind+.16*water.breakup):0)
      layer('bow',air*thrust*(.58+.63*water.breakup+.24*wind))
      layer('beach',beach?air*level*(.42+.16*wind):0)
      layer('rocks',air*(.31*current+(beach?.28*wind:0)))
      layer('lap',air*level*(oasis?.54:beach?.27:forest?.18:near*.39))
      layer('desert',oasis?air*(.49+.26*wind):0)
      layer('marsh',forest?air*fair*(.37+.32*night):0)
      layer('birds',air*fair*(1-night)*(forest?.27:beach?.15:oasis?.065:0))
      layer('falls',air*.72*current)
      layer('tank',tank?.25+.16*clamp(cfg.bubbles):0)
      layer('dive',wet*1.15)
      layer('wind',air*shelter*(.51*wind+.12*overcast+(ocean?.085:0)))
      layer('rain',air*rain*(.62-.18*wind))
      layer('squall',air*rain*clamp((wind-.68)/.32)*.59)
      low.frequency.setTargetAtTime(15800*Math.pow(.076,wet),ctx.currentTime,.096)
      // Match the storm clock in stormPulse. Delay the onset of the
      // actual recorded strike and cancel pending claps on a seek.
      const slot=Math.floor(t/10.87)
      const hit=slot*10.87+5.1+1.53*Math.sin(12.89*slot)+.88*Math.sin(3.37*slot)
      const onset=hit+.65+.38*shelter+.28*Math.sin(4.71*slot+.69)
      const flash=!tank&&cfg.flash&&cfg.storm>.62&&cfg.lightning>0
      if(!flash||scene!==lastScene||t<lastTime||t-lastTime>1.5){
        if(clap||flash||strikeSlot>=0)silenceClap()
        strikeSlot=-1
      }else if(lastTime<onset&&t>=onset&&strikeSlot!==slot){
        strikeSlot=slot
        silenceClap()
        const token=generation
        decode(slot%2?'echo':'strike').then(buffer=>{
          if(token!==generation||!enabled||ctx!==context||!sea.playing||!sea.conditions.flash)return
          const src=ctx.createBufferSource(),bus=ctx.createGain()
          src.buffer=buffer
          bus.gain.value=.95*clamp(cfg.lightning)*clamp((cfg.storm-.62)/.28)
          src.connect(bus).connect(low)
          src.onended=()=>{bus.disconnect();if(clap===src)clap=null}
          clap=src
          src.start(0,.37)
        }).catch(failed)
      }
      lastTime=t
      lastScene=scene
      out.gain.setTargetAtTime(clamp(Number(button.dataset.gain??54)/100),ctx.currentTime,.08)
    }
    return mix
  }
  function mute(){
    enabled=false
    update?.()
    clearInterval(timer)
    if(master)master.setTargetAtTime(0,context.currentTime,.015)
    clearTimeout(stopTimer)
    stopTimer=setTimeout(()=>{if(!enabled&&context?.state==='running')context.suspend().catch(()=>{})},120)
    label()
  }
  button.onclick=async()=>{
    if(enabled){mute();return}
    try{
      clearTimeout(stopTimer)
      if(!context){
        context=new Context()
        update=engine(context)
      }
      enabled=true
      label()
      await context.resume()
      if(!enabled)return
      update()
      clearInterval(timer)
      timer=setInterval(update,110)
    }catch{
      mute()
      button.title='Audio unavailable. Click to retry.'
    }
  }
  document.addEventListener('visibilitychange',()=>{
    if(!enabled)return
    if(document.hidden)context.suspend().catch(()=>{})
    else context.resume().then(update).catch(mute)
  })
  window.addEventListener('pagehide',()=>{
    mute()
    clearTimeout(stopTimer)
    context?.close().catch(()=>{})
    context=master=update=null
  })
  label()
}
