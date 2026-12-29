const test = require('node:test');
const assert = require('node:assert');
const xrpl = require('xrpl');
const { 
  buildRequest 
} = require('../src/messages');

test('builds a request that goes from the consumer to the provider and costs 1 drop', () => {
  const request = buildRequest('rBob', 'rAlice', 'bobPublicKey', 'aliceOffer');

  assert.deepStrictEqual(request, {
    TransactionType: 'Payment',
    Account: 'rBob',
    Destination: 'rAlice',
    Amount: '1',
    SourceTag: 2606210005,
    Memos: request.Memos // checked in the next test
  });
});

test('writes the public key and the offer in the memo of the request', () => {
  const request = buildRequest('rBob', 'rAlice', 'bobPublicKey', 'aliceOffer');
  const memo = request.Memos[0].Memo;

  const type = xrpl.convertHexToString(memo.MemoType);
  const message = JSON.parse(xrpl.convertHexToString(memo.MemoData));

  assert.strictEqual(type, 'purchase_request');
  assert.deepStrictEqual(message, { publicKey: 'bobPublicKey', offerTxHash: 'aliceOffer' });
});
