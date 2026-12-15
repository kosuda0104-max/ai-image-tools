import test from 'node:test';
import {dimensions,preflight} from './seller-photo-preflight.mjs';
const eq=(actual,want)=>{if(JSON.stringify(actual)!==JSON.stringify(want))throw new Error(JSON.stringify({actual,want}))};
const png=(w,h)=>{const b=new Uint8Array(33),d=new DataView(b.buffer);b.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);d.setUint32(16,w);d.setUint32(20,h);return b};
const jpg=(m=194)=>Uint8Array.from([255,216,255,225,0,4,1,2,255,m,0,11,8,0,3,0,7,1,1,17,0]);
const webp=(t,n)=>{const b=new Uint8Array(20+n+n%2),d=new DataView(b.buffer);for(const [i,s] of [[0,'RIFF'],[8,'WEBP'],[12,t]])b.set([...s].map(c=>c.charCodeAt(0)),i);d.setUint32(4,b.length-8,true);d.setUint32(16,n,true);return b};
const file=(b,size=b.length)=>({size,slice(a,z){eq([a,z],[0,65536]);return {async arrayBuffer(){return b.buffer}}}});
const cases=[
 ['PNG header',()=>eq(dimensions(png(1280,640)),{format:'png',width:1280,height:640})],
 ['progressive and baseline JPEG',()=>{for(const m of [192,194])eq(dimensions(jpg(m)),{format:'jpeg',width:7,height:3})}],
 ['truncated JPEG',()=>eq(dimensions(jpg().slice(0,-1)),null)],
 ['malformed JPEG marker size',()=>{const b=jpg();b[5]=1;eq(dimensions(b),null)}],
 ['WebP extended and animation rejection',()=>{const b=webp('VP8X',10);b.set([255,4,0,127,2,0],24);eq(dimensions(b),{format:'webp',width:1280,height:640});b[20]=2;eq(dimensions(b),null)}],
 ['WebP lossless and incorrect container size',()=>{const b=webp('VP8L',5);b[20]=47;new DataView(b.buffer).setUint32(21,1279|(639<<14),true);eq(dimensions(b),{format:'webp',width:1280,height:640});eq(dimensions(b,b.length+1),null)}],
 ['WebP lossy',()=>{const b=webp('VP8 ',10),d=new DataView(b.buffer);b.set([157,1,42],23);d.setUint16(26,1280,true);d.setUint16(28,640,true);eq(dimensions(b),{format:'webp',width:1280,height:640});b[20]=1;eq(dimensions(b),null)}],
 ['exact pixel cap',async()=>eq(await preflight(file(png(4000,4000))),{ok:true,format:'png',width:4000,height:4000})],
 ['reject oversized dimensions before decode',async()=>eq(await preflight(file(png(4000,4001))),{ok:false,reason:'pixels'})],
 ['reject bytes before reading',async()=>eq(await preflight({size:10_000_001,slice(){throw Error('unexpected read')}}),{ok:false,reason:'bytes'})],
 ['reject unknown headers',async()=>eq(await preflight(file(new Uint8Array(3))),{ok:false,reason:'header'})],
 ['bounded read from a larger file',async()=>eq(await preflight(file(png(1280,1280),400_000)),{ok:true,format:'png',width:1280,height:1280})]
];
for(const [name,fn] of cases) test(name,fn);
