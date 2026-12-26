# Chasing the Sun (CTS)

A decentralized P2P marketplace for sharing computing resources powered by surplus solar energy, built on the XRP Ledger.

## Overview

During summer, photovoltaic systems often generate more electricity than a building can immediately consume. After local batteries are fully charged, part of this renewable energy may be returned to the grid with limited direct benefit for the owner.

This project explores a different approach: using surplus solar energy to power small computing servers and make unused computational resources available to other users through a decentralized marketplace.

The XRP Ledger is used as the coordination and transaction layer, allowing providers to publish available service slots and consumers to discover and purchase them through XRPL transactions.

The goal is to transform idle hardware and excess renewable energy into useful computing capacity.

---

# Architecture

The prototype is composed of four main modules:

```text
xrpl-service-marketplace/

├── src/
│   ├── provider.js
│   ├── consumer.js
│   ├── offerManager.js
│   ├── cryptoUtils.js
│   ├── config.js
│   └── networks.json
├── test/
│   └── config.test.js
├── package.json
├── package-lock.json
├── env.example
└── README.md
```

---

# Components

## provider.js

The provider application manages the available computing resource.

Main functions:

- connects to an XRPL wallet;
- publishes a service offer on the XRP Ledger;
- waits for a consumer request and payment;
- delivers access information for the purchased service.

The provider represents the owner of the computing resource.

---

## consumer.js

The consumer application allows users to access available resources.

Main functions:

- connects to an XRPL wallet;
- searches available service offers;
- selects a provider;
- performs the payment transaction;
- receives the information required to access the service.

---

## offerManager.js

This module manages marketplace operations on XRPL.

It handles:

- publishing offers;
- searching available offers;
- validating payments;
- exchanging marketplace messages.

XRPL transactions and Memo fields are used as a decentralized communication layer between providers and consumers.

---

## cryptoUtils.js

This module contains the cryptographic functions used for exchanging service information between provider and consumer.

It uses Libsodium primitives to encrypt service data before transmission.

---

# Marketplace Workflow

```text
Provider
   |
   | Publish available service slot
   |
   v

XRP Ledger
   |
   | Consumer discovers offer
   |
   v

Consumer
   |
   | Payment transaction
   |
   v

Provider
   |
   | Send service access information
   |
   v

Consumer starts using the resource
```

---

# Installation

## Requirements

- Node.js >= 22
- npm
- XRPL wallet accounts

Install dependencies:

```bash
npm install
```

---

## Configuration

The settings are read from a `.env` file kept outside the project, in a folder called `cts-secrets` next to it. This way, the seeds cannot be committed by mistake.

The file `env.example`, in the main folder of the project, is a template with all the settings. From the project folder, copy it:

```bash
mkdir -p ../cts-secrets
cp -n env.example ../cts-secrets/.env
```

Then open `../cts-secrets/.env` and fill in the values:

| Setting | Meaning |
| --- | --- |
| `PROVIDER_SEED` | Seed of the provider's XRPL account |
| `CONSUMER_SEED` | Seed of the consumer's XRPL account |
| `SERVICE_IP` | How to reach the shared computer (address or SSH command) |
| `SERVICE_USERNAME` | User name on the shared computer |
| `SERVICE_PASSWORD` | Password of that user |
| `XRPL_NETWORK` | `testnet` (default, free test XRP) or `mainnet` (real XRP) |

The server and the bulletin board address of each network are in `src/networks.json`.

---

## Running the Tests

```bash
node --test
```

---

## Running the Prototype

Start the provider:

```bash
npm run provider
```

The provider publishes an available service slot on XRPL.

Then, start the consumer:

```bash
npm run consumer
```

The consumer searches the marketplace, selects an available resource, and completes the transaction flow.

---

# License

MIT License
