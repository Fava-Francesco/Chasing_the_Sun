const test = require('node:test');
const assert = require('node:assert');
const { createEscrowKey, createCondition, createFulfillment, encryptWithKey, decryptWithKey } = require('../src/escrow');

test('creates a key of 32 bytes', () => {
  const key = createEscrowKey();
  assert.strictEqual(key.length, 32);
});

test('creates a different key every time', () => {
  const firstKey = createEscrowKey();
  const secondKey = createEscrowKey();
  assert.notDeepStrictEqual(firstKey, secondKey);
});

test('returns the expected condition for a known key', () => {
  const key = Buffer.alloc(32);
  const expected = 'A0258020' + '66687aadf862bd776c8fc18b8e9f8e20089714856ee233b3902a591d0d5f2925'.toUpperCase() + '810120';
  assert.strictEqual(createCondition(key), expected);
});

test('gives a clear error when the key is not 32 bytes long', () => {
  const shortKey = Buffer.alloc(16);
  assert.throws(
    () => createCondition(shortKey),
    { message: 'The escrow key must be 32 bytes long' }
  );
});

test('returns the expected fulfillment for a known key', () => {
  const key = Buffer.alloc(32);
  const expected = 'A0228020' + '00'.repeat(32);
  assert.strictEqual(createFulfillment(key), expected);
});

test('refuses to create a fulfillment when the key is not 32 bytes long', () => {
  const shortKey = Buffer.alloc(16);
  assert.throws(
    () => createFulfillment(shortKey),
    { message: 'The escrow key must be 32 bytes long' }
  );
});

test('decrypts what was encrypted with the same key', async () => {
  const key = createEscrowKey();
  const content = Buffer.from('access details');

  const encrypted = await encryptWithKey(content, key);
  const decrypted = await decryptWithKey(encrypted, key);

  assert.deepStrictEqual(decrypted, content);
});