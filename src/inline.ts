/**
 * Inline formatting: hashtags, nostr links, wikilinks, URLs,
 * bold, italic, code, strikethrough, subscript, superscript.
 */

import type { AsciiDocParserOptions } from './types.js';

const CODE_PLACEHOLDER = '\u0000CODE\u0000';

/** Bech32 nostr prefixes; min length after prefix to avoid false positives */
const NOSTR_PREFIX = /(?:nostr:)?(naddr1|npub1|nevent1|nprofile1|note1)([a-zA-HJ-NP-Z0-9]{20,})/g;

/** Hashtag: #word (word = alphanumeric + underscore, not inside URL or word) */
const HASHTAG = /(?:^|(?<=[\s>)]))#([a-zA-Z][a-zA-Z0-9_]*)/g;

/** Wikilink: [[id]] or [[id|label]] */
const WIKILINK = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g;

/** Bare URL (not in backticks); greedy so we consume trailing path */
const BARE_URL = /(https?:\/\/[^\s<>"']+)/g;

/** Strikethrough ~~text~~ */
const STRIKETHROUGH = /~~([^~]+)~~/g;

/** Subscript ~x~ (non-greedy, avoid matching ~~) */
const SUBSCRIPT = /(?<![~])~([^~\s]+)~/g;

/** Superscript ^x^ */
const SUPERSCRIPT = /\^([^\^\s]+)\^/g;

/** Bold *text* (not at BOL for list) */
const BOLD = /\*([^*]+)\*/g;

/** Italic _text_ */
const ITALIC = /_([^_]+)_/g;

/** Inline code `code` */
const INLINE_CODE = /`([^`]+)`/g;

/** link:url[text] */
const LINK_MACRO = /link:(https?:\/\/[^\s\[\]]+)\[([^\]]*)\]/g;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildNostrHref(bech32: string, options: AsciiDocParserOptions): string {
  const base = options.nostrBaseUrl ?? '';
  if (base === '') return 'nostr:' + bech32;
  const sep = base.endsWith('/') ? '' : '/';
  return base + sep + bech32;
}

/** Linkify nostr addresses in text. */
function linkifyNostr(segment: string, options: AsciiDocParserOptions): string {
  return segment.replace(NOSTR_PREFIX, (fullMatch: string, prefix: string, rest: string) => {
    const bech32 = prefix + rest;
    const href = buildNostrHref(bech32, options);
    const label = fullMatch.startsWith('nostr:') ? 'nostr:' + bech32 : bech32;
    return `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
  });
}

/** Apply hashtag spans; run on already-escaped text so we only wrap #word */
function applyHashtags(text: string, options: AsciiDocParserOptions): string {
  const cls = options.hashtagClass ?? 'hashtag';
  return text.replace(HASHTAG, (_, tag) => {
    return `<span class="${escapeHtml(cls)}">#${escapeHtml(tag)}</span>`;
  });
}

function applyWikilinks(text: string, options: AsciiDocParserOptions): string {
  const urlFn = options.wikilinkUrl;
  return text.replace(WIKILINK, (_, dtag: string, label?: string) => {
    const href = urlFn
      ? typeof urlFn === 'function'
        ? urlFn(dtag)
        : urlFn.replace('{dtag}', dtag)
      : '#' + dtag.replace(/\s+/g, '_').toLowerCase();
    const linkText = (label ?? dtag).trim();
    return `<a href="${escapeHtml(href)}">${escapeHtml(linkText)}</a>`;
  });
}

/** Replace bare URLs with <a>; skip if the "URL" is actually part of nostr (e.g. nostr: in middle). */
function applyBareUrls(text: string): string {
  return text.replace(BARE_URL, (url) => {
    if (/^https?:\/\/[^/]*nostr:/i.test(url)) return url;
    return `<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>`;
  });
}

function applyLinkMacro(text: string): string {
  return text.replace(LINK_MACRO, (_, url: string, label: string) => {
    const t = label.trim();
    return `<a href="${escapeHtml(url)}">${escapeHtml(t || url)}</a>`;
  });
}

/**
 * Process inline content: escape, code, bold, italic, strikethrough,
 * sub, sup, hashtags, wikilinks, link macro, bare URLs, nostr links.
 */
export function formatInline(text: string, options: AsciiDocParserOptions = {}): string {
  let out = escapeHtml(text);

  const codeBlocks: string[] = [];
  out = out.replace(INLINE_CODE, (_, code) => {
    codeBlocks.push(code);
    return CODE_PLACEHOLDER + (codeBlocks.length - 1) + CODE_PLACEHOLDER;
  });

  out = out.replace(BOLD, (_, s) => '<strong>' + s + '</strong>');
  out = out.replace(ITALIC, (_, s) => '<em>' + s + '</em>');
  out = out.replace(STRIKETHROUGH, (_, s) => '<del>' + s + '</del>');
  out = out.replace(SUBSCRIPT, (_, s) => '<sub>' + escapeHtml(s) + '</sub>');
  out = out.replace(SUPERSCRIPT, (_, s) => '<sup>' + escapeHtml(s) + '</sup>');
  out = applyHashtags(out, options);
  out = applyWikilinks(out, options);
  out = applyLinkMacro(out);
  out = applyBareUrls(out);
  out = linkifyNostr(out, options);

  out = out.replace(new RegExp(CODE_PLACEHOLDER + '(\\d+)' + CODE_PLACEHOLDER, 'g'), (_, n) => {
    const code = codeBlocks[parseInt(n, 10)] ?? '';
    return '<code>' + escapeHtml(code) + '</code>';
  });

  return out;
}
