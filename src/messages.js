const xrpl = require('xrpl');

/**
 * Builds the transaction with which the consumer asks the provider to buy an offer.
 * It costs 1 drop, the smallest amount, necessary to send the message, and it is not the actual payment.
 * It's neither signed nor sent.
 * @param {string} consumerAddress - Who sends the request.
 * @param {string} providerAddress - Who receives it.
 * @param {string} consumerPublicKey - The consumer's public key, with which the provider encrypts the access details.
 * @param {string} offerTxHash - The unique code of the offer that the consumer wants to buy (the hash of its transaction).
 * @returns {Object} The Payment transaction, not signed.
 */
function buildRequest(consumerAddress, providerAddress, consumerPublicKey, offerTxHash) {
  const message = { publicKey: consumerPublicKey, offerTxHash: offerTxHash };

  return {
    TransactionType: 'Payment',
    Account: consumerAddress,
    Destination: providerAddress,
    Amount: '1',
    SourceTag: 2606210005,
    Memos: [{
      Memo: {
        MemoType: xrpl.convertStringToHex('purchase_request'),
        MemoData: xrpl.convertStringToHex(JSON.stringify(message))
      }
    }]
  };
}

module.exports = {
  buildRequest
};
