// src/utils/htmlToSpans.ts
//
// Turns a small subset of HTML (bold, underline, italic, line breaks, paragraphs, lists,
// headings) into styled text runs for <Text>, following Android's Html.fromHtml.
//
// Java (UserDialog.disclaimerDialog) calls Html.fromHtml twice. The server sends the
// disclaimer wrapped in <![CDATA[ ... ]]> (or with its markup escaped as &lt;b&gt;), which
// the first pass turns into plain text that contains real tags; the second pass applies
// the bold / underline and paragraphs. Same here.

export type Span = { text: string; bold?: boolean; underline?: boolean; italic?: boolean };

const ENTITIES: Record<string, string> = {
  nbsp: '\u00a0',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  copy: '©',
  reg: '®',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  bull: '•',
};

const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code = body[1].toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[body.toLowerCase()] ?? match;
  });

// Blank line around these (Android: paragraph margin), a plain line break around these.
const PARAGRAPH_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const LINE_TAGS = new Set(['div', 'li', 'ul', 'ol', 'tr', 'table', 'blockquote']);
const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

// group 1/2: tag (closing slash, name); group 3: CDATA body; group 4: text
const TOKEN = /<\s*(\/?)\s*([a-z][a-z0-9]*)(?:"[^"]*"|'[^']*'|[^>"'])*>|<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|([^<]+|<)/gi;

/** One pass: apply the tags, decode entities. CDATA bodies and escaped markup stay literal text. */
const parseOnce = (html: string): Span[] => {
  const spans: Span[] = [];
  let bold = 0;
  let underline = 0;
  let italic = 0;
  let skip = 0;
  let out = ''; // everything emitted so far, to know what the text ends with

  const push = (text: string) => {
    if (!text) return;
    out += text;
    spans.push({
      text,
      bold: bold > 0 || undefined,
      underline: underline > 0 || undefined,
      italic: italic > 0 || undefined,
    });
  };

  // Android's appendNewlines: only add what is missing.
  const ensureNewlines = (count: number) => {
    if (!out.length) return;
    let have = 0;
    while (have < count && out[out.length - 1 - have] === '\n') have++;
    if (have < count) push('\n'.repeat(count - have));
  };

  let match: RegExpExecArray | null;
  TOKEN.lastIndex = 0;
  while ((match = TOKEN.exec(html)) !== null) {
    const [, closing, tagRaw, cdata, text] = match;
    if (tagRaw) {
      const tag = tagRaw.toLowerCase();
      const isClose = closing === '/';
      if (tag === 'script' || tag === 'style') {
        skip += isClose ? -1 : 1;
        continue;
      }
      if (tag === 'b' || tag === 'strong') bold += isClose ? -1 : 1;
      else if (tag === 'u') underline += isClose ? -1 : 1;
      else if (tag === 'i' || tag === 'em') italic += isClose ? -1 : 1;
      else if (tag === 'br') push('\n');
      else if (PARAGRAPH_TAGS.has(tag)) {
        if (HEADING_TAGS.has(tag)) bold += isClose ? -1 : 1;
        ensureNewlines(2);
      } else if (LINE_TAGS.has(tag)) {
        ensureNewlines(1);
        if (tag === 'li' && !isClose) push('• ');
      }
      bold = Math.max(bold, 0);
      underline = Math.max(underline, 0);
      italic = Math.max(italic, 0);
    } else if (cdata !== undefined) {
      if (skip <= 0) push(cdata);
    } else if (text && skip <= 0) {
      // HTML collapses whitespace runs (including the source's own newlines) to one space,
      // and a space right after a line break or another space is dropped.
      let collapsed = decodeEntities(text.replace(/[ \t\r\n\f]+/g, ' '));
      const last = out[out.length - 1];
      if (collapsed.startsWith(' ') && (last === undefined || last === '\n' || last === ' ')) {
        collapsed = collapsed.slice(1);
      }
      push(collapsed);
    }
  }
  return spans;
};

const joinPlain = (spans: Span[]) => spans.map(s => s.text).join('');

export function htmlToSpans(html?: string | null): Span[] {
  if (!html) return [];

  // Wrapped (CDATA) or escaped markup: the first pass leaves real tags as text, the second
  // applies them. Otherwise the tags are real already and one pass is enough.
  const twoPass = /<!\[CDATA\[/.test(html) || /&lt;\s*\/?\s*[a-z]/i.test(html);
  const spans = parseOnce(twoPass ? joinPlain(parseOnce(html)) : html);

  // Merge neighbours with the same style.
  const merged: Span[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && !last.bold === !span.bold && !last.underline === !span.underline && !last.italic === !span.italic) {
      last.text += span.text;
    } else {
      merged.push({ ...span });
    }
  }

  // Trim the ends.
  if (merged.length) {
    merged[0].text = merged[0].text.replace(/^[\s\u00a0]+/, '');
    merged[merged.length - 1].text = merged[merged.length - 1].text.replace(/[\s\u00a0]+$/, '');
  }
  return merged.filter(s => s.text.length > 0);
}
