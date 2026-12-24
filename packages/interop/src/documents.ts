/** One document holding every view: Word, Markdown, Confluence and Notion. */
import { deflateRawSync } from 'node:zlib';
import { crc32, png } from './png.js';
import type { Scene } from './scene.js';
import { svg, xml } from './svg.js';

/** Escapes text so that untrusted titles can't become Markdown or HTML. */
const md = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/[\\`*_[\]#|!]/g, '\\$&');
/** A step of a sequence ("1. A to B") is a numbered item; anything else is a bullet. A bullet holding a number renders as a list inside a list. */
const item = (b: string) => {
  const step = /^(\d+)\. ([^]*)$/.exec(b);
  return step ? `${step[1]}. ${md(step[2]!)}` : `- ${md(b)}`;
};
const bullets = (s: Scene) => (s.edges.length ? s.edges.map((e) => e.description) : s.nodes.map((n) => n.node.label));
/** What each box is: its name, its kind and technology, what it does and who owns it. Written once for every text format. */
const things = (s: Scene) => s.nodes.map(({ node: n }) => ({
  name: n.label,
  what: [n.kind, n.technology].filter(Boolean).join(', '),
  description: n.description.trim(),
  owner: n.lane && n.lane.toLowerCase() !== 'unowned' ? n.lane : '',
}));
const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
const thing = (t: ReturnType<typeof things>[number], escape: (s: string) => string) => ` (${escape(t.what)})${t.description ? `: ${escape(sentence(t.description))}` : '.'}${t.owner ? ` Owner: ${escape(t.owner)}.` : ''}`;
/** The linked data behind each rating: one row for each part a bill described, under the system or team whose rating it counts toward. */
const dataTable = (s: Scene): string[] => {
  const rows = s.nodes.flatMap(({ node: n }) => n.sections!.filter((x) => x.title.startsWith('Data that counts')).flatMap((x) => x.lines.map((l) => `| ${md(n.label)} | ${md(l)} |`)));
  return rows.length ? ['**Data that counts toward each rating**', '| Rating of | Part and what the bill said |\n|---|---|\n' + rows.join('\n')] : [];
};
/** The Compliance view is also a table: what is red, amber or green, and why. */
const statusTable = (s: Scene): string[] => (s.name === 'compliance'
  ? ['| Name | Kind | Status | Why |\n|---|---|---|---|\n' + s.nodes.map(({ node: n }) => `| ${md(n.label)} | ${md(n.kind)} | ${md(n.technology)} | ${md(n.description || (n.technology === 'GREEN' ? 'Nothing is wrong' : ''))} |`).join('\n'),
    ...dataTable(s)]
  : []);
/** The part of a view's section that says in words what the picture shows. */
const words = (s: Scene) => [
  '**In this view**', things(s).map((t) => `- **${md(t.name)}**${thing(t, md)}`).join('\n'), ...statusTable(s),
  ...(s.edges.length ? ['**How they connect**', s.edges.map((e) => e.description).map(item).join('\n')] : []),
];

export function markdown(title: string, scenes: readonly Scene[]): Record<string, string> {
  const text = [`# ${md(title)}`, ...scenes.flatMap((s) => [
    `## ${md(s.title)}`, `![${md(s.title)}](images/${s.name}.svg)`, ...words(s),
  ])].join('\n\n') + '\n';
  return { 'architecture.md': text, ...Object.fromEntries(scenes.map((s) => [`images/${s.name}.svg`, svg(s)])) };
}

