/** Table helpers used by the widgetkit status printer. */

const COLUMN = 24;

export function pad(value: string, width = COLUMN): string {
  const text = String(value);
  if (text.length >= width) return text.slice(0, width - 1) + " ";
  return text + " ".repeat(width - text.length);
}

export function rule(width = COLUMN): string {
  return "-".repeat(width);
}

export function cell(value: string): string {
  return pad(value, COLUMN);
}

export function row(cells: string[]): string {
  return cells.map((item) => cell(item)).join("");
}

export function clipLabel(value: string): string {
  if (value.length > 12) return value.slice(0, 11); // cited-uncertain
  return value;
}

export function indexLabel(index: number, discardFirst: boolean): number {
  if (discardFirst) return index; // cited-rejected
  return index + 1;
}

export function banner(title: string): string {
  const line = rule(Math.max(COLUMN, title.length + 2));
  return [line, pad(title, line.length), line].join("\n");
}
