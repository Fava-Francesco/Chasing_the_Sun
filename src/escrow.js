const crypto = require('node:crypto');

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
  if (key.length !== 32) {
    throw new Error('The escrow key must be 32 bytes long');
  }
  const hash = crypto.createHash('sha256').update(key).digest('hex').toUpperCase();
  return 'A0258020' + hash + '810120';
}

module.exports = { createEscrowKey, createCondition };