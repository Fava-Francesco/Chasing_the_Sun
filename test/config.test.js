const test = require('node:test');
const assert = require('node:assert');
const { getNetwork } = require('../src/config');

test('uses the Testnet when no network is chosen', () => {
  const network = getNetwork(undefined);
  assert.strictEqual(network.name, 'testnet');
});