import { parseAsciiDoc } from './parser.js';
import type {
  PublicationInput,
  PublicationRenderResult,
  PublicationIndexLike,
  PublicationSection,
  NostrEventLike,
} from './types.js';
import type { AsciiDocParserOptions } from './types.js';

const PUBLICATION_KIND = 30040;
const SECTION_KINDS = [30041, 30818];

function getTag(event: NostrEventLike, name: string): string | undefined {
  return event.tags.find((t) => t[0] === name)?.[1];
}

function eventAddress(event: NostrEventLike): string {
  const d = getTag(event, 'd') ?? '';
  const pubkey = event.pubkey ?? '';
  return `${event.kind}:${pubkey}:${d}`;
}

/**
 * Build combined AsciiDoc for a kind 30040 publication from index + sections.
 */
export function buildPublicationAsciiDoc(input: PublicationInput): string {
  const { index, sections } = input;
  if (index.kind !== PUBLICATION_KIND) {
    throw new Error(`Expected kind ${PUBLICATION_KIND}, got ${index.kind}`);
  }

  const lines: string[] = [];
  lines.push(`= ${index.title}`);
  lines.push('');

  for (const section of sections) {
    lines.push(`== ${section.title}`);
    lines.push('');
    lines.push(section.content.trim());
    lines.push('');
  }

  return lines.join('\n').trimEnd();
}

/**
 * Render a kind 30040 publication to HTML: build combined AsciiDoc, then parse.
 */
export function renderPublication(
  input: PublicationInput,
  options: { toc?: boolean } & AsciiDocParserOptions = {}
): PublicationRenderResult {
  const { toc = true, ...parserOptions } = options;
  const asciidoc = buildPublicationAsciiDoc(input);
  const { html, tableOfContents } = parseAsciiDoc(asciidoc, { toc, ...parserOptions });
  return { asciidoc, html, tableOfContents };
}

/**
 * Normalize a Nostr-like event to PublicationIndexLike (for use with raw event payloads).
 */
export function toPublicationIndexLike(payload: {
  kind: number;
  tags: string[][];
}): PublicationIndexLike | null {
  if (payload.kind !== PUBLICATION_KIND) return null;

  const tag = (name: string): string | undefined =>
    payload.tags.find((t) => t[0] === name)?.[1];

  const title = tag('title');
  if (!title) return null;

  const aTags = payload.tags.filter((t) => t[0] === 'a').map((t) => t[1]);
  return {
    kind: PUBLICATION_KIND,
    title,
    d: tag('d'),
    a: aTags,
    type: tag('type'),
    image: tag('image'),
  };
}

/**
 * Render a single Nostr event (e.g. kind 30818 or 30041) as HTML.
 * Accepts event as JSON (kind, content, tags, optional pubkey/id).
 */
export function renderEvent(
  event: NostrEventLike,
  options: AsciiDocParserOptions & { toc?: boolean } = {}
): string {
  const { toc = false, ...parserOptions } = options;
  const result = parseAsciiDoc(event.content, { ...parserOptions, toc });
  return result.html;
}

/**
 * Render a kind 30040 publication from one index event and its section events (30041, 30818) as JSON.
 * Returns one HTML page plus TOC and combined AsciiDoc.
 */
export function renderPublicationFromEvents(
  indexEvent: NostrEventLike,
  sectionEvents: NostrEventLike[],
  options: AsciiDocParserOptions & { toc?: boolean } = {}
): PublicationRenderResult {
  const index = toPublicationIndexLike(indexEvent);
  if (!index) throw new Error(`Event kind must be ${PUBLICATION_KIND}, got ${indexEvent.kind}`);

  const sections: PublicationSection[] = sectionEvents
    .filter((e) => SECTION_KINDS.includes(e.kind))
    .map((e) => ({
      address: eventAddress(e),
      title: getTag(e, 'title') || eventAddress(e),
      content: e.content,
    }));

  return renderPublication({ index, sections }, options);
}
