// Validated, compact programs. User data is always a uniform, never shader text.
export const layerInputs=['depth','height','slope','Fresnel','noise','paint','crest','constant','light','shore']
export const layerOutputs=['pigment','absorption','scattering','reflection','emission','caustics','foam','roughness','refraction']
export const nodeLimits={start:[-50,50,.01],end:[-50,100,.01],power:[.1,6,.01],amount:[0,1,.01],scale:[.01,10,.01],rate:[-4,4,.01]}
export const bandLimits={wavelength:[.25,300,.05],height:[0,6,.005],direction:[-180,180,1],spread:[0,120,1],phase:[-180,180,1],rate:[.1,3,.01],crest:[0,1,.01],fetch:[0,500,.5],history:[0,1,.01],bandwidth:[.01,.55,.01],tilt:[-1,1,.01]}
const bandKeys=new Set(['name','enabled',...Object.keys(bandLimits)])
const nodeKeys=new Set(['name','enabled','input','output','low','high','group','invert',...Object.keys(nodeLimits)])
const normalized=new WeakSet()
export function readLayers(input,waves){
  if(input===null||normalized.has(input)&&input.every(x=>('height' in x)===waves))return input
  if(!Array.isArray(input)||input.length>(waves?5:12))throw RangeError('Too many layers')
  const list=Object.freeze(Array.from(input,raw=>{
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new TypeError('Expected a layer object')
    const accepted=waves?bandKeys:nodeKeys
    for(const key of Object.keys(raw))if(!accepted.has(key))throw new RangeError('Unexpected layer property '+key)
    const {name='Layer',enabled=true}=raw
    if(typeof name!=='string'||!name.trim()||name.length>48||typeof enabled!=='boolean')throw RangeError('Invalid layer')
    const a={name,enabled}
    for(const [key,def] of Object.entries(waves?
      {wavelength:9,height:.15,direction:0,spread:18,phase:0,rate:1,crest:.35,fetch:50,history:.5,bandwidth:.16,tilt:0}:
      {start:0,end:1,power:1,amount:.5,scale:1,rate:.1})){
      const [lo,hi,step]=(waves?bandLimits:nodeLimits)[key],n=raw[key]??def
      if(!Number.isFinite(n)||n<lo||n>hi||step===1&&!Number.isInteger(n))throw RangeError('Invalid '+key)
      a[key]=n
    }
    if(!waves){
      const {input='Fresnel',output='pigment',low='#004466',high='#59ffda',group='Finish',invert=false}=raw
      if(!layerInputs.includes(input)||!layerOutputs.includes(output)||![low,high].every(c=>typeof c==='string'&&/^#[a-f\d]{6}$/i.test(c))||
        typeof group!=='string'||group.length>48||typeof invert!=='boolean')throw RangeError('Invalid finish')
      Object.assign(a,{input,output,low,high,group,invert})
    }
    return Object.freeze(a)
  }))
  normalized.add(list)
  return list
}
// Each authored band owns three adjacent carrier slots. The sidebands have
// independent phase, wavelength and direction. All existing samplers, boat
// dynamics, GLB and map bakes then read the same physical spectrum.
export function waveProgram(layers,bandGain=1){
  if(!layers?.length)return []
  return layers.filter(l=>l.enabled&&l.height>0).flatMap(l=>[0,-1,1].map(i=>({
    length:l.wavelength*(1+i*l.bandwidth),direction:l.direction+i*l.spread,phase:l.phase*Math.PI/180+i*2.17,
    gain:bandGain*l.height*(i===0?.72:.14*(1+i*l.tilt))*(.2+.8*(1-Math.exp(-l.fetch/35))**.5)*(.48+.52*l.history),
    rate:l.rate,crest:l.crest
  })))
}
// Analytic wave diagnostic. This bound only covers horizontal Gerstner
// displacement. It is not a GPU timer, nor a breaking prediction for FFT.
export function waveReport(field){
  let power=0,bound=0
  const bands=[]
  const a=field.waves
  for(let j=0;j<a.length;j+=4){
    const h=a[j+3],k=a[j+2],slope=h*k
    if(!k||!h)continue
    const variance=h*h*.5
    power+=variance
    bound+=Math.abs(field.drift*slope)
    bands.push({wavelength:Math.PI*2/k,amplitude:h,frequency:field.phase[j/2]/(2*Math.PI),
      direction:Math.atan2(a[j],a[j+1])*180/Math.PI,slope,variance})
  }
  return {bands,rmsSlope:field.rmsSlope,significantHeight:4*Math.sqrt(power),foldMargin:1-bound,
    fft:!!field.fft,lightParcels:field.trails?.light?.marks.length||0}
}
export function finishUniforms(s){
  const list=s.finishLayers?.filter(l=>l.enabled)||[]
  const specs=new Float32Array(48),a=new Float32Array(48),b=new Float32Array(48),extra=new Float32Array(48)
  const rgb=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255)
  list.forEach((l,i)=>{
    specs.set([layerInputs.indexOf(l.input),layerOutputs.indexOf(l.output),l.start,l.end],4*i)
    a.set([...rgb(l.low),l.power],4*i)
    b.set([...rgb(l.high),l.amount],4*i)
    extra.set([l.scale,l.rate,+l.invert,0],4*i)
  })
  return {finishCount:list.length,finishSpec:specs,finishLow:a,finishHigh:b,finishExtra:extra}
}
