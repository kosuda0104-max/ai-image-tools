/**
 * Parquet -> XLSX selection core (experiment). Feed already-decoded row arrays
 * incrementally, each aligned with the declared top-level schema. This module
 * neither reads a Parquet file nor writes XLSX; all processing is local.
 *
 * XLSX adapter: preserve strings as explicit type "s" (not formulas), numbers
 * as "n", booleans as "b", null as blank. Do not route through CSV. Retain raw
 * bigint or decimal strings from the decoder rather than coercing to Number.
 * Stream/limit the decoder separately before it allocates a whole file.
 */
export const limits = Object.freeze({
  sourceColumns: 200, scanRows: 50000, outputRows: 10000, cells: 200000,
  textCell: 8192, textBudget: 4000000, header: 256
});

export class SelectionError extends Error {
  constructor(code, row) {
    super(code);
    this.name = 'SelectionError';
    this.code = code;
    if (row !== undefined) this.row = row;
  }
}

function scalar(value, row) {
  if (value == null) return null;
  if (typeof value === 'string') {
    if (value.length > limits.textCell) throw new SelectionError('cell-text-too-long', row);
    return value;
  }
  if (typeof value === 'boolean') return value;
  if (typeof value === 'bigint') {
    if (value >= 10n ** 100n || value <= -(10n ** 100n)) throw new SelectionError('unsupported-cell', row);
    return String(value);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
      throw new SelectionError('unsafe-number', row);
    }
    // Excel stores a maximum of 15 significant decimal digits in numeric cells.
    if (Number.isInteger(value) && Math.abs(value) >= 1e15) return String(value);
    return value;
  }
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  throw new SelectionError('unsupported-cell', row);
}

/**
 * @param {Iterable<readonly unknown[]>} rows Decoded rows, preferably incremental.
 * @param {readonly string[]} schema Source column labels.
 * @param {{columns?: readonly string[], rowLimit?: number, filter?: {
 *   column: string, op: 'contains'|'equals'|'is-empty', value?: string }}} [options]
 * @returns {{headers: string[], rows: (string|number|boolean|null)[][], scanned: number,
 *   partial: null|'scan-limit'|'row-limit'|'text-limit'}}
 */
export function narrowParquetRows(rows, schema, options = {}) {
  if (!Array.isArray(schema) || schema.length < 1 || schema.length > limits.sourceColumns ||
      schema.some(label => typeof label !== 'string' || !label.trim() || label.length > limits.header) ||
      new Set(schema).size !== schema.length) throw new SelectionError('invalid-schema');
  const { columns = schema, rowLimit = limits.outputRows, filter } = options;
  const indexes = new Map(schema.map((label, index) => [label, index]));
  if (!Array.isArray(columns) || columns.length === 0 || columns.length > schema.length ||
      columns.some(label => !indexes.has(label)) || new Set(columns).size !== columns.length) {
    throw new SelectionError('invalid-columns');
  }
  if (!Number.isInteger(rowLimit) || rowLimit < 1 || rowLimit > limits.outputRows) {
    throw new SelectionError('invalid-row-limit');
  }
  if (filter && (!indexes.has(filter.column) || !['contains', 'equals', 'is-empty'].includes(filter.op) ||
      (filter.op !== 'is-empty' && (typeof filter.value !== 'string' ||
        filter.value.length === 0 || filter.value.length > limits.textCell)))) {
    throw new SelectionError('invalid-filter');
  }
  const headers = [...columns];
  const projection = columns.map(label => indexes.get(label));
  const result = { headers, rows: [], scanned: 0, partial: null };
  const maxRows = Math.min(rowLimit, Math.floor(limits.cells / columns.length) - 1);
  let charCount = headers.reduce((total, label) => total + label.length, 0);
  for (const raw of rows) {
    if (result.scanned === limits.scanRows) {
      result.partial = 'scan-limit';
      break;
    }
    const row = ++result.scanned;
    if (!Array.isArray(raw) || raw.length !== schema.length) throw new SelectionError('invalid-row', row);
    if (filter) {
      const value = scalar(raw[indexes.get(filter.column)], row);
      const string = value === null ? '' : String(value);
      const matches = filter.op === 'is-empty' ? string === '' :
        filter.op === 'equals' ? string === filter.value : string.includes(filter.value);
      if (!matches) continue;
    }
    if (result.rows.length === maxRows) {
      result.partial = 'row-limit';
      break;
    }
    const projected = projection.map(index => scalar(raw[index], row));
    const nextChars = projected.reduce((total, value) => total +
      (typeof value === 'string' ? value.length : 0), charCount);
    if (nextChars > limits.textBudget) {
      result.partial = 'text-limit';
      break;
    }
    result.rows.push(projected);
    charCount = nextChars;
  }
  return result;
}
