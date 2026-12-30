const xrpl = require('xrpl');
const { encryptServiceData } = require('./cryptoUtils');

const XRPL_SERVER = 'wss://xrplcluster.com';
const BULLETIN_BOARD_ADDRESS = 'r9kMwQfVpvdgK7RBRmBmDSNrhFeP2RExvx';


/**
 * Gives the day in the AoE time zone (Anywhere on Earth, UTC-12) at a certain moment.
 * The provider and the consumer use it to agree on what "today" means.
 * @param {Date|string|number} date - The moment, as a Date object, a text or a timestamp in milliseconds.
 * @returns {string} The day, written as YYYY-MM-DD.
 * @throws {Error} If the date is not valid.
 */
function getAoEDate(date) {
    const d = new Date(date);

    if (isNaN(d.getTime())) {
        throw new Error("Invalid date.");
    }

    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const aoe = new Date(utc - 12 * 60 * 60000);

    return aoe.toISOString().substring(0,10);
}


/**
 * Publishes the provider's offer for today (2 hours, AoE time zone) on the bulletin board.
 * The offer is written in the memo of a payment of 1 drop to the board's address.
 * @param {Object} providerWallet - The provider's wallet, which signs and pays the transaction.
 * @returns {Promise} An object: success tells if the offer was published. If it was, txHash is the hash of the transaction, otherwise error says why.
 * @throws {Error} If the connection to the ledger fails.
 */
async function publishOffer(providerWallet) {
  const client = new xrpl.Client(XRPL_SERVER);
  await client.connect();

  try {
    // Calculate today's date in AoE timezone (UTC-12)
    const today = new Date();
    const aoeDate = getAoEDate(today);
    console.log("Publishing offer date (2 hours, from noon to 2pm CEST, i.e., from 10pm to midnight AoE):", aoeDate);

    // Prepare offer data
    const offerData = {
      type: 'daily_service',
      date: aoeDate,
      provider: providerWallet.classicAddress,
      hours: 2,
      timezone: 'AoE',
      status: 'available'
    };

    const memoData = JSON.stringify({offer: offerData});

    // Send transaction to bulletin board
    const tx = {
      TransactionType: 'Payment',
      Account: providerWallet.classicAddress,
      Destination: BULLETIN_BOARD_ADDRESS,
      Amount: '1',
      SourceTag: 2606210005,
      Memos: [{
        Memo: {
          MemoData: Buffer.from(memoData)
            .toString('hex')
            .toUpperCase(),

          MemoType: Buffer.from('daily_offer')
            .toString('hex')
            .toUpperCase()
        }
      }]
    };

    const prepared = await client.autofill(tx);
    const signed = providerWallet.sign(prepared);
    const result = await client.submitAndWait(signed.tx_blob);

    return {
      success: result.result.meta.TransactionResult === 'tesSUCCESS',
      txHash: result.result.hash
    };

  } catch (error) {
    return { success: false, error: error.message };
  } finally {
    await client.disconnect();
  }
}


/**
 * Finds the offers available today (AoE time zone) on the bulletin board.
 * It reads only the last 100 transactions of the board, and ignores the ones that are not offers.
 * @returns {Promise} A list of offers, each with provider, date, hours and txHash. The list is empty if there are no offers, or if the board could not be read.
 * @throws {Error} If the connection to the ledger fails.
 */
async function findAvailableOffers() {
  const client = new xrpl.Client(XRPL_SERVER);
  await client.connect();

  try {
    const today = getAoEDate(new Date());
    console.log("Consumer searching AoE date:", today); //AV

    // Fetch recent transactions from bulletin board
    const response = await client.request({
      command: 'account_tx',
      account: BULLETIN_BOARD_ADDRESS,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: 100
    });
    
    const offers = [];
      for (const tx of response.result.transactions) {
        const transaction = tx.tx_json || tx; //AV    
        if (
          transaction.Memos &&
          transaction.Memos[0] &&
          transaction.Memos[0].Memo &&
          transaction.Memos[0].Memo.MemoType ===
          Buffer.from('daily_offer')
            .toString('hex')
            .toUpperCase()
        ) {
        let memoData;

        try {
          memoData = JSON.parse(
            Buffer.from(
              transaction.Memos[0].Memo.MemoData,
              'hex'
            ).toString()
          );
        } catch {
          continue;
        }
        // Filter only today's available offers
        if (memoData.offer &&
            memoData.offer.date === today && 
            memoData.offer.status === 'available'
        ) {
          offers.push({
            provider: memoData.offer.provider,
            date: memoData.offer.date,
            hours: memoData.offer.hours,
            txHash: tx.hash //AV
          });
        }
      }
    }

    return offers;

  } catch (error) {
    console.error('Error searching offers:', error);
    return [];
  } finally {
    await client.disconnect();
  }
}


