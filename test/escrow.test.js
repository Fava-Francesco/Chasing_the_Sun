const test = require('node:test');
const assert = require('node:assert');
const { createEscrowKey } = require('../src/escrow');

test('creates a key of 32 bytes', () => {
  const key = createEscrowKey();
  assert.strictEqual(key.length, 32);
});