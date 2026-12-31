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
function buildRequest(
  consumerAddress,
  providerAddress,
  consumerPublicKey,
  offerTxHash,
) {
  const message = {
    consumerPublicKey: consumerPublicKey,
    offerTxHash: offerTxHash,
  };

  return {
    TransactionType: 'Payment',
    Account: consumerAddress,
    Destination: providerAddress,
    Amount: '1',
    SourceTag: 2606210005,
    Memos: [
      {
        Memo: {
          MemoType: xrpl.convertStringToHex('purchase_request'),
          MemoData: xrpl.convertStringToHex(JSON.stringify(message)),
        },
      },
    ],
  };
}

/**
 * Reads a transaction received by the provider and, if it is a purchase request, takes out the data needed to answer it.
 * It does not check which offer the request is for.
 * @param {Object} transaction - A transaction received by the provider.
 * @returns {Object|null} The consumer's address, the consumer's public key and the unique code of the offer, or null if the transaction is not a purchase request.
 */
function readRequest(transaction) {
  if (!transaction.Memos) {
    return null;
  }

  const memo = transaction.Memos[0].Memo;

  if (!memo.MemoType) {
    return null;
  }

  if (xrpl.convertHexToString(memo.MemoType) !== 'purchase_request') {
    return null;
  }

  let message;

  try {
    message = JSON.parse(xrpl.convertHexToString(memo.MemoData));
  } catch {
    return null;
  }

  if (!message) {
    return null;
  }

  const consumerPublicKey = message.consumerPublicKey;
  const offerTxHash = message.offerTxHash;

  if (consumerPublicKey === undefined) {
    return null;
  }
  if (offerTxHash === undefined) {
    return null;
  }

  return {
    consumerAddress: transaction.Account,
    consumerPublicKey: consumerPublicKey,
    offerTxHash: offerTxHash,
  };
}

/**
 * Builds the transaction with which the provider answers the consumer's purchase request.
 * @param {string} providerAddress - Who sends the purchase response.
 * @param {string} consumerAddress - Who receives the response.
 * @param {string} offerTxHash - The unique code of the offer that the consumer wants to buy (the hash of its transaction).
 * @param {Object} content - The content of the response transaction, i.e. the condition and the provider's secret box.
 * @returns {Object} The purchase response transaction, not signed.
 */
function buildResponse(providerAddress, consumerAddress, offerTxHash, content) {
  const message = {
    offerTxHash: offerTxHash,
    condition: content.condition,
    secretBox: content.secretBox.toString('hex'),
  };

  return {
    TransactionType: 'Payment',
    Account: providerAddress,
    Destination: consumerAddress,
    Amount: '1',
    SourceTag: 2606210005,
    Memos: [
      {
        Memo: {
          MemoType: xrpl.convertStringToHex('purchase_response'),
          MemoData: xrpl.convertStringToHex(JSON.stringify(message)),
        },
      },
    ],
  };
}

module.exports = {
  buildRequest,
  readRequest,
  buildResponse,
};
