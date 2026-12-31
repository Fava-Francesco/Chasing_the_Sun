const test = require('node:test');
const assert = require('node:assert');
const {
  createEscrowKey,
  createCondition,
  createFulfillment,
  encryptWithKey,
  decryptWithKey,
  buildEscrowCreate,
  buildEscrowFinish,
  buildEscrowCancel,
  prepareResponseContent,
} = require('../src/escrow');
const sodium = require('libsodium-wrappers');
const { decryptServiceData } = require('../src/cryptoUtils');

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
  const expected =
    'A0258020' +
    '66687aadf862bd776c8fc18b8e9f8e20089714856ee233b3902a591d0d5f2925'.toUpperCase() +
    '810120';
  assert.strictEqual(createCondition(key), expected);
});

test('gives a clear error when the key is not 32 bytes long', () => {
  const shortKey = Buffer.alloc(16);
  assert.throws(() => createCondition(shortKey), {
    message: 'The escrow key must be 32 bytes long',
  });
});

test('returns the expected fulfillment for a known key', () => {
  const key = Buffer.alloc(32);
  const expected = 'A0228020' + '00'.repeat(32);
  assert.strictEqual(createFulfillment(key), expected);
});

test('refuses to create a fulfillment when the key is not 32 bytes long', () => {
  const shortKey = Buffer.alloc(16);
  assert.throws(() => createFulfillment(shortKey), {
    message: 'The escrow key must be 32 bytes long',
  });
});

test('decrypts what was encrypted with the same key', async () => {
  const key = createEscrowKey();
  const content = Buffer.from('access details');

  const encrypted = await encryptWithKey(content, key);
  const decrypted = await decryptWithKey(encrypted, key);

  assert.deepStrictEqual(decrypted, content);
});

test('cannot decrypt with a different key', async () => {
  const key = createEscrowKey();
  const wrongKey = createEscrowKey();
  const encrypted = await encryptWithKey(Buffer.from('access details'), key);

  await assert.rejects(() => decryptWithKey(encrypted, wrongKey), {
    message: 'wrong secret key for the given ciphertext',
  });
});

test('cannot decrypt if ciphertext was changed', async () => {
  const key = createEscrowKey();
  const encrypted = await encryptWithKey(Buffer.from('access details'), key);
  encrypted[encrypted.length - 1] ^= 1;

  await assert.rejects(() => decryptWithKey(encrypted, key), {
    message: 'wrong secret key for the given ciphertext',
  });
});

test('cannot decrypt if the nonce was changed', async () => {
  const key = createEscrowKey();
  const encrypted = await encryptWithKey(Buffer.from('access details'), key);
  encrypted[0] ^= 1;

  await assert.rejects(() => decryptWithKey(encrypted, key), {
    message: 'wrong secret key for the given ciphertext',
  });
});

test('gives a different result every time for the same content and key', async () => {
  const key = createEscrowKey();
  const content = Buffer.from('access details');

  const first = await encryptWithKey(content, key);
  const second = await encryptWithKey(content, key);

  assert.notDeepStrictEqual(first, second);
});

test('encryption requires a 32 bytes long key', async () => {
  const key = createEscrowKey();
  const wrongKey = key.subarray(0, 31);
  const content = Buffer.from('access details');

  await assert.rejects(() => encryptWithKey(content, wrongKey), {
    message: 'The escrow key must be 32 bytes long',
  });
});

test('decryption requires a 32 bytes long key', async () => {
  const key = createEscrowKey();
  const wrongKey = key.subarray(0, 31);
  const content = Buffer.from('access details');

  const encrypted = await encryptWithKey(content, key);

  await assert.rejects(() => decryptWithKey(encrypted, wrongKey), {
    message: 'The escrow key must be 32 bytes long',
  });
});

test('builds the transaction that locks the money', () => {
  const condition = createCondition(Buffer.alloc(32));
  const deadline = Date.UTC(2000, 0, 1, 0, 5); // JavaScript's time, must be converted to XRPL's one

  const transaction = buildEscrowCreate(
    'rBob',
    'rAlice',
    '100000',
    condition,
    deadline,
  );

  assert.deepStrictEqual(transaction, {
    TransactionType: 'EscrowCreate',
    Account: 'rBob',
    Destination: 'rAlice',
    Amount: '100000',
    Condition: condition,
    CancelAfter: 300, // 5 minutes in seconds
  });
});

test('builds the transaction that collects the money', () => {
  const key = Buffer.alloc(32);

  const transaction = buildEscrowFinish('rAlice', 'rBob', 42, key);

  assert.deepStrictEqual(transaction, {
    TransactionType: 'EscrowFinish',
    Account: 'rAlice',
    Owner: 'rBob',
    OfferSequence: 42,
    Condition: createCondition(key),
    Fulfillment: createFulfillment(key),
  });
});

test('builds the transaction that refunds the consumer', () => {
  const transaction = buildEscrowCancel('rBob', 42);

  assert.deepStrictEqual(transaction, {
    TransactionType: 'EscrowCancel',
    Account: 'rBob',
    Owner: 'rBob',
    OfferSequence: 42,
  });
});

test('prepares the response to the consumer request to buy', async () => {
  await sodium.ready;
  const bobKeys = sodium.crypto_box_keypair('hex');
  const serviceData = {
    ip: '192.168.1.10',
    username: 'guest',
    password: 'secret',
  };
  const key = createEscrowKey();

  const response = await prepareResponseContent(
    serviceData,
    bobKeys.publicKey,
    key,
  );

  // Bob opens the box: first with K, then with PRV
  const openedOnce = await decryptWithKey(response.secretBox, key);
  const openedTwice = await decryptServiceData(
    openedOnce,
    bobKeys.publicKey,
    bobKeys.privateKey,
  );

  assert.strictEqual(response.condition, createCondition(key));
  assert.deepStrictEqual(openedTwice, serviceData);
});
