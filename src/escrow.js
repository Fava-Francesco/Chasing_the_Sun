const crypto = require('node:crypto');
const sodium = require('libsodium-wrappers');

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
  const hash = crypto.createHash('sha256').update(key).digest('hex').toUpperCase();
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

function checkKeyLength(key) {
  if (key.length !== 32) {
    throw new Error('The escrow key must be 32 bytes long');
  }
}

module.exports = { createEscrowKey, createCondition, createFulfillment, encryptWithKey, decryptWithKey };