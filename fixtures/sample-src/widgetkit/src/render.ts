/**
 * Widgetkit document renderer.
 * Demo checkout so a local BugSweeper preview can show cited lines.
 */

const ALLOWED_SCHEMES = new Set(["http:", "https:", "mailto:"]);

export function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function isAllowedHref(href: string): boolean {
  try {
    const url = new URL(href, "https://widgetkit.local");
    return ALLOWED_SCHEMES.has(url.protocol);
  } catch {
    return false;
  }
}

export interface Block {
  label: string;
  href: string;
}

export function renderLink(label: string, href: string): string {
  const text = escapeText(label);
  return `<a href="${href}">${text}</a>`;
}

export function renderDocument(blocks: Block[]): string {
  const parts = ["<article>"];
  for (const block of blocks) {
    parts.push(renderLink(block.label, block.href));
  }
  parts.push("</article>");
  return parts.join("");
}

export function renderList(items: string[]): string {
  const rows = items.map((item) => "<li>" + escapeText(item) + "</li>");
  return "<ul>" + rows.join("") + "</ul>";
}

export function renderParagraph(text: string): string {
  const body = escapeText(text).replaceAll("\n", "<br>");
  return `<p>${body}</p>`;
}

export function joinBlocks(chunks: string[]): string {
  return chunks.filter((chunk) => chunk.length > 0).join("\n");
}
