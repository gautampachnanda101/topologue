/**
 * A small XML reader and writer for bills of materials. It has no dependency and reads only what a bill uses: elements,
 * attributes, text and CDATA. The file is untrusted, so a DOCTYPE or a custom entity is refused (that is how an XML bomb or
 * an external file read is made), and nesting is limited.
 */

export interface XNode {
  /** The element name without a namespace prefix. */
  name: string;
  attrs: Record<string, string>;
  kids: XNode[];
  /** The text directly inside the element, trimmed. */
  text: string;
}

const MAX_DEPTH = 100;
const PREDEFINED: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

const decode = (s: string): string =>
  s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (_, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (code > 0x10ffff || code === 0 || (code >= 0xd800 && code <= 0xdfff)) throw new Error(`the XML has an invalid character reference &${e};`);
      return String.fromCodePoint(code);
    }
    const known = PREDEFINED[e];
    if (known === undefined) throw new Error(`the XML uses the entity &${e}; which is not allowed; only &lt; &gt; &amp; &quot; and &apos; are read`);
    return known;
  });

const local = (name: string): string => name.slice(name.indexOf(':') + 1);

// One token at a time: a comment or declaration, CDATA, an end tag, a start tag with its attributes, or text.
const TOKEN = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/y;
const ATTR = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Reads XML text into its root element. Throws an Error that says what is wrong. */
export function parseXml(source: string): XNode {
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) throw new Error('the XML has a DOCTYPE or an entity declaration, which is not allowed');
  const root: XNode = { name: '#document', attrs: {}, kids: [], text: '' };
  const stack: XNode[] = [root];
  const pieces = new Map<XNode, string[]>();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const at = TOKEN.lastIndex, m = TOKEN.exec(source);
    if (!m) throw new Error(`the XML is not well formed near character ${at + 1}`);
    const [, cdata, close, open, attrText, selfClose, text] = m;
    const top = stack[stack.length - 1]!;
    if (text !== undefined) pieces.set(top, [...(pieces.get(top) ?? []), decode(text)]);
    else if (cdata !== undefined) pieces.set(top, [...(pieces.get(top) ?? []), cdata]);
    else if (close !== undefined) {
      if (stack.length < 2 || local(close) !== top.name) throw new Error(`the XML closes <${local(close)}> where <${top.name}> is open`);
      stack.pop();
    } else if (open !== undefined) {
      const attrs: Record<string, string> = {};
      for (const a of attrText!.matchAll(ATTR)) if (!a[1]!.startsWith('xmlns:')) attrs[local(a[1]!)] = decode((a[2] ?? a[3])!);
      const node: XNode = { name: local(open), attrs, kids: [], text: '' };
      top.kids.push(node);
      if (!selfClose) {
        if (stack.length > MAX_DEPTH) throw new Error('the XML is nested too deeply');
        stack.push(node);
      }
    }
  }
  if (stack.length > 1) throw new Error(`the XML ends while <${stack[stack.length - 1]!.name}> is still open`);
  for (const [node, parts] of pieces) node.text = parts.join('').trim();
  if (root.kids.length !== 1) throw new Error('the XML must have exactly one root element');
  return root.kids[0]!;
}

/** Text as it may appear in XML: markup characters escaped, and control characters that XML forbids removed. */
export const escapeXml = (s: string): string =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
