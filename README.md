# x402 Algorand Verifier API

An HTTP API enabling AI agents to make micro-payments (~0.1 ALGO) via the [x402 protocol](https://github.com/michaelmann/x402) to verify counterparty credentials and asset attributes on the Algorand Mainnet.

## Overview

This service provides a trust layer for AI agents operating on Algorand. Instead of relying on self-reported credentials, agents can pay a small fee to get cryptographically signed attestations about:

- **Counterparty credentials**: wallet balances, token holdings (USDC, USDT, any ASA), on-chain activity recency, asset creation history, opt-in status
- **Asset attributes**: RWA verification status, access control lists, KYC compliance flags, accredited investor configurations, jurisdictional restrictions

All responses are signed with ED25519 (Algorand's native crypto), allowing recipients to verify the attestation's authenticity.

## Endpoints

### `POST /verify/credentials`

Verify a counterparty's wallet credentials.

**Request:**
```json
{
  "address": "ALGORAND_ADDRESS",
  "query": "holdings >= 1000 ALGO"
}
```

**Supported queries:**

| Query Pattern | Example | Description |
|---|---|---|
| `holdings >= X ALGO` | `holdings >= 1000 ALGO` | Check minimum ALGO balance |
| `balance >= X` | `balance >= 500` | Check minimum balance (in ALGO) |
| `has TOKEN` | `has USDC` | Check if account holds a specific token |
| `active last N days` | `active last 30 days` | Check account activity recency |
| `created_asset` | `created_asset` | Check if account created any ASAs |
| `opted_into ASA N` | `opted_into ASA 31566704` | Check opt-in status for a specific ASA |

**Response (signed attestation):**
```json
{
  "attestation": {
    "address": "ALGORAND_ADDRESS",
    "query": "holdings >= 1000 ALGO",
    "result": {
      "address": "ALGORAND_ADDRESS",
      "balance": { "amount": 2500000000, "currency": "microAlgos" },
      "holdings": [
        { "assetId": 31566704, "name": "USDC", "unitName": "USDC", "amount": 1000000 }
      ],
      "lastActivity": "1716778988",
      "createdAssets": 2,
      "optedInAssets": 3,
      "queryMatches": [
        {
          "query": "holdings >= 1000 ALGO",
          "matched": true,
          "details": "Account balance: 2500 ALGO (threshold: 1000 ALGO)"
        }
      ]
    },
    "timestamp": 1716778988,
    "network": "mainnet-v1.0",
    "version": "1"
  },
  "signature": "base64-encoded-signature",
  "signer": "server-address"
}
```

### `POST /verify/asset`

Verify attributes of an Algorand Standard Asset (ASA).

**Request:**
```json
{
  "asset_id": 123456,
  "attributes": ["verified_rwa", "acl_managed", "compliance_kyc"]
}
```

**Supported attributes:**

| Attribute | Description |
|---|---|
| `verified_rwa` | Checks if the ASA has a metadata URL and hash (indicating verifiable real-world asset backing) |
| `acl_managed` | Checks if manager/clawback/freeze addresses are configured |
| `compliance_kyc` | Checks if freeze and clawback addresses exist (KYC capability) |
| `compliance_accredited` | Checks if reserve address is set and distinct from creator |
| `compliance_jurisdiction` | Checks if freeze address is set (geo-restriction capability) |

**Response (signed attestation):**
```json
{
  "attestation": {
    "asset_id": 123456,
    "query": "attributes: verified_rwa, acl_managed",
    "result": {
      "assetId": 123456,
      "assetName": "Test Token",
      "unitName": "TST",
      "totalSupply": 100,
      "decimals": 6,
      "creator": "CREATOR_ADDRESS",
      "manager": "MANAGER_ADDRESS",
      "reserve": "RESERVE_ADDRESS",
      "freeze": "FREEZE_ADDRESS",
      "clawback": "CLAWBACK_ADDRESS",
      "metadataUrl": "https://example.com/metadata.json",
      "metadataHash": "d29tYmF0",
      "attributes": [
        {
          "attribute": "verified_rwa",
          "verified": true,
          "details": "Asset has metadata URL (https://example.com/metadata.json) and metadata hash"
        },
        {
          "attribute": "acl_managed",
          "verified": true,
          "details": "Manager: MANAGER_ADDRESS, Freeze: FREEZE_ADDRESS, Clawback: CLAWBACK_ADDRESS"
        }
      ]
    },
    "timestamp": 1716778988,
    "network": "mainnet-v1.0",
    "version": "1"
  },
  "signature": "base64-encoded-signature",
  "signer": "server-address"
}
```

## x402 Payment Protocol

This API uses the x402 protocol, which extends HTTP 402 (Payment Required) for Algorand micro-payments.

### Flow

```
┌──────────┐                              ┌──────────┐
│  Client  │    POST /verify/credentials  │  Server  │
│          │ ─────────────────────────►   │          │
│          │                              │          │
│          │  ◄─────────────────────────  │          │
│          │    HTTP 402 + x402 header    │          │
│          │    {receiver, amount, ...}   │          │
│          │                              │          │
│          │  [Create Algorand Payment Tx]│          │
│          │                              │          │
│          │    POST /verify/credentials  │          │
│          │    x402-txid: <txid>        │          │
│          │ ─────────────────────────►   │          │
│          │                              │  [Verify  │
│          │                              │   Tx on-  │
│          │                              │   chain]  │
│          │  ◄─────────────────────────  │          │
│          │    200 + signed attestation  │          │
└──────────┘                              └──────────┘
```

### Step-by-Step with curl

```bash
# 1. First attempt (returns 402 with payment info)
curl -X POST http://localhost:3000/verify/credentials \
  -H "Content-Type: application/json" \
  -d '{"address":"ALGORAND_ADDRESS","query":"holdings >= 1000 ALGO"}'

# Response: 402 with x402 header
# {
#   "error": "Payment Required",
#   "payment": {
#     "version": "x402-1.0",
#     "receiver": "SERVER_RECEIVER_ADDRESS",
#     "amount": 100000,
#     "currency": "ALGO",
#     "network": "mainnet"
#   }
# }

# 2. Create an Algorand payment transaction
#    (using algosdk, goal CLI, or any Algorand wallet)
#    Pay 0.1 ALGO (100000 microAlgos) to the receiver address

# 3. Retry with the transaction ID
curl -X POST http://localhost:3000/verify/credentials \
  -H "Content-Type: application/json" \
  -H "x402-txid: YOUR_TRANSACTION_ID" \
  -d '{"address":"ALGORAND_ADDRESS","query":"holdings >= 1000 ALGO"}'

# Response: 200 with signed attestation
```

### Payment Details

- **Amount**: 100,000 microAlgos (0.1 ALGO) per request
- **Currency**: ALGO (Algorand native token)
- **Network**: Algorand Mainnet
- **Receiver**: Configured via `X402_RECEIVER_ADDRESS` environment variable

## Installation

### Prerequisites

- Node.js 18+
- npm or yarn
- An Algorand Mainnet indexer (defaults to `https://mainnet-idx.algonode.cloud`)

### Setup

```bash
# Clone the repository
git clone <repository-url>
cd x402-algorand-verifier

# Install dependencies
npm install

# Create configuration
cp .env.example .env
# Edit .env with your settings

# Build the project
npm run build

# Start the server
npm start
```

### Configuration

Edit `.env` with your settings:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `ALGOD_SERVER` | `https://mainnet-api.algonode.cloud` | Algorand node URL |
| `INDEXER_SERVER` | `https://mainnet-idx.algonode.cloud` | Algorand indexer URL |
| `X402_RECEIVER_ADDRESS` | (required) | Address to receive x402 payments |
| `X402_AMOUNT_MICROALGOS` | `100000` | Payment amount in microAlgos |
| `ALGORAND_SERVER_MNEMONIC` | (auto-generated) | Mnemonic for attestation signing |
| `NETWORK_IDENTIFIER` | `mainnet-v1.0` | Network identifier in attestations |

### Development

```bash
# Run tests
npm test

# Run with auto-reload (requires nodemon)
npx nodemon --exec "npm run build && node dist/index.js"
```

## Project Structure

```
├── src/
│   ├── index.ts                 # Express server entry point
│   ├── types.ts                 # TypeScript type definitions
│   ├── config.ts                # Environment configuration
│   ├── middleware/
│   │   └── x402.ts              # x402 payment enforcement middleware
│   ├── routes/
│   │   └── verify.ts            # POST /verify/credentials & /verify/asset
│   ├── services/
│   │   ├── algorand.ts          # Algorand indexer/client service
│   │   ├── attestation.ts       # ED25519 attestation signing service
│   │   └── verifier.ts          # Credential & asset verification logic
│   └── __tests__/               # Jest unit tests
├── .env.example
├── .gitignore
├── jest.config.js
├── package.json
├── tsconfig.json
└── README.md
```

## Testing

```bash
npm test
```

The test suite includes:
- **Unit tests** for credential verification (all query types)
- **Unit tests** for asset verification (all attribute types)
- **Unit tests** for x402 middleware (402, 403, 500 responses)
- **Integration tests** for both endpoints with mocked indexer
- **Attestation signing/verification tests**

## Security

- Attestations are signed with ED25519 using Algorand's native signing (`algosdk.signBytes`)
- The signer's public address is included in every response for cryptographic verification
- x402 payments are verified on-chain before processing requests
- All internal amounts use microAlgos (1 ALGO = 1,000,000 microAlgos)

## License

MIT

## Author

Michael Mann <michaelmann@disroot.org>
