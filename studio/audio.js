// Studio-only monitoring. No sound files, startup audio, or exported dependencies.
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
    // A single short stereo random field, read at unrelated rates through
    // independent resonances. Slow gain envelopes supply the wave rhythm.
    const noise=ctx.createBuffer(2,Math.ceil(3.17*ctx.sampleRate),ctx.sampleRate)
    for(let i=0;i<2;i++){
      const data=noise.getChannelData(i)
      for(let k=0;k<data.length;k++)data[k]=2*Math.random()-1
    }
    const low=ctx.createBiquadFilter(),out=ctx.createGain()
    low.type='lowpass'
    low.Q.value=-3
    low.connect(out).connect(ctx.destination)
    out.gain.value=0
    master=out.gain
    const layer=(type,hz,rate,q=.73)=>{
      const stream=ctx.createBufferSource(),eq=ctx.createBiquadFilter(),gain=ctx.createGain()
      stream.buffer=noise
      stream.playbackRate.value=rate
      stream.loop=true
      eq.type=type
      eq.frequency.value=hz
      eq.Q.value=q
      gain.gain.value=0
      stream.connect(eq).connect(gain).connect(low)
      stream.start(0,Math.random()*3)
      return (value,freq=hz,tau=.32)=>{
        gain.gain.setTargetAtTime(value,ctx.currentTime,tau)
        eq.frequency.setTargetAtTime(freq,ctx.currentTime,.24)
      }
    }
    const seaBed=layer('lowpass',430,.68),surf=layer('bandpass',910,.89)
    const air=layer('bandpass',305,.56,1.8),spray=layer('bandpass',3850,1.07)
    const depths=layer('lowpass',132,.42),thunder=layer('lowpass',98,.36)
    const sheet=layer('bandpass',1640,.81,.58)
    const clamp=x=>Math.max(0,Math.min(1,x))
    // A rising droplet, a frog's falling double chirp, or a bubble.
    function chirp(start,end,level,length,delay=0){
      const oscillator=ctx.createOscillator(),env=ctx.createGain()
      const at=ctx.currentTime+delay
      oscillator.frequency.setValueAtTime(start,at)
      oscillator.frequency.exponentialRampToValueAtTime(end,at+length)
      env.gain.setValueAtTime(0,at)
      env.gain.linearRampToValueAtTime(level,at+.008)
      env.gain.exponentialRampToValueAtTime(.00001,at+length)
      oscillator.connect(env).connect(low)
      oscillator.start(at)
      oscillator.stop(at+length+.01)
    }
    let lastTime=-1,next=0,previousScene=''
    const beachWash=layer('bandpass',1580,.71),breeze=layer('bandpass',920,.82,2.4)
    function mix(){
      const cfg=sea.conditions,t=sea.time
      const active=enabled&&!document.hidden&&sea.playing&&cfg.speed>0&&sea.environmentEnabled&&
        !document.querySelector('#gallery[open]')&&(cfg.area==='tank'||cfg.mode!=='plain')
      if(!active){
        out.gain.setTargetAtTime(0,ctx.currentTime,.032)
        return
      }
      const tank=cfg.area==='tank',ocean=cfg.scene==='ocean',beach=cfg.scene==='cove'
      const marsh=cfg.scene==='swamp',falls=cfg.scene==='falls'
      const view=sea.view,wet=tank?0:clamp(.45-view.altitude*1.5)
      const wind=tank?0:cfg.storm,rain=tank?0:cfg.rain
      const gust=.62+.27*Math.sin(t*.76)+.11*Math.cos(t*1.91)
      const scene=tank?'tank':cfg.scene
      if(scene!==previousScene){previousScene=scene;next=t+.28}
      const palm=scene==='oasis'
      // A beach's receding wash, wind through fronds, the weight of the
      // plunge and the aquarium pump follow different acoustic envelopes.
      const breaker=Math.pow(.5+.5*Math.cos(.91*t+.39*Math.sin(t*.47)),3)
      beachWash(beach?.154*breaker*(1.+wind):falls?.062*Math.min(1.4,cfg.flow):0,980+1210*breaker)
      breeze(palm?.031*gust:marsh?.017*gust:tank?.018:0,tank?128:657+413*gust)
      const wave=.52+.29*Math.sin(t*1.34)+.19*Math.sin(t*2.03+.46)
      const away=tank?1:1/Math.sqrt(1+.018*Math.max(0,view.altitude-4))
      const shore=tank?.072:ocean?.53:beach?.67:marsh?.17:falls?.29:.21
      const wash=shore*(.37+1.4*cfg.height+.49*wind)
      const plunge=falls&&!tank?Math.min(1.3,cfg.flow*Math.sqrt(cfg.fallsHeight/11))/
        (1+.031*Math.hypot(view.x,view.z-21)):0
      seaBed((.32+wave*.29)*wash+.33*plunge,256+142*wave+121*wind)
      surf(wash*(.046+.21*wave*wave)+.052*plunge,647+742*wave)
      sheet(.24*plunge*(.92+.08*gust)+.022*rain+.033*Number(tank))
      air((.013+.26*wind*gust)*(marsh?1.25:1),182+gust*(wind*374+114))
      spray(.119*rain+.041*wash*wave+.031*plunge,3200+975*gust)
      depths(.51*wet+.095*Number(tank),129+26*wave)
      low.frequency.setTargetAtTime(13900*Math.pow(.036,wet),ctx.currentTime,.094)
      // Echoes trail the existing 10.87-second visual storm clock. Both
      // strokes use absolute time, so a paused preview never queues a clap.
      const slot=Math.floor(t/10.87)
      const age=t-slot*10.87-5.1-Math.sin(12.89*slot)*1.53-Math.sin(3.37*slot)*.88-.81
      const flash=cfg.flash?cfg.lightning*clamp((wind-.62)/.28):0
      const echo=age<0?0:Math.exp(-age*1.14)*(.81+.17*Math.sin(13*age)+.11*Math.sin(21*age))
      thunder(Math.min(1.54,1.37*flash*echo),102+139*echo,.071)
      if(t<lastTime||t-lastTime>1)next=t+.3
      if(t>=next){
        const n=Math.random()
        if(wet>.4||tank){
          const f=215+370*n
          if(wet>.4||cfg.bubbles>0)chirp(f,f*1.92,.023,.12)
          next=t+.33+n*1.17
        }else if(marsh&&wind<.59&&rain<.5){
          const f=466+n*158
          chirp(f,f*.63,.018,.22)
          chirp(f*1.08,f*.64,.014,.16,.18)
          next=t+2.7+n*5
        }else{
          if((!ocean&&!beach)||rain>.05)chirp(700+n*470,1780+n*820,.005,.068)
          next=t+.18+n*(rain>.0?.27:1.74)
        }
      }
      lastTime=t
      out.gain.setTargetAtTime(clamp(Number(button.dataset.gain??54)/100)*away,ctx.currentTime,.11)
    }
    return mix
  }
  function mute(){
    enabled=false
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
