import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from './chunker.js';

const para = (n, word = 'word') => Array.from({ length: n }, () => word).join(' ');

test('short text stays a single chunk', () => {
    assert.deepEqual(chunkText('Felt good today.'), ['Felt good today.']);
});

test('empty or whitespace-only text gives no chunks', () => {
    assert.deepEqual(chunkText(''), []);
    assert.deepEqual(chunkText('   \n\n  '), []);
});

test('splits on paragraph boundaries and respects maxChars', () => {
    const text = [para(40, 'alpha'), para(40, 'beta'), para(40, 'gamma')].join('\n\n');
    const chunks = chunkText(text, { maxChars: 300, overlap: 0 });

    assert.ok(chunks.length > 1);
    for (const c of chunks) assert.ok(c.length <= 300, `chunk too long: ${c.length}`);
    // no paragraph should be cut in half when it fits on its own
    assert.ok(chunks.some(c => c.trim() === para(40, 'beta')));
});

test('consecutive chunks overlap', () => {
    const text = [para(30, 'one'), para(30, 'two'), para(30, 'three')].join('\n\n');
    const [first, second] = chunkText(text, { maxChars: 250, overlap: 60 });

    const carried = second.split('\n\n')[0];
    assert.ok(first.endsWith(carried), 'second chunk should start with the tail of the first');
    assert.ok(first.includes(` ${carried}`), 'overlap should start on a word boundary');
});

test('a single huge paragraph is split by sentence', () => {
    const sentence = 'This is one sentence about my day. ';
    const text = sentence.repeat(100);
    const chunks = chunkText(text, { maxChars: 400, overlap: 0 });

    assert.ok(chunks.length >= 9);
    for (const c of chunks) {
        assert.ok(c.length <= 400);
        assert.ok(c.endsWith('.'), 'should break between sentences');
    }
});

test('handles Windows line endings', () => {
    const text = `${para(30, 'a')}\r\n\r\n${para(30, 'b')}`;
    const chunks = chunkText(text, { maxChars: 100, overlap: 0 });
    assert.ok(chunks.every(c => !c.includes('\r')));
});
