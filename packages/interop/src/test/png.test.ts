/** The PNG writer on its own, in a small process: every kind of drawing it does, each checked in the picture's pixels. */
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { describe, it } from 'node:test';
import { NOTATION_SHAPES, loadSources } from '@topologue/core';
import { exportModel } from '../index.js';
import { crc32 } from '../png.js';
import { all } from './fixture.js';

const one = (shape: string) => loadSources({ '/w/workspace.topo': `workspace w "W" {\n}\nsystem s {\n  container c "Thing" {\n    shape ${shape}\n  }\n}` }, '/w/workspace.topo');
const picture = (model: ReturnType<typeof one>, name: string) => Buffer.from(exportModel(model, 'png').binary![name]!);

/** The width, height and pixels (RGB) of a PNG that this writer made. */
const decode = (data: Buffer) => {
  assert.deepEqual([...data.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const width = data.readUInt32BE(16), height = data.readUInt32BE(20);
  const idat = data.readUInt32BE(33);
  assert.equal(data.subarray(37, 41).toString('ascii'), 'IDAT');
  assert.equal(data.readUInt32BE(41 + idat), crc32(data.subarray(37, 41 + idat)), 'the checksum matches');
  return { width, height, raw: inflateSync(data.subarray(41, 41 + idat)) };
};
const distinctColours = (raw: Buffer, width: number) => {
  const seen = new Set<string>();
  for (let at = 0; at < raw.length; at++) if (at % (width * 3 + 1) !== 0 && (at % (width * 3 + 1) - 1) % 3 === 0) seen.add(raw.subarray(at, at + 3).join(','));
  return seen.size;
};

describe('the PNG writer', () => {
  it('writes a valid picture of the size of the view, with ink on paper', () => {
    const { width, height, raw } = decode(picture(one('service'), 'container-s.png'));
    assert.equal(raw.length, (width * 3 + 1) * height);
    assert.ok(distinctColours(raw, width) >= 3, 'paper, ink and the box colour at least');
  });

  it('draws every notation shape, filled or outlined, differently from a plain box, and the same every time', () => {
    const plain = picture(one('service'), 'container-s.png');
    for (const shape of NOTATION_SHAPES) {
      const first = picture(one(shape), 'container-s.png');
      assert.deepEqual(first, picture(one(shape), 'container-s.png'), `${shape} is deterministic`);
      assert.notDeepEqual(first, plain, `${shape} differs from a plain box`);
    }
  });

  it('draws every view of the workspace that uses every element kind, with people, groups, dashed edges and icons', () => {
    const files = exportModel(all(), 'png').binary!;
    assert.ok(Object.keys(files).length > 3);
    for (const [name, data] of Object.entries(files)) assert.ok(decode(Buffer.from(data)).width > 100, name);
  });
});
