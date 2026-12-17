/** One CSV field: quoted when it needs to be, and never read by a spreadsheet as a formula. */
export function csvField(value: unknown): string {
  let text = value instanceof Date ? value.toISOString() : value == null ? '' : String(value);
  // =, +, -, @ (and tab / carriage return) at the start make Excel and Sheets run the cell.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function csvRow(values: unknown[]): string {
  return values.map(csvField).join(',');
}
