import { describe, it, expect } from 'vitest';
import { parseAsciiDoc, renderEventContent } from './parser.js';

describe('parseAsciiDoc', () => {
  it('renders a simple paragraph', () => {
    const result = parseAsciiDoc('Hello, world.');
    expect(result.html).toContain('Hello, world.');
    expect(result.html).toMatch(/<p[^>]*>[\s\S]*Hello, world\./);
    expect(result.tableOfContents).toBe('');
  });

  it('renders level-1 heading as h1', () => {
    const result = parseAsciiDoc('= The Title');
    expect(result.html).toContain('The Title');
    expect(result.html).toMatch(/<h1[^>]*>[\s\S]*The Title/);
  });

  it('renders level-2 heading as h2', () => {
    const result = parseAsciiDoc('== Section');
    expect(result.html).toMatch(/<h2[^>]*>[\s\S]*Section/);
  });

  it('renders bold and italic', () => {
    const result = parseAsciiDoc('*bold* and _italic_');
    expect(result.html).toContain('bold');
    expect(result.html).toContain('italic');
    expect(result.html).toMatch(/<strong[^>]*>[\s\S]*bold/);
    expect(result.html).toMatch(/<em[^>]*>[\s\S]*italic/);
  });

  it('returns empty tableOfContents when toc is false', () => {
    const doc = `= Doc
== A
== B`;
    const result = parseAsciiDoc(doc, { toc: false });
    expect(result.tableOfContents).toBe('');
  });

  it('extracts table of contents when toc is true', () => {
    const doc = `= Doc
== Section A
== Section B`;
    const result = parseAsciiDoc(doc, { toc: true });
    expect(result.tableOfContents).toContain('Section A');
    expect(result.tableOfContents).toContain('Section B');
    expect(result.html).toContain('Section A');
  });

  it('renders a list', () => {
    const result = parseAsciiDoc(`* one
* two`);
    expect(result.html).toMatch(/<ul/);
    expect(result.html).toContain('one');
    expect(result.html).toContain('two');
  });

  it('handles empty input', () => {
    const result = parseAsciiDoc('');
    expect(result.html).toBeDefined();
    expect(typeof result.html).toBe('string');
  });

  it('renderEventContent returns HTML for single event content', () => {
    const html = renderEventContent('= One section\n\nSome *bold* text.');
    expect(html).toContain('<h1');
    expect(html).toContain('One section');
    expect(html).toContain('<strong>bold</strong>');
  });

  it('wraps #hashtags in span with class (no underline)', () => {
    const result = parseAsciiDoc('#start and #inlinehashtag here.');
    expect(result.html).toContain('<span class="hashtag">#start</span>');
    expect(result.html).toContain('<span class="hashtag">#inlinehashtag</span>');
    expect(result.html).not.toMatch(/<a[^>]*#inlinehashtag/);
  });

  it('linkifies nostr addresses in normal text', () => {
    const adoc = 'See nostr:npub1l5sga6xg72phsz5422ykujprejwud075ggrr3z2hwyrfgr7eylqstegx9z for author.';
    const result = parseAsciiDoc(adoc);
    expect(result.html).toContain('See ');
    expect(result.html).toMatch(/<a href="nostr:npub1[a-zA-Z0-9]+"/);
    expect(result.html).toContain('author.');
  });

  it('renders wikilinks [[id]] and [[id|label]]', () => {
    const result = parseAsciiDoc('[[mirepoix]] and [[NKBIP-01|NKBIP-01 Specification]].');
    expect(result.html).toMatch(/<a href="#mirepoix">mirepoix<\/a>/);
    expect(result.html).toMatch(/<a href="#nkbip-01">NKBIP-01 Specification<\/a>/);
  });

  it('renders strikethrough and subscript/superscript', () => {
    const result = parseAsciiDoc('~~struck~~ and H~2~O and X^2^.');
    expect(result.html).toContain('<del>struck</del>');
    expect(result.html).toContain('<sub>2</sub>');
    expect(result.html).toContain('<sup>2</sup>');
  });

  it('renders nested and ordered lists', () => {
    const doc = `* one
** nested
* two

. first
. second`;
    const result = parseAsciiDoc(doc);
    expect(result.html).toContain('<ul>');
    expect(result.html).toContain('<ol>');
    expect(result.html).toContain('nested');
    expect(result.html).toContain('first');
  });
});
