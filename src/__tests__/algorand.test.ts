import { resetClients } from '../services/algorand';

// Mock algosdk
jest.mock('algosdk', () => {
  const mockLookupAccountByID = jest.fn();
  const mockLookupAssetByID = jest.fn();
  const mockLookupTransactionByID = jest.fn();

  const mockIndexer = {
    lookupAccountByID: () => ({ do: mockLookupAccountByID }),
    lookupAssetByID: () => ({ do: mockLookupAssetByID }),
    lookupTransactionByID: () => ({ do: mockLookupTransactionByID }),
  };

  return {
    __esModule: true,
    default: {
      Indexer: jest.fn(() => mockIndexer),
      Algodv2: jest.fn(() => ({})),
      generateAccount: () => ({ addr: 'MOCKADDR', sk: new Uint8Array(32) }),
      mnemonicToSecretKey: () => ({ addr: 'MOCKADDR', sk: new Uint8Array(32) }),
      secretKeyToMnemonic: () => 'mock mnemonic',
      signBytes: (data: Uint8Array, sk: Uint8Array) => new Uint8Array(64),
      verifyBytes: () => true,
      isValidAddress: (addr: string) => /^[A-Z2-7]{58}$/.test(addr),
    },
    Indexer: jest.fn(() => mockIndexer),
    Algodv2: jest.fn(() => ({})),
    generateAccount: () => ({ addr: 'MOCKADDR', sk: new Uint8Array(32) }),
    mnemonicToSecretKey: () => ({ addr: 'MOCKADDR', sk: new Uint8Array(32) }),
    secretKeyToMnemonic: () => 'mock mnemonic',
    signBytes: (data: Uint8Array, sk: Uint8Array) => new Uint8Array(64),
    verifyBytes: () => true,
    isValidAddress: (addr: string) => /^[A-Z2-7]{58}$/.test(addr),
  };
});

// Set test env vars before config loads
process.env.X402_RECEIVER_ADDRESS = 'TESTRECEIVERADDRESSFORX402PAYMENTS1234';
process.env.X402_AMOUNT_MICROALGOS = '100000';
process.env.ALGORAND_SERVER_MNEMONIC = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon invest';

beforeEach(() => {
  resetClients();
});

describe('Algorand Service', () => {
  it('should export getIndexerClient and getAlgodClient functions', () => {
    const algorand = require('../services/algorand');
    expect(typeof algorand.getIndexerClient).toBe('function');
    expect(typeof algorand.getAlgodClient).toBe('function');
  });
});