/**
 * Looks for the payment of a consumer for a certain offer.
 * It reads only the last 50 transactions of the provider, and ignores the ones with a wrong amount, a wrong offer or a public key that is not valid.
 * @param {string} providerAddress - Who receives the payment.
 * @param {string} offerTxHash - The unique code of the offer (the hash of its transaction).
 * @returns {Promise} An object with consumerAddress, consumerPublicKey, offerTxHash and txHash (the hash of the payment), or null if there is no such payment, or if the ledger could not be read.
 * @throws {Error} If the connection to the ledger fails.
 */
async function findIncomingPayment(providerAddress, offerTxHash) {
  const client = new xrpl.Client(XRPL_SERVER);
  await client.connect();

  try {

    const response = await client.request({
      command: 'account_tx',
      account: providerAddress,
      ledger_index_min: -1,
      ledger_index_max: -1,
      limit: 50
    });

    for (const tx of response.result.transactions) {
       const transaction = tx.tx_json ?? tx.tx ?? tx;      
      if (
        !transaction ||
        transaction.TransactionType !== 'Payment'
      ) {
        continue;
      }
      if (
        transaction.Destination === providerAddress &&
        (transaction.Amount === '100000' || transaction.DeliverMax === '100000') &&
        transaction.Memos &&
        transaction.Memos[0] &&
        transaction.Memos[0].Memo &&
        transaction.Memos[0].Memo.MemoType ===
          Buffer.from('payment_with_key')
            .toString('hex')
            .toUpperCase()
      ) {
        let memoData;

        try {
          memoData = JSON.parse(
            Buffer.from(
              transaction.Memos[0].Memo.MemoData,
              'hex'
            ).toString()
          );
        } catch {
          continue;
        }
        if (
          !memoData.publicKeyX25519 ||
          typeof memoData.publicKeyX25519 !== "string" ||
          memoData.publicKeyX25519.length !== 64 ||
          memoData.offerTxHash !== offerTxHash
        ) {
          continue;
        }
        console.log("PAYMENT ACCEPTED");//AV
        return {
          consumerAddress: transaction.Account,
          consumerPublicKey: memoData.publicKeyX25519,
          offerTxHash: memoData.offerTxHash,
          txHash: tx.hash
        };
      }
    }
    return null;
  } catch(error) {
    console.error(
      'Error searching payment:',
      error
    );
    return null;
  } finally {
    await client.disconnect();
  }
}


/**
 * Encrypts the access details with the consumer's public key, and sends them to the consumer.
 * They are written in the memo of a payment of 1 drop.
 * @param {Object} providerWallet - The provider's wallet, which signs and pays the transaction.
 * @param {string} consumerAddress - Who receives the access details.
 * @param {string} consumerPublicKey - The consumer's public key, 64 hexadecimal characters.
 * @param {Object} serviceData - The access details: ip, username and password.
 * @param {string} offerTxHash - The unique code of the offer, so that the consumer knows which purchase the details are for.
 * @returns {Promise} true if the access details were sent, false otherwise.
 * @throws {Error} If the connection to the ledger fails.
 */
async function sendEncryptedAccess(providerWallet, consumerAddress, consumerPublicKey, serviceData, offerTxHash) {
  const client = new xrpl.Client(XRPL_SERVER);
  await client.connect();

  try {
    // Check the consumer's public key before using it
    if (
      !consumerPublicKey ||
      typeof consumerPublicKey !== 'string' ||
      consumerPublicKey.length !== 64
    ) {
      throw new Error('Invalid X25519 public key');
    }

    // Encrypt the access details
    const encrypted = await encryptServiceData(serviceData, consumerPublicKey);

    const memoData = JSON.stringify({
        type: "encrypted_access",
        offerTxHash: offerTxHash,
        provider: providerWallet.classicAddress,
        encryptedData: encrypted.toString("hex")
    });

    // Send encrypted data to consumer
    const tx = {
      TransactionType: 'Payment',
      Account: providerWallet.classicAddress,
      Destination: consumerAddress,
      Amount: '1',
      SourceTag: 2606210005,
      Memos: [{
        Memo: {
          MemoData: Buffer.from(memoData)
            .toString('hex')
            .toUpperCase(),
          MemoType: Buffer.from('encrypted_access')
            .toString('hex')
            .toUpperCase()
        }
      }]
    };

    const prepared = await client.autofill(tx);
    const signed = providerWallet.sign(prepared);
    const result = await client.submitAndWait(signed.tx_blob);

    return result.result.meta.TransactionResult === 'tesSUCCESS';

  } catch (error) {
    console.error('Error sending encrypted access:', error);
    return false;
  } finally {
    await client.disconnect();
  }
}


module.exports = {
  publishOffer,
  findAvailableOffers,
  findIncomingPayment,
  sendEncryptedAccess
};
