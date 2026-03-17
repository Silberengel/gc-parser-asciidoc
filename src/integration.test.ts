/**
 * Integration tests: render from fixture events (no relay required).
 * Fixtures live in integration-fixtures/; record them once with:
 *   RECORD_FIXTURES=1 RUN_INTEGRATION=1 npm run test:integration
 * Then run with: RUN_INTEGRATION=1 npm run test:integration
 * Output HTML is written to integration-output/ for inspection.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { SimplePool, nip19 } from 'nostr-tools';
import type { Filter } from 'nostr-tools';
import { renderEvent, renderPublicationFromEvents } from './index.js';
import type { NostrEventLike } from './types.js';

const RELAY = 'wss://thecitadel.nostr1.com';
const OUTPUT_DIR = join(process.cwd(), 'integration-output');
const FIXTURES_DIR = join(process.cwd(), 'integration-fixtures');
const SINGLE_EVENT_FIXTURE = join(FIXTURES_DIR, 'single-event.json');
const PUBLICATION_FIXTURE = join(FIXTURES_DIR, 'publication.json');

// Single event (30818 or 30041)
const NADDR_SINGLE =
  'naddr1qvzqqqr4typzqez7hqy2ca5f7z94zslmu7489zd645hrhurfeqwj5g4q6we438qcqydhwumn8ghj7mmjd3uj6un9d3shjtnfd4mkzmry9ejh2tcpzfmhxue69uhkummnw3eryvfwvdhk6tcqzfshxcmfd9jx7cedw3jhxapddehhgegxwscd3';

// Publication (30040 + 30041s)
const NADDR_PUBLICATION =
  'naddr1qvzqqqr4tqpzplfq3m5v3u5r0q9f255fdeyz8nyac6lagssx8zy4wugxjs8ajf7pqyd8wumn8ghj7argv4nx7un9wd6zumn0wd68yvfwvdhk6qg6waehxw309ahhymre94ex2mrp0yhxjmthv9kxgtn9w5q3qamnwvaz7tmwdaehgu3wd3skueqpr9mhxue69uhkvun9v4kxz7fwwdhhvcnfwshxsmmnwsq3kamnwvaz7tm5dpjkx6t5v9jx2mpwdehhxarjxyhxxmmdqyg8wumn8ghj7mn0wd68ytnhd9hx2qghwaehxw309ahx7um5wgh8xmmkvf5hgtngdaehgqg3waehxw309ahx7um5wgerztnrdaksqrtyda3h2mt9de6z6ar9wd6qr2h2sv';

const runIntegration = !!process.env.RUN_INTEGRATION;
const recordFixtures = !!process.env.RECORD_FIXTURES;

function toNostrEventLike(evt: { kind: number; content: string; tags: string[][]; pubkey: string; id?: string }): NostrEventLike {
  return {
    kind: evt.kind,
    content: evt.content,
    tags: evt.tags,
    pubkey: evt.pubkey,
    id: evt.id,
  };
}

function writeHtml(filename: string, body: string, toc = '') {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const fullPath = join(OUTPUT_DIR, filename);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${filename.replace('.html', '')}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 60em; margin: 0 auto; padding: 1rem; line-height: 1.5; }
    .toc { margin-bottom: 2rem; padding: 1rem; background: #f5f5f5; border-radius: 0.5rem; }
    .toc ul { list-style: none; padding-left: 0; }
    .toc a { color: #0066cc; }
    .hashtag { color: #6b21a8; text-decoration: none; }
  </style>
</head>
<body>
${toc ? `<div class="toc"><h2>Contents</h2>${toc}</div>` : ''}
${body}
</body>
</html>`;
  writeFileSync(fullPath, html, 'utf-8');
  console.log(`Wrote ${fullPath}`);
}

function saveFixture(path: string, data: unknown) {
  mkdirSync(FIXTURES_DIR, { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2), 'utf-8');
  console.log(`Wrote fixture ${path}`);
}

describe.skipIf(!runIntegration)('integration: render from fixtures (or record from relay)', () => {
  const pool = new SimplePool();

  afterAll(() => {
    pool.destroy();
  });

  it('single event (30818/30041): load from fixture or fetch and record, then render HTML', async () => {
    let event: NostrEventLike;

    if (existsSync(SINGLE_EVENT_FIXTURE) && !recordFixtures) {
      const raw = JSON.parse(readFileSync(SINGLE_EVENT_FIXTURE, 'utf-8'));
      event = raw as NostrEventLike;
    } else {
      const decoded = nip19.decode(NADDR_SINGLE);
      if (decoded.type !== 'naddr') throw new Error('expected naddr');
      const { kind, pubkey, identifier } = decoded.data;
      const filter: Filter = {
        kinds: [kind],
        authors: [pubkey],
        limit: 1,
      };
      if (identifier) filter['#d'] = [identifier];
      const ev = await pool.get([RELAY], filter, { maxWait: 10000 });
      expect(ev).not.toBeNull();
      if (!ev) return;
      event = toNostrEventLike(ev);
      if (recordFixtures) saveFixture(SINGLE_EVENT_FIXTURE, event);
    }

    const html = renderEvent(event);
    expect(html).toBeDefined();
    expect(typeof html).toBe('string');
    expect(html.length).toBeGreaterThan(0);
    expect(html).toMatch(/<[a-z]+/);
    writeHtml('single-event.html', html);
  }, recordFixtures ? 15000 : 5000);

  it('publication (30040): load from fixture or fetch and record, then render one HTML page', async () => {
    let indexEvent: NostrEventLike;
    let sectionEvents: NostrEventLike[];

    if (existsSync(PUBLICATION_FIXTURE) && !recordFixtures) {
      const raw = JSON.parse(readFileSync(PUBLICATION_FIXTURE, 'utf-8')) as {
        indexEvent: NostrEventLike;
        sectionEvents: NostrEventLike[];
      };
      indexEvent = raw.indexEvent;
      sectionEvents = raw.sectionEvents;
    } else {
      const decoded = nip19.decode(NADDR_PUBLICATION);
      if (decoded.type !== 'naddr') throw new Error('expected naddr');
      const { kind, pubkey, identifier } = decoded.data;
      expect(kind).toBe(30040);
      const indexFilter: Filter = {
        kinds: [30040],
        authors: [pubkey],
        limit: 1,
      };
      if (identifier) indexFilter['#d'] = [identifier];
      const indexEv = await pool.get([RELAY], indexFilter, { maxWait: 15000 });
      expect(indexEv).not.toBeNull();
      if (!indexEv) return;
      indexEvent = toNostrEventLike(indexEv);
      const aTags = indexEv.tags.filter((t) => t[0] === 'a').map((t) => t[1]);
      sectionEvents = [];
      for (const a of aTags) {
        const parts = a.split(':');
        if (parts.length < 3) continue;
        const [kindStr, author, d] = parts;
        const sectionKind = parseInt(kindStr!, 10);
        const sectionFilter: Filter = {
          kinds: [sectionKind],
          authors: [author],
          '#d': [d],
          limit: 1,
        };
        const ev = await pool.get([RELAY], sectionFilter, { maxWait: 8000 });
        if (ev) sectionEvents.push(toNostrEventLike(ev));
      }
      if (recordFixtures) saveFixture(PUBLICATION_FIXTURE, { indexEvent, sectionEvents });
    }

    const result = renderPublicationFromEvents(indexEvent, sectionEvents, { toc: true });
    expect(result.html).toBeDefined();
    expect(result.html.length).toBeGreaterThan(0);
    expect(result.html).toMatch(/<h[12]/);
    expect(result.tableOfContents).toBeDefined();
    expect(result.asciidoc).toBeDefined();
    writeHtml('publication.html', result.html, result.tableOfContents);
  }, recordFixtures ? 45000 : 5000);
});
