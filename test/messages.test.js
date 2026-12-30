const test = require('node:test');
const assert = require('node:assert');
const xrpl = require('xrpl');
const { buildRequest, readRequest } = require('../src/messages');

test('builds a request that goes from the consumer to the provider and costs 1 drop', () => {
  const request = buildRequest('rBob', 'rAlice', 'bobPublicKey', 'aliceOffer');

  assert.deepStrictEqual(request, {
    TransactionType: 'Payment',
    Account: 'rBob',
    Destination: 'rAlice',
    Amount: '1',
    SourceTag: 2606210005,
    Memos: request.Memos, // checked in the next test
  });
});

test('writes the public key and the offer in the memo of the request', () => {
  const request = buildRequest('rBob', 'rAlice', 'bobPublicKey', 'aliceOffer');
  const memo = request.Memos[0].Memo;

  const type = xrpl.convertHexToString(memo.MemoType);
  const message = JSON.parse(xrpl.convertHexToString(memo.MemoData));

  assert.strictEqual(type, 'purchase_request');
  assert.deepStrictEqual(message, {
    consumerPublicKey: 'bobPublicKey',
    offerTxHash: 'aliceOffer',
  });
});

test('reads the request that the consumer has written', () => {
  const transaction = buildRequest(
    'rBob',
    'rAlice',
    'bobPublicKey',
    'aliceOffer',
  );

  const request = readRequest(transaction);

  assert.deepStrictEqual(request, {
    consumerAddress: 'rBob',
    consumerPublicKey: 'bobPublicKey',
    offerTxHash: 'aliceOffer',
  });
});

test('returns null when the transaction is not a request', () => {
  const transaction = {
    Memos: [
      { Memo: { MemoType: xrpl.convertStringToHex('not_purchase_request') } },
    ],
  };

  assert.strictEqual(readRequest(transaction), null);
});

test('returns null when the transaction has no memo', () => {
  const transaction = { TransactionType: 'Payment' };

  assert.strictEqual(readRequest(transaction), null);
});

test('returns null when the message cannot be read', () => {
  const transaction = {
    Memos: [
      {
        Memo: {
          MemoType: xrpl.convertStringToHex('purchase_request'),
          MemoData: xrpl.convertStringToHex('hello'),
        },
      },
    ],
  };

  assert.strictEqual(readRequest(transaction), null);
});

test('returns null when the public key is missing', () => {
  const transaction = {
    Memos: [
      {
        Memo: {
          MemoType: xrpl.convertStringToHex('purchase_request'),
          MemoData: xrpl.convertStringToHex(
            JSON.stringify({ offerTxHash: 'aliceOffer' }),
          ),
        },
      },
    ],
  };

  assert.strictEqual(readRequest(transaction), null);
});

test('returns null when the offer is missing', () => {
  const transaction = {
    Memos: [
      {
        Memo: {
          MemoType: xrpl.convertStringToHex('purchase_request'),
          MemoData: xrpl.convertStringToHex(
            JSON.stringify({ consumerPublicKey: 'bobPublicKey' }),
          ),
        },
      },
    ],
  };

  assert.strictEqual(readRequest(transaction), null);
});

test('returns null when the memo has no subject', () => {
  const message = {
    consumerPublicKey: 'bobPublicKey',
    offerTxHash: 'aliceOffer',
  };
  const transaction = {
    Memos: [
      {
        Memo: {
          MemoData: xrpl.convertStringToHex(JSON.stringify(message)),
        },
      },
    ],
  };

  assert.strictEqual(readRequest(transaction), null);
});

test('returns null when the message is empty', () => {
  const transaction = {
    Memos: [
      {
        Memo: {
          MemoType: xrpl.convertStringToHex('purchase_request'),
          MemoData: xrpl.convertStringToHex('null'),
        },
      },
    ],
  };

  assert.strictEqual(readRequest(transaction), null);
});
