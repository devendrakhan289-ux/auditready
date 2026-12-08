import { test } from 'node:test';
import assert from 'node:assert/strict';

import { doc, paragraph, richParagraph, bulletList } from '../src/lib/adf.js';

test('doc wraps blocks with version 1', () => {
  const d = doc(paragraph('hello'));
  assert.equal(d.type, 'doc');
  assert.equal(d.version, 1);
  assert.equal(d.content.length, 1);
  assert.deepEqual(d.content[0], { type: 'paragraph', content: [{ type: 'text', text: 'hello' }] });
});

test('empty paragraph has no content nodes', () => {
  assert.deepEqual(paragraph(''), { type: 'paragraph', content: [] });
  assert.deepEqual(paragraph(), { type: 'paragraph', content: [] });
});

test('richParagraph adds link marks only to linked segments', () => {
  const p = richParagraph([{ text: 'See ' }, { text: 'FIN-1', url: 'https://x/browse/FIN-1' }]);
  assert.equal(p.content[0].marks, undefined);
  assert.deepEqual(p.content[1].marks, [{ type: 'link', attrs: { href: 'https://x/browse/FIN-1' } }]);
});

test('bulletList wraps string items in paragraphs', () => {
  const list = bulletList(['one', 'two']);
  assert.equal(list.type, 'bulletList');
  assert.equal(list.content.length, 2);
  assert.equal(list.content[0].content[0].content[0].text, 'one');
});
