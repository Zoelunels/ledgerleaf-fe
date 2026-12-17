/**
 * Builds a CSV (RFC 4180) from rows of strings. Money cells are written exactly as the API sent them. A text cell that
 * starts with = + - @ is prefixed with an apostrophe so a spreadsheet never evaluates it as a formula; numeric cells
 * (which may legitimately start with "-") are left alone.
 */
const NUMERIC = /^-?\d+(\.\d+)?$/;

export function csvCell(v: string): string {
  let s = v;
  if (/^[=+\-@\t\r]/.test(s) && !NUMERIC.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function toCsv(rows: string[][]): string {
  return `${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** Saves text as a file in the browser. */
export function download(fileName: string, text: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
