var Ft=Object.defineProperty,Ut=Object.defineProperties,It=Object.getOwnPropertyDescriptors,le=Object.getOwnPropertySymbols,nt=Object.prototype.hasOwnProperty,rt=Object.prototype.propertyIsEnumerable,Ee=(t,e)=>(e=Symbol[t])?e:Symbol.for("Symbol."+t),Tt=Math.pow,Ne=(t,e,r)=>e in t?Ft(t,e,{enumerable:!0,configurable:!0,writable:!0,value:r}):t[e]=r,M=(t,e)=>{for(var r in e||(e={}))nt.call(e,r)&&Ne(t,r,e[r]);if(le)for(var r of le(e))rt.call(e,r)&&Ne(t,r,e[r]);return t},B=(t,e)=>Ut(t,It(e)),Le=(t,e)=>{var r={};for(var n in t)nt.call(t,n)&&e.indexOf(n)<0&&(r[n]=t[n]);if(t!=null&&le)for(var n of le(t))e.indexOf(n)<0&&rt.call(t,n)&&(r[n]=t[n]);return r},m=(t,e,r)=>Ne(t,typeof e!="symbol"?e+"":e,r),d=(t,e,r)=>new Promise((n,s)=>{var a=l=>{try{i(r.next(l))}catch(c){s(c)}},o=l=>{try{i(r.throw(l))}catch(c){s(c)}},i=l=>l.done?n(l.value):Promise.resolve(l.value).then(a,o);i((r=r.apply(t,e)).next())}),K=function(t,e){this[0]=t,this[1]=e},Ue=(t,e,r)=>{var n=(o,i,l,c)=>{try{var u=r[o](i),h=(i=u.value)instanceof K,y=u.done;Promise.resolve(h?i[0]:i).then(g=>h?n(o==="return"?o:"next",i[1]?{done:g.done,value:g.value}:g,l,c):l({value:g,done:y})).catch(g=>n("throw",g,l,c))}catch(g){c(g)}},s=o=>a[o]=i=>new Promise((l,c)=>n(o,i,l,c)),a={};return r=r.apply(t,e),a[Ee("asyncIterator")]=()=>a,s("next"),s("throw"),s("return"),a},st=(t,e,r)=>(e=t[Ee("asyncIterator")])?e.call(t):(t=t[Ee("iterator")](),e={},r=(n,s)=>(s=t[n])&&(e[n]=a=>new Promise((o,i,l)=>(a=s.call(t,a),l=a.done,Promise.resolve(a.value).then(c=>o({value:c,done:l}),i)))),r("next"),r("return"),e),at={maxFileSize:4*1024*1024*1024-1,shardSize:2*1024*1024*1024},ot=1179993927,it="general.alignment",Pt="split.no",lt="split.count",Lt="split.tensors.count",Dt={0:1,1:1,2:2,3:2,4:4,5:4,6:4,7:1,10:8,11:8,12:8},ct=class extends Error{},Bt=class{constructor(t){this.bytes=t,m(this,"pos",0),m(this,"view"),this.view=new DataView(t.buffer,t.byteOffset,t.byteLength)}need(t){if(this.pos+t>this.bytes.byteLength)throw new ct}u32(){this.need(4);let t=this.view.getUint32(this.pos,!0);return this.pos+=4,t}u16(){this.need(2);let t=this.view.getUint16(this.pos,!0);return this.pos+=2,t}u64(){this.need(8);let t=Number(this.view.getBigUint64(this.pos,!0));return this.pos+=8,t}skip(t){this.need(t),this.pos+=t}str(){let t=this.u64();this.need(t);let e=new TextDecoder().decode(this.bytes.subarray(this.pos,this.pos+t));return this.pos+=t,e}skipValue(t){if(t===8)this.skip(this.u64());else if(t===9){let e=this.u32(),r=this.u64();if(e===8||e===9)for(let n=0;n<r;n++)this.skipValue(e);else this.skip(r*this.typeSize(e))}else this.skip(this.typeSize(t))}slice(t){return this.bytes.slice(t,this.pos)}typeSize(t){let e=Dt[t];if(e===void 0)throw new Error(`Unknown GGUF type ${t}`);return e}},Ot=t=>{let e=new Bt(t);if(e.u32()!==ot)throw new Error("Not a GGUF file");let r=e.u32();if(r<2)throw new Error(`Unsupported GGUF version ${r}`);let n=e.u64(),s=e.u64(),a=[],o=32,i=0,l="",c="";for(let y=0;y<s;y++){let g=e.pos,f=e.str(),p=e.u32();f===it&&p===4?o=e.u32():f===lt&&p===2?i=e.u16():f==="general.architecture"&&p===8?l=e.str():f==="general.type"&&p===8?c=e.str():e.skipValue(p),a.push({key:f,raw:e.slice(g)})}let u=[];for(let y=0;y<n;y++){let g=e.pos,f=e.str(),p=e.u32();e.skip(p*8+4);let x=e.slice(g);u.push({name:f,raw:x,offset:e.u64()})}let h=Math.ceil(e.pos/o)*o;return{version:r,splitCount:i,arch:l,type:c,kvs:a,tensors:u,alignment:o,dataStart:h}},dt=t=>d(void 0,null,function*(){let e=8388608;for(;;){e=Math.min(e,t.size);let r=new Uint8Array(yield t.slice(0,e).arrayBuffer());try{return Ot(r)}catch(n){if(!(n instanceof ct)||e===t.size)throw n;e*=4}}}),Wt=t=>d(void 0,null,function*(){let e=yield dt(t);return{arch:e.arch,type:e.type,splitCount:e.splitCount,tensorNames:e.tensors.map(r=>r.name)}}),qt=class{constructor(){m(this,"parts",[]),m(this,"length",0)}bytes(t){this.parts.push(t),this.length+=t.byteLength}num(t,e,r){let n=new Uint8Array(e);r(new DataView(n.buffer)),this.bytes(n)}u16(t){this.num(t,2,e=>e.setUint16(0,t,!0))}u32(t){this.num(t,4,e=>e.setUint32(0,t,!0))}i32(t){this.num(t,4,e=>e.setInt32(0,t,!0))}u64(t){this.num(t,8,e=>e.setBigUint64(0,BigInt(t),!0))}str(t){let e=new TextEncoder().encode(t);this.u64(e.byteLength),this.bytes(e)}finish(t){let e=Math.ceil(this.length/t)*t,r=new Uint8Array(e),n=0;for(let s of this.parts)r.set(s,n),n+=s.byteLength;return r}},zt=t=>d(void 0,null,function*(){let{maxFileSize:e,shardSize:r}=at;if(t.size<e)return[t];let n=yield dt(t);if(n.splitCount>1)throw new Error("A shard of a split GGUF is bigger than 4GB, please split the model into smaller shards");let{tensors:s,alignment:a,dataStart:o}=n,i=t.size-o,l=[],c=0;s.forEach((g,f)=>{let p=f+1<s.length?s[f+1].offset:i;if(p<g.offset||f===0&&g.offset!==0)throw new Error("GGUF tensors are not stored in order");(l.length===0||p-c>r)&&(l.push([]),c=g.offset),l[l.length-1].push(g)});let u=n.kvs.find(g=>g.key===it),h=(t.name||"model").replace(/\.gguf$/i,""),y=g=>String(g).padStart(5,"0");return l.map((g,f)=>{let p=g[0].offset,x=f+1<l.length?l[f+1][0].offset:i,_=f===0?n.kvs.filter(P=>!P.key.startsWith("split.")):u?[u]:[],A=new qt;A.u32(ot),A.u32(n.version),A.u64(g.length),A.u64(_.length+3);for(let P of _)A.bytes(P.raw);A.str(Pt),A.u32(2),A.u16(f),A.str(lt),A.u32(2),A.u16(l.length),A.str(Lt),A.u32(5),A.i32(s.length);for(let P of g)A.bytes(P.raw),A.u64(P.offset-p);let N=A.finish(a),T=t.slice(o+p,o+x);return new File([N,T],`${h}-${y(f+1)}-of-${y(l.length)}.gguf`)})}),ut=1,ht={erro_evt:{name:"erro_evt",structName:"glue_msg_error",className:"GlueMsgError",fields:[{type:"str",name:"message",isNullable:!1}]},load_req:{name:"load_req",structName:"glue_msg_load_req",className:"GlueMsgLoadReq",fields:[{type:"arr_str",name:"model_paths",isNullable:!1},{type:"str",name:"mmproj_path",isNullable:!0},{type:"bool",name:"n_ctx_auto",isNullable:!1},{type:"bool",name:"use_mmap",isNullable:!1},{type:"bool",name:"use_mlock",isNullable:!1},{type:"int",name:"n_gpu_layers",isNullable:!1},{type:"bool",name:"token_embd_on_gpu",isNullable:!0},{type:"int",name:"rpc_mem_max",isNullable:!0},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_threads",isNullable:!1},{type:"str",name:"model_alias",isNullable:!0},{type:"int",name:"log_level",isNullable:!0},{type:"bool",name:"embeddings",isNullable:!0},{type:"bool",name:"offload_kqv",isNullable:!0},{type:"int",name:"n_batch",isNullable:!0},{type:"int",name:"n_ubatch",isNullable:!0},{type:"int",name:"n_parallel",isNullable:!0},{type:"str",name:"pooling_type",isNullable:!0},{type:"str",name:"rope_scaling_type",isNullable:!0},{type:"float",name:"rope_freq_base",isNullable:!0},{type:"float",name:"rope_freq_scale",isNullable:!0},{type:"float",name:"yarn_ext_factor",isNullable:!0},{type:"float",name:"yarn_attn_factor",isNullable:!0},{type:"float",name:"yarn_beta_fast",isNullable:!0},{type:"float",name:"yarn_beta_slow",isNullable:!0},{type:"int",name:"yarn_orig_ctx",isNullable:!0},{type:"str",name:"cache_type_k",isNullable:!0},{type:"str",name:"cache_type_v",isNullable:!0},{type:"bool",name:"kv_unified",isNullable:!0},{type:"bool",name:"flash_attn",isNullable:!0},{type:"bool",name:"swa_full",isNullable:!0},{type:"int",name:"n_ctx_checkpoints",isNullable:!0},{type:"int",name:"checkpoint_min_step",isNullable:!0},{type:"str",name:"chat_template",isNullable:!0},{type:"bool",name:"jinja",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_keys",isNullable:!0},{type:"arr_str",name:"default_template_kwargs_vals",isNullable:!0},{type:"bool",name:"reasoning",isNullable:!0},{type:"int",name:"image_min_tokens",isNullable:!0},{type:"int",name:"image_max_tokens",isNullable:!0},{type:"bool",name:"warmup",isNullable:!0},{type:"bool",name:"no_kv_offload",isNullable:!0},{type:"bool",name:"mmproj_offload",isNullable:!0},{type:"bool",name:"cont_batching",isNullable:!0},{type:"int",name:"n_keep",isNullable:!0},{type:"bool",name:"ctx_shift",isNullable:!0},{type:"bool",name:"cache_idle_slots",isNullable:!0},{type:"int",name:"n_cache_reuse",isNullable:!0},{type:"arr_str",name:"lora_paths",isNullable:!0},{type:"arr_float",name:"lora_scales",isNullable:!0},{type:"bool",name:"lora_init_without_apply",isNullable:!0},{type:"str",name:"spec_draft_model",isNullable:!0},{type:"int",name:"spec_draft_ngl",isNullable:!0},{type:"int",name:"spec_draft_n_max",isNullable:!0},{type:"int",name:"spec_draft_n_min",isNullable:!0},{type:"float",name:"spec_draft_p_min",isNullable:!0},{type:"int",name:"spec_draft_threads",isNullable:!0},{type:"int",name:"spec_draft_threads_batch",isNullable:!0},{type:"str",name:"spec_type",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_n",isNullable:!0},{type:"int",name:"spec_ngram_simple_size_m",isNullable:!0},{type:"int",name:"spec_ngram_simple_min_hits",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_min",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_max",isNullable:!0},{type:"int",name:"spec_ngram_mod_n_match",isNullable:!0},{type:"arr_str",name:"kv_overrides_keys",isNullable:!0},{type:"arr_str",name:"kv_overrides_vals",isNullable:!0},{type:"int",name:"reasoning_budget_tokens",isNullable:!0},{type:"str",name:"reasoning_budget_message",isNullable:!0},{type:"str",name:"reasoning_format",isNullable:!0},{type:"bool",name:"skip_chat_parsing",isNullable:!0},{type:"bool",name:"prefill_assistant",isNullable:!0}]},load_res:{name:"load_res",structName:"glue_msg_load_res",className:"GlueMsgLoadRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"n_rpc_workers",isNullable:!1},{type:"int",name:"n_ctx",isNullable:!1},{type:"int",name:"n_batch",isNullable:!1},{type:"int",name:"n_ubatch",isNullable:!1},{type:"int",name:"n_vocab",isNullable:!1},{type:"int",name:"n_ctx_train",isNullable:!1},{type:"int",name:"n_embd",isNullable:!1},{type:"int",name:"n_layer",isNullable:!1},{type:"arr_str",name:"metadata_key",isNullable:!1},{type:"arr_str",name:"metadata_val",isNullable:!1},{type:"int",name:"token_bos",isNullable:!1},{type:"int",name:"token_eos",isNullable:!1},{type:"int",name:"token_eot",isNullable:!1},{type:"arr_int",name:"list_tokens_eog",isNullable:!1},{type:"bool",name:"add_bos_token",isNullable:!1},{type:"bool",name:"add_eos_token",isNullable:!1},{type:"bool",name:"has_encoder",isNullable:!1},{type:"int",name:"token_decoder_start",isNullable:!1},{type:"str",name:"media_marker",isNullable:!1},{type:"bool",name:"has_image_input",isNullable:!1},{type:"bool",name:"has_audio_input",isNullable:!1},{type:"bool",name:"has_video_input",isNullable:!1},{type:"bool",name:"has_audio_output",isNullable:!1},{type:"bool",name:"has_chat",isNullable:!1},{type:"bool",name:"has_audio_stream",isNullable:!1},{type:"bool",name:"has_live_asr",isNullable:!1},{type:"bool",name:"has_audio_duplex",isNullable:!1},{type:"int",name:"audio_input_rate",isNullable:!1},{type:"int",name:"audio_output_rate",isNullable:!1},{type:"int",name:"audio_output_channels",isNullable:!1},{type:"arr_str",name:"audio_voices",isNullable:!1}]},cmpl_req:{name:"cmpl_req",structName:"glue_msg_completion_req",className:"GlueMsgCompletionReq",fields:[{type:"bool",name:"is_chat",isNullable:!1},{type:"bool",name:"is_asr",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},cmpl_res:{name:"cmpl_res",structName:"glue_msg_completion_res",className:"GlueMsgCompletionRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},embd_req:{name:"embd_req",structName:"glue_msg_embedding_req",className:"GlueMsgEmbeddingReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},embd_res:{name:"embd_res",structName:"glue_msg_embedding_res",className:"GlueMsgEmbeddingRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rrnk_req:{name:"rrnk_req",structName:"glue_msg_rerank_req",className:"GlueMsgRerankReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rrnk_res:{name:"rrnk_res",structName:"glue_msg_rerank_res",className:"GlueMsgRerankRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},sys1_req:{name:"sys1_req",structName:"glue_msg_systemone_req",className:"GlueMsgSystemoneReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},sys1_res:{name:"sys1_res",structName:"glue_msg_systemone_res",className:"GlueMsgSystemoneRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},tts__req:{name:"tts__req",structName:"glue_msg_tts_req",className:"GlueMsgTtsReq",fields:[{type:"str",name:"data_json",isNullable:!1},{type:"arr_raw",name:"files",isNullable:!1}]},tts__res:{name:"tts__res",structName:"glue_msg_tts_res",className:"GlueMsgTtsRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtst_req:{name:"rtst_req",structName:"glue_msg_realtime_start_req",className:"GlueMsgRealtimeStartReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},rtst_res:{name:"rtst_res",structName:"glue_msg_realtime_start_res",className:"GlueMsgRealtimeStartRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"req_id",isNullable:!1}]},rtsd_req:{name:"rtsd_req",structName:"glue_msg_realtime_send_req",className:"GlueMsgRealtimeSendReq",fields:[{type:"int",name:"req_id",isNullable:!1},{type:"str",name:"data_json",isNullable:!1}]},rtsd_res:{name:"rtsd_res",structName:"glue_msg_realtime_send_res",className:"GlueMsgRealtimeSendRes",fields:[{type:"bool",name:"success",isNullable:!1}]},gres_req:{name:"gres_req",structName:"glue_msg_get_result_req",className:"GlueMsgGetResultReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},gres_res:{name:"gres_res",structName:"glue_msg_get_result_res",className:"GlueMsgGetResultRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"bool",name:"has_more",isNullable:!1},{type:"bool",name:"is_error",isNullable:!1},{type:"str",name:"data_json",isNullable:!1},{type:"raw",name:"data_raw",isNullable:!1}]},cncl_req:{name:"cncl_req",structName:"glue_msg_cancel_req",className:"GlueMsgCancelReq",fields:[{type:"int",name:"req_id",isNullable:!1}]},cncl_res:{name:"cncl_res",structName:"glue_msg_cancel_res",className:"GlueMsgCancelRes",fields:[{type:"bool",name:"success",isNullable:!1}]},slsv_req:{name:"slsv_req",structName:"glue_msg_slot_save_req",className:"GlueMsgSlotSaveReq",fields:[{type:"int",name:"id_slot",isNullable:!1}]},slsv_res:{name:"slsv_res",structName:"glue_msg_slot_save_res",className:"GlueMsgSlotSaveRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_req:{name:"slrs_req",structName:"glue_msg_slot_restore_req",className:"GlueMsgSlotRestoreReq",fields:[{type:"int",name:"id_slot",isNullable:!1},{type:"raw",name:"data",isNullable:!1}]},slrs_res:{name:"slrs_res",structName:"glue_msg_slot_restore_res",className:"GlueMsgSlotRestoreRes",fields:[{type:"bool",name:"success",isNullable:!1},{type:"str",name:"message",isNullable:!1},{type:"int",name:"n_tokens",isNullable:!1}]},tokn_req:{name:"tokn_req",structName:"glue_msg_tokenize_req",className:"GlueMsgTokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},tokn_res:{name:"tokn_res",structName:"glue_msg_tokenize_res",className:"GlueMsgTokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_req:{name:"dtkn_req",structName:"glue_msg_detokenize_req",className:"GlueMsgDetokenizeReq",fields:[{type:"str",name:"data_json",isNullable:!1}]},dtkn_res:{name:"dtkn_res",structName:"glue_msg_detokenize_res",className:"GlueMsgDetokenizeRes",fields:[{type:"str",name:"data_json",isNullable:!1}]},tbop_req:{name:"tbop_req",structName:"glue_msg_test_backend_ops_req",className:"GlueMsgTestBackendOpsReq",fields:[{type:"arr_str",name:"args",isNullable:!1}]},tbop_res:{name:"tbop_res",structName:"glue_msg_test_backend_ops_res",className:"GlueMsgTestBackendOpsRes",fields:[{type:"int",name:"retcode",isNullable:!1},{type:"bool",name:"success",isNullable:!1}]}},ne=new Uint8Array([71,76,85,69]),Ie=0,Gt=1,Ht=2,jt=3,$t=4,Vt=5,Jt=6,Yt=7,Kt=8,Qt=9,Xt=10,ft={str:$t,int:Ht,float:jt,bool:Gt,raw:Vt,arr_str:Qt,arr_int:Yt,arr_float:Kt,arr_bool:Jt,arr_raw:Xt,null:Ie};function Zt(t){let e=0,r=new DataView(t.buffer),n=()=>{let _=r.getUint32(e,!0);return e+=4,_},s=()=>{let _=r.getInt32(e,!0);return e+=4,_},a=()=>{let _=r.getFloat32(e,!0);return e+=4,_},o=()=>n()!==0,i=_=>{let A=_??n(),N=new TextDecoder().decode(t.slice(e,e+A));return e+=A,N},l=()=>{let _=n(),A=t.slice(e,e+_);return e+=_,A},c=_=>{let A=n(),N=new Array(A);for(let T=0;T<A;T++)N[T]=_();return N},u=()=>null,h=_=>{switch(_.type){case"str":return i();case"int":return s();case"float":return a();case"bool":return o();case"raw":return l();case"arr_str":return c(i);case"arr_int":return c(s);case"arr_float":return c(a);case"arr_bool":return c(o);case"arr_raw":return c(l);case"null":return u()}},y=t[0]===ne[0]&&t[1]===ne[1]&&t[2]===ne[2]&&t[3]===ne[3];if(e+=4,!y)throw new Error("Invalid magic number");if(n()!==ut)throw new Error("Invalid version number");let f=i(8),p=ht[f];if(!p)throw new Error(`Unknown message name: ${f}`);let x={_name:f};for(let _ of p.fields){let A=n();if(A===Ie){if(!_.isNullable)throw new Error(`${f}: Expect field ${_.name} to be non-nullable`);x[_.name]=null;continue}if(A!==ft[_.type])throw new Error(`${f}: Expect field ${_.name} to have type ${_.type}`);x[_.name]=h(_)}return x}function en(t){let e=ht[t._name];if(!e)throw new Error(`Unknown message name: ${t._name}`);let r=[],n=f=>{let p=new ArrayBuffer(4);new DataView(p).setUint32(0,f,!0),r.push(new Uint8Array(p))},s=f=>{let p=new ArrayBuffer(4);new DataView(p).setInt32(0,f,!0),r.push(new Uint8Array(p))},a=f=>{let p=new ArrayBuffer(4);new DataView(p).setFloat32(0,f,!0),r.push(new Uint8Array(p))},o=f=>{n(f?1:0)},i=f=>{let p=new TextEncoder().encode(f);n(p.byteLength),r.push(p)},l=f=>{n(f.byteLength),r.push(f)},c=(f,p)=>{n(f.length);for(let x of f)p(x)},u=()=>{};r.push(ne),n(ut);{let f=new TextEncoder().encode(t._name);r.push(f)}for(let f of e.fields){let p=t[f.name];if(!f.isNullable&&p==null)throw new Error(`${t._name}: Expect field ${f.name} to be non-nullable`);if(p==null){n(Ie);continue}switch(n(ft[f.type]),f.type){case"str":i(p);break;case"int":s(p);break;case"float":a(p);break;case"bool":o(p);break;case"raw":l(p);break;case"arr_str":c(p,i);break;case"arr_int":c(p,s);break;case"arr_float":c(p,a);break;case"arr_bool":c(p,o);break;case"arr_raw":c(p,l);break;case"null":u();break}}let h=r.reduce((f,p)=>f+p.byteLength,0),y=new Uint8Array(h),g=0;for(let f of r)y.set(f,g),g+=f.byteLength;return y}var On=new TextDecoder,De=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,Be=t=>{let e=t.match(De);return e?{baseURL:t.replace(De,""),current:parseInt(e[1]),total:parseInt(e[2])}:{baseURL:t,current:1,total:1}},tn=t=>{t.every(r=>!!r.name)&&t.length>1&&t.sort((n,s)=>{let a=Be(n.name),o=Be(s.name);return a.current-o.current})},nn=t=>new Promise(e=>setTimeout(e,t)),Oe=t=>typeof document>"u"?new URL(t,self.location.href).href:new URL(t,document.baseURI).href,We=(t,e)=>Array(Math.max(e-String(t).length+1,0)).join("0")+t,_e=t=>t.reduce((e,r)=>e+r,0),de=t=>!!t?.startsWith,mt="mmproj.gguf",pt="draft.gguf",qe=t=>d(void 0,null,function*(){let e;try{e=yield Wt(t)}catch{return{role:"model"}}if(e.arch==="clip")return{role:"mmproj"};if(e.type==="adapter")return{role:"lora"};if(e.arch==="dflash")return{role:"draft",spec_type:"draft-dflash"};if(e.arch==="eagle3")return{role:"draft",spec_type:"draft-eagle3"};if(e.splitCount<=1){let r=new Set,n=new Set;for(let s of e.tensorNames){let a=s.match(/^blk\.(\d+)\.(nextn\.)?/);a&&(r.add(a[1]),a[2]&&n.add(a[1]))}if(n.size>0&&[...r].every(s=>n.has(s)))return{role:"draft",spec_type:"draft-mtp"}}return{role:"model"}}),rn=(t,e,...r)=>d(void 0,[t,e,...r],function*(n,s,a=[]){let o=[],i=null,l=null,c=[...a],u=(x,_)=>{if(l)throw new Error("More than one speculative draft model is given");l={blob:x,spec_type:_}};if(s){let x=yield qe(s);u(s,x.role==="draft"?x.spec_type:"draft-simple")}for(let x of n){let _=yield qe(x);if(_.role==="mmproj"){if(i)throw new Error("More than one mmproj file is given");i=x}else _.role==="lora"?c.push(x):_.role==="draft"?u(x,_.spec_type):o.push(x)}if(o.length===0)throw new Error("No model file is given");o.length===1&&o.splice(0,1,...yield zt(o[0])),tn(o);let h=o.map((x,_)=>({blob:x,name:`model-${We(_+1,5)}-of-${We(o.length,5)}.gguf`})),y=i?{blob:i,name:mt}:null,g=l,f=g?{blob:g.blob,name:pt,spec_type:g.spec_type}:null,p=c.map((x,_)=>({blob:x,name:`lora-${_+1}.gguf`}));return{llm:h,mmproj:y,draft:f,loras:p,all:[...h,...y?[y]:[],...f?[{blob:f.blob,name:f.name}]:[],...p]}}),ze=()=>(t=>d(void 0,null,function*(){try{return typeof MessageChannel<"u"&&new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)),WebAssembly.validate(t)}catch{return!1}}))(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,5,4,1,3,1,1,10,11,1,9,0,65,0,254,16,2,0,26,11])),sn=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,2,1,0,10,8,1,6,0,6,64,25,11,11]))}),an=()=>d(void 0,null,function*(){return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))}),ce=()=>!!WebAssembly.Suspending,Ge=()=>!!navigator.gpu,gt=()=>WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,0,253,15,65,0,253,15,253,128,2,11])),on=()=>d(void 0,null,function*(){if(!(yield sn()))throw new Error("WebAssembly runtime does not support exception handling");if(!(yield an()))throw new Error("WebAssembly runtime does not support SIMD")}),be=()=>!!navigator.userAgent.match(/Firefox\/([0-9\.]+)(?:\s|$)/),ln=/^.*\.gguf(?:\?.*)?$/,cn=t=>ln.test(t),_t=()=>!!navigator.userAgent.match(/Version\/([0-9\._]+).*Mobile.*Safari.*/),bt=t=>{let e=URL.createObjectURL(de(t)?new Blob([t],{type:"text/javascript"}):t);return new Worker(e,{type:"module"})},dn=t=>(...e)=>{let r=[],n,s;return r.push(new Promise((a,o)=>{n=a,s=o})),t(...e,(a,o,i)=>{if(i){s(i);return}n([a,o]),r.push(new Promise((l,c)=>{n=l,s=c}))}),(function(){return Ue(this,null,function*(){let a;for(let o=0,i=!1;!i;o++)[a,i]=yield new K(r[o]),delete r[o],a!==void 0&&(yield a)})})()},ie=t=>ce()||t,un=()=>!ce()||!gt(),He=16,je={autoMinSize:2.5*1024*1024*1024,mainMemMax:3584},ye="b12637-0b51bb2",hn=`// Start the main llama.cpp
let wllamaMalloc;
let wllamaStart;
let wllamaAction;
let wllamaExit;
let wllamaDebug;
let wllamaRpcServe;

let Module = null;
let lastStack = '';
let isAborted = false;
let hasMultithread = false;

//////////////////////////////////////////////////////////////
// UTILS
//////////////////////////////////////////////////////////////

// send message back to main thread
const msg = (data, transfer) => postMessage(data, transfer);

// Convert CPP log into JS log
const cppLogToJSLog = (line) => {
  const matched = line.match(/@@(DEBUG|INFO|WARN|ERROR)@@(.*)/);
  return !!matched
    ? {
        level: (matched[1] === 'INFO' ? 'debug' : matched[1]).toLowerCase(),
        text: matched[2],
      }
    : { level: 'log', text: line };
};

const getHeapU8 = () => {
  const buffer = Module.wasmMemory.buffer;
  return new Uint8Array(buffer);
};

// Get module config that forwards stdout/err to main thread
const getWModuleConfig = (_argMainScriptBlob, wasmModule) => {
  var pathConfig = RUN_OPTIONS.pathConfig;
  var pthreadPoolSize = RUN_OPTIONS.nbThread;
  var argMainScriptBlob = _argMainScriptBlob;

  hasMultithread = pthreadPoolSize > 1;

  msg({
    verb: 'console.debug',
    args: [
      \`Multithread enabled: \${hasMultithread}, pthreadPoolSize: \${pthreadPoolSize}\`,
    ],
  });

  if (!pathConfig['wllama.wasm']) {
    throw new Error('"wllama.wasm" is missing in pathConfig');
  }
  return {
    noInitialRun: true,
    // wasm is compiled by main thread; onSuccess needs the module to share it with pthreads
    instantiateWasm: function (imports, onSuccess) {
      WebAssembly.instantiate(wasmModule, imports)
        .then((instance) => onSuccess(instance, wasmModule))
        .catch(handleError);
      return {};
    },
    print: function (text) {
      if (arguments.length > 1)
        text = Array.prototype.slice.call(arguments).join(' ');
      msg({ verb: 'console.log', args: [text] });
    },
    printErr: function (text) {
      if (arguments.length > 1)
        text = Array.prototype.slice.call(arguments).join(' ');
      if (text.startsWith('@@STACK@@')) {
        lastStack = text.slice('@@STACK@@'.length);
        return;
      }
      const logLine = cppLogToJSLog(text);
      msg({ verb: 'console.' + logLine.level, args: [logLine.text] });
    },
    locateFile: function (filename, basePath) {
      const p = pathConfig[filename];
      const truncate = (str) =>
        str.length > 128 ? \`\${str.substr(0, 128)}...\` : str;
      if (filename.match(/wllama\\.worker\\.js/)) {
        msg({
          verb: 'console.error',
          args: [
            '"wllama.worker.js" is removed from v2.2.1. Hint: make sure to clear browser\\'s cache.',
          ],
        });
      } else {
        msg({
          verb: 'console.debug',
          args: [\`Loading "\${filename}" from "\${truncate(p)}"\`],
        });
        return p;
      }
    },
    mainScriptUrlOrBlob: hasMultithread
      ? argMainScriptBlob
      : 'throw new Error("Multithreading is not enabled")',
    pthreadPoolSize: hasMultithread ? pthreadPoolSize : 0,
    wasmMemory: hasMultithread ? getWasmMemory() : null,
    onAbort: function (reason) {
      isAborted = true;
      rpcFailAll();
      // the reason can be an Error (for example a failed wasm instantiate)
      const message = reason?.message ?? String(reason);
      msg({ verb: 'signal.abort', args: ['abort', message, lastStack, null] });
    },
    onExit: function (code) {
      isAborted = true;
      const callstack = new Error().stack.toString();
      msg({
        verb: 'signal.abort',
        args: ['abort', 'exit(' + code + ')', callstack, null],
      });
    },
  };
};

// Get the memory to be used by wasm. (Only used in multi-thread mode)
// Because we have a weird OOM issue on iOS, we need to try some values
// See: https://github.com/emscripten-core/emscripten/issues/19144
//      https://github.com/godotengine/godot/issues/70621
const getWasmMemory = () => {
  let minBytes = 128 * 1024 * 1024;
  let maxBytes = 4096 * 1024 * 1024;
  let stepBytes = 128 * 1024 * 1024;
  while (maxBytes > minBytes) {
    try {
      const wasmMemory = new WebAssembly.Memory({
        initial: minBytes / 65536,
        maximum: maxBytes / 65536,
        shared: true,
      });
      return wasmMemory;
    } catch (e) {
      maxBytes -= stepBytes;
      continue; // retry
    }
  }
  throw new Error('Cannot allocate WebAssembly.Memory');
};

//////////////////////////////////////////////////////////////
// HEAPFS PATCH
//////////////////////////////////////////////////////////////

/**
 * By default, emscripten uses memfs. The way it works is by
 * allocating new Uint8Array in javascript heap. This is not good
 * because it requires files to be copied to wasm heap each time
 * a file is read.
 *
 * HeapFS is an alternative, which resolves this problem by
 * allocating space for file directly inside wasm heap. This
 * allows us to mmap without doing any copy.
 *
 * For llama.cpp, this is great because we use MAP_SHARED
 *
 * Ref: https://github.com/ngxson/wllama/pull/39
 * Ref: https://github.com/emscripten-core/emscripten/blob/main/src/library_memfs.js
 */

const fsNameToFile = {}; // map Name => File
const fsIdToFile = {}; // map ID => File
let currFileId = 0;

// Patch and redirect memfs calls to wllama
const patchHeapFS = () => {
  const m = Module;
  // save functions
  m.MEMFS.stream_ops._read = m.MEMFS.stream_ops.read;
  m.MEMFS.stream_ops._write = m.MEMFS.stream_ops.write;
  m.MEMFS.stream_ops._llseek = m.MEMFS.stream_ops.llseek;
  m.MEMFS.stream_ops._allocate = m.MEMFS.stream_ops.allocate;
  m.MEMFS.stream_ops._mmap = m.MEMFS.stream_ops.mmap;
  m.MEMFS.stream_ops._msync = m.MEMFS.stream_ops.msync;

  const patchStream = (stream) => {
    const name = stream.node.name;
    if (fsNameToFile[name]) {
      const f = fsNameToFile[name];
      const ptr = Number(f.ptr);
      stream.node.contents = getHeapU8().subarray(ptr, ptr + f.size);
      stream.node.usedBytes = f.size;
    }
  };

  // replace "read" functions
  m.MEMFS.stream_ops.read = function (
    stream,
    buffer,
    offset,
    length,
    position
  ) {
    patchStream(stream);
    return m.MEMFS.stream_ops._read(stream, buffer, offset, length, position);
  };
  m.MEMFS.ops_table.file.stream.read = m.MEMFS.stream_ops.read;

  // replace "llseek" functions
  m.MEMFS.stream_ops.llseek = function (stream, offset, whence) {
    patchStream(stream);
    return m.MEMFS.stream_ops._llseek(stream, offset, whence);
  };
  m.MEMFS.ops_table.file.stream.llseek = m.MEMFS.stream_ops.llseek;

  // replace "mmap" functions
  m.MEMFS.stream_ops.mmap = function (stream, length, position, prot, flags) {
    patchStream(stream);
    const name = stream.node.name;
    if (fsNameToFile[name]) {
      const f = fsNameToFile[name];
      const mmapPtr = f.ptr + position;
      return {
        ptr: mmapPtr,
        allocated: false,
      };
    } else {
      return m.MEMFS.stream_ops._mmap(stream, length, position, prot, flags);
    }
  };
  m.MEMFS.ops_table.file.stream.mmap = m.MEMFS.stream_ops.mmap;

  // mount FS
  m.FS.mkdir('/models');
  m.FS.mount(m.MEMFS, { root: '.' }, '/models');
};

// Allocate a new file in wllama heapfs, returns file ID
const heapfsAlloc = (name, size, allocBuffer) => {
  if (size < 1) {
    throw new Error('File size must be bigger than 0');
  }
  const m = Module;
  // >>> 0: a wasm32 pointer above 2GB arrives as a negative number
  const ptr = allocBuffer ? m.mmapAlloc(size) >>> 0 : 0;
  const file = {
    ptr: ptr,
    size: size,
    id: currFileId++,
  };
  fsIdToFile[file.id] = file;
  fsNameToFile[name] = file;
  return file.id;
};

// Add new file to wllama heapfs, return number of written bytes
const heapfsWrite = (id, buffer, offset) => {
  if (fsIdToFile[id]) {
    const { ptr, size } = fsIdToFile[id];
    const afterWriteByte = offset + buffer.byteLength;
    if (afterWriteByte > size) {
      throw new Error(
        \`File ID \${id} write out of bound, afterWriteByte = \${afterWriteByte} while size = \${size}\`
      );
    }
    getHeapU8().set(buffer, Number(ptr) + offset);
    return buffer.byteLength;
  } else {
    throw new Error(\`File ID \${id} not found in heapfs\`);
  }
};

//////////////////////////////////////////////////////////////
// ASYNC FILE READ
//////////////////////////////////////////////////////////////

let isAwaitReading = false;
let pendingReadPromise = null;
let pendingReadResolve = null;
let pendingReadReject = null;

const _stripModelsPrefix = (path) => path.replace(/^\\/?models\\//, '');

// reads are split in chunks of READ_CHUNK at most (postMessage cannot send an ArrayBuffer bigger than 2GB).
// Each chunk is a new ArrayBuffer, garbage once copied to the heap: small chunks keep that garbage small while loading.
// llama.cpp uploads the weights to the GPU and to rpc workers in reads of 1MB, one round trip to the main thread each,
// so sequential reads get a read-ahead that grows (8 times the read, then 4 times more each time) up to READ_CHUNK; other reads (small tensors, the loader jumps between them) get only what they ask for
const READ_CHUNK = 32 * 1024 * 1024;
let readAhead = null; // { name, offset, bytes }: the rest of the last chunk
let seqName = null; // the next sequential read is name at seqNext
let seqNext = -1;
let seqWindow = 0;

// Files of the OPFS cache are read with a sync access handle, straight into the heap: no Blob, no round trip to the main thread
// (12-25x faster on Android). It is opened when needed and closed after each wasm call, so the cache can change the file in between
const opfsFiles = {}; // name -> { path (in OPFS), size, access, failed }

// returns the number of bytes read, or -1 to read the Blob instead
const opfsRead = async (name, offset, req_size, out_ptr) => {
  const f = opfsFiles[name];
  if (!f || f.failed) return -1;
  try {
    if (!f.access) {
      let dir = await navigator.storage.getDirectory();
      for (const d of f.path.slice(0, -1))
        dir = await dir.getDirectoryHandle(d);
      const handle = await dir.getFileHandle(f.path[f.path.length - 1]);
      f.access = await handle.createSyncAccessHandle({ mode: 'read-only' });
      if (f.access.getSize() !== f.size) {
        throw new Error('the file in the cache changed');
      }
      if (!f.used) {
        f.used = true;
        msg({
          verb: 'console.debug',
          args: [\`Reading \${name} with an OPFS sync access handle\`],
        });
      }
    }
    return f.access.read(getHeapU8().subarray(out_ptr, out_ptr + req_size), {
      at: offset,
    });
  } catch (err) {
    // for example: another tab has the file open, or the browser does not have sync access handles
    f.failed = true;
    msg({
      verb: 'console.warn',
      args: [
        \`Cannot read \${name} with an OPFS sync access handle, reading the Blob instead: \${err}\`,
      ],
    });
    return -1;
  }
};

const opfsCloseAll = () => {
  for (const f of Object.values(opfsFiles)) {
    if (f.access) {
      try {
        f.access.close();
      } catch {}
      f.access = null;
    }
  }
};

// Called from EM_ASYNC_JS stub in cpp/wllama-patch.cpp (path is already a JS string)
const _wllama_js_file_read = async (path, offset, req_size, out_ptr) => {
  const name = _stripModelsPrefix(path);
  const n = await opfsRead(name, offset, req_size, out_ptr);
  if (n >= 0) return n;
  let total = 0;
  while (total < req_size) {
    const pos = offset + total;
    const left = req_size - total;
    const ra = readAhead;
    if (
      ra &&
      ra.name === name &&
      pos >= ra.offset &&
      pos < ra.offset + ra.bytes.length
    ) {
      const start = pos - ra.offset;
      const n = Math.min(left, ra.bytes.length - start);
      getHeapU8().set(ra.bytes.subarray(start, start + n), out_ptr + total);
      total += n;
      seqName = name;
      seqNext = pos + n;
      continue;
    }
    const sequential = name === seqName && pos === seqNext;
    seqWindow = sequential ? Math.max(seqWindow * 4, left * 8) : 0;
    const size = Math.min(READ_CHUNK, Math.max(left, seqWindow));
    const bytes = await readFileBytes(name, pos, size);
    const n = Math.min(left, bytes.length);
    getHeapU8().set(bytes.subarray(0, n), out_ptr + total);
    total += n;
    readAhead = bytes.length > n ? { name, offset: pos, bytes } : null;
    seqName = name;
    seqNext = pos + n;
    if (n < left && bytes.length < size) break; // end of file
  }
  return total;
};

const readFileBytes = async (name, offset, req_size) => {
  pendingReadPromise = new Promise((res, rej) => {
    pendingReadResolve = res;
    pendingReadReject = rej;
  });
  isAwaitReading = true;

  postMessage({ verb: 'fs.read_req', args: [name, offset, req_size] });

  let data;
  try {
    data = await pendingReadPromise;
  } finally {
    isAwaitReading = false;
    pendingReadPromise = null; // do not keep the read buffer alive
    pendingReadResolve = null;
    pendingReadReject = null;
  }
  return new Uint8Array(data);
};

//////////////////////////////////////////////////////////////
// MAIN CODE
//////////////////////////////////////////////////////////////

const callWrapper = (name, ret, args, isAsync) => {
  const fn = Module.cwrap(
    name,
    ret,
    args,
    isAsync ? { async: true } : undefined
  );
  return async (action, req) => {
    // console.log(\`Calling \${name} with action:\`, action, 'and req:', req);
    let result;
    try {
      if (args.length === 2) {
        result = isAsync ? await fn(action, req) : fn(action, req);
      } else {
        result = fn();
      }
    } catch (ex) {
      console.error(ex);
      throw ex;
    }
    return result;
  };
};

// re-entering the wasm while a call is suspended (JSPI / asyncify) corrupts its state, so only one call runs at a time and the rest wait in the queue
let wasmCallBusy = false;
const wasmCallQueue = [];

const runWasmCall = async (callbackId, fn) => {
  if (isAborted) {
    // the wasm is dead, fail fast instead of calling into it
    msg({ callbackId, err: 'wllama has crashed, please reload the module' });
    return;
  }
  if (wasmCallBusy) {
    wasmCallQueue.push({ callbackId, fn });
    return;
  }
  wasmCallBusy = true;
  try {
    await fn();
  } finally {
    opfsCloseAll();
    wasmCallBusy = false;
    if (isAborted) {
      // do not touch the wasm again after it aborted; the main thread already rejected the queued tasks
      wasmCallQueue.length = 0;
    } else {
      const next = wasmCallQueue.shift();
      if (next) runWasmCall(next.callbackId, next.fn);
    }
  }
};

const runAction = async (data) => {
  const { args, callbackId } = data;
  const argAction = args[0];
  const argEncodedMsg = args[1];
  try {
    // >>> 0: a wasm32 pointer above 2GB arrives as a negative number
    const inputPtr = (await wllamaMalloc(argEncodedMsg.byteLength, 0)) >>> 0;
    // copy data to wasm heap
    const inputBuffer = new Uint8Array(
      getHeapU8().buffer,
      Number(inputPtr),
      argEncodedMsg.byteLength
    );
    inputBuffer.set(argEncodedMsg, 0);
    const outputPtr = (await wllamaAction(argAction, inputPtr)) >>> 0;
    if (!Number(outputPtr)) {
      msg({
        callbackId,
        err: \`Action "\${argAction}" failed, see the native log\`,
      });
      return;
    }
    // length of output buffer is written at the first 4 bytes of input buffer
    const outputLen = new Uint32Array(
      getHeapU8().buffer,
      Number(inputPtr),
      1
    )[0];
    // copy the output buffer to JS heap
    const outputBuffer = new Uint8Array(outputLen);
    const outputSrcView = new Uint8Array(
      getHeapU8().buffer,
      Number(outputPtr),
      outputLen
    );
    outputBuffer.set(outputSrcView, 0); // copy it
    msg({ callbackId, result: outputBuffer }, [outputBuffer.buffer]);
  } catch (err) {
    handleError(err);
  }
};

function handleError(err) {
  // If WASM already aborted, onAbort already sent signal.abort; skip to avoid
  // re-reporting the resulting WebAssembly.RuntimeError as a JS exception.
  if (isAborted) return;

  const message = err ? err.message || String(err) : 'Unknown error';
  const stack = err ? err.stack || String(err) : '';
  msg({
    verb: 'signal.abort',
    args: ['exception', message, stack, err],
  });
}

onmessage = async (e) => {
  if (!e.data) return;
  const { verb, args, callbackId } = e.data;

  // fs.read_res arrives while wasm is JSPI-suspended; resolve the pending promise.
  if (verb === 'fs.read_res') {
    if (pendingReadResolve) {
      pendingReadResolve(args[0]);
    }
    return;
  }

  // Guard: while awaiting a file read, reject any other incoming task.
  if (isAwaitReading) {
    if (callbackId) {
      msg({
        callbackId,
        err: 'Worker is suspended waiting for file data (JSPI)',
      });
    }
    return;
  }

  if (!callbackId) {
    msg({ verb: 'console.error', args: ['callbackId is required', e.data] });
    return;
  }

  if (verb === 'module.init') {
    const argMainScriptBlob = args[0];
    const argUseAsyncFile = args[1];
    const argWasmModule = args[2];
    const argRpc = args[3]; // { env, channels } of the rpc workers
    try {
      Module = getWModuleConfig(argMainScriptBlob, argWasmModule);
      if (argRpc) {
        rpcSetChannels(argRpc.channels);
        // ggml-rpc does its I/O in a thread per server: send the channels to the pthread workers, and add one thread per server (the exception to the pool size rule, see README-dev.md)
        const BaseWorker = self.Worker;
        self.Worker = class extends BaseWorker {
          constructor(...a) {
            super(...a);
            this.postMessage({ cmd: 'wllamaRpc', channels: argRpc.channels });
          }
        };
        if (Module.pthreadPoolSize) {
          Module.pthreadPoolSize += argRpc.channels.length;
        }
      }
      Module.preRun = () => {
        if (argUseAsyncFile) {
          Module.ENV['USE_ASYNC_FILE'] = '1';
        }
        Object.assign(Module.ENV, argRpc?.env ?? {});
      };
      Module.onRuntimeInitialized = () => {
        // async call once module is ready
        // init FS
        patchHeapFS();
        // init cwrap
        const pointer = 'number';
        // TODO: note sure why emscripten cannot bind if there is only 1 argument
        wllamaMalloc = callWrapper('wllama_malloc', pointer, [
          'number',
          pointer,
        ]);
        wllamaStart = callWrapper('wllama_start', 'string', [], true);
        wllamaAction = callWrapper(
          'wllama_action',
          pointer,
          ['string', pointer],
          true
        );
        wllamaExit = callWrapper('wllama_exit', 'string', []);
        wllamaDebug = callWrapper('wllama_debug', 'string', []);
        wllamaRpcServe = Module.cwrap(
          'wllama_rpc_serve',
          null,
          ['number', 'number'],
          { async: true }
        );
        msg({ callbackId, result: null });
      };
      wModuleInit();
    } catch (err) {
      handleError(err);
    }
    return;
  }

  if (verb === 'fs.alloc') {
    const argFilename = args[0];
    const argSize = args[1];
    const argAllocBuffer = args[2];
    if (args[3]) {
      opfsFiles[argFilename] = {
        path: args[3],
        size: argSize,
        access: null,
        failed: false,
      };
    }
    try {
      // create blank file
      const emptyBuffer = new ArrayBuffer(0);
      Module['FS_createDataFile'](
        '/models',
        argFilename,
        emptyBuffer,
        true,
        true,
        true
      );
      // alloc data on heap
      const fileId = heapfsAlloc(argFilename, argSize, argAllocBuffer);
      msg({ callbackId, result: { fileId } });
    } catch (err) {
      handleError(err);
    }
    return;
  }

  if (verb === 'fs.write') {
    const argFileId = args[0];
    const argBuffer = args[1];
    const argOffset = args[2];
    try {
      const writtenBytes = heapfsWrite(argFileId, argBuffer, argOffset);
      msg({ callbackId, result: { writtenBytes } });
    } catch (err) {
      handleError(err);
    }
    return;
  }

  // rpc worker: serve the CPU backend to the main wasm, this call never returns
  if (verb === 'rpc.serve') {
    const [port, nThreads] = args;
    msg({ callbackId, result: null });
    wllamaRpcServe(port, nThreads).catch((err) => {
      rpcFailAll();
      handleError(err);
    });
    return;
  }

  if (verb === 'wllama.start') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaStart();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }

  if (verb === 'wllama.action') {
    await runWasmCall(callbackId, () => runAction(e.data));
    return;
  }

  if (verb === 'wllama.exit') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaExit();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }

  if (verb === 'wllama.debug') {
    await runWasmCall(callbackId, async () => {
      try {
        const result = await wllamaDebug();
        msg({ callbackId, result });
      } catch (err) {
        handleError(err);
      }
    });
    return;
  }
};
`,fn=`let accessHandle;
let fileHandler;
let writePos = 0;
let abortController = new AbortController();

// keep the first \`offset\` bytes, the next writes go after them
async function openFile(filename, offset = 0) {
  const opfsRoot = await navigator.storage.getDirectory();
  const cacheDir = await opfsRoot.getDirectoryHandle('cache', { create: true });
  fileHandler = await cacheDir.getFileHandle(filename, { create: true });
  accessHandle = await fileHandler.createSyncAccessHandle();
  accessHandle.truncate(offset);
  writePos = offset;
}

async function writeFile(buf) {
  await writeFileAt(buf, writePos);
  writePos += buf.byteLength;
}

async function writeFileAt(buf, pos) {
  let n;
  try {
    n = accessHandle.write(buf, { at: pos });
  } catch (e) {
    // iOS Safari can close the handle in the middle of a download, open a new one and try once more
    if (e?.name !== 'InvalidStateError') throw e;
    accessHandle = await fileHandler.createSyncAccessHandle();
    n = accessHandle.write(buf, { at: pos });
  }
  // Chrome stops a file at 2000MB in an incognito window, the write returns a wrong count instead of throwing
  if (n !== buf.byteLength) {
    throw new DOMException(
      \`Cannot write past \${pos} bytes, the storage is full\`,
      'QuotaExceededError'
    );
  }
}

async function closeFile() {
  accessHandle.flush();
  accessHandle.close();
}

async function writeTextFile(filename, str) {
  await openFile(filename);
  await writeFile(new TextEncoder().encode(str));
  await closeFile();
}

const throttled = (func, delay) => {
  let lastRun = 0;
  return (...args) => {
    const now = Date.now();
    if (now - lastRun > delay) {
      lastRun = now;
      func.apply(null, args);
    }
  };
};

const assertNonNull = (val) => {
  if (val === null || val === undefined) {
    throw new Error('OPFS Worker: Assertion failed');
  }
};

// respond to main thread
const resOK = () => postMessage({ ok: true });
const resProgress = (loaded, total) =>
  postMessage({ progress: { loaded, total } });
const resErr = (err) => postMessage({ err });

onmessage = async (e) => {
  try {
    if (!e.data) return;

    /**
     * @param {Object} e.data
     *
     * Fine-control FS actions:
     * - { action: 'open', filename: 'string', offset: number }
     * - { action: 'write', buf: ArrayBuffer }
     * - { action: 'close' }
     *
     * Simple write API:
     * - { action: 'write-simple', filename: 'string', buf: ArrayBuffer }
     *
     * Download API:
     * - { action: 'download', url: 'string', filename: 'string', options: Object, metadataFileName: 'string' }
     * - { action: 'download-abort' }
     */
    const {
      action,
      filename,
      buf,
      url,
      options,
      metadataFileName,
      metadataAdditional,
    } = e.data;

    if (action === 'open') {
      assertNonNull(filename);
      await openFile(filename, e.data.offset ?? 0);
      return resOK();
    } else if (action === 'write') {
      assertNonNull(buf);
      await writeFile(buf);
      return resOK();
    } else if (action === 'write-at') {
      assertNonNull(buf);
      await writeFileAt(buf, e.data.pos);
      return resOK();
    } else if (action === 'close') {
      await closeFile();
      return resOK();
    } else if (action === 'write-simple') {
      assertNonNull(filename);
      assertNonNull(buf);
      await openFile(filename);
      await writeFile(buf);
      await closeFile();
      return resOK();
    } else if (action === 'download') {
      assertNonNull(url);
      assertNonNull(filename);
      assertNonNull(metadataFileName);
      assertNonNull(options);
      assertNonNull(options.aborted);
      abortController = new AbortController();
      if (options.aborted) abortController.abort();
      const response = await fetch(url, {
        ...options,
        signal: abortController.signal,
      });
      const contentLength = response.headers.get('content-length');
      const etag = (response.headers.get('etag') || '').replace(
        /[^A-Za-z0-9]/g,
        ''
      );
      const total = parseInt(contentLength, 10);
      const reader = response.body.getReader();
      await openFile(filename);
      let loaded = 0;
      const throttledProgress = throttled(resProgress, 100);
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        loaded += value.byteLength;
        await writeFile(value);
        throttledProgress(loaded, total);
      }
      resProgress(total, total); // 100% done
      await closeFile();
      // make sure this is in-sync with CacheEntryMetadata
      await writeTextFile(
        metadataFileName,
        JSON.stringify({
          originalURL: url,
          originalSize: total,
          etag,
          ...metadataAdditional,
        })
      );
      return resOK();
    } else if (action === 'download-abort') {
      if (abortController) {
        abortController.abort();
      }
      return;
    }

    throw new Error('OPFS Worker: Invalid action', e.data);
  } catch (err) {
    return resErr(err);
  }
};
`,mn=`// Firefox resolves WebGPU promises (onSubmittedWorkDone, mapAsync) only on a 100 ms timer: https://bugzilla.mozilla.org/show_bug.cgi?id=1870699
// A read back of a WebGPU canvas makes Firefox poll the device at once, and the poll also resolves our pending promises.
// So after each wait starts, we draw a 1x1 WebGPU canvas into a 2D canvas. See "Patches" in README-dev.md
(() => {
  if (
    typeof GPUAdapter === 'undefined' ||
    !/Firefox\\//.test(navigator.userAgent)
  ) {
    return;
  }

  let device = null;
  let gpuCanvas = null;
  let gpuCtx = null;
  let ctx2d = null;

  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (...args) {
    device = await requestDevice.apply(this, args);
    return device;
  };

  const poll = () => {
    if (!device) {
      return;
    }
    try {
      if (!gpuCanvas) {
        gpuCanvas = new OffscreenCanvas(1, 1);
        gpuCtx = gpuCanvas.getContext('webgpu');
        gpuCtx.configure({
          device,
          format: navigator.gpu.getPreferredCanvasFormat(),
          alphaMode: 'opaque',
        });
        ctx2d = new OffscreenCanvas(1, 1).getContext('2d');
      }
      // without new work on the canvas, Firefox gives the last frame and does not poll
      const encoder = device.createCommandEncoder();
      encoder
        .beginRenderPass({
          colorAttachments: [
            {
              view: gpuCtx.getCurrentTexture().createView(),
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        })
        .end();
      device.queue.submit([encoder.finish()]);
      ctx2d.drawImage(gpuCanvas, 0, 0);
    } catch (e) {
      // stop polling, the waits use the 100 ms timer again
      console.warn('wllama: WebGPU poll patch disabled:', e);
      device = null;
    }
  };

  const onSubmittedWorkDone = GPUQueue.prototype.onSubmittedWorkDone;
  GPUQueue.prototype.onSubmittedWorkDone = function (...args) {
    const promise = onSubmittedWorkDone.apply(this, args);
    poll();
    return promise;
  };

  const mapAsync = GPUBuffer.prototype.mapAsync;
  GPUBuffer.prototype.mapAsync = function (...args) {
    const promise = mapAsync.apply(this, args);
    poll();
    return promise;
  };
})();
`,$e=`// transport for ggml-rpc between wasm instances, see cpp/wllama-rpc-transport.cpp
// this code runs in the main worker and in the pthread workers: on the client, ggml-rpc does its I/O in its own thread

// a channel links the client wasm to one server wasm, see cpp/wllama-rpc-transport.cpp
// int32 header: connection id, closed connection id, head and tail of the client->server and server->client rings,
// accepted connection id, and a flag set when the server is gone
const RPC_CONN = 0;
const RPC_CLOSED = 1;
const RPC_RING_IDX = [2, 3, 4, 5];
const RPC_ACCEPTED = 6;
const RPC_FAILED = 7;
const RPC_HEADER_BYTES = 64;
const RPC_WAIT_MS = 100;
const rpcChannels = {}; // port -> channel

// main worker: Module.wasmMemory; pthread worker: the emscripten global wasmMemory
const rpcHeapU8 = () =>
  new Uint8Array(
    (typeof wasmMemory !== 'undefined' ? wasmMemory : Module.wasmMemory).buffer
  );

const rpcSetChannels = (channels) => {
  for (const { port, sab, role } of channels) {
    const cap = (sab.byteLength - RPC_HEADER_BYTES) / 2; // power of 2
    const c2s = {
      head: 2,
      tail: 3,
      data: new Uint8Array(sab, RPC_HEADER_BYTES, cap),
    };
    const s2c = {
      head: 4,
      tail: 5,
      data: new Uint8Array(sab, RPC_HEADER_BYTES + cap, cap),
    };
    rpcChannels[port] = {
      hdr: new Int32Array(sab, 0, RPC_HEADER_BYTES / 4),
      cap,
      tx: role === 'client' ? c2s : s2c,
      rx: role === 'client' ? s2c : c2s,
      served: 0,
    };
  }
};

const rpcIsOpen = (ch, conn) =>
  Atomics.load(ch.hdr, RPC_CONN) === conn &&
  Atomics.load(ch.hdr, RPC_CLOSED) !== conn &&
  Atomics.load(ch.hdr, RPC_FAILED) === 0;

const rpcWakeAll = (hdr) => {
  for (const i of [RPC_CONN, ...RPC_RING_IDX, RPC_ACCEPTED]) {
    Atomics.notify(hdr, i);
  }
};

const _wllama_rpc_has = (port) => (rpcChannels[port] ? 1 : 0);

// server: wait for the next connection from the client
// the previous connection is done here, so the rings are reset here and not by the client:
// otherwise the server could still read the new connection's data for the previous one
const _wllama_rpc_accept = (port) => {
  const ch = rpcChannels[port];
  if (!ch) return 0;
  while (true) {
    const conn = Atomics.load(ch.hdr, RPC_CONN);
    if (conn > ch.served) {
      ch.served = conn;
      for (const i of RPC_RING_IDX) Atomics.store(ch.hdr, i, 0);
      Atomics.store(ch.hdr, RPC_ACCEPTED, conn);
      Atomics.notify(ch.hdr, RPC_ACCEPTED);
      return conn;
    }
    Atomics.wait(ch.hdr, RPC_CONN, conn, RPC_WAIT_MS);
  }
};

// client: start a new connection, and wait for the server to accept it (it resets the rings)
const _wllama_rpc_connect = (port) => {
  const ch = rpcChannels[port];
  if (!ch) return 0;
  const conn = Atomics.add(ch.hdr, RPC_CONN, 1) + 1;
  // the server can be waiting for data of the previous connection
  rpcWakeAll(ch.hdr);
  while (true) {
    if (Atomics.load(ch.hdr, RPC_FAILED) !== 0) return 0;
    const accepted = Atomics.load(ch.hdr, RPC_ACCEPTED);
    // a newer connection was accepted: this one is already closed
    if (accepted >= conn) return accepted === conn ? conn : 0;
    Atomics.wait(ch.hdr, RPC_ACCEPTED, accepted, RPC_WAIT_MS);
  }
};

// head and tail count bytes and wrap at 2^31, (head - tail) | 0 is still the used size
const _wllama_rpc_send = (port, conn, ptr, size) => {
  const ch = rpcChannels[port];
  const { hdr, cap, tx } = ch;
  let done = 0;
  while (done < size) {
    if (!rpcIsOpen(ch, conn)) return 0;
    const head = Atomics.load(hdr, tx.head);
    const tail = Atomics.load(hdr, tx.tail);
    const free = cap - ((head - tail) | 0);
    if (free === 0) {
      Atomics.wait(hdr, tx.tail, tail, RPC_WAIT_MS);
      continue;
    }
    const pos = head & (cap - 1);
    const n = Math.min(free, size - done, cap - pos);
    tx.data.set(rpcHeapU8().subarray(ptr + done, ptr + done + n), pos);
    Atomics.store(hdr, tx.head, (head + n) | 0);
    Atomics.notify(hdr, tx.head);
    done += n;
  }
  return 1;
};

const _wllama_rpc_recv = (port, conn, ptr, size) => {
  const ch = rpcChannels[port];
  const { hdr, cap, rx } = ch;
  let done = 0;
  while (done < size) {
    const head = Atomics.load(hdr, rx.head);
    const tail = Atomics.load(hdr, rx.tail);
    const used = (head - tail) | 0;
    if (used === 0) {
      if (!rpcIsOpen(ch, conn)) return 0;
      Atomics.wait(hdr, rx.head, head, RPC_WAIT_MS);
      continue;
    }
    const pos = tail & (cap - 1);
    const n = Math.min(used, size - done, cap - pos);
    rpcHeapU8().set(rx.data.subarray(pos, pos + n), ptr + done);
    Atomics.store(hdr, rx.tail, (tail + n) | 0);
    Atomics.notify(hdr, rx.tail);
    done += n;
  }
  return 1;
};

const _wllama_rpc_close = (port, conn) => {
  const ch = rpcChannels[port];
  if (!ch) return;
  Atomics.store(ch.hdr, RPC_CLOSED, conn);
  rpcWakeAll(ch.hdr);
};

// server: the wasm failed, so the client fails its pending and next calls instead of waiting forever
const rpcFailAll = () => {
  for (const ch of Object.values(rpcChannels)) {
    Atomics.store(ch.hdr, RPC_FAILED, 1);
    rpcWakeAll(ch.hdr);
  }
};

// pthread workers get the channels as their first message, see the Worker wrapper in llama-cpp.js
self.addEventListener('message', (e) => {
  if (e.data?.cmd === 'wllamaRpc') {
    rpcSetChannels(e.data.channels);
    e.stopImmediatePropagation();
  }
});
`,yt=new WeakMap,pn=t=>yt.get(t),gn=class{isSupported(){var t;return typeof navigator<"u"&&"storage"in navigator&&!!((t=navigator.storage)!=null&&t.getDirectory)}read(t){return d(this,null,function*(){try{let n=yield(yield(yield ae()).getFileHandle(t)).getFile();return yt.set(n,[wt,t]),n}catch{return null}})}write(t,e,r,n=0){return d(this,null,function*(){let s=yield Ve(t,n),a=e.getReader();try{for(;;){let{done:o,value:i}=yield a.read();if(o)break;yield s.write(i)}}finally{yield s.close()}})}canWriteAt(){return!0}openWriter(t,e){return d(this,null,function*(){let r=yield Ve(t,e),n=Promise.resolve(),s=a=>n=n.then(a,a);return{write:(a,o)=>s(()=>r.writeAt(a,o)),close:()=>s(()=>r.close())}})}getSize(t){return d(this,null,function*(){try{return(yield(yield(yield ae()).getFileHandle(t)).getFile()).size}catch{return-1}})}list(){return d(this,null,function*(){let t=yield ae(),e=[];try{for(var r=st(t.entries()),n,s,a;n=!(s=yield r.next()).done;n=!1){let[o,i]=s.value;if(i.kind==="file"){let l=yield i.getFile();e.push({key:o,size:l.size})}}}catch(o){a=[o]}finally{try{n&&(s=r.return)&&(yield s.call(r))}finally{if(a)throw a[0]}}return e})}delete(t){return d(this,null,function*(){try{yield(yield ae()).removeEntry(t)}catch(e){if(e?.name!=="NotFoundError")throw e}})}},wt="cache";function ae(){return d(this,null,function*(){return(yield navigator.storage.getDirectory()).getDirectoryHandle(wt,{create:!0})})}function Ve(t,e){return d(this,null,function*(){let r=bt(fn),n,s;r.onmessage=o=>{o.data.ok?n(null):o.data.err&&s(o.data.err)},r.onerror=o=>{var i;return s?.((i=o.message)!=null?i:o)};let a=o=>new Promise((i,l)=>{n=i,s=l,r.postMessage(o,_t()?void 0:{transfer:"buf"in o&&o.buf?[o.buf.buffer]:[]})});return yield a({action:"open",filename:t,offset:e}),{write:o=>a({action:"write",buf:o}),writeAt:(o,i)=>a({action:"write-at",buf:i,pos:o}),close:()=>d(this,null,function*(){yield a({action:"close"}),r.terminate()})}})}var _n="fs.read_req",Je="wllama_js",bn=`
if (!WebAssembly.Suspending) {
  // JSPI not available - stubs that keep the import/export tables valid.
  // Suspending wraps imports: identity is fine since async imports won't be called.
  WebAssembly.Suspending = function (fn) {
    // console.log(fn.toString());
    return fn;
  };
  // promising wraps exports: must return a Promise so ccall's ret.then() works.
  WebAssembly.promising = function (fn) {
    return function (...args) {
      try {
        return Promise.resolve(fn(...args));
      } catch (e) {
        return Promise.reject(e);
      }
    };
  };
}
`,we=class{constructor(t,e,r,n){m(this,"resources"),m(this,"logger"),m(this,"suppressNativeLog"),m(this,"taskQueue",[]),m(this,"taskId",1),m(this,"resultQueue",[]),m(this,"busy",!1),m(this,"exited",!1),m(this,"exitCtrl",new AbortController),m(this,"worker"),m(this,"multiThread"),m(this,"nbThread"),m(this,"useAsyncFile"),m(this,"fileBlobs",new Map),this.resources=t,this.nbThread=e,this.multiThread=e>0,this.logger=n,this.suppressNativeLog=r,this.useAsyncFile=ie(t.compat)}compileWasm(){return d(this,null,function*(){let t=this.resources.wasmPath,e=()=>fetch(t,{credentials:"same-origin",signal:this.exitCtrl.signal});if(typeof WebAssembly.compileStreaming=="function")try{return yield WebAssembly.compileStreaming(e())}catch(n){this.throwIfExited(),this.logger.warn(`wasm streaming compile failed: ${n}; falling back to ArrayBuffer instantiation`)}let r=yield e();if(!r.ok)throw new Error(`Failed to fetch wasm from ${t}`);return yield WebAssembly.compile(yield r.arrayBuffer())})}getModuleCode(t){return d(this,null,function*(){let e;if(this.resources.jsPath)if(this.resources.jsPath.code)e=this.resources.jsPath.code;else if(de(this.resources.jsPath)){let r=yield fetch(this.resources.jsPath,{signal:this.exitCtrl.signal});if(!r.ok)throw new Error(`Failed to fetch worker code from ${this.resources.jsPath}`);e=yield r.text()}else throw new Error("No JS code provided for worker");else return this.getEmbeddedModuleCode(t);return e.includes("var Module")?e:(this.logger.warn('The worker JS has no emscripten code, using the JS embedded in the wasm file. The "worker" option of setCompat() is no longer needed.'),this.getEmbeddedModuleCode(t))})}getEmbeddedModuleCode(t){let e=WebAssembly.Module.customSections(t,Je);if(e.length===0)throw new Error(`The wasm file "${this.resources.wasmPath}" does not contain the JS code ("${Je}" section). Make sure the wasm file comes from the same version of wllama.`);return new TextDecoder().decode(e[0])}throwIfExited(){if(this.exited)throw new b("The model was unloaded","model_not_loaded")}moduleInit(t,e){return d(this,null,function*(){let r,n;try{r=yield this.compileWasm(),n=bn+(yield this.getModuleCode(r))}catch(c){throw this.throwIfExited(),c}this.throwIfExited(),this.resources.noWebGPU&&(n='try{Object.defineProperty(WorkerNavigator.prototype,"gpu",{get:()=>({requestAdapter:async()=>null})});}catch(e){}'+n);let s=n.replace("var Module","var ___Module"),a={pathConfig:{"wllama.wasm":this.resources.wasmPath},nbThread:this.nbThread,compat:this.resources.compat},o=[`const RUN_OPTIONS = ${JSON.stringify(a)};`,mn,`function wModuleInit() { ${s}; return Module; }`,$e,hn].join(`;

`);this.worker=bt(o),this.worker.onmessage=this.onRecvMsg.bind(this),this.worker.onerror=this.logger.error;let i=yield this.pushTask({verb:"module.init",args:[new Blob([$e,`;
`,n],{type:"text/javascript"}),this.useAsyncFile,r,e],callbackId:this.taskId++}),l=[];for(let c of t){let u=!this.useAsyncFile,h=yield this.fileAlloc(c.name,c.blob.size,u,this.useAsyncFile?pn(c.blob):void 0);l.push(M({id:h},c)),this.useAsyncFile&&this.fileBlobs.set(c.name,c.blob)}return this.useAsyncFile||(yield Promise.all(l.map(c=>this.fileWrite(c.id,c.blob)))),i})}wllamaStart(){return d(this,null,function*(){let t=yield this.pushTask({verb:"wllama.start",args:[],callbackId:this.taskId++});return this.parseResult(t)})}wllamaAction(t,e){return d(this,null,function*(){let r=en(e),n=yield this.pushTask({verb:"wllama.action",args:[t,r],callbackId:this.taskId++}),s=Zt(n);if(s._name==="erro_evt")throw new b(s.message,"inference_error");return s})}wllamaExit(){return d(this,null,function*(){this.worker&&this.worker.terminate(),this.exited=!0,this.exitCtrl.abort(),this.rejectAll(new b("The model was unloaded","model_not_loaded"))})}rpcServe(t,e){return d(this,null,function*(){yield this.pushTask({verb:"rpc.serve",args:[t,e],callbackId:this.taskId++})})}wllamaDebug(){return d(this,null,function*(){let t=yield this.pushTask({verb:"wllama.debug",args:[],callbackId:this.taskId++});return JSON.parse(t)})}fileAlloc(t,e,r,n){return d(this,null,function*(){return(yield this.pushTask({verb:"fs.alloc",args:[t,e,r,n],callbackId:this.taskId++})).fileId})}fileWrite(t,e){return d(this,null,function*(){let r=e.stream().getReader(),n=0;for(;;){let{done:s,value:a}=yield r.read();if(s)break;let o=a.byteLength;yield this.pushTask({verb:"fs.write",args:[t,a,n],callbackId:this.taskId++},[a.buffer]),n+=o}})}fileReadResponse(t,e,r){return d(this,null,function*(){var n;try{let s=this.fileBlobs.get(t);if(!s)throw new Error(`blob not found for name="${t}"`);let o=yield s.slice(e,e+r).arrayBuffer();this.worker.postMessage({verb:"fs.read_res",args:[o]},{transfer:[o]})}catch(s){this.logger.error("fileReadResponse failed, terminating worker:",s),(n=this.worker)==null||n.terminate(),this.worker=void 0,this.abort(`File read failed: ${s}`,s.stack||"")}})}parseResult(t){let e=JSON.parse(t);if(e&&e.error)throw new tt("Unknown error, please see console.log","");return e}pushTask(t,e){return new Promise((r,n)=>{if(this.exited){n(new b("The model was unloaded","model_not_loaded"));return}this.taskQueue.push({resolve:r,reject:n,param:t,buffers:e}),this.runTaskLoop()})}runTaskLoop(){return d(this,null,function*(){var t;if(!this.busy){for(this.busy=!0;;){let e=this.taskQueue.shift();if(!e)break;this.resultQueue.push(e),this.worker.postMessage(e.param,_t()?void 0:{transfer:(t=e.buffers)!=null?t:[]})}this.busy=!1}})}onRecvMsg(t){if(!t.data)return;let{verb:e,args:r}=t.data;if(e&&e.startsWith("console.")){if(this.suppressNativeLog)return;e.endsWith("debug")&&this.logger.debug(...r),e.endsWith("log")&&this.logger.log(...r),e.endsWith("warn")&&this.logger.warn(...r),e.endsWith("error")&&this.logger.error(...r);return}else if(e==="signal.abort"){let[o,i,l,c]=r;c&&this.logger.error(c);let u="",h=String(i).replace("Build with -sASSERTIONS for more info.","");o==="abort"?(h=`(ABORT) ${h}`,u=l.replace(/\|/g,`
`)):o==="exception"&&(u=l),this.logger.error(`Stack trace (${o}):
`+u),this.abort(h,u);return}if(e===_n){let[o,i,l]=r;this.fileReadResponse(o,i,l).catch(()=>{});return}let{callbackId:n,result:s,err:a}=t.data;if(n){let o=this.resultQueue.findIndex(i=>i.param.callbackId===n);if(o!==-1){let i=this.resultQueue.splice(o,1)[0];a?i.reject(a):i.resolve(s)}else this.logger.error(`Cannot find waiting task with callbackId = ${n}`)}}abort(t,e){this.rejectAll(new tt(t.length==0?"(unknown error)":t,e))}rejectAll(t){for(;this.resultQueue.length>0;){let e=this.resultQueue.pop();if(!e)break;e.reject(t)}for(;this.taskQueue.length>0;){let e=this.taskQueue.pop();if(!e)break;e.reject(t)}}},Re="https://huggingface.co",yn=["Q4_K_M","Q8_0"];function wn(t,e){return d(this,null,function*(){var r;let n=`${Re}/api/models/${t}/tree/main?recursive=true`,s={Accept:"application/json"};e&&(s.Authorization=`Bearer ${e}`);let a=yield fetch(n,{headers:s});if(!a.ok){let o=a.statusText;try{o=(r=(yield a.json()).error)!=null?r:o}catch{}throw new Error(`HF API error (${a.status}): ${o}`)}return a.json()})}function ve(t,e){let r=e.match(/^(.+)-(\d{5})-of-(\d{5})\.gguf$/i);if(!r)return e;let n=`${r[1]}-00001-of-${r[3]}.gguf`;return t.some(s=>s.path===n)?n:e}function Ye(t,e,r){let n=t.filter(s=>{if(s.type!=="file"||!s.path.toLowerCase().endsWith(".gguf"))return!1;let a=s.path.toLowerCase().includes("mmproj");return r?a:!a});if(n.length===0)return null;if(e){let s=e.toUpperCase(),a=n.find(o=>o.path.toUpperCase().includes(s));return a?ve(n,a.path):null}for(let s of yn){let a=n.find(o=>o.path.toUpperCase().includes(s));if(a)return ve(n,a.path)}return ve(n,n[0].path)}function vn(t){return d(this,null,function*(){let{repo:e,file:r,quant:n,mmprojFile:s,mmprojQuant:a,hfToken:o}=t,i=yield wn(e,o),l=r??Ye(i,n,!1);if(!l)throw new Error(`No GGUF file found in repo "${e}"`);let c={url:`${Re}/${e}/resolve/main/${l}`};if(s||a!==void 0){let u=s??Ye(i,a,!0);u&&(c.mmprojUrl=`${Re}/${e}/resolve/main/${u}`)}if(o){let u=new URLSearchParams({token:o});c.url+=`?${u}`,c.mmprojUrl&&(c.mmprojUrl+=`?${u}`)}return c})}function xn(t,e){return d(this,null,function*(){if(!t.includes("/resolve/"))return;let r=t.replace("/resolve/","/raw/");try{let s=(yield fetch(r,{headers:e}).then(a=>a.text())).match(/^oid sha256:([0-9a-f]{64})$/m);return s?s[1]:void 0}catch{return}})}function xe(t){return{algorithm:"SHA-256",value:t}}var kn=class{isSupported(){var t;return typeof navigator<"u"&&typeof((t=navigator.crossOriginStorage)==null?void 0:t.getFileHandle)=="function"}read(t){return d(this,null,function*(){try{return(yield navigator.crossOriginStorage.getFileHandle(xe(t))).getFile()}catch{return null}})}write(t,e){return d(this,null,function*(){let n=yield(yield navigator.crossOriginStorage.getFileHandle(xe(t),{create:!0,origins:"*"})).createWritable(),s=e.getReader();try{for(;;){let{done:a,value:o}=yield s.read();if(a)break;yield n.write(o)}}finally{yield n.close()}})}getSize(t){return d(this,null,function*(){try{return(yield(yield navigator.crossOriginStorage.getFileHandle(xe(t))).getFile()).size}catch{return-1}})}list(){return d(this,null,function*(){throw new Error("not implemented")})}delete(t){return d(this,null,function*(){throw new Error("not implemented")})}},An=class{constructor(){m(this,"cos",new kn),m(this,"priv",new gn)}isSupported(){return this.priv.isSupported()}read(t,e){return d(this,null,function*(){if(e?.sha256&&this.cos.isSupported()){let r=yield this.cos.read(e.sha256);if(r)return r}return this.priv.read(t)})}write(t,e,r,n=0){return d(this,null,function*(){if(r?.sha256&&this.cos.isSupported()){if(n>0)throw new Error("COS backend cannot write at an offset");yield this.cos.write(r.sha256,e)}else yield this.priv.write(t,e,void 0,n)})}canWriteAt(t){return!(t?.sha256&&this.cos.isSupported())}openWriter(t,e,r){if(!this.canWriteAt(r))throw new Error("COS backend cannot write at an offset");return this.priv.openWriter(t,e)}getSize(t,e){return d(this,null,function*(){if(e?.sha256&&this.cos.isSupported()){let r=yield this.cos.getSize(e.sha256);if(r!==-1)return r}return this.priv.getSize(t)})}list(){return d(this,null,function*(){return this.priv.list()})}delete(t){return d(this,null,function*(){return this.priv.delete(t)})}},V="__metadata__",te="__partial__",Mn=5,Sn=4,ke={partsMinSize:64*1024*1024,partSize:32*1024*1024,savePrefixEvery:256*1024*1024},En="polyfill_for_older_version";function Ae(t){if(t&&t.sha256)return{sha256:t.sha256}}var vt=class{constructor(t=[new An]){m(this,"sb");for(let e of t)if(e.isSupported()){this.sb=e;return}throw new Error("No supported storage backend found")}getNameFromURL(t){return d(this,null,function*(){return Se(t,"")})}write(t,e,r){return d(this,null,function*(){yield this.sb.write(t,e),yield this.writeMetadata(t,r)})}download(t){return d(this,arguments,function*(e,r={}){var n,s,a,o,i,l,c,u,h,y,g,f,p,x,_,A;let N=yield Se(e,""),T=yield xn(e,(n=r.headers)!=null?n:{}),P=T?{sha256:T}:void 0,$=(o=(a=(s=this.sb).canWriteAt)==null?void 0:a.call(s,P))!=null?o:!1,E=0,O="",H=yield this.sb.getSize(N,P);if(H!==-1){let R=yield this.readMetadata(N);if(R?.originalURL===e&&R.originalSize===H){let D=M(M({},R),(i=r.metadataAdditional)!=null?i:{});JSON.stringify(D)!==JSON.stringify(R)&&(yield this.writeMetadata(N,D));return}let v=R?null:yield this.readMetadata(`${te}${N}`),Q=Math.min((l=v?.contiguous)!=null?l:H,H);if($&&v?.originalURL===e&&Ze(v.etag)&&Q<v.originalSize)E=Q,O=v.etag;else{let D=yield fetch(e,M({method:"HEAD"},r.headers?{headers:r.headers}:{})),G=parseInt((c=D.headers.get("content-length"))!=null?c:"0",10),se=Xe(D.headers.get("etag")),ge=v?.contiguous===void 0||v.contiguous===G;if(G>0&&G===H&&ge){yield this.writeMetadata(N,M({originalURL:e,originalSize:G,etag:se,sha256:T},(u=r.metadataAdditional)!=null?u:{}));return}yield this.sb.delete(N),yield this.sb.delete(`${V}${N}`)}}let W=(h=r.retries)!=null?h:Mn,q=r.progressCallback,U=0,k=0,C=0,z=E,L=E>0,I=E,S=$,w=Qe(r.headers);for(;;){let R=!1;try{let v=yield fetch(e,M({headers:M(M({},w),E>0||S?{Range:`bytes=${E}-`}:{})},r.signal?{signal:r.signal}:{}));if(v.status===416&&E>0){E=0,L=!1;continue}if(!v.ok||!v.body)throw new Ke(`Failed to fetch ${e}: HTTP ${v.status}`);let Q=(y=v.headers.get("etag"))!=null?y:"",D=Me(v);if(E>0){if(!(v.status===206&&Q===O&&D?.start===E)&&(E=0,L=!1,v.status===206)){yield v.body.cancel();continue}}else if(v.status===206&&!D){if(yield v.body.cancel(),!S)throw new Error(`A partial response that cannot be checked: ${e}`);S=!1;continue}else if(v.status===206&&D&&D.start!==0)throw yield v.body.cancel(),new Error(`Wrong range from the server: ${e}`);O=Q,U=v.status===206?(g=D?.total)!=null?g:0:parseInt((f=v.headers.get("content-length"))!=null?f:"0",10),L=$&&Ze(O)&&U>0,L&&E===0&&(yield this.sb.delete(N),yield this.writeMetadata(`${te}${N}`,{originalURL:e,originalSize:U,etag:O})),k=E;let G=(p=r.connections)!=null?p:Sn;if(L&&v.status===206&&G>1&&U-E>=ke.partsMinSize&&this.sb.openWriter){let X=0;if(yield this.downloadParts({url:e,fileKey:N,hint:P,response:v,offset:E,total:U,etag:O,connections:G,options:r,onBytes:Z=>{k+=Z;let ee=Date.now();q&&ee-X>100&&(X=ee,q({loaded:k,total:U}))},onPrefix:Z=>I=Z}),q?.({loaded:k,total:U}),k<U)throw new Error(`Incomplete download: ${k} of ${U} bytes`);break}let se=0,ge=new TransformStream({transform(X,Z){if(k+=X.byteLength,q){let ee=Date.now();ee-se>100&&(se=ee,q({loaded:k,total:U}))}Z.enqueue(X)},flush(){q?.({loaded:k,total:U||k})}});if(R=!0,yield this.sb.write(N,v.body.pipeThrough(ge),P,E),U>0&&k<U)throw new Error(`Incomplete download: ${k} of ${U} bytes`);break}catch(v){if(v instanceof Ke||((x=r.signal)==null?void 0:x.aborted)||v?.name==="QuotaExceededError"||v?.name==="NoModificationAllowedError")throw v;let D=L?yield this.sb.getSize(N,P):0,G=Math.min(D,R?k:I);if(I=G,G>z?(C=0,z=G):C++,W===0||C>W)throw v;E=Math.max(G,0),C>0&&(yield nn(1e3*Tt(2,C-1)),(_=r.signal)==null||_.throwIfAborted())}}let F=M({originalURL:e,originalSize:U||k,etag:Xe(O)},(A=r.metadataAdditional)!=null?A:{});T&&(F.sha256=T),yield this.writeMetadata(N,F),yield this.sb.delete(`${V}${te}${N}`)})}downloadParts(t){return d(this,null,function*(){var e,r,n,s;let{url:a,fileKey:o,offset:i,total:l,etag:c}=t,u=ke.partSize,h=Math.ceil((l-i)/u),y=k=>[i+k*u,Math.min(l,i+(k+1)*u)],g=Promise.resolve(),f=k=>g=g.then(()=>this.writeMetadata(`${te}${o}`,{originalURL:a,originalSize:l,etag:c,contiguous:k}));yield f(i),t.onPrefix(i);let p=yield this.sb.openWriter(o,i,t.hint),x=new AbortController,_=()=>x.abort();(e=t.options.signal)==null||e.addEventListener("abort",_);let A=new Array(h).fill(!1),N=0,T=i,P=k=>d(this,null,function*(){for(A[k]=!0;N<h&&A[N];)N++;let C=Math.min(l,i+N*u);t.onPrefix(C),C-T>=ke.savePrefixEvery&&(T=C,yield f(C))}),$=(k,C,z)=>d(this,null,function*(){let L=k.getReader(),I=()=>L.cancel().catch(()=>{});x.signal.addEventListener("abort",I);let S=C;try{for(;S<z;){let{done:w,value:F}=yield L.read();if(w&&x.signal.aborted)throw new DOMException("Aborted","AbortError");if(w)throw new Error(`Incomplete part: ${S} of ${z} bytes`);let R=Math.min(F.byteLength,z-S);yield p.write(S,F.subarray(0,R)),S+=R,t.onBytes(R)}}finally{x.signal.removeEventListener("abort",I),L.cancel().catch(()=>{})}}),E=1,O=()=>d(this,null,function*(){for(var k,C,z,L;E<h;){let I=E++,[S,w]=y(I),F=yield fetch(a,{headers:B(M({},Qe(t.options.headers)),{Range:`bytes=${S}-${w-1}`}),signal:x.signal});if(F.status!==206||!F.body||((k=F.headers.get("etag"))!=null?k:"")!==c||((C=Me(F))==null?void 0:C.start)!==S||((z=Me(F))==null?void 0:z.total)!==l)throw(L=F.body)==null||L.cancel().catch(()=>{}),new Error(`The file changed on the server or the range is not supported: ${a}`);yield $(F.body,S,w),yield P(I)}}),W=[d(this,null,function*(){yield $(t.response.body,...y(0)),yield P(0),yield O()}),...Array.from({length:t.connections-1},O)].map(k=>k.catch(C=>{throw x.abort(),C})),q=yield Promise.allSettled(W);(r=t.options.signal)==null||r.removeEventListener("abort",_),yield p.close();let U=q.flatMap(k=>k.status==="rejected"?[k.reason]:[]);if(U.length>0)throw(n=t.options.signal)!=null&&n.aborted?t.options.signal.reason:(s=U.find(k=>k?.name!=="AbortError"))!=null?s:U[0]})}open(t){return d(this,null,function*(){let e=Ae(yield this.getMetadata(t)),r=yield this.sb.read(t,e);if(r)return r;let n=yield Se(t,""),s=Ae(yield this.getMetadata(n));return this.sb.read(n,s)})}getSize(t){return d(this,null,function*(){let e=Ae(yield this.getMetadata(t));return this.sb.getSize(t,e)})}getMetadata(t){return d(this,null,function*(){let e=yield this.readMetadata(t);if(e)return e;let r=yield this.sb.getSize(t);return r>0?{etag:En,originalSize:r,originalURL:""}:null})}readMetadata(t){return d(this,null,function*(){let e=yield this.sb.read(`${V}${t}`);if(!e)return null;try{return yield new Response(e).json()}catch{return null}})}list(){return d(this,null,function*(){let t=yield this.sb.list(),e={};for(let{key:n}of t)if(n.startsWith(V)){let s=yield this.sb.read(n);if(s){let a=yield new Response(s).json().catch(()=>null);e[n.slice(V.length)]=a}}let r=[];for(let{key:n,size:s}of t)n.startsWith(V)||r.push({name:n,size:s,metadata:e[n]||{originalSize:s,originalURL:"",etag:""}});return r})}clear(){return d(this,null,function*(){yield this.deleteMany(()=>!0)})}delete(t){return d(this,null,function*(){let e=yield this.getNameFromURL(t);yield this.deleteMany(r=>r.name===t||r.name===e)})}deleteMany(t){return d(this,null,function*(){let e=yield this.list();for(let r of e)t(r)&&(yield this.sb.delete(r.name),yield this.sb.delete(`${V}${r.name}`),yield this.sb.delete(`${V}${te}${r.name}`))})}writeMetadata(t,e){return d(this,null,function*(){let r=new Blob([JSON.stringify(e)],{type:"text/plain"});yield this.sb.write(`${V}${t}`,r.stream())})}},xt=vt,Ke=class extends Error{};function Qe(t){return Object.fromEntries(Object.entries(t??{}).filter(([e])=>e.toLowerCase()!=="range"))}function Xe(t){return(t||"").replace(/[^A-Za-z0-9]/g,"")}function Ze(t){return!!t&&!t.startsWith("W/")}function Me(t){var e;let r=/^bytes (\d+)-\d+\/(\d+|\*)$/.exec((e=t.headers.get("content-range"))!=null?e:"");return r?{start:parseInt(r[1],10),total:r[2]==="*"?0:parseInt(r[2],10)}:null}function Se(t,e){return d(this,null,function*(){let r=yield crypto.subtle.digest("SHA-1",new TextEncoder().encode(t)),s=Array.from(new Uint8Array(r)).map(a=>a.toString(16).padStart(2,"0")).join("");return`${e}${s}_${t.split("/").pop()}`})}var Nn=3;var Ce=class{constructor(t,e,r,n,s={}){m(this,"modelManager"),m(this,"url"),m(this,"mmprojUrl"),m(this,"draftUrl"),m(this,"loraUrls"),m(this,"size"),m(this,"files");var a;this.modelManager=t,this.url=e,this.mmprojUrl=r,this.draftUrl=s.draftUrl,this.loraUrls=(a=s.loraUrls)!=null?a:[],n?(this.files=this.getAllFiles(n),this.size=_e(this.files.map(o=>o.metadata.originalSize))):(this.files=[],this.size=0)}open(){return d(this,null,function*(){if(this.size===-1)throw new b("Model is deleted from the cache; Call ModelManager.downloadModel to re-download the model","load_error");let t=[];for(let e of this.files){let r=yield this.modelManager.cacheManager.open(e.name);if(!r)throw new Error(`Failed to open file ${e.name}; Hint: the model may be invalid, please refresh it`);t.push(r)}return t})}validate(){let t=this.getAllUrls().length;if(this.size===-1)return"deleted";if(this.size<16||this.files.length!==t)return"invalid";for(let e of this.files)if(!e.metadata||e.metadata.originalSize!==e.size)return"invalid";return"valid"}refresh(){return d(this,arguments,function*(t={}){var e;let r=this.getAllUrls(),n=r.map((c,u)=>({url:c,index:u}));this.modelManager.logger.debug("Downloading model files:",r);let s=(e=this.modelManager.params.parallelDownloads)!=null?e:Nn,a=yield this.getTotalDownloadSize(r),o=[],i=()=>d(this,null,function*(){for(;n.length>0;){let c=n.shift();if(!c)break;yield this.modelManager.cacheManager.download(c.url,B(M({},t),{metadataAdditional:{originalURL:c.url,mmprojURL:this.mmprojUrl,draftURL:this.draftUrl,loraURLs:this.loraUrls.length?this.loraUrls:void 0},progressCallback:({loaded:u})=>{var h;o[c.index]=u,(h=t.progressCallback)==null||h.call(t,{loaded:_e(o),total:a})}}))}}),l=[];for(let c=0;c<s;c++)l.push(i()),o.push(0);if(yield Promise.all(l),this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),this.files.length!==r.length)throw new Error(`Model file not found after download: ${this.url}`);this.size=this.files.reduce((c,u)=>c+u.metadata.originalSize,0)})}remove(){return d(this,null,function*(){this.files=this.getAllFiles(yield this.modelManager.cacheManager.list()),yield this.modelManager.cacheManager.deleteMany(t=>!!this.files.find(e=>e.name===t.name)),this.size=-1})}getAllUrls(){let t=[...kt.parseModelUrl(this.url)];return this.mmprojUrl&&t.push(this.mmprojUrl),this.draftUrl&&t.push(this.draftUrl),t.push(...this.loraUrls),[...new Set(t)]}getAllFiles(t){let e=[];for(let r of this.getAllUrls()){let n=t.find(s=>s.metadata.originalURL===r);n&&e.push(n)}return e}getTotalDownloadSize(t){return d(this,null,function*(){let r=(yield Promise.all(t.map(n=>fetch(n,{method:"HEAD"})))).map(n=>Number(n.headers.get("content-length")||"0"));return _e(r)})}},kt=class At{constructor(e={}){m(this,"cacheManager"),m(this,"params"),m(this,"logger"),this.cacheManager=e.cacheManager||new xt,this.params=e,this.logger=e.logger||console}static parseModelUrl(e){var r;if(Array.isArray(e))return e;let n=/-(\d{5})-of-(\d{5})\.gguf(?:\?.*)?$/,s=e.match(/\.gguf(\?.*)?$/),a=(r=s?.[1])!=null?r:"",o=e.match(n);if(!o)return[e];let i=e.replace(n,""),l=o[2];return Array.from({length:Number(l)},(u,h)=>(h+1).toString().padStart(5,"0")).map(u=>`${i}-${u}-of-${l}.gguf${a}`)}getModels(){return d(this,arguments,function*(e={}){var r;let n=yield this.cacheManager.list(),s=[];for(let a of n){if(!a.metadata.originalURL)continue;let o=At.parseModelUrl(a.metadata.originalURL),i=a.metadata.mmprojURL,l=o.length===1||o[0]===a.metadata.originalURL,c=a.metadata.originalURL===a.metadata.draftURL||!!((r=a.metadata.loraURLs)!=null&&r.includes(a.metadata.originalURL));l&&!c&&s.push(new Ce(this,a.metadata.originalURL,i,n,{draftUrl:a.metadata.draftURL,loraUrls:a.metadata.loraURLs}))}return e.includeInvalid||(s=s.filter(a=>a.validate()==="valid")),s})}downloadModel(e){return d(this,arguments,function*(r,n={}){let s=de(r)?{url:r}:r;if(!cn(s.url))throw new b(`Invalid model URL: ${s.url}; URL must ends with ".gguf"`,"download_error");let a=new Ce(this,s.url,s.mmprojUrl,void 0,{draftUrl:s.draftUrl,loraUrls:s.loraUrls});return a.validate()!=="valid"&&(yield a.refresh(n)),a})}getModelOrDownload(e){return d(this,arguments,function*(r,n={}){var s;let a=yield this.getModels(),o=(l,c)=>l.length===c.length&&l.every((u,h)=>u===c[h]),i=a.find(l=>{var c;return l.url===r.url&&l.mmprojUrl===r.mmprojUrl&&l.draftUrl===r.draftUrl&&o(l.loraUrls,(c=r.loraUrls)!=null?c:[])});return i?((s=n.progressCallback)==null||s.call(n,{loaded:i.size,total:i.size}),i):this.downloadModel(r,n)})}clear(){return d(this,null,function*(){yield this.cacheManager.clear()})}};var et={wasm:"https://cdn.jsdelivr.net/npm/@wllama/wllama-compat@4.0.0/wasm/wllama.wasm"},Wn=B(M({},console),{debug:()=>{}}),b=class extends Error{constructor(t,e="unknown_error"){super(t),m(this,"type"),this.type=e}},oe=class extends Error{constructor(){super("Operation aborted"),m(this,"name","AbortError")}},tt=class extends Error{constructor(t,e){super(t),m(this,"name","RuntimeError"),m(this,"stack"),this.stack=e}},Rn=t=>{let e=new Int16Array(t.length);for(let s=0;s<t.length;s++)e[s]=Math.max(-1,Math.min(1,t[s]))*32767;let r=new Uint8Array(e.buffer),n="";for(let s=0;s<r.length;s+=32768)n+=String.fromCharCode(...r.subarray(s,s+32768));return btoa(n)};var Cn=8,Fn=20,Un=class{constructor(t,e){this.proxy=t,this.reqId=e,m(this,"closed",!1),m(this,"pending",[]),m(this,"wakeUp",()=>{}),m(this,"sent",!1)}send(t){return d(this,null,function*(){if(!(yield this.proxy.wllamaAction("realtime_send",{_name:"rtsd_req",req_id:this.reqId,data_json:JSON.stringify(t)})).success)throw new b("Realtime session is closed","inference_error");this.sent=!0,this.wakeUp()})}appendAudio(t){return d(this,null,function*(){yield this.send({type:"input_audio_buffer.append",audio:Rn(t)})})}events(){return Ue(this,null,function*(){let t=0;for(;this.pending.length>0||!this.closed;){if(this.pending.length>0){yield this.pending.shift();continue}let e=yield new K(this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:this.reqId}));e.has_more||(this.closed=!0),this.sent&&(this.sent=!1,t=0),e.data_json?(t=0,this.pending.push(...JSON.parse(e.data_json))):++t>Cn&&(yield new K(new Promise(r=>{let n=setTimeout(r,Fn);this.wakeUp=()=>{clearTimeout(n),r()}})))}})}close(){return d(this,null,function*(){this.closed||(this.closed=!0,this.pending=[],this.wakeUp(),yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:this.reqId}))})}},Mt=class Fe{constructor(e,r={}){m(this,"cacheManager"),m(this,"modelManager"),m(this,"compat",null),m(this,"proxy",null),m(this,"rpcWorkers",[]),m(this,"exitCount",0),m(this,"config"),m(this,"pathConfig"),m(this,"useMultiThread",!1),m(this,"nbThreads",1),m(this,"useEmbeddings",!1),m(this,"useRerank",!1),m(this,"loadedContextInfo",null),m(this,"seed"),m(this,"bosToken",-1),m(this,"eosToken",-1),m(this,"eotToken",-1),m(this,"eogTokens",new Set),m(this,"addBosToken",!1),m(this,"addEosToken",!1),m(this,"mediaMarker"),m(this,"chatTemplate"),m(this,"metadata"),m(this,"hasEncoder",!1),m(this,"decoderStartToken",-1),m(this,"chatTemplateKwargs",{});var n,s,a;if(on(),!e)throw new b("AssetsPathConfig is required");this.pathConfig=e,this.config=r,this.cacheManager=(n=r.cacheManager)!=null?n:new xt,this.modelManager=(a=r.modelManager)!=null?a:new kt({cacheManager:this.cacheManager,logger:(s=r.logger)!=null?s:console,parallelDownloads:r.parallelDownloads,allowOffline:r.allowOffline}),this.setCompat("default")}logger(){var e;return(e=this.config.logger)!=null?e:console}checkModelLoaded(){if(!this.isModelLoaded())throw new b("loadModel() is not yet called","model_not_loaded")}static getLibllamaVersion(){return ye}setCompat(e,r){this.compat=e==="default"?et:e}isModelLoaded(){return!!this.proxy&&!!this.metadata}getBOS(){return this.bosToken}getEOS(){return this.eosToken}getEOT(){return this.eotToken}isTokenEOG(e){return e===this.eosToken||e===this.eotToken||this.eogTokens.has(e)}getDecoderStartToken(){return this.decoderStartToken}getModelMetadata(){return this.checkModelLoaded(),this.metadata}isMultithread(){return this.checkModelLoaded(),this.useMultiThread}getNumThreads(){return this.checkModelLoaded(),this.useMultiThread?this.nbThreads:1}isEncoderDecoderArchitecture(){return this.checkModelLoaded(),this.hasEncoder}mustAddBosToken(){return this.checkModelLoaded(),this.addBosToken}mustAddEosToken(){return this.checkModelLoaded(),this.addEosToken}getChatTemplate(){var e;return this.checkModelLoaded(),(e=this.chatTemplate)!=null?e:null}isSupportWebGPU(){return Ge()}loadModelFromUrl(e){return d(this,arguments,function*(r,n={}){var s;let a=de(r)?{url:r}:r,i=((s=n.useCache)!=null?s:!0)?yield this.modelManager.getModelOrDownload(a,n):yield this.modelManager.downloadModel(a,n);return yield this.loadModel(i,n)})}loadModelFromHF(e){return d(this,arguments,function*(r,n={}){let s=yield vn(r);return yield this.loadModelFromUrl(s,n)})}loadModel(e){return d(this,arguments,function*(r,n={}){var s,a,o,i,l,c,u,h,y,g,f,p,x;let _;if(r instanceof Ce){let w=r;_=yield w.open();let F=w.draftUrl?w.files.findIndex(R=>R.metadata.originalURL===w.draftUrl):-1;if(F>=0){let[R]=_.splice(F,1);n=B(M({},n),{spec_draft_model:(s=n.spec_draft_model)!=null?s:R})}}else _=[...r];if(_.some(w=>w.size===0))throw new b("Input model (or splits) must be non-empty Blob or File","load_error");if(!this.pathConfig.default)throw new b('"default" is missing from pathConfig',"load_error");if(this.proxy)throw new b("Module is already initialized","load_error");let A=yield ze(),N=Math.floor((navigator.hardwareConcurrency||1)/2),T=(a=n.n_threads)!=null?a:N;this.nbThreads=T,this.useMultiThread=A&&T>1;let P=((o=n.lora_adapters)!=null?o:[]).map(w=>M({},w)),$=P.flatMap(w=>w.blob?[w.blob]:[]),E;try{E=yield rn(_,n.spec_draft_model instanceof Blob?n.spec_draft_model:void 0,$)}catch(w){throw new b(w.message,"load_error")}let O=0,H=[...P.map(w=>{var F;let R=w.blob?`/models/${E.loras[O++].name}`:w.path;if(!R)throw new b("A LoRA adapter needs a path or a blob","load_error");return{path:R,scale:(F=w.scale)!=null?F:1}}),...E.loras.slice($.length).map(w=>({path:`/models/${w.name}`,scale:1}))],W=this.getWorkerResources();n.n_gpu_layers===0?W.noWebGPU=!0:be()&&Ge()&&(W.compat||ce())&&this.logger().warn("WebGPU on Firefox is slower than on other browsers, due to a Firefox bug (https://bugzilla.mozilla.org/show_bug.cgi?id=1870699). wllama works around most of it, see https://github.com/ngxson/wllama/issues/296");let q=this.pickRpcWorkers(n,W),U=n.rpc_workers===void 0?this.autoRpcMemMax(E.llm,W):void 0;this.proxy=new we(W,this.useMultiThread?T:0,(i=this.config.suppressNativeLog)!=null?i:!1,this.logger());let k=(l=n.log_level)!=null?l:2;this.config.suppressNativeLog&&(k=9999);let C=this.proxy,z=[],L=()=>d(this,null,function*(){if(this.proxy===C)yield this.exit();else{yield C.wllamaExit();for(let w of z)yield w.wllamaExit()}}),I;try{let w=yield this.startRpcWorkers(q,W,z);yield C.moduleInit(E.all,w),this.logger().debug("Calling wllamaStart...");let F=yield C.wllamaStart();if(!F.success)throw new b(`Error while calling start function, result = ${F}`);if(yield this.checkWasmVersion(F.version),this.logger().debug("Loading model..."),I=yield C.wllamaAction("load",{_name:"load_req",log_level:k,use_mmap:!ie(W.compat),use_mlock:!1,n_gpu_layers:(c=n.n_gpu_layers)!=null?c:99999,token_embd_on_gpu:(u=n.token_embd_on_gpu)!=null?u:!0,rpc_mem_max:U,n_ctx:(h=n.n_ctx)!=null?h:1024,n_threads:this.useMultiThread?T:1,n_ctx_auto:!1,mmproj_path:E.mmproj?`/models/${mt}`:void 0,model_paths:E.llm.map(R=>`models/${R.name}`),embeddings:n.embeddings,offload_kqv:n.offload_kqv,n_batch:n.n_batch,n_ubatch:n.n_ubatch,pooling_type:n.pooling_type,rope_scaling_type:n.rope_scaling_type,rope_freq_base:n.rope_freq_base,rope_freq_scale:n.rope_freq_scale,yarn_ext_factor:n.yarn_ext_factor,yarn_attn_factor:n.yarn_attn_factor,yarn_beta_fast:n.yarn_beta_fast,yarn_beta_slow:n.yarn_beta_slow,yarn_orig_ctx:n.yarn_orig_ctx,cache_type_k:n.cache_type_k,cache_type_v:n.cache_type_v,n_parallel:(y=n.n_parallel)!=null?y:4,kv_unified:(g=n.kv_unified)!=null?g:!0,flash_attn:n.flash_attn,swa_full:n.swa_full,chat_template:n.chat_template,jinja:n.jinja,reasoning:n.reasoning,image_min_tokens:n.image_min_tokens,image_max_tokens:n.image_max_tokens,warmup:n.warmup,no_kv_offload:n.no_kv_offload,mmproj_offload:n.mmproj_offload,cont_batching:n.cont_batching,n_keep:n.n_keep,ctx_shift:n.ctx_shift,cache_idle_slots:n.cache_idle_slots,n_cache_reuse:n.n_cache_reuse,lora_paths:H.length?H.map(R=>R.path):void 0,lora_scales:H.length?H.map(R=>{var v;return(v=R.scale)!=null?v:1}):void 0,lora_init_without_apply:n.lora_init_without_apply,spec_draft_model:E.draft?`/models/${pt}`:n.spec_draft_model,spec_draft_ngl:n.spec_draft_ngl,spec_draft_n_max:n.spec_draft_n_max,spec_draft_n_min:n.spec_draft_n_min,spec_draft_p_min:n.spec_draft_p_min,spec_draft_threads:n.spec_draft_threads,spec_draft_threads_batch:n.spec_draft_threads_batch,spec_type:(p=n.spec_type)!=null?p:(f=E.draft)==null?void 0:f.spec_type,spec_ngram_simple_size_n:n.spec_ngram_simple_size_n,spec_ngram_simple_size_m:n.spec_ngram_simple_size_m,spec_ngram_simple_min_hits:n.spec_ngram_simple_min_hits,spec_ngram_mod_n_min:n.spec_ngram_mod_n_min,spec_ngram_mod_n_max:n.spec_ngram_mod_n_max,spec_ngram_mod_n_match:n.spec_ngram_mod_n_match,kv_overrides_keys:n.kv_overrides?Object.keys(n.kv_overrides):void 0,kv_overrides_vals:n.kv_overrides?Object.values(n.kv_overrides):void 0,reasoning_budget_tokens:n.reasoning_budget_tokens,reasoning_budget_message:n.reasoning_budget_message,reasoning_format:n.reasoning_format,skip_chat_parsing:n.skip_chat_parsing,prefill_assistant:n.prefill_assistant}),!I.success&&!I.n_rpc_workers)throw new b("Failed to load model","load_error")}catch(w){throw yield L(),w}if(!I.success){this.logger().debug(`The model does not fit in one wasm instance, using ${I.n_rpc_workers} rpc workers`);let w=this.exitCount;if(yield L(),this.exitCount!==w+1)throw new b("exit() was called while the model was loading","load_error");return yield this.loadModel(_,B(M({},n),{rpc_workers:I.n_rpc_workers}))}let S=B(M({},I),{metadata:{}});for(let w=0;w<I.metadata_key.length;w++)S.metadata[I.metadata_key[w]]=I.metadata_val[w];this.seed=n.seed,this.bosToken=S.token_bos,this.eosToken=S.token_eos,this.eotToken=S.token_eot,this.useEmbeddings=!!n.embeddings,this.useRerank=n.pooling_type=="rank",this.metadata={hparams:{nVocab:S.n_vocab,nCtxTrain:S.n_ctx_train,nEmbd:S.n_embd,nLayer:S.n_layer},meta:S.metadata},this.hasEncoder=!!S.has_encoder,this.decoderStartToken=S.token_decoder_start,this.addBosToken=S.add_bos_token,this.addEosToken=S.add_eos_token,this.chatTemplate=S.metadata["tokenizer.chat_template"],this.loadedContextInfo=S,this.eogTokens=new Set(S.list_tokens_eog),this.mediaMarker=S.media_marker,this.chatTemplateKwargs=(x=n.default_template_kwargs)!=null?x:{},this.logger().debug({loadedCtxInfo:S})})}getLoadedContextInfo(){if(this.checkModelLoaded(),!this.loadedContextInfo)throw new b("Loaded context info is not available");return M({},this.loadedContextInfo)}createEmbedding(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.useEmbeddings)throw new b("Embeddings is not enabled. Please set it via LoadModelParams.embeddings");if(e.embd_normalize!==void 0&&(!Number.isInteger(e.embd_normalize)||e.embd_normalize<-1))throw new b("embd_normalize must be an integer >= -1","inference_error");let{input:r,files:n}=this.prepareEmbeddingInput(e.input),s=yield this.proxy.wllamaAction("embedding",{_name:"embd_req",data_json:JSON.stringify(B(M({},e),{input:r})),files:n.map(a=>new Uint8Array(a))});if(!s.success)throw new b(s.message||"Model failed to start inference","inference_error");return yield this.getResponse(e,!1,s.req_id)})}createRerank(e){return d(this,null,function*(){var r,n;if(this.checkModelLoaded(),!this.useEmbeddings||!this.useRerank)throw new b("Rerank is not enabled. Please set it via LoadModelParams: embeddings = true and pooling_type = rank");let s=(r=e.top_n)!=null?r:e.documents.length,a=0,o=[];for(let i=0;i<e.documents.length;i++){let l=yield this.proxy.wllamaAction("rerank",{_name:"rrnk_req",data_json:JSON.stringify({query:e.query,document:e.documents[i]})});if(!l.success)throw new b("Model failed to start reranking","inference_error");let{score:c,tokens_evaluated:u}=yield this.getSingleResult(l.req_id,"reranking");a+=u,o.push({index:i,score:c})}return o.sort((i,l)=>l.score-i.score),{model:(n=this.getModelMetadata().meta["general.name"])!=null?n:"",object:"list",usage:{prompt_tokens:a,total_tokens:a},results:o.slice(0,s).map(({index:i,score:l})=>({index:i,relevance_score:l}))}})}createSystemOne(e){return d(this,null,function*(){this.checkModelLoaded();let r=yield this.proxy.wllamaAction("systemone",{_name:"sys1_req",data_json:JSON.stringify(e)});if(!r.success)throw new b("Model failed to start systemone","inference_error");return yield this.getSingleResult(r.req_id,"systemone")})}createSpeech(e){return d(this,null,function*(){this.checkModelLoaded();let r=this.getSpeechChunks(e,this.proxy);if(e.stream)return r;try{for(var n=st(r),s,a,o;s=!(a=yield n.next()).done;s=!1){let i=a.value;if(i.final)return{audio:i.audio,sample_rate:i.sample_rate}}}catch(i){o=[i]}finally{try{s&&(a=n.return)&&(yield a.call(n))}finally{if(o)throw o[0]}}throw new b("No speech result received","inference_error")})}createTranscription(e){return d(this,null,function*(){if(this.checkModelLoaded(),!this.supportInputModality("audio"))throw new b("Audio input is not supported by the loaded model","inference_error");if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(B(M({},e),{stream:!1}))})}createRealtimeSession(){return d(this,arguments,function*(e={}){this.checkModelLoaded();let r=this.seed!==void 0?{seed:this.seed}:{},n=yield this.proxy.wllamaAction("realtime_start",{_name:"rtst_req",data_json:JSON.stringify(M(M({},r),e))});if(!n.success)throw new b(n.message||"Model failed to start realtime session","inference_error");return new Un(this.proxy,n.req_id)})}createChatCompletion(e){return d(this,null,function*(){var r;if(Object.keys(this.chatTemplateKwargs).length>0&&(e=B(M({},e),{chat_template_kwargs:M(M({},this.chatTemplateKwargs),(r=e.chat_template_kwargs)!=null?r:{})})),e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(B(M({},e),{stream:!1}))})}createCompletion(e){return d(this,null,function*(){if(e.stream&&e.onData)yield this.createCompletionImpl(e);else return e.stream?yield this.createCompletionGenerator(e):yield this.createCompletionImpl(B(M({},e),{stream:!1}))})}createCompletionImpl(e){return d(this,null,function*(){this.checkModelLoaded();let r=!!e.stream,n=!!e.messages,s=!!e.file,a={};this.seed!==void 0&&(a.seed=this.seed);let o=[];if(s){let l=e,{file:c}=l,u=Le(l,["file"]);o=[c];let h={};for(let y of["stream","max_tokens","temperature"])u[y]!==void 0&&(h[y]=String(u[y]));e=M(M({},u),h)}if(n){let l=this.prepareMultimodalInput(e);e=l.params,o=l.files}let i=yield this.proxy.wllamaAction("completion",{_name:"cmpl_req",is_chat:n,is_asr:s,data_json:JSON.stringify(M(M({},e),a)),files:o.map(l=>new Uint8Array(l))});if(!i.success)throw new b("Model failed to start inference","inference_error");return yield this.getResponse(e,r,i.req_id)})}createCompletionGenerator(e){return new Promise(r=>{let n=dn(s=>{this.createCompletionImpl(B(M({},e),{onData:a=>s(a)})).then(()=>s(void 0,!0)).catch(a=>s(void 0,!1,a))});r(n())})}supportInputModality(e){if(this.checkModelLoaded(),e==="image")return!!this.loadedContextInfo.has_image_input;if(e==="audio")return!!this.loadedContextInfo.has_audio_input;if(e==="video")return!!this.loadedContextInfo.has_video_input;throw new b("Unsupported modality: "+e,"unknown_error")}saveSlotState(e=0){return d(this,null,function*(){this.checkModelLoaded();let r=yield this.proxy.wllamaAction("slot_save",{_name:"slsv_req",id_slot:e});if(!r.success)throw new b(r.message||"Failed to save slot state","inference_error");return r.data})}restoreSlotState(e,r=0){return d(this,null,function*(){this.checkModelLoaded();let n=yield this.proxy.wllamaAction("slot_restore",{_name:"slrs_req",id_slot:r,data:e});if(!n.success)throw new b(n.message||"Failed to restore slot state","inference_error");return n.n_tokens})}tokenize(e){return d(this,arguments,function*(r,n={}){var s,a,o;this.checkModelLoaded();let i=yield this.proxy.wllamaAction("tokenize",{_name:"tokn_req",data_json:JSON.stringify({content:r,add_special:(s=n.addSpecial)!=null?s:!1,parse_special:(a=n.parseSpecial)!=null?a:!0,with_pieces:(o=n.withPieces)!=null?o:!1})});return JSON.parse(i.data_json).tokens})}detokenize(e){return d(this,null,function*(){this.checkModelLoaded();let r=yield this.proxy.wllamaAction("detokenize",{_name:"dtkn_req",data_json:JSON.stringify({tokens:e})});return JSON.parse(r.data_json).content})}exit(){return d(this,null,function*(){this.exitCount++;let e=this.proxy,r=this.rpcWorkers;this.proxy=null,this.rpcWorkers=[],yield e?.wllamaExit();for(let n of r)yield n.wllamaExit()})}pickRpcWorkers(e,r){if(e.rpc_workers!==void 0){let n=e.rpc_workers;if(!Number.isInteger(n)||n<0||n>He)throw new b(`rpc_workers must be an integer from 0 to ${He}`,"load_error");if(e.rpc_workers>0&&!this.useMultiThread)throw new b("rpc_workers needs multi-thread, see the Cross-Origin headers in README","load_error");if(e.rpc_workers>0&&!ie(r.compat))throw new b(Fe.RPC_NEEDS_ASYNC_READ,"load_error");return e.rpc_workers}return 0}autoRpcMemMax(e,r){let n=e.reduce((s,a)=>s+a.blob.size,0);if(!(n<je.autoMinSize)){if(!ie(r.compat)){if(n>=at.maxFileSize)throw new b(Fe.RPC_NEEDS_ASYNC_READ,"load_error");return}return this.useMultiThread?je.mainMemMax:void 0}}startRpcWorkers(e,r,n){return d(this,null,function*(){var s;if(e<=0)return;let a=16*1024*1024,o=64,i=this.useMultiThread?this.nbThreads:0,l=[];for(let u=0;u<e;u++){let h=5001+u,y=new SharedArrayBuffer(o+2*a),g=new we(B(M({},r),{noWebGPU:!0}),i,(s=this.config.suppressNativeLog)!=null?s:!1,this.logger());this.rpcWorkers.push(g),n.push(g),yield g.moduleInit([],{env:{},channels:[{port:h,sab:y,role:"server"}]}),yield g.rpcServe(h,Math.max(i,1)),l.push({port:h,sab:y,role:"client"})}return{env:{WLLAMA_RPC_SERVERS:l.map(u=>`127.0.0.1:${u.port}`).join(",")},channels:l}})}testBackendOps(){return d(this,arguments,function*(e=[]){var r;if(!this.pathConfig.default)throw new b('"default" is missing from pathConfig',"load_error");if(!(yield ze()))throw new b("Multi-threading is required to run backend ops tests, but it is not supported in the current environment.");let n=new we(this.getWorkerResources(),0,(r=this.config.suppressNativeLog)!=null?r:!1,this.logger());try{yield n.moduleInit([]);let s=yield n.wllamaStart();if(!s.success)throw new b(`Error while calling start function, result = ${s}`);let a=yield n.wllamaAction("test_backend_ops",{_name:"tbop_req",args:["test-backend-ops",...e]});return{retcode:a.retcode,success:a.success}}finally{yield n.wllamaExit()}})}_getDebugInfo(){return d(this,null,function*(){return this.checkModelLoaded(),yield this.proxy.wllamaDebug()})}jsonDecode(e){try{return JSON.parse(e)}catch{throw this.logger().error("Failed to parse JSON:",e),new b("Failed to parse model output","inference_error")}}replaceMedia(e,r){return e.map(n=>{if(n.type==="text")return n;if(!this.mediaMarker)throw new b("Media marker is undefined","inference_error");return r.push(n.data),{type:"text",text:this.mediaMarker}})}prepareMultimodalInput(e){let r=e.messages,n=[],s=[];for(let a of r)Array.isArray(a.content)?n.push(B(M({},a),{content:this.replaceMedia(a.content,s)})):n.push(a);return{params:B(M({},e),{messages:n}),files:s}}prepareEmbeddingInput(e){let r=[],n=i=>typeof i=="object"&&i!==null&&"type"in i&&(i.type==="text"||i.type==="image"),s=i=>Array.isArray(i)&&i.length>0&&i.every(n),a=i=>{if(i.some(c=>c.type==="text"&&typeof c.text!="string"))throw new b('Text input must contain a string in "text"',"inference_error");let l=this.replaceMedia(i,r).map(c=>c.text).join("");if(l.length===0)throw new b("Input content cannot be empty","inference_error");return l},o=e;if(s(e)?o=a(e):Array.isArray(e)&&e.length>0&&e.every(s)&&(o=e.map(a)),r.length>0&&!this.supportInputModality("image"))throw new b("Image input is not supported by the loaded model","inference_error");return{input:o,files:r}}cancelRequest(e){return d(this,null,function*(){try{yield this.proxy.wllamaAction("cancel",{_name:"cncl_req",req_id:e})}catch(r){this.logger().warn("Failed to cancel request",e,r)}})}getSpeechChunks(e,r){return Ue(this,null,function*(){let n=e,{speaker_ref:s,abortSignal:a}=n,o=Le(n,["speaker_ref","abortSignal"]);if(a?.aborted)throw new oe;if(this.proxy!==r)throw new b("The model of this speech stream is not loaded anymore","inference_error");let i=this.seed!==void 0?{seed:this.seed}:{},l=yield new K(r.wllamaAction("tts",{_name:"tts__req",data_json:JSON.stringify(M(M({},i),o)),files:s?[new Uint8Array(s)]:[]}));if(!l.success)throw new b(l.message||"Model failed to start speech generation","inference_error");let c=l.req_id,u=()=>d(this,null,function*(){this.proxy===r&&(yield this.cancelRequest(c))}),h=()=>void u();a?.addEventListener("abort",h,{once:!0});let y=!1;try{for(;;){if(a?.aborted)throw new oe;let g=yield new K(r.wllamaAction("get_result",{_name:"gres_req",req_id:c}));if(a?.aborted)throw new oe;if(y=!g.has_more,g.data_json){let f=this.jsonDecode(g.data_json);if(g.is_error)throw new b(f.message||"Unknown speech error","inference_error");yield{audio:g.data_raw.slice().buffer,sample_rate:f.sample_rate,final:f.final}}if(y)return}}finally{a?.removeEventListener("abort",h),y||(yield new K(u()))}})}getSingleResult(e,r){return d(this,null,function*(){let n=!1;try{for(;;){let s=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:e}),a=s.data_json;if(a&&a.length>0){if(s.is_error){let o=this.jsonDecode(a);throw new b(o.message||`Unknown ${r} error`,"inference_error")}return n=!0,this.jsonDecode(a)}if(!s.has_more){n=!0;break}}throw new b(`No ${r} result received`,"inference_error")}finally{n||(yield this.cancelRequest(e))}})}getResponse(e,r,n){return d(this,null,function*(){var s,a;let o=null,i=!1;try{for(;;){if((s=e.abortSignal)!=null&&s.aborted)throw new oe;let l=yield this.proxy.wllamaAction("get_result",{_name:"gres_req",req_id:n}),c=l.data_json;if(!c||c.length===0){if(l.has_more)continue;i=!0;break}if(c=="null")continue;let u=this.jsonDecode(c);if(o=u,l.is_error)throw this.logger().error("Model returned an error:",u),new b(u.message||"Unknown inference error","inference_error");if(r){Array.isArray(u)||(u=[u]);for(let h of u)(a=e.onData)==null||a.call(e,h),o=h}if(!l.has_more){i=!0;break}}}finally{i||(yield this.cancelRequest(n))}return o})}checkWasmVersion(e){return d(this,null,function*(){let r=s=>s?.split("-").pop();if(r(e)===r(ye))return;let n=`wasm file version (${e??"unknown"}) does not match the expected version (${ye})`;if(this.config.skipVersionCheck){this.logger().warn(n);return}throw yield this.exit(),new b(`${n}. Use the wasm file from the same release, or set skipVersionCheck to ignore this error`,"version_mismatch")})}getWorkerResources(){let e={wasmPath:Oe(this.pathConfig.default),compat:!1};return(be()?!gt():un())&&(this.compat?(this.compat.wasm===et.wasm&&(this.logger().warn("Compatibility mode is activated, using resources from CDN. To use local resources, please refer to @wllama/wllama-compat package."),this.logger().warn("IMPORTANT: Performance will be significantly degraded in compatibility mode.")),e.wasmPath=Oe(this.compat.wasm),e.jsPath=this.compat.worker,e.compat=!0):this.logger().warn("Not using compat mode, the browser does not support JSPI or wasm relaxed SIMD: WebGPU and models over 4GB are disabled")),be()&&!ce()&&this.logger().warn('This version of Firefox does not support JSPI, WebGPU and models over 4GB are disabled. Consider updating it, or enabling "javascript.options.wasm_js_promise_integration" in "about:config".'),e}};m(Mt,"RPC_NEEDS_ASYNC_READ","The model does not fit in one wasm instance (4GB): rpc workers need a browser with JSPI, or the compat build (see setCompat)");var In=Mt;function Tn(t){return t instanceof Uint8Array||ArrayBuffer.isView(t)&&t.constructor.name==="Uint8Array"}function he(t,...e){if(!Tn(t))throw new Error("Uint8Array expected");if(e.length>0&&!e.includes(t.length))throw new Error("Uint8Array expected of length "+e+", got length="+t.length)}function Te(t,e=!0){if(t.destroyed)throw new Error("Hash instance has been destroyed");if(e&&t.finished)throw new Error("Hash#digest() has already been called")}function St(t,e){he(t);let r=e.outputLen;if(t.length<r)throw new Error("digestInto() expects output buffer of length at least "+r)}function re(...t){for(let e=0;e<t.length;e++)t[e].fill(0)}function fe(t){return new DataView(t.buffer,t.byteOffset,t.byteLength)}function j(t,e){return t<<32-e|t>>>e}function Pn(t){if(typeof t!="string")throw new Error("string expected");return new Uint8Array(new TextEncoder().encode(t))}function Pe(t){return typeof t=="string"&&(t=Pn(t)),he(t),t}var ue=class{};function Et(t){let e=n=>t().update(Pe(n)).digest(),r=t();return e.outputLen=r.outputLen,e.blockLen=r.blockLen,e.create=()=>t(),e}function Ln(t,e,r,n){if(typeof t.setBigUint64=="function")return t.setBigUint64(e,r,n);let s=BigInt(32),a=BigInt(4294967295),o=Number(r>>s&a),i=Number(r&a),l=n?4:0,c=n?0:4;t.setUint32(e+l,o,n),t.setUint32(e+c,i,n)}function Nt(t,e,r){return t&e^~t&r}function Rt(t,e,r){return t&e^t&r^e&r}var me=class extends ue{constructor(e,r,n,s){super(),this.finished=!1,this.length=0,this.pos=0,this.destroyed=!1,this.blockLen=e,this.outputLen=r,this.padOffset=n,this.isLE=s,this.buffer=new Uint8Array(e),this.view=fe(this.buffer)}update(e){Te(this),e=Pe(e),he(e);let{view:r,buffer:n,blockLen:s}=this,a=e.length;for(let o=0;o<a;){let i=Math.min(s-this.pos,a-o);if(i===s){let l=fe(e);for(;s<=a-o;o+=s)this.process(l,o);continue}n.set(e.subarray(o,o+i),this.pos),this.pos+=i,o+=i,this.pos===s&&(this.process(r,0),this.pos=0)}return this.length+=e.length,this.roundClean(),this}digestInto(e){Te(this),St(e,this),this.finished=!0;let{buffer:r,view:n,blockLen:s,isLE:a}=this,{pos:o}=this;r[o++]=128,re(this.buffer.subarray(o)),this.padOffset>s-o&&(this.process(n,0),o=0);for(let h=o;h<s;h++)r[h]=0;Ln(n,s-8,BigInt(this.length*8),a),this.process(n,0);let i=fe(e),l=this.outputLen;if(l%4)throw new Error("_sha2: outputLen should be aligned to 32bit");let c=l/4,u=this.get();if(c>u.length)throw new Error("_sha2: outputLen bigger than state");for(let h=0;h<c;h++)i.setUint32(4*h,u[h],a)}digest(){let{buffer:e,outputLen:r}=this;this.digestInto(e);let n=e.slice(0,r);return this.destroy(),n}_cloneInto(e){e||(e=new this.constructor),e.set(...this.get());let{blockLen:r,buffer:n,length:s,finished:a,destroyed:o,pos:i}=this;return e.destroyed=o,e.finished=a,e.length=s,e.pos=i,s%r&&e.buffer.set(n),e}clone(){return this._cloneInto()}},J=Uint32Array.from([1779033703,3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]);var Dn=Uint32Array.from([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),Y=new Uint32Array(64),pe=class extends me{constructor(e=32){super(64,e,8,!1),this.A=J[0]|0,this.B=J[1]|0,this.C=J[2]|0,this.D=J[3]|0,this.E=J[4]|0,this.F=J[5]|0,this.G=J[6]|0,this.H=J[7]|0}get(){let{A:e,B:r,C:n,D:s,E:a,F:o,G:i,H:l}=this;return[e,r,n,s,a,o,i,l]}set(e,r,n,s,a,o,i,l){this.A=e|0,this.B=r|0,this.C=n|0,this.D=s|0,this.E=a|0,this.F=o|0,this.G=i|0,this.H=l|0}process(e,r){for(let h=0;h<16;h++,r+=4)Y[h]=e.getUint32(r,!1);for(let h=16;h<64;h++){let y=Y[h-15],g=Y[h-2],f=j(y,7)^j(y,18)^y>>>3,p=j(g,17)^j(g,19)^g>>>10;Y[h]=p+Y[h-7]+f+Y[h-16]|0}let{A:n,B:s,C:a,D:o,E:i,F:l,G:c,H:u}=this;for(let h=0;h<64;h++){let y=j(i,6)^j(i,11)^j(i,25),g=u+y+Nt(i,l,c)+Dn[h]+Y[h]|0,p=(j(n,2)^j(n,13)^j(n,22))+Rt(n,s,a)|0;u=c,c=l,l=i,i=o+g|0,o=a,a=s,s=n,n=g+p|0}n=n+this.A|0,s=s+this.B|0,a=a+this.C|0,o=o+this.D|0,i=i+this.E|0,l=l+this.F|0,c=c+this.G|0,u=u+this.H|0,this.set(n,s,a,o,i,l,c,u)}roundClean(){re(Y)}destroy(){this.set(0,0,0,0,0,0,0,0),re(this.buffer)}};var Ct=Et(()=>new pe);var Bn=Ct;export{vt as CacheManager,In as Wllama,Bn as sha256};
/*! Bundled license information:

@noble/hashes/esm/utils.js:
  (*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) *)
*/
