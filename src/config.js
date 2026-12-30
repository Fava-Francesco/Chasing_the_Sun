const networks = require('./networks.json');

/**
 * Returns the server and the bulletin board address of a network.
 * @param {string} [name='testnet'] - Network name: 'testnet' or 'mainnet'.
 * @returns {{name: string, server: string, board: string}} The network settings.
 * @throws {Error} If the network name is unknown.
 */
function getNetwork(name = 'testnet') {
  const network = networks[name];
  if (network === undefined) {
    throw new Error(
      'Unknown network "' + name + '". Use one of: testnet, mainnet',
    );
  }
  return { name: name, server: network.server, board: network.board };
}

module.exports = { getNetwork };
