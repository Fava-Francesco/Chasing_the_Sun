const xrpl = require('xrpl');
const sodium = require('libsodium-wrappers');
const { findAvailableOffers } = require('./offerManager');
require('dotenv').config();

const { getNetwork } = require('./config');

const XRPL_SERVER = getNetwork(process.env.XRPL_NETWORK).server;

async function main() {
  console.log('=== Consumer Marketplace P2P ===\n');
  await sodium.ready;
  const consumerSeed = process.env.CONSUMER_SEED;

  if (!consumerSeed) {
    console.error('ERROR: CONSUMER_SEED missing in .env file');
    process.exit(1);
  }

  const consumerWallet = xrpl.Wallet.fromSeed(consumerSeed);
  console.log('Consumer wallet:', consumerWallet.classicAddress);

  // Step 1: Generate encryption key pair
  console.log('\n *** Step 1: Generating a new key pair ***');
  const consumerKeyPair = sodium.crypto_box_keypair();

  const consumerPublicKey =
    Buffer.from(consumerKeyPair.publicKey).toString("hex");

  if (consumerPublicKey.length !== 64) {
    throw new Error('Invalid X25519 public key length');
  }

  console.log('Consumer public key:', consumerPublicKey);
  console.log('X25519 key pair generated successfully! \nRequired to encrypt your credentials and enable secure access to the service.');

  // Step 2: Search offers
  console.log('\n *** Step 2: Searching for available offers ***');
  const offers = await findAvailableOffers();

  if (offers.length === 0) {
    console.log('No offers available for today.');
    process.exit(0);
  }

  console.log(`Found ${offers.length} offer(s):`);
  const selectedOffer = offers[0];
  console.log(`Selected offer from provider: ${selectedOffer.provider}`);

  // Step 3: Payment
  console.log('\n *** Step 3: Sending payment of 0.1 XRP ***');

  const paymentResult = await makePayment(
    consumerWallet,
    selectedOffer.provider,
    consumerPublicKey,
    selectedOffer.txHash
  );

  if (!paymentResult.success) {
    console.error('❌ Payment failed');
    process.exit(1);
  }

  console.log('Payment successful!');
  console.log('Hash:', paymentResult.txHash);

  // Step 4: Wait credentials
  console.log('\n *** Step 4: Waiting for access credentials ***');

  await listenForCredentials(
    consumerWallet,
    consumerKeyPair,
    selectedOffer.txHash,
    selectedOffer.provider
  );
}

/**
 * Makes payment to provider
 */
async function makePayment(
  consumerWallet,
  providerAddress,
  consumerPublicKey,
  offerTxHash
) {
  const client = new xrpl.Client(XRPL_SERVER);

  await client.connect();

  try {
    console.log("Payment offerTxHash:", offerTxHash);//AV
    const memoData = JSON.stringify({
      type: 'payment_with_encryption_key',
      offerTxHash: offerTxHash,
      publicKeyX25519: consumerPublicKey
    });

    const tx = {
      TransactionType: 'Payment',
      Account: consumerWallet.classicAddress,
      Destination: providerAddress,
      Amount: '100000',
      SourceTag: 2606210005,
      Memos: [{
        Memo: {
          MemoData: Buffer.from(
            memoData,
            'utf8'
          )
          .toString('hex')
          .toUpperCase(),
          MemoType: Buffer.from('payment_with_key') //AV
          .toString('hex')
          .toUpperCase()
        }
      }]
    };

    const prepared = await client.autofill(tx);
    const signed = consumerWallet.sign(prepared);
    const result = await client.submitAndWait(
      signed.tx_blob
    );

    return {
      success:
        result.result.meta.TransactionResult === 'tesSUCCESS',
      txHash:
        result.result.hash
    };
  } catch(error) {

    return {
      success:false,
      error:error.message
    };
  } finally {
    await client.disconnect();
  }
}

/**
 * Waits encrypted credentials
 */
async function listenForCredentials(
  consumerWallet,
  consumerKeyPair,
  selectedOfferTxHash,
  selectedProvider
) {

  const client = new xrpl.Client(XRPL_SERVER);
  await client.connect();
  await client.request({
    command:'subscribe',
    accounts:[
      consumerWallet.classicAddress
    ]
  });

  console.log('Listening...');

  const timeout = setTimeout(
    async () => {
      console.error(
        'Timeout: no credentials received'
      );
      await client.disconnect();
      process.exit(1);
    },
    120000
  );

  client.on('transaction', async(tx)=>{    
    if (!tx.tx_json) {//AV
        return;
    }
    if (
      tx.tx_json.Destination === consumerWallet.classicAddress &&
      tx.tx_json.Memos &&
      tx.tx_json.Memos.length > 0 &&
      tx.tx_json.Memos[0].Memo &&
      tx.tx_json.Memos[0].Memo.MemoType ===
        Buffer.from('encrypted_access')
          .toString('hex')
          .toUpperCase()
    ) {
        try {
            // Decode memo
            const memoJson = Buffer.from(
              tx.tx_json.Memos[0].Memo.MemoData,
              'hex'
            ).toString('utf8');
            const memo = JSON.parse(memoJson);

            // Check provider
            if (memo.provider !== selectedProvider) {
              console.log('Ignoring credentials from another provider');
              return;
            }

            // Check offer
            if (memo.offerTxHash !== selectedOfferTxHash) {
              console.log('Ignoring credentials for another offer');
              return;
            }

            // Extract encrypted payload
            const encryptedBuffer = Buffer.from(
              memo.encryptedData,
              'hex'
            );

            // Decrypt
            const decrypted = sodium.crypto_box_seal_open(
              encryptedBuffer,
              consumerKeyPair.publicKey,
              consumerKeyPair.privateKey
            );
            if (!decrypted) {
              throw new Error('Unable to decrypt credentials');
            }

            // Parse decrypted service data
            const credentials = JSON.parse(
              Buffer.from(decrypted).toString('utf8')
            );
            console.log('\nCredentials received and decrypted!');
            console.log('IP address:', credentials.ip);
            console.log('Username:', credentials.username);
            console.log('Password:', credentials.password);
            clearTimeout(timeout);
            await client.disconnect();
            process.exit(0);
          } catch(error) {
            console.error(
              'Decryption error:',
              error
            );
          }
    }
  });
}

main().catch(console.error);
