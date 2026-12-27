import {readBasin} from './flume.js'
import {readLight} from './bloom.js'
import {readTrails} from './trails.js'
// A snapshot of the procedural clocks. Keep GPU buffers, scene objects and
// DOM state out of the snapshot so it can be stored as ordinary JSON.
const clocks=new WeakMap()
// An optional host inspector may borrow the sky clock for a full-day
// preview. Keep manual navigation, prop velocities and wave phase live.
export function withSkyClock(controller,state,refresh){
  clocks.set(controller,()=>{
    const {clock}=state
    const weather={...state.weather}
    return ()=>{
      state.clock=clock
      state.weather=weather
      refresh()
    }
  })
  return controller
}
export function parkSkyClock(controller){
  return clocks.get(controller)?.()
}

export function capturePlayback(time,env,route){
  return {
    time,clock:env.clock,sequenceTime:env.sequenceTime||0,
    sequencePlaying:env.sequencePlaying!==false,weather:{...env.weather},route
  }
}

export function validatePlayback(data){
  const valid=(v,min=0,max=1e9)=>Number.isFinite(v)&&v>=min&&v<=max
  const {time,clock,sequenceTime,sequencePlaying,weather,route}=data||{}
  if(!valid(time)||!valid(clock)||!valid(sequenceTime)||typeof sequencePlaying!=='boolean'||
     !valid(route?.travelled)||!valid(route?.dx,-1e9)||!valid(route?.dz,-1e9))throw RangeError('Invalid playback position')
  const sky={}
  for(const k of ['storm','clouds','rain','haze']){
    if(!valid(weather?.[k],0,1))throw RangeError('Invalid weather snapshot')
    sky[k]=weather[k]
  }
  return {time,clock,sequenceTime,sequencePlaying,weather:sky,
    ...(data.basin===undefined?{}:{basin:readBasin(data.basin)}),
    ...(data.light===undefined?{}:{light:readLight(data.light)}),
    ...(data.trails===undefined?{}:{trails:readTrails(data.trails)}),
    route:{travelled:route.travelled,dx:route.dx,dz:route.dz}}
}
