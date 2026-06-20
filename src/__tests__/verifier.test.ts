import { verifyCredentials, verifyAsset } from '../services/verifier';
import * as algorand from '../services/algorand';
import config from '../config';

// Set test config
process.env.X402_RECEIVER_ADDRESS = 'TESTRECEIVERADDRESSFORX402PAYMENTS1234';
process.env.X402_AMOUNT_MICROALGOS = '100000';
process.env.NETWORK_IDENTIFIER = 'testnet-v1.0';

// Mock the algorand module
jest.mock('../services/algorand', () => {
  const mockFetchAccountInfo = jest.fn();
  const mockFetchAssetInfo = jest.fn();

  return {
    __esModule: true,
    fetchAccountInfo: mockFetchAccountInfo,
    fetchAssetInfo: mockFetchAssetInfo,
    verifyPaymentTransaction: jest.fn(),
    getIndexerClient: jest.fn(),
    getAlgodClient: jest.fn(),
    resetClients: jest.fn(),
  };
});

const mockFetchAccountInfo = algorand.fetchAccountInfo as jest.Mock;
const mockFetchAssetInfo = algorand.fetchAssetInfo as jest.Mock;

describe('verifyCredentials', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const sampleAccount = {
    account: {
      address: 'SAMPLEADDRESS1234567890123456789012345678901234567890123',
      amount: 2500000000, // 2500 ALGO
      assets: [
        { 'asset-id': 31566704, amount: 1000000 }, // USDC
        { 'asset-id': 312769, amount: 500000 },     // USDT
        { 'asset-id': 123456, amount: 10 },
      ],
      'last-activity': Math.floor(Date.now() / 1000) - 86400, // 1 day ago
      'created-assets': [
        { index: 789012 },
        { index: 789013 },
      ],
      'total-assets-opted-in': 3,
      'created-at-round': 25000000,
    },
  };

  it('should verify balance threshold (holdings >= 1000 ALGO)', async () => {
    mockFetchAccountInfo.mockResolvedValue(sampleAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'holdings >= 1000 ALGO');

    expect(result.balance).toEqual({ amount: 2500000000, currency: 'microAlgos' });
    expect(result.queryMatches).toHaveLength(1);
    expect(result.queryMatches[0].query).toBe('holdings >= 1000 ALGO');
    expect(result.queryMatches[0].matched).toBe(true);
    expect(result.queryMatches[0].details).toContain('2500 ALGO');
  });

  it('should verify balance threshold (balance >= 5000 ALGO) - fail', async () => {
    mockFetchAccountInfo.mockResolvedValue(sampleAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'balance >= 5000');

    expect(result.queryMatches[0].matched).toBe(false);
  });

  it('should verify has USDC', async () => {
    mockFetchAccountInfo.mockResolvedValue(sampleAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'has USDC');

    expect(result.queryMatches).toHaveLength(1);
    expect(result.queryMatches[0].matched).toBe(true);
    expect(result.queryMatches[0].details).toContain('USDC');
  });

  it('should verify has TOKEN when token not held', async () => {
    const accountNoUsdc = {
      account: {
        ...sampleAccount.account,
        assets: [
          { 'asset-id': 312769, amount: 500000 },
        ],
      },
    };
    mockFetchAccountInfo.mockResolvedValue(accountNoUsdc);

    const result = await verifyCredentials('SAMPLEADDRESS', 'has USDC');

    expect(result.queryMatches[0].matched).toBe(false);
  });

  it('should verify active last 30 days', async () => {
    mockFetchAccountInfo.mockResolvedValue(sampleAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'active last 30 days');

    expect(result.queryMatches).toHaveLength(1);
    expect(result.queryMatches[0].matched).toBe(true);
    expect(result.queryMatches[0].details).toContain('within last 30 days');
  });

  it('should verify active last 1 day - fail for old activity', async () => {
    const oldAccount = {
      account: {
        ...sampleAccount.account,
        'last-activity': Math.floor(Date.now() / 1000) - (5 * 86400), // 5 days ago
      },
    };
    mockFetchAccountInfo.mockResolvedValue(oldAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'active last 1 day');

    expect(result.queryMatches[0].matched).toBe(false);
  });

  it('should verify created_asset', async () => {
    mockFetchAccountInfo.mockResolvedValue(sampleAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'created_asset');

    expect(result.queryMatches).toHaveLength(1);
    expect(result.queryMatches[0].matched).toBe(true);
    expect(result.createdAssets).toBe(2);
  });

  it('should verify created_asset - fail when no assets created', async () => {
    const noCreatedAccount = {
      account: {
        ...sampleAccount.account,
        'created-assets': [],
      },
    };
    mockFetchAccountInfo.mockResolvedValue(noCreatedAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'created_asset');

    expect(result.queryMatches[0].matched).toBe(false);
  });

  it('should verify opted_into ASA', async () => {
    mockFetchAccountInfo.mockResolvedValue(sampleAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'opted_into ASA 31566704');

    expect(result.queryMatches).toHaveLength(1);
    expect(result.queryMatches[0].matched).toBe(true);
  });

  it('should verify opted_into ASA - fail for non-opted ASA', async () => {
    mockFetchAccountInfo.mockResolvedValue(sampleAccount);

    const result = await verifyCredentials('SAMPLEADDRESS', 'opted_into ASA 99999999');

    expect(result.queryMatches[0].matched).toBe(false);
  });

  it('should handle empty holdings', async () => {
    const emptyAccount = {
      account: {
        address: 'EMPTYADDR',
        amount: 0,
        assets: [],
        'total-assets-opted-in': 0,
      },
    };
    mockFetchAccountInfo.mockResolvedValue(emptyAccount);

    const result = await verifyCredentials('EMPTYADDR', 'has USDC');

    expect(result.queryMatches[0].matched).toBe(false);
    expect(result.holdings).toHaveLength(0);
  });
});

