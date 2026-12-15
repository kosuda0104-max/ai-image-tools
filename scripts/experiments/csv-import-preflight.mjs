// Filewisp CSV import preflight experiment. Runs locally; no data is sent or retained.
export const CSV_LIMITS=Object.freeze({bytes:2_000_000, rows:20_000, cols:128, cell:32_768, samples:24});
const separators=[',','\t',';'];
const codes=new Set(['utf-8','shift_jis','utf-16le','utf-16be']);
class CsvIssue extends Error {
  constructor(code,row,column){super(code);this.code=code;this.row=row;this.column=column}
}
function detect(text) {
  const counts=[0,0,0];
  let quote=false;
  for(let p=0;p<text.length;p++){
    const c=text[p];
    if(c==='"'){
      if(quote&&text[p+1]==='"')p++;else quote=!quote;
    }else if(!quote){
      if(c==='\r'||c==='\n'){if(counts.some(Boolean)||text.slice(0,p).trim())break;else continue}
      const n=separators.indexOf(c);if(n>=0)counts[n]++;
    }
  }
  return separators[counts.indexOf(Math.max(...counts))];
}
const norm=s=>s.trim().normalize('NFKC').toLowerCase();
function scan(text,delimiter,visit){
  let row=1,column=1,state='start',value='',fields=[],hasData=false;
  const add=c=>{value+=c;if(value.length>CSV_LIMITS.cell)throw new CsvIssue('cell_limit',row,column)};
  const field=()=>{
    if(column>CSV_LIMITS.cols)throw new CsvIssue('column_limit',row,column);
    fields.push(value);value='';column++;state='start';
  };
  const finish=()=>{
    if(hasData||fields.length||value!==''){
      field();visit(fields,row);
    }
    row++;column=1;fields=[];value='';state='start';hasData=false;
  };
  for(let p=0;p<text.length;p++){
    const c=text[p];
    if(state==='quoted'){
      if(c==='"'){
        if(text[p+1]==='"'){add('"');p++}else state='closed';
      }else add(c);
    }else if(c===delimiter){hasData=true;field()}
    else if(c==='\r'||c==='\n'){if(c==='\r'&&text[p+1]==='\n')p++;finish()}
    else{
      hasData=true;
      if(state==='closed'||(c==='"'&&state!=='start'))throw new CsvIssue('invalid_quote',row,column);
      if(c==='"')state='quoted';else{add(c);state='plain'}
    }
  }
  if(state==='quoted')throw new CsvIssue('unclosed_quote',row,column);
  finish();
}
export function inspectCsvText(input,options={}){
  if(typeof input!=='string'||input.length>CSV_LIMITS.bytes)return {ok:false,code:'input_limit'};
  const text=input.replace(/^\uFEFF/,'');
  if(text.includes('\0'))return {ok:false,code:'binary_content'};
  const delimiter=options.delimiter??detect(text);
  const required=options.required??[];
  if(!separators.includes(delimiter)||!Array.isArray(required)||required.length>CSV_LIMITS.cols||
     required.some(s=>typeof s!=='string'||s.length>256)||
     (options.uniqueColumn!=null&&(typeof options.uniqueColumn!=='string'||options.uniqueColumn.length>256)))
    return {ok:false,code:'invalid_options'};
  let header=null,dataRows=0,requiredIndices=[],unique=-1;
  const missingRequiredColumns=[];
  const seen=new Set(),samples=[],counts=Object.create(null);
  const issue=(code,row,column,severity='error')=>{
    counts[code]=(counts[code]??0)+1;
    if(samples.length<CSV_LIMITS.samples)samples.push({code,row,column,severity});
  };
  try {
    scan(text,delimiter,(cells,row)=>{
      if(!header){
        header=cells.map(norm);
        const names=new Set();
        header.forEach((name,i)=>{
          if(cells[i].includes('\ufffd'))issue('replacement_character',row,i+1,'warning');
          if(!name)issue('blank_header',row,i+1);
          else if(names.has(name))issue('duplicate_header',row,i+1);
          names.add(name);
        });
        for(const key of new Set(required.map(norm).filter(Boolean))){
          const n=header.indexOf(key);
          if(n<0){missingRequiredColumns.push(key);issue('missing_required_header',row,null)}
          else requiredIndices.push(n);
        }
        const target=options.uniqueColumn==null?null:norm(options.uniqueColumn);
        unique=target==null?header.findIndex(h=>['id','sku','商品id','顧客id'].includes(h)):header.indexOf(target);
        if(target!=null&&unique<0)issue('missing_unique_header',row,null);
        return;
      }
      if(++dataRows>CSV_LIMITS.rows)throw new CsvIssue('row_limit',row);
      if(cells.length!==header.length)issue('row_width',row,null);
      for(const n of requiredIndices)if(!cells[n]?.trim())issue('missing_required_value',row,n+1);
      const key=cells[unique]?.trim();
      if(key){if(seen.has(key))issue('duplicate_value',row,unique+1);else seen.add(key)}
      cells.forEach((cell,i)=>{
        const value=cell.trim();
        if(/^0[0-9]+$/.test(value))issue('leading_zero',row,i+1,'warning');
        if(value.includes('\ufffd'))issue('replacement_character',row,i+1,'warning');
      });
    });
  }catch(e){
    if(e instanceof CsvIssue)return {ok:false,code:e.code,row:e.row,column:e.column};
    throw e;
  }
  if(!header)return {ok:false,code:'empty_file'};
  return {ok:true,delimiter,dataRows,columns:header.length,missingRequiredColumns,counts,samples};
}
export async function inspectCsvFile(file,{encoding='utf-8',...options}={}){
  if(!Number.isSafeInteger(file?.size)||file.size<1||file.size>CSV_LIMITS.bytes)return {ok:false,code:'file_limit'};
  if(!codes.has(encoding))return {ok:false,code:'invalid_encoding'};
  let bytes;
  try{bytes=new Uint8Array(await file.arrayBuffer())}catch{return {ok:false,code:'read_failed'}}
  if(bytes.length!==file.size)return {ok:false,code:'read_failed'};
  if(bytes[0]===255&&bytes[1]===254)encoding='utf-16le';
  if(bytes[0]===254&&bytes[1]===255)encoding='utf-16be';
  if(bytes[0]===239&&bytes[1]===187&&bytes[2]===191)encoding='utf-8';
  let text;
  try {text=new TextDecoder(encoding,{fatal:true}).decode(bytes)}
  catch{return {ok:false,code:'decode_failed',encoding}}
  return {...inspectCsvText(text,options),encoding};
}
