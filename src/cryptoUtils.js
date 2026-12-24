const sodium = require('libsodium-wrappers');

/**
 * Cifra i dati del servizio usando la chiave pubblica X25519 del consumer.
 */
async function encryptServiceData(serviceData, consumerPublicKeyHex) {

    await sodium.ready;


    const publicKey = Buffer.isBuffer(consumerPublicKeyHex)
        ? consumerPublicKeyHex
        : Buffer.from(consumerPublicKeyHex, 'hex');


    if (publicKey.length !== sodium.crypto_box_PUBLICKEYBYTES) {
        throw new Error('Invalid X25519 public key length');
    }
    if (typeof serviceData !== 'object' || serviceData === null) {
      throw new Error('Invalid service data');
    }
    const dataString = JSON.stringify(serviceData);

    const dataBuffer = Buffer.from(
        dataString,
        'utf8'
    );


    const encrypted = sodium.crypto_box_seal(
        dataBuffer,
        publicKey
    );


    return Buffer.from(encrypted);
}



/**
 * Decifra i dati ricevuti dal provider.
 */
async function decryptServiceData(
    encryptedData,
    consumerPublicKey,
    consumerPrivateKey
) {

    await sodium.ready;


    const publicKey = Buffer.isBuffer(consumerPublicKey)
        ? consumerPublicKey
        : Buffer.from(consumerPublicKey, 'hex');


    const privateKey = Buffer.isBuffer(consumerPrivateKey)
        ? consumerPrivateKey
        : Buffer.from(consumerPrivateKey, 'hex');


    if (publicKey.length !== sodium.crypto_box_PUBLICKEYBYTES) {
        throw new Error('Invalid X25519 public key length');
    }


    if (privateKey.length !== sodium.crypto_box_SECRETKEYBYTES) {
        throw new Error('Invalid X25519 private key length');
    }


    const decrypted = sodium.crypto_box_seal_open(
        encryptedData,
        publicKey,
        privateKey
    );


    if (!decrypted) {
        throw new Error('Unable to decrypt service data');
    }


    return JSON.parse(
        Buffer.from(decrypted).toString('utf8')
    );
}


module.exports = {
    encryptServiceData,
    decryptServiceData
};
