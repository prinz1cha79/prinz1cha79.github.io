// Browser-safe shared deterministically invoked tool protocol. Adapters own all I/O.
export const TOOL_SCHEMA_VERSION = 1;
const knownFailure = new Set(['needs_input','offline_missing','source_unverified','unavailable']);
export function createToolRegistry(){
  const adapters=new Map();
  return Object.freeze({
    register(id,{accept,run}){
      if(!/^[a-z][a-z0-9_]{2,47}$/.test(id)||adapters.has(id)||typeof accept!=='function'||typeof run!=='function')throw Error('tool_registration');
      adapters.set(id,{accept,run});
    },
    async call(id,input){
      const reject=(status)=>Object.freeze({schema_version:TOOL_SCHEMA_VERSION,tool:id,status,data:null,sources:[]});
      const adapter=adapters.get(id);
      if(!adapter)return reject('unavailable');
      if(!adapter.accept(input))return reject('needs_input');
      try{
        const response=await adapter.run(input);
        if(!response||!response.data||!Array.isArray(response.sources))return reject('source_unverified');
        return Object.freeze({schema_version:TOOL_SCHEMA_VERSION,tool:id,status:'ok',
          data:response.data,sources:response.sources});
      }catch(error){return reject(knownFailure.has(error?.code)?error.code:'unavailable');}
    },
  });
}
export function toolError(code){ return Object.assign(new Error('tool_not_completed'),{code}); }
