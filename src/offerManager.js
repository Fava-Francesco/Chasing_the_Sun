const xrpl = require('xrpl');
const { encryptServiceData } = require('./cryptoUtils');

const { getNetwork } = require('./config');

const network = getNetwork(process.env.XRPL_NETWORK);
const XRPL_SERVER = network.server;
const BULLETIN_BOARD_ADDRESS = network.board;

/**
 * Converte una data nel fuso orario AoE (UTC-12).
 * @param {Date|string|number} date - Oggetto Date, timestamp o stringa valida.
 * @returns {Date} Data convertita in AoE.
 */
function getAoEDate(date) {
    const d = new Date(date);

    if (isNaN(d.getTime())) {
        throw new Error("Invalid data.");
    }

    const utc = d.getTime() + d.getTimezoneOffset() * 60000;
    const aoe = new Date(utc - 12 * 60 * 60000);

    return aoe.toISOString().substring(0,10);
}



/**
 * Publishes a daily offer (2 hours, AoE timezone)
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
 * Finds available offers for today (AoE timezone)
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

/*
 * Find Incoming Payment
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
 * Sends encrypted access data to the consumer
 */
async function sendEncryptedAccess(providerWallet, consumerAddress, consumerPublicKey, serviceData, offerTxHash) {
  const client = new xrpl.Client(XRPL_SERVER);
  await client.connect();

  try {
    if (// Cifra i dati con la chiave pubblica del consumer
      !consumerPublicKey ||
      typeof consumerPublicKey !== 'string' ||
      consumerPublicKey.length !== 64
    ) {
      throw new Error('Invalid X25519 public key');
    }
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
