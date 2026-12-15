import test from 'node:test';
import {CSV_LIMITS,inspectCsvText,inspectCsvFile} from './csv-import-preflight.mjs';
const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify({a,b}))};
const calls=[];
const cases=[
 ['quoted commas, escaped quotes, CRLF and multiline fields',()=>{const r=inspectCsvText('ID,name,memo\r\n001,"山田,商店","a\n""b"""\r\n002,佐藤,end');eq([r.ok,r.columns,r.dataRows,r.counts.leading_zero],[true,3,2,2]);}],
 ['duplicate ID, required blanks and missing header',()=>{const r=inspectCsvText('ID,name\nA,\nA,test',{required:['name','email']});eq({...r.counts},{missing_required_header:1,missing_required_value:1,duplicate_value:1});eq(r.missingRequiredColumns,['email']);}],
 ['duplicate and blank headers, no data leaked',()=>{const r=inspectCsvText('ID, id ,\nSecret,ok,\nSecret,ok,');eq({...r.counts},{duplicate_header:1,blank_header:1,duplicate_value:1});eq(JSON.stringify(r).includes('Secret'),false);}],
 ['tab detection ignores quoted delimiter and blank prefix',()=>{const r=inspectCsvText('\n\n"id,code"\titem\n002\tcar');eq([r.delimiter,r.columns,r.dataRows],['\t',2,1]);}],
 ['semicolon detected',()=>eq(inspectCsvText('id;name\n1;a').delimiter,';')],
 ['misaligned row width',()=>eq(inspectCsvText('id,name\n1,a,extra').counts.row_width,1)],
 ['invalid and unclosed quotes fail safely',()=>{eq(inspectCsvText('id,name\n1,"X').code,'unclosed_quote');eq(inspectCsvText('id,name\n1,"X"oops').code,'invalid_quote');}],
 ['warnings aggregate beyond sample cap without showing values',()=>{const r=inspectCsvText('id\n'+'007\n'.repeat(35));eq([r.samples.length,r.counts.leading_zero,r.counts.duplicate_value],[24,35,34]);}],
 ['row, column and cell caps',()=>{eq(inspectCsvText('a\n'+'1\n'.repeat(20001)).code,'row_limit');eq(inspectCsvText('a,'.repeat(128)+'z').code,'column_limit');eq(inspectCsvText('x\n'+'q'.repeat(32769)).code,'cell_limit');}],
 ['BOM, full-width header match, zero preservation',()=>{const r=inspectCsvText('\uFEFFＩＤ,name\n00012,ok',{required:['id']});eq([r.counts.leading_zero,r.samples[0].column],[1,1]);}],
 ['empty, binary and invalid configuration rejected',()=>{eq(inspectCsvText('').code,'empty_file');eq(inspectCsvText('a\0').code,'binary_content');eq(inspectCsvText('a',{delimiter:'|'}).code,'invalid_options');}],
 ['file size rejected before reading',async()=>{const r=await inspectCsvFile({size:CSV_LIMITS.bytes+1,arrayBuffer(){calls.push('bad')}});eq([r.code,calls.length],['file_limit',0]);}],
 ['custom uniqueness and exact case sensitivity',()=>{const r=inspectCsvText('key,val\nA,test\na,test\nA,test',{uniqueColumn:'key'});eq(r.counts.duplicate_value,1);}],
 ['existing replacement character flagged',()=>{const r=inspectCsvText('id,name\nA,u\ufffd');eq(r.counts.replacement_character,1);}],
];
for(const [title,fn] of cases)test(title,fn);
test('fatal UTF-8 rejects Shift JIS unless explicitly selected',async()=>{
 const b=Uint8Array.from([105,100,44,110,97,109,101,10,49,44,0x82,0xa0]);
 const file={size:b.length,arrayBuffer:async()=>b.buffer};
 eq((await inspectCsvFile(file)).code,'decode_failed');
 const report=await inspectCsvFile(file,{encoding:'shift_jis'});
 eq([report.ok,report.dataRows,report.encoding],[true,1,'shift_jis']);
});
test('UTF-16 BOM selects decoder without asking',async()=>{
 const b=Uint8Array.from([255,254,105,0,100,0,10,0,49,0]);
 const r=await inspectCsvFile({size:b.length,arrayBuffer:async()=>b.buffer});
 eq([r.ok,r.dataRows,r.encoding],[true,1,'utf-16le']);
});
