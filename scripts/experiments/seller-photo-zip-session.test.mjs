import test from 'node:test';
import { createPhotoZipSession } from './seller-photo-zip-session.mjs';
const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({a,b}))};
const make = (extra={}) => {
  const calls=[], timers=[];
  let cycle=0;
  const session=createPhotoZipSession({
    check: async f=>{calls.push('check:'+f.name);return {ok:true}},
    processZip: async f=>{calls.push('zip:'+f.map(x=>x.name).join(','));return {type:'application/zip',size:400}},
    createUrl: ()=>{calls.push('create');return 'blob:fixture-'+ ++cycle},
    revokeUrl: u=>calls.push('revoke:'+u),
    later:(f,ms)=>timers.push({f,ms}),
    ...extra,
  });
  return {session,calls,timers};
};
const files=Array.from({length:12},(_,i)=>({name:String(i+1),size:100}));
const cases=[
 ['12 images checked before conversion, then ZIP link is available',async()=>{const {session,calls}=make();eq(await session.prepare(files),{ok:true,href:'blob:fixture-1',filename:'base-product-photos.zip'});eq(calls,[...files.map(f=>'check:'+f.name),'zip:'+files.map(f=>f.name).join(','),'create'])}],
 ['byte/count limits before reading',async()=>{const {session,calls}=make();eq((await session.prepare([...files,files[0]])).reason,'count');eq((await session.prepare(Array(4).fill({size:9_000_000}))).reason,'bytes');eq(calls,[])}],
 ['bad fourth image does not decode any photos',async()=>{let i=0;const {session,calls}=make({check:async()=>++i===4?{ok:false,reason:'pixels'}:{ok:true}});eq(await session.prepare(files),{ok:false,reason:'pixels',index:3});eq(calls,[])}],
 ['oversized output never becomes a link',async()=>{const {session,calls}=make({processZip:async()=>({type:'application/zip',size:8_000_001})});eq((await session.prepare(files)).reason,'zip');eq(calls.includes('create'),false)}],
 ['duplicate taps and reset do not produce a stale result',async()=>{let finish;const gate=new Promise(r=>finish=r);const {session,calls}=make({processZip:()=>gate});const a=session.prepare(files.slice(0,1));eq((await session.prepare(files)).reason,'busy');session.reset();finish({type:'application/zip',size:80});eq((await a).reason,'canceled');eq(calls.includes('create'),false)}],
 ['download URLs are retained briefly, then released',async()=>{const {session,calls,timers}=make();await session.prepare(files);session.reset();session.reset();eq(timers.length,1);eq(timers[0].ms,60000);eq(calls.includes('revoke:blob:fixture-1'),false);timers[0].f();eq(calls.at(-1),'revoke:blob:fixture-1')}],
 ['rapid batches bound retained Blob URLs',async()=>{const {session,timers}=make();for(let i=0;i<3;i++)eq((await session.prepare(files)).ok,true);eq((await session.prepare(files)).reason,'download-cooldown');timers[0].f();eq((await session.prepare(files)).ok,true)}],
 ['ZIP packer failure yields no download, retry possible',async()=>{let fail=true;const {session}=make({processZip:async()=>{if(fail)throw Error('fixture');return {type:'application/zip',size:800}}});eq((await session.prepare(files)).reason,'processing');fail=false;eq((await session.prepare(files)).ok,true)}],
];
for(const [n,f] of cases) test(n,f);
