/**
 * Builds the transaction with which the consumer asks the provider to buy an offer.
 * It costs 1 drop, the smallest amount, necessary to send the message, and it is not the actual payment. 
 * It's neither signed nor sent.
 * @param {string} consumerAddress - Who sends the request.
 * @param {string} providerAddress - Who receives it.
 * @returns {Object} The Payment transaction, not signed.
 */
function buildRequest(consumerAddress, providerAddress) {
  return {
    TransactionType: 'Payment',
    Account: consumerAddress,
    Destination: providerAddress,
    Amount: '1',
    SourceTag: 2606210005
  };
}

module.exports = {
  buildRequest
};