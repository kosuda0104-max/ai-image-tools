// Bounded header preflight; not a decoder or whole-file validator.
export const HEADER_BYTES = 65536;
export const MAX_PIXELS = 16_000_000;
export function dimensions(input, fileBytes = input.byteLength) {
  const b = input.subarray(0, HEADER_BYTES);
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tag = (p, t) => [...t].every((c,i) => b[p+i] === c.charCodeAt(0));
  const ret = (format,width,height) => width && height ? {format,width,height} : null;
  if (b.length >= 33 && [137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x)) {
    if (d.getUint32(8)!==13 || !tag(12,'IHDR')) return null;
    return ret('png',d.getUint32(16),d.getUint32(20));
  }
  if (b[0]===255 && b[1]===216) {
    let p=2;
    while (p+1<b.length) {
      if (b[p++]!==255) return null;
      while (p<b.length && b[p]===255) p++;
      const m=b[p++];
      if (m===0 || m===0xda || m===0xd9 || p+2>b.length) return null;
      const n=d.getUint16(p);
      if (n<2 || p+n>b.length) return null;
      if ([0xc0,0xc1,0xc2].includes(m)) {
        if (n<11 || ![1,3,4].includes(b[p+7]) || n!==8+3*b[p+7]) return null;
        return ret('jpeg',d.getUint16(p+5),d.getUint16(p+3));
      }
      p+=n;
    }
    return null;
  }
  if (b.length>=20 && tag(0,'RIFF') && tag(8,'WEBP')) {
    const end=d.getUint32(4,true)+8, n=d.getUint32(16,true);
    if (end!==fileBytes || 20+n+n%2>end) return null;
    if (tag(12,'VP8X') && n===10 && b.length>=30 && !(b[20]&2)) {
      const u24=p=>b[p]+b[p+1]*256+b[p+2]*65536;
      return ret('webp',u24(24)+1,u24(27)+1);
    }
    if (tag(12,'VP8L') && n>=5 && b.length>=25 && b[20]===47) {
      const x=d.getUint32(21,true);
      return x>>>29 ? null : ret('webp',1+(x&16383),1+((x>>>14)&16383));
    }
    if (tag(12,'VP8 ') && n>=10 && b.length>=30 && !(b[20]&1) &&
        b[23]===157 && b[24]===1 && b[25]===42) {
      return ret('webp',d.getUint16(26,true)&16383,d.getUint16(28,true)&16383);
    }
  }
  return null;
}
export async function preflight(file) {
  if (!Number.isSafeInteger(file.size) || file.size<1 || file.size>10_000_000)
    return {ok:false,reason:'bytes'};
  const head=new Uint8Array(await file.slice(0,HEADER_BYTES).arrayBuffer());
  const result=dimensions(head,file.size);
  if (!result) return {ok:false,reason:'header'};
  if (result.width>MAX_PIXELS/result.height) return {ok:false,reason:'pixels'};
  return {ok:true,...result};
}