describe('verifyAsset', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const sampleAsset = {
    asset: {
      index: 123456,
      params: {
        name: 'Test Token',
        'unit-name': 'TST',
        total: 100000000,
        decimals: 6,
        creator: 'CREATORADDR',
        manager: 'MANAGERADDR',
        reserve: 'RESERVEADDR',
        freeze: 'FREEZEADDR',
        clawback: 'CLAWBACKADDR',
        url: 'https://example.com/metadata.json',
        'metadata-hash': 'd29tYmF0',
      },
    },
  };

  it('should return basic asset info', async () => {
    mockFetchAssetInfo.mockResolvedValue(sampleAsset);

    const result = await verifyAsset(123456, ['verified_rwa']);

    expect(result.assetId).toBe(123456);
    expect(result.assetName).toBe('Test Token');
    expect(result.unitName).toBe('TST');
    expect(result.totalSupply).toBe(100);
    expect(result.decimals).toBe(6);
    expect(result.creator).toBe('CREATORADDR');
  });

  it('should verify verified_rwa attribute', async () => {
    mockFetchAssetInfo.mockResolvedValue(sampleAsset);

    const result = await verifyAsset(123456, ['verified_rwa']);

    const attr = result.attributes.find((a) => a.attribute === 'verified_rwa');
    expect(attr).toBeDefined();
    expect(attr!.verified).toBe(true);
  });

  it('should verify acl_managed attribute', async () => {
    mockFetchAssetInfo.mockResolvedValue(sampleAsset);

    const result = await verifyAsset(123456, ['acl_managed']);

    const attr = result.attributes.find((a) => a.attribute === 'acl_managed');
    expect(attr).toBeDefined();
    expect(attr!.verified).toBe(true);
  });

  it('should verify compliance_kyc attribute', async () => {
    mockFetchAssetInfo.mockResolvedValue(sampleAsset);

    const result = await verifyAsset(123456, ['compliance_kyc']);

    const attr = result.attributes.find((a) => a.attribute === 'compliance_kyc');
    expect(attr).toBeDefined();
    expect(attr!.verified).toBe(true);
  });

  it('should verify compliance_accredited attribute', async () => {
    mockFetchAssetInfo.mockResolvedValue(sampleAsset);

    const result = await verifyAsset(123456, ['compliance_accredited']);

    const attr = result.attributes.find((a) => a.attribute === 'compliance_accredited');
    expect(attr).toBeDefined();
    expect(attr!.verified).toBe(true);
  });

  it('should verify compliance_jurisdiction attribute', async () => {
    mockFetchAssetInfo.mockResolvedValue(sampleAsset);

    const result = await verifyAsset(123456, ['compliance_jurisdiction']);

    const attr = result.attributes.find((a) => a.attribute === 'compliance_jurisdiction');
    expect(attr).toBeDefined();
    expect(attr!.verified).toBe(true);
  });

  it('should handle multiple attributes in one call', async () => {
    mockFetchAssetInfo.mockResolvedValue(sampleAsset);

    const result = await verifyAsset(123456, ['verified_rwa', 'acl_managed', 'compliance_kyc']);

    expect(result.attributes).toHaveLength(3);
    expect(result.attributes.every((a) => a.verified === true)).toBe(true);
  });

  it('should handle asset without metadata', async () => {
    const assetNoMetadata = {
      asset: {
        index: 789012,
        params: {
          name: 'No Metadata Token',
          'unit-name': 'NMT',
          total: 1000000,
          decimals: 0,
          creator: 'CREATORADDR',
          manager: null,
          reserve: null,
          freeze: null,
          clawback: null,
          url: null,
          'metadata-hash': null,
        },
      },
    };
    mockFetchAssetInfo.mockResolvedValue(assetNoMetadata);

    const result = await verifyAsset(789012, ['verified_rwa', 'acl_managed']);

    expect(result.attributes.find((a) => a.attribute === 'verified_rwa')!.verified).toBe(false);
    expect(result.attributes.find((a) => a.attribute === 'acl_managed')!.verified).toBe(false);
  });
});
