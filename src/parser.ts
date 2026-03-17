import type { AsciiDocParserOptions, AsciiDocParseResult } from './types.js';
import { formatInline } from './inline.js';

/** Slug for heading id: lowercase, replace spaces with _, strip non-alnum */
function slug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
}

/** Escape HTML text content */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface TocEntry {
  level: number;
  title: string;
  id: string;
}

interface ListItem {
  depth: number;
  ordered: boolean;
  text: string;
}

/**
 * Lightweight AsciiDoc parser (no asciidoctor dependency).
 * Supports: headings =..======, paragraphs, #hashtags, nostr links,
 * wikilinks, URLs, *bold* _italic_ `code`, ~~strikethrough~~, ~sub~ ^sup^, nested/ordered lists.
 */
export function parseAsciiDoc(
  content: string,
  options: AsciiDocParserOptions = {}
): AsciiDocParseResult {
  const { toc = false } = options;
  const lines = content.split(/\r?\n/);
  const tocEntries: TocEntry[] = [];
  const blocks: string[] = [];
  let i = 0;

  function pushBlock(html: string): void {
    if (html) blocks.push(html);
  }

  function parseHeadingLevel(line: string): number {
    let n = 0;
    while (line[n] === '=' && n < 6) n++;
    if (n >= 1 && line[n] === ' ') return n;
    return 0;
  }

  function getListInfo(trimmed: string): { depth: number; ordered: boolean; text: string } | null {
    const ul = trimmed.match(/^(\*+)\s+(.*)$/);
    if (ul) return { depth: ul[1].length, ordered: false, text: ul[2] ?? '' };
    const ol = trimmed.match(/^(\.+)\s+(.*)$/);
    if (ol) return { depth: ol[1].length, ordered: true, text: ol[2] ?? '' };
    const dash = trimmed.match(/^(-\s+)(.*)$/);
    if (dash) return { depth: 1, ordered: false, text: dash[2] ?? '' };
    const num = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (num) return { depth: 1, ordered: true, text: num[2] ?? '' };
    return null;
  }

  function flushParagraph(buf: string[]): void {
    if (buf.length === 0) return;
    const text = buf.join(' ').trim();
    if (text) pushBlock('<p>' + formatInline(text, options) + '</p>');
  }

  function flushListNested(items: ListItem[]): void {
    if (items.length === 0) return;
    const stack: { tag: string; depth: number }[] = [];
    const out: string[] = [];

    for (const it of items) {
      while (stack.length > 0 && stack[stack.length - 1].depth >= it.depth) {
        out.push('</' + stack.pop()!.tag + '>');
      }
      const tag = it.ordered ? 'ol' : 'ul';
      const needOpen = stack.length === 0 || stack[stack.length - 1].depth < it.depth;
      if (needOpen) {
        stack.push({ tag, depth: it.depth });
        out.push('<' + tag + '>');
      }
      out.push('<li>' + formatInline(it.text.trim(), options) + '</li>');
    }
    while (stack.length > 0) out.push('</' + stack.pop()!.tag + '>');
    pushBlock(out.join(''));
  }

  let paraBuf: string[] = [];
  let listItems: ListItem[] = [];

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw;
    const trimmed = line.trim();

    if (trimmed === '') {
      flushParagraph(paraBuf);
      paraBuf = [];
      flushListNested(listItems);
      listItems = [];
      i++;
      continue;
    }

    const level = parseHeadingLevel(line);
    if (level >= 1) {
      flushParagraph(paraBuf);
      paraBuf = [];
      flushListNested(listItems);
      listItems = [];
      const title = line.slice(level).trimStart();
      const id = slug(title) || `_h${level}`;
      if (toc) tocEntries.push({ level, title, id });
      pushBlock(`<h${level} id="${escapeHtml(id)}">${formatInline(title, options)}</h${level}>`);
      i++;
      continue;
    }

    const listInfo = getListInfo(trimmed);
    if (listInfo) {
      flushParagraph(paraBuf);
      paraBuf = [];
      listItems.push(listInfo);
      i++;
      continue;
    }

    if (listItems.length > 0 && /^\s/.test(line)) {
      listItems[listItems.length - 1].text += ' ' + trimmed;
      i++;
      continue;
    }

    flushListNested(listItems);
    listItems = [];
    paraBuf.push(trimmed);
    i++;
  }

  flushParagraph(paraBuf);
  flushListNested(listItems);

  let tableOfContents = '';
  if (toc && tocEntries.length > 0) {
    const tocList = tocEntries
      .map((e) => `<li><a href="#${escapeHtml(e.id)}">${formatInline(e.title, options)}</a></li>`)
      .join('');
    tableOfContents = '<ul class="toc">' + tocList + '</ul>';
  }

  const html = blocks.join('\n');
  return { html, tableOfContents };
}

/**
 * Render a single event's content (e.g. kind 30818 or 30041) as HTML.
 * Use this for individual wiki or section events.
 */
export function renderEventContent(
  content: string,
  options: AsciiDocParserOptions = {}
): string {
  return parseAsciiDoc(content, options).html;
}
