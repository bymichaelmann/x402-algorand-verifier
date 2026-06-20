import express from 'express';
import request from 'supertest';

// Set test env vars BEFORE any module loads
process.env.X402_RECEIVER_ADDRESS = 'X402TESTRECEIVERADDR12345678901234567890123';
process.env.X402_AMOUNT_MICROALGOS = '100000';
process.env.NETWORK_IDENTIFIER = 'testnet-v1.0';
process.env.ALGORAND_SERVER_MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon invest';

// Mock algosdk to control address validation
jest.mock('algosdk', () => ({
  __esModule: true,
  default: {
    generateAccount: () => ({
      addr: 'MOCKSERVERADDR1234567890123456789012345678901234567',
      sk: new Uint8Array(32),
    }),
    mnemonicToSecretKey: () => ({
      addr: 'MOCKSERVERADDR1234567890123456789012345678901234567',
      sk: new Uint8Array(32),
    }),
    secretKeyToMnemonic: () => 'test mnemonic',
    isValidAddress: (addr: string) => addr.length >= 8,
    signBytes: () => new Uint8Array(64).fill(42),
    verifyBytes: () => true,
  },
  generateAccount: () => ({
    addr: 'MOCKSERVERADDR1234567890123456789012345678901234567',
    sk: new Uint8Array(32),
  }),
  mnemonicToSecretKey: () => ({
    addr: 'MOCKSERVERADDR1234567890123456789012345678901234567',
    sk: new Uint8Array(32),
  }),
  secretKeyToMnemonic: () => 'test mnemonic',
  isValidAddress: (addr: string) => addr.length >= 8,
  signBytes: () => new Uint8Array(64).fill(42),
  verifyBytes: () => true,
}));

// Mock the algorand module
jest.mock('../services/algorand', () => {
  const mockVerifyPaymentTransaction = jest.fn();
  const mockFetchAccountInfo = jest.fn();
  const mockFetchAssetInfo = jest.fn();

  return {
    __esModule: true,
    fetchAccountInfo: mockFetchAccountInfo,
    fetchAssetInfo: mockFetchAssetInfo,
    verifyPaymentTransaction: mockVerifyPaymentTransaction,
    getIndexerClient: jest.fn(),
    getAlgodClient: jest.fn(),
    resetClients: jest.fn(),
  };
});

jest.mock('../services/attestation', () => {
  const original = jest.requireActual('../services/attestation');
  return {
    __esModule: true,
    ...original,
    initializeSigner: jest.fn(() => ({
      addr: 'SERVERADDR123456789012345678901234567890123456789',
      sk: new Uint8Array(32),
    })),
    getServerAccount: jest.fn(() => ({
      addr: 'SERVERADDR123456789012345678901234567890123456789',
      sk: new Uint8Array(32),
    })),
  };
});

import * as algorand from '../services/algorand';
const mockVerifyPaymentTransaction = algorand.verifyPaymentTransaction as jest.Mock;
const mockFetchAccountInfo = algorand.fetchAccountInfo as jest.Mock;
const mockFetchAssetInfo = algorand.fetchAssetInfo as jest.Mock;

import verifyRouter from '../routes/verify';

const app = express();
app.use(express.json());
app.use('/verify', verifyRouter);

describe('POST /verify/credentials', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return 402 when no x402-txid header', async () => {
    const res = await request(app)
      .post('/verify/credentials')
      .send({ address: 'TESTADDR', query: 'holdings >= 1000 ALGO' });

    expect(res.status).toBe(402);
    expect(res.body.error).toBe('Payment Required');
  });

  it('should return 400 when address is missing', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });

    const res = await request(app)
      .post('/verify/credentials')
      .set('x402-txid', 'VALIDTXID')
      .send({ query: 'holdings >= 1000 ALGO' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Bad Request');
  });

  it('should return 400 when query is missing', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });

    const res = await request(app)
      .post('/verify/credentials')
      .set('x402-txid', 'VALIDTXID')
      .send({ address: 'TESTADDR' });

    expect(res.status).toBe(400);
  });

  it('should return signed attestation for valid request', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });
    mockFetchAccountInfo.mockResolvedValue({
      account: {
        address: 'TESTADDR',
        amount: 2500000000,
        assets: [{ 'asset-id': 31566704, amount: 1000000 }],
        'total-assets-opted-in': 1,
      },
    });

    const res = await request(app)
      .post('/verify/credentials')
      .set('x402-txid', 'VALIDTXID')
      .send({ address: 'TESTADDR', query: 'holdings >= 1000 ALGO' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('attestation');
    expect(res.body).toHaveProperty('signature');
    expect(res.body).toHaveProperty('signer');
    expect(res.body.attestation.address).toBe('TESTADDR');
    expect(res.body.attestation.query).toBe('holdings >= 1000 ALGO');
    expect(res.body.attestation.result).toBeDefined();
    expect(res.body.attestation.result.queryMatches[0].matched).toBe(true);
  });

  it('should return 500 on indexer error', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });
    mockFetchAccountInfo.mockRejectedValue(new Error('Indexer error'));

    const res = await request(app)
      .post('/verify/credentials')
      .set('x402-txid', 'VALIDTXID')
      .send({ address: 'TESTADDR', query: 'holdings >= 1000 ALGO' });

    expect(res.status).toBe(500);
  });
});

describe('POST /verify/asset', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should return 402 when no x402-txid header', async () => {
    const res = await request(app)
      .post('/verify/asset')
      .send({ asset_id: 123456, attributes: ['verified_rwa'] });

    expect(res.status).toBe(402);
  });

  it('should return 400 when asset_id is missing', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });

    const res = await request(app)
      .post('/verify/asset')
      .set('x402-txid', 'VALIDTXID')
      .send({ attributes: ['verified_rwa'] });

    expect(res.status).toBe(400);
  });

  it('should return 400 when attributes is empty', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });

    const res = await request(app)
      .post('/verify/asset')
      .set('x402-txid', 'VALIDTXID')
      .send({ asset_id: 123456, attributes: [] });

    expect(res.status).toBe(400);
  });

  it('should return signed attestation for valid request', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });
    mockFetchAssetInfo.mockResolvedValue({
      asset: {
        index: 123456,
        params: {
          name: 'Test Token',
          'unit-name': 'TST',
          total: 100000000,
          decimals: 6,
          creator: 'CREATOR',
          manager: 'MANAGER',
          reserve: 'RESERVE',
          freeze: 'FREEZE',
          clawback: 'CLAWBACK',
          url: 'https://example.com/meta.json',
          'metadata-hash': 'dGVzdA==',
        },
      },
    });

    const res = await request(app)
      .post('/verify/asset')
      .set('x402-txid', 'VALIDTXID')
      .send({ asset_id: 123456, attributes: ['verified_rwa', 'acl_managed'] });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('attestation');
    expect(res.body).toHaveProperty('signature');
    expect(res.body).toHaveProperty('signer');
    expect(res.body.attestation.asset_id).toBe(123456);
    expect(res.body.attestation.result.assetName).toBe('Test Token');
    expect(res.body.attestation.result.attributes).toHaveLength(2);
  });

  it('should return 500 on indexer error', async () => {
    mockVerifyPaymentTransaction.mockResolvedValue({ valid: true, sender: 'SENDER', amount: 100000 });
    mockFetchAssetInfo.mockRejectedValue(new Error('Indexer error'));

    const res = await request(app)
      .post('/verify/asset')
      .set('x402-txid', 'VALIDTXID')
      .send({ asset_id: 999999, attributes: ['verified_rwa'] });

    expect(res.status).toBe(500);
  });
});
