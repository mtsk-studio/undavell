import {writeMaps} from './map-job.js'

self.onmessage=async event=>{
  try{
    const result=await writeMaps(event.data,progress=>self.postMessage(progress))
    self.postMessage({result})
  }catch(error){
    self.postMessage({error:error.message})
  }
}
