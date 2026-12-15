export const CSV_LIMITS: Readonly<{bytes:number;rows:number;cols:number;cell:number;samples:number}>;
export type CsvEncoding='utf-8'|'shift_jis'|'utf-16le'|'utf-16be';
export type CsvOptions={delimiter?:','|'\t'|';';required?:string[];uniqueColumn?:string;encoding?:CsvEncoding};
export type CsvSample={code:string;row:number;column:number|null;severity:'error'|'warning'};
export type CsvReport={ok:true;delimiter:string;dataRows:number;columns:number;missingRequiredColumns:string[];counts:Record<string,number>;samples:CsvSample[];encoding?:CsvEncoding}|{ok:false;code:string;row?:number;column?:number;encoding?:CsvEncoding};
export function inspectCsvText(text:string,options?:CsvOptions):CsvReport;
export function inspectCsvFile(file:Pick<File,'size'|'arrayBuffer'>,options?:CsvOptions):Promise<CsvReport>;
