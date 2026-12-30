const sodium = require('libsodium-wrappers');

/**
 * Encrypts the access details with the consumer's X25519 public key.
 * Only the owner of the matching private key can decrypt them.
 * @param {Object} serviceData - The access details to encrypt.
 * @param {string|Buffer} consumerPublicKeyHex - The consumer's public key, in hexadecimal or as a Buffer of 32 bytes.
 * @returns {Promise} A Buffer with the encrypted access details.
 * @throws {Error} If the public key is not 32 bytes long, or if serviceData is not an object.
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
 * Decrypts the access details received from the provider.
 * @param {Buffer} encryptedData - The encrypted access details.
 * @param {string|Buffer} consumerPublicKey - The consumer's public key, in hexadecimal or as a Buffer of 32 bytes.
 * @param {string|Buffer} consumerPrivateKey - The matching private key, in hexadecimal or as a Buffer of 32 bytes.
 * @returns {Promise} The access details, as an object.
 * @throws {Error} If one of the keys is not 32 bytes long, or if the details cannot be decrypted with these keys.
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


    /* 
     * In X25519 both keys are 32 bytes long, but libsodium has one constant for each, 
     * because in other algorithms they differ.
     */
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
