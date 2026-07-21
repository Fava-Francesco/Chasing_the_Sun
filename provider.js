const xrpl = require('xrpl');
const { publishOffer, findIncomingPayment, sendEncryptedAccess } = require('./offerManager');
require('dotenv').config();

const POLLING_INTERVAL = 5000;

async function main() {
  console.log('\n=== Provider Marketplace P2P ===\n');

  const providerSeed = process.env.PROVIDER_SEED;
  if (!providerSeed) {
    console.error('ERROR: PROVIDER_SEED missing in .env file');
    process.exit(1);
  }

  const providerWallet = xrpl.Wallet.fromSeed(providerSeed);
  console.log('Provider wallet:', providerWallet.classicAddress);

  const serviceData = {
    ip: process.env.SERVICE_IP,
    username: process.env.SERVICE_USERNAME,
    password: process.env.SERVICE_PASSWORD
  };


  // Step 1: Publish offer
  console.log('\n *** Step 1: Publishing time slot on the ledger ***');

  const result = await publishOffer(providerWallet);

  if (!result.success) {
    console.error('❌ Error publishing offer:', result.error);
    process.exit(1);
  }

  console.log('Time slot published successfully!');
  console.log('Offer transaction hash:', result.txHash);



  // Step 2: Wait for payment for the offer 
  console.log('\n *** Step 2: Awaiting consumer payment for the offer ***');

  let payment = null;

  while (!payment) {

    await new Promise(resolve => 
      setTimeout(resolve, POLLING_INTERVAL)
    );


    payment = await findIncomingPayment(
      providerWallet.classicAddress,
      result.txHash
    );


    if (payment) {
      if (payment.offerTxHash !== result.txHash) {
        console.log('Ignoring payment for another offer');
        payment = null;
        continue;
      }
    }
  }



  const consumerAddress = payment.consumerAddress;

  if (!consumerAddress) {
    console.error('Consumer address missing');
    process.exit(1);
  }


  const consumerPublicKey = payment.consumerPublicKey;

  if (!consumerPublicKey) {
    console.error('Consumer encryption key missing');
    process.exit(1);
  }


  const offerTxHash = payment.offerTxHash;

  if (!offerTxHash) {
    console.error('Purchased offer transaction hash missing');
    process.exit(1);
  }



  console.log('Purchased offer tx:', offerTxHash);
  console.log('Consumer address:', consumerAddress);
  console.log('Consumer public key:', consumerPublicKey);



  // Step 3: Send encrypted credentials
  console.log(
    '\n *** Step 3: Sending encrypted credentials to consumer ***'
  );


  const sent = await sendEncryptedAccess(
    providerWallet,
    consumerAddress,
    consumerPublicKey,
    serviceData,
    offerTxHash
  );


  if (sent) {
    console.log('Encrypted credentials sent successfully!');
  } else {
    console.error('❌ Error sending credentials via XRP Ledger');
    process.exit(1);
  }
}


main().catch(error => {
  console.error(error);
  process.exit(1);
});

