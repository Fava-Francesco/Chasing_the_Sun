const crypto = require('node:crypto');

/**
 * Creates the secret key K of a sale.
 * The provider keeps it secret until it is shown to the ledger to collect the payment.
 * @returns {Buffer} 32 secure random bytes.
 */
function createEscrowKey() {
  return crypto.randomBytes(32);
}

module.exports = { createEscrowKey };