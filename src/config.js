const networks = require('./networks.json');

function getNetwork(name = 'testnet') {
  const network = networks[name];
  return { name: name, server: network.server, board: network.board };
}

module.exports = { getNetwork };