/** Notion draws Mermaid code blocks itself, so its Markdown needs no image files. */
export function notion(title: string, scenes: readonly Scene[], mermaid: (s: Scene) => string): Record<string, string> {
  const text = [`# ${md(title)}`, ...scenes.flatMap((s) => [
    `## ${md(s.title)}`, '```mermaid\n' + mermaid(s).replace(/`/g, "'").trimEnd() + '\n```', ...words(s),
  ])].join('\n\n') + '\n';
  return { 'notion.md': text };
}

/** Confluence storage format. The images are attachments to upload to the same page. */
export function confluence(scenes: readonly Scene[]): { files: Record<string, string>; binary: Record<string, Buffer> } {
  const body = scenes.flatMap((s) => [
    `<h2>${xml(s.title)}</h2>`,
    `<p><ac:image ac:alt="${xml(s.description)}"><ri:attachment ri:filename="${xml(s.name)}.png" /></ac:image></p>`,
    '<p><strong>In this view</strong></p>',
    `<ul>${things(s).map((t) => `<li><strong>${xml(t.name)}</strong>${thing(t, xml)}</li>`).join('')}</ul>`,
    ...(s.edges.length ? ['<p><strong>How they connect</strong></p>', `<ul>${s.edges.map((e) => `<li>${xml(e.description)}</li>`).join('')}</ul>`] : []),
  ]).join('\n') + '\n';
  return { files: { 'page.xhtml': body }, binary: Object.fromEntries(scenes.map((s) => [`attachments/${s.name}.png`, png(s).data])) };
}

/** A ZIP with fixed timestamps, so that the same input gives the same bytes. */
function zip(entries: [string, Buffer][]): Buffer {
  const files: Buffer[] = [], directory: Buffer[] = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const packed = deflateRawSync(data), label = Buffer.from(name, 'utf8');
    // Version, flags, method, time, date (1 January 1980), CRC, sizes and name length.
    const common = Buffer.alloc(26);
    [20, 0x0800, 8, 0, 0x21].forEach((v, i) => common.writeUInt16LE(v, i * 2));
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(label.length, 22);
    const local = Buffer.concat([Buffer.from('504b0304', 'hex'), common, label, packed]);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.concat([Buffer.from('504b01021400', 'hex'), common, tail, label]));
    files.push(local);
    offset += local.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.reduce((n, d) => n + d.length, 0), 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, ...directory, end]);
}

export function docx(title: string, scenes: readonly Scene[]): Buffer {
  const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const paragraph = (text: string, style?: string) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
  const images = scenes.map((s) => png(s));
  const picture = (s: Scene, i: number) => {
    // 6.5 inches of text width, in EMUs.
    const cx = 5943600, cy = Math.round((cx * images[i]!.height) / images[i]!.width), id = i + 1;
    return `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${xml(s.name)}" descr="${xml(s.description)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${xml(s.name)}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rImg${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  };
  const document = `${declaration}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${rels}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${paragraph(title, 'Title')}${scenes.map((s, i) => paragraph(s.title, 'Heading1') + picture(s, i) + bullets(s).map((b) => paragraph('• ' + b)).join('')).join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const style = (id: string, name: string, size: number) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/>${id === 'Heading1' ? '<w:outlineLvl w:val="0"/>' : ''}</w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;
  const relationship = (id: string, type: string, target: string) => `<Relationship Id="${id}" Type="${rels}/${type}" Target="${target}"/>`;
  const relationships = (items: string) => `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items}</Relationships>`;
  const text = (s: string) => Buffer.from(s, 'utf8');
  return zip([
    ['[Content_Types].xml', text(`${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`)],
    ['_rels/.rels', text(relationships(relationship('rId1', 'officeDocument', 'word/document.xml')))],
    ['word/document.xml', text(document)],
    ['word/styles.xml', text(`${declaration}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${style('Title', 'Title', 40)}${style('Heading1', 'heading 1', 28)}</w:styles>`)],
    ['word/_rels/document.xml.rels', text(relationships(relationship('rStyles', 'styles', 'styles.xml') + images.map((_, i) => relationship(`rImg${i + 1}`, 'image', `media/image${i + 1}.png`)).join('')))],
    ...images.map((image, i): [string, Buffer] => [`word/media/image${i + 1}.png`, image.data]),
  ]);
}
