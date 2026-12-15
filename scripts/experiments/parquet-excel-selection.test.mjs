import test from 'node:test';
import { deepStrictEqual as equal, throws as assertThrows } from 'node:assert/strict';
import { narrowParquetRows, limits } from './parquet-excel-selection.mjs';
const throws=(fn,code)=>assertThrows(fn,{code});
const schema=['id','status','amount','hidden'];
const source=[
 ['001','ready',14,{ unselected: true }],
 ['002','pending',15,null],
 ['003','ready',17,null],
];
const cases=[
['selected columns keep chosen order; filter column may be excluded',()=>{
  const out=narrowParquetRows(source,schema,{columns:['amount','id'],filter:{column:'status',op:'equals',value:'ready'}});
  equal(out,{headers:['amount','id'],rows:[[14,'001'],[17,'003']],scanned:3,partial:null});
}],
['contains is case-sensitive; no-match yields header-only output',()=>{
  equal(narrowParquetRows(source,schema,{columns:['id'],filter:{column:'status',op:'contains',value:'READY'}}).rows,[]);
}],
['blank filter differentiates zero/false from null and empty',()=>{
  equal(narrowParquetRows([[null],[''],[0],[false],[undefined]],['col'],{filter:{column:'col',op:'is-empty'}}).rows,[[null],[''],[null]]);
}],
['IDs, exact integers, dates and formula-looking input remain literal',()=>{
  const value=['=1+2','001',1234567890123456n,1234567890123456,new Date(0),true,3.25];
  equal(narrowParquetRows([value],['a','b','c','d','e','f','g']).rows,[['=1+2','001','1234567890123456','1234567890123456','1970-01-01T00:00:00.000Z',true,3.25]]);
}],
['reject already lossy numbers and nested cells without partial success',()=>{
  throws(()=>narrowParquetRows([[['nested']]],['x']), 'unsupported-cell');
  throws(()=>narrowParquetRows([[9007199254740992]],['x']), 'unsafe-number');
}],
['invalid or oversized schema, selection, filters, row before export',()=>{
  throws(()=>narrowParquetRows([],['x','x']), 'invalid-schema');
  throws(()=>narrowParquetRows([],Array.from({length:201},(_,i)=>String(i))), 'invalid-schema');
  throws(()=>narrowParquetRows([],['x'],{columns:['z']}), 'invalid-columns');
  throws(()=>narrowParquetRows([],['x'],{filter:{column:'z',op:'contains',value:'a'}}), 'invalid-filter');
  throws(()=>narrowParquetRows([[]],['x']), 'invalid-row');
  throws(()=>narrowParquetRows([],['x'],{rowLimit:0}), 'invalid-row-limit');
}],
['row limit distinguishes exact result from omitted matches',()=>{
  equal(narrowParquetRows([[1],[2]],['x'],{rowLimit:2}).partial,null);
  const out=narrowParquetRows([[1],[2],[3]],['x'],{rowLimit:2});
  equal([out.partial,out.rows.length,out.scanned],['row-limit',2,3]);
}],
['cell count and input scans are bounded',()=>{
  const labels=Array.from({length:200},(_,i)=>'c'+i), row=labels.map(()=>1);
  const result=narrowParquetRows(Array(1200).fill(row),labels);
  equal([result.rows.length,result.partial],[999,'row-limit']);
  let reads=0;
  function* iterable(){while(true){reads++;yield ['miss'];}}
  const scan=narrowParquetRows(iterable(),['x'],{filter:{column:'x',op:'equals',value:'hit'}});
  equal([scan.scanned,reads,scan.partial],[limits.scanRows,limits.scanRows+1,'scan-limit']);
}],
['text size caps are explicit',()=>{
  throws(()=>narrowParquetRows([['x'.repeat(limits.textCell+1)]],['x']), 'cell-text-too-long');
  const out=narrowParquetRows(Array(600).fill(['x'.repeat(limits.textCell)]),['x']);
  equal([out.partial,out.rows.length],['text-limit',488]);
}],
];
for(const [name,fn] of cases)test(name,fn);
