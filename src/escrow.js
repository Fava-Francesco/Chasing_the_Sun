const crypto = require('node:crypto');
const sodium = require('libsodium-wrappers');
const xrpl = require('xrpl');
const { encryptServiceData } = require('./cryptoUtils');

/**
 * Creates the secret key K of a sale.
 * The provider keeps it secret until it is shown to the ledger to collect the payment.
 * @returns {Buffer} 32 secure random bytes.
 */
function createEscrowKey() {
  return crypto.randomBytes(32);
}

/**
 * Creates the condition that the ledger checks before it pays the provider.
 * The provider gives it to the consumer, who puts it in the escrow.
 * @param {Buffer} key - The provider's secret key K, of 32 bytes.
 * @returns {string} 'A0258020' + SHA-256 hash of the key + '810120', in uppercase hexadecimal.
 * @throws {Error} If the key is not 32 bytes long.
 */
function createCondition(key) {
  checkKeyLength(key);
  const hash = crypto
    .createHash('sha256')
    .update(key)
    .digest('hex')
    .toUpperCase();
  return 'A0258020' + hash + '810120';
}

/**
 * Creates the fulfillment that the provider sends to the ledger to collect the payment.
 * It contains the secret key, so it must not be sent before the money is locked.
 * @param {Buffer} key - The provider's secret key K, of 32 bytes.
 * @returns {string} 'A0228020' + key, in uppercase hexadecimal.
 * @throws {Error} If the key is not 32 bytes long.
 */
function createFulfillment(key) {
  checkKeyLength(key);
  return 'A0228020' + key.toString('hex').toUpperCase();
}

/**
 * Encrypts the provider's access details with the secret key K.
 * They are already encrypted with the consumer's public key, so this is the second encryption.
 * @param {Buffer} content - The access details, already encrypted once.
 * @param {Buffer} key - The provider's secret key K, of 32 bytes.
 * @returns {Promise<Buffer>} A random nonce (24 bytes), the control bytes (16), and the encrypted content.
 * @throws {Error} If the key is not 32 bytes long.
 */
async function encryptWithKey(content, key) {
  await sodium.ready;
  checkKeyLength(key);
  const nonce = sodium.randombytes_buf(sodium.crypto_secretbox_NONCEBYTES);
  const encrypted = sodium.crypto_secretbox_easy(content, nonce, key);
  return Buffer.concat([nonce, encrypted]);
}

/**
 * Decrypts what encryptWithKey returned, with the same secret key K.
 * The consumer uses it after reading K on the ledger.
 * @param {Buffer} encrypted - The nonce, the control bytes, and the encrypted content.
 * @param {Buffer} key - The provider's secret key K, of 32 bytes.
 * @returns {Promise<Buffer>} The access details, still encrypted with the consumer's public key.
 * The consumer then decrypts them with their private key.
 * @throws {Error} If the key is not 32 bytes long or is wrong, or if the encrypted data was changed.
 */
async function decryptWithKey(encrypted, key) {
  await sodium.ready;
  checkKeyLength(key);
  const nonce = encrypted.subarray(0, sodium.crypto_secretbox_NONCEBYTES);
  const content = encrypted.subarray(sodium.crypto_secretbox_NONCEBYTES);
  return Buffer.from(sodium.crypto_secretbox_open_easy(content, nonce, key));
}

/**
 * Builds the transaction with which the consumer locks the money in the escrow.
 * It is used after the provider has sent the condition, and it's neither signed nor sent.
 * @param {string} consumerAddress - Who locks the money.
 * @param {string} providerAddress - Who will receive the money, after the fulfillment has been delivered.
 * @param {string} amount - The amount to lock, in drops.
 * @param {string} condition - The result of createCondition.
 * @param {number} deadline - After this moment, the consumer can take the money back. In milliseconds, like Date.now().
 * @returns {Object} The EscrowCreate transaction, not signed.
 */
function buildEscrowCreate(
  consumerAddress,
  providerAddress,
  amount,
  condition,
  deadline,
) {
  return {
    TransactionType: 'EscrowCreate',
    Account: consumerAddress,
    Destination: providerAddress,
    Amount: amount,
    Condition: condition,
    CancelAfter: xrpl.unixTimeToRippleTime(deadline),
  };
}

/**
 * Builds the transaction with which the provider receives the money locked in the escrow by the consumer.
 * It is used after the consumer has locked the money, and it's neither signed nor sent.
 * It contains the provider's secret key K, which becomes public when it is sent: the provider must first check
 * the amount, the condition and the time left.
 * @param {string} providerAddress - Who collects the money locked in the escrow.
 * @param {string} consumerAddress - Who created the escrow, locking the money.
 * @param {number} escrowSequence - The sequence number of the consumer's EscrowCreate transaction
 * @param {Buffer} key - The provider's secret key K, of 32 bytes.
 * @returns {Object} The EscrowFinish transaction, not signed.
 * @throws {Error} If the key is not 32 bytes long.
 */
function buildEscrowFinish(
  providerAddress,
  consumerAddress,
  escrowSequence,
  key,
) {
  checkKeyLength(key);
  return {
    TransactionType: 'EscrowFinish',
    Account: providerAddress,
    Owner: consumerAddress,
    OfferSequence: escrowSequence,
    Condition: createCondition(key),
    Fulfillment: createFulfillment(key),
  };
}

/**
 /**
 * Builds the transaction with which the consumer takes the money back.
 * The ledger accepts it only after the deadline of the escrow, and it's neither signed nor sent.
 * @param {string} consumerAddress - Who created the escrow and executes the transaction.
 * @param {number} escrowSequence - The sequence number of the consumer's EscrowCreate transaction.
 * @returns {Object} The EscrowCancel transaction, not signed.
 */
function buildEscrowCancel(consumerAddress, escrowSequence) {
  return {
    TransactionType: 'EscrowCancel',
    Account: consumerAddress,
    Owner: consumerAddress,
    OfferSequence: escrowSequence,
  };
}

/**
 * Prepares the content of the provider's response to a consumer's purchase request.
 * @param {Object} serviceData - The access details necessary to the consumer to access the provider's machine, as a guest.
 * @param {string} consumerPublicKey - The consumer's public key, with which the provider encrypts his service data.
 * @param {Buffer} key - The secret key K, with which the provider encrypts the serviceData again, after the encryption with the public key.
 * @returns {Promise} An object with condition hash(key) and secretBox encrypted twice, firstly with consumerPublicKey, and secondly with key.
 * @throws {Error} If key or consumerPublicKey are not 32 bytes long, or if serviceData is not an Object.
 */
async function prepareResponseContent(serviceData, consumerPublicKey, key) {
  const encryptedData = await encryptServiceData(
    serviceData,
    consumerPublicKey,
  );
  const secretBox = await encryptWithKey(encryptedData, key);

  return {
    condition: createCondition(key),
    secretBox: secretBox,
  };
}

function checkKeyLength(key) {
  if (key.length !== 32) {
    throw new Error('The escrow key must be 32 bytes long');
  }
}

module.exports = {
  createEscrowKey,
  createCondition,
  createFulfillment,
  encryptWithKey,
  decryptWithKey,
  buildEscrowCreate,
  buildEscrowFinish,
  buildEscrowCancel,
  prepareResponseContent,
};
