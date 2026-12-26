const test = require('node:test');
const assert = require('node:assert');
const { getNetwork } = require('../src/config');

test('uses the Testnet when no network is chosen', () => {
  const network = getNetwork(undefined);
  assert.strictEqual(network.name, 'testnet');
});


test('gives a clear error when the network is unknown', () => {
  assert.throws(
    () => getNetwork('tesnet'),
    { message: 'Unknown network "tesnet". Use one of: testnet, mainnet' }
  );
});


test('returns the Testnet server and our board', () => {
  assert.deepStrictEqual(getNetwork('testnet'), {
    name: 'testnet',
    server: 'wss://s.altnet.rippletest.net:51233',
    board: 'rPoxRNqCoWoa2DH75N4huNsvVyuS3fDvJN'
  });
});


test('returns the Mainnet server and the original board', () => {
  assert.deepStrictEqual(getNetwork('mainnet'), {
    name: 'mainnet',
    server: 'wss://xrplcluster.com',
    board: 'r9kMwQfVpvdgK7RBRmBmDSNrhFeP2RExvx'
  });
});