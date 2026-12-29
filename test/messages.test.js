const test = require('node:test');
const assert = require('node:assert');
const { 
  buildRequest 
} = require('../src/messages');

test('builds a request that goes from the consumer to the provider and costs 1 drop', () => {
  const request = buildRequest('rBob', 'rAlice');

  assert.deepStrictEqual(request, {
    TransactionType: 'Payment',
    Account: 'rBob',
    Destination: 'rAlice',
    Amount: '1',
    SourceTag: 2606210005
  });
});