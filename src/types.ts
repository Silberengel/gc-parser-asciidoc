/**
 * Minimal Nostr event shape (JSON from relay or NIP-01).
 * Used as input to renderEvent and renderPublicationFromEvents.
 */
export interface NostrEventLike {
  kind: number;
  content: string;
  tags: string[][];
  pubkey?: string;
  id?: string;
}

/**
 * Options for the AsciiDoc parser.
 */
export interface AsciiDocParserOptions {
  /** Include table of contents in output (default: false) */
  toc?: boolean;
  /** Section numbering (default: false) */
  sectnum?: boolean;
  /** URL template for wikilinks; {dtag} is replaced by the link target (default: "#") */
  wikilinkUrl?: string | ((dtag: string) => string);
  /** If set, nostr addresses are turned into links with this base (e.g. "https://app.example.com/"); empty = use nostr: as href */
  nostrBaseUrl?: string;
  /** CSS class for hashtag spans (default: "hashtag") */
  hashtagClass?: string;
}

/**
 * Result of parsing AsciiDoc to HTML.
 */
export interface AsciiDocParseResult {
  /** Rendered HTML content */
  html: string;
  /** Extracted table of contents HTML fragment, if toc was requested */
  tableOfContents: string;
}

/**
 * Kind 30040 publication index (Nostr replaceable event).
 * Tag names are lowercase; values are from getMatchingTags-style arrays.
 */
export interface PublicationIndexLike {
  kind: 30040;
  /** e.g. from "title" tag */
  title: string;
  /** e.g. from "d" tag - identifier for the replaceable event */
  d?: string;
  /** References to child events/sections: "kind:pubkey:d" (e.g. "30041:...:...") */
  a: string[];
  /** Optional "type" tag (e.g. "blog", "book") */
  type?: string;
  /** Optional "image" tag (cover image URL) */
  image?: string;
}

/**
 * A single section in a publication (e.g. kind 30041 content event).
 */
export interface PublicationSection {
  /** Address or id for this section (e.g. "30041:pubkey:d") */
  address: string;
  /** Section title (from "title" tag or first heading) */
  title: string;
  /** Raw AsciiDoc content of the section */
  content: string;
}

/**
 * Input to the publication helper: index metadata + resolved sections.
 */
export interface PublicationInput {
  index: PublicationIndexLike;
  /** Ordered list of section contents (one per "a" ref, or merged) */
  sections: PublicationSection[];
}

/**
 * Rendered publication output.
 */
export interface PublicationRenderResult {
  /** Single combined AsciiDoc source (title + all sections) */
  asciidoc: string;
  /** Rendered HTML for the full publication */
  html: string;
  /** Table of contents HTML fragment */
  tableOfContents: string;
}
