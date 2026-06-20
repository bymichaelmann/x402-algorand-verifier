import { initializeSigner, getServerAccount, signAttestation, verifyAttestation } from '../services/attestation';

// Set test env vars
process.env.X402_RECEIVER_ADDRESS = 'TESTRECEIVERADDR';
process.env.X402_AMOUNT_MICROALGOS = '100000';
process.env.NETWORK_IDENTIFIER = 'testnet-v1.0';

// Mock algosdk
jest.mock('algosdk', () => {
  // Use stable mock keypair so tests are deterministic
  const mockSk = new Uint8Array(32);
  const mockAddr = 'SERVERADDR123456789012345678901234567890123456789';

  return {
    __esModule: true,
    default: {
      generateAccount: () => ({ addr: mockAddr, sk: mockSk }),
      mnemonicToSecretKey: () => ({ addr: mockAddr, sk: mockSk }),
      secretKeyToMnemonic: () => 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon invest',
      signBytes: (data: Uint8Array, sk: Uint8Array) => {
        // Return deterministic signature based on data length
        return new Uint8Array(64).fill(42);
      },
      verifyBytes: (data: Uint8Array, signature: Uint8Array, addr: string) => {
        // For testing, verify that signature is 64 bytes of 42
        return signature.length === 64 && signature[0] === 42;
      },
      isValidAddress: (addr: string) => true,
    },
    generateAccount: () => ({ addr: mockAddr, sk: mockSk }),
    mnemonicToSecretKey: () => ({ addr: mockAddr, sk: mockSk }),
    secretKeyToMnemonic: () => 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon invest',
    signBytes: (data: Uint8Array, sk: Uint8Array) => new Uint8Array(64).fill(42),
    verifyBytes: (data: Uint8Array, signature: Uint8Array, addr: string) => {
      return signature.length === 64 && signature[0] === 42;
    },
    isValidAddress: (addr: string) => true,
  };
});

describe('Attestation Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should initialize signer and return account', () => {
    const account = initializeSigner();
    expect(account).toBeDefined();
    expect(account.addr).toBeDefined();
  });

  it('should return same account on subsequent calls', () => {
    const account1 = getServerAccount();
    const account2 = getServerAccount();
    expect(account1).toBe(account2);
  });

  it('should sign an attestation payload', () => {
    const payload = {
      address: 'TESTADDR',
      query: 'holdings >= 1000 ALGO',
      result: { balance: 2500 },
      timestamp: 1234567890,
      network: 'testnet-v1.0',
      version: '1',
    };

    const signed = signAttestation(payload);

    expect(signed.attestation).toEqual(payload);
    expect(signed.signature).toBeDefined();
    expect(typeof signed.signature).toBe('string');
    expect(signed.signer).toBeDefined();
  });

  it('should return attestation, signature, and signer in response', () => {
    const payload = {
      address: 'TESTADDR',
      query: 'has USDC',
      result: { matched: true },
      timestamp: 1234567890,
      network: 'testnet-v1.0',
      version: '1',
    };

    const signed = signAttestation(payload);

    expect(signed).toHaveProperty('attestation');
    expect(signed).toHaveProperty('signature');
    expect(signed).toHaveProperty('signer');
    expect(signed.attestation.address).toBe('TESTADDR');
  });

  it('should verify a valid attestation', () => {
    const payload = {
      address: 'TESTADDR',
      query: 'test',
      result: {},
      timestamp: 1234567890,
      network: 'testnet-v1.0',
      version: '1',
    };

    const signed = signAttestation(payload);
    const isValid = verifyAttestation(signed.attestation, signed.signature, signed.signer);

    expect(isValid).toBe(true);
  });

  it('should return false for invalid signature', () => {
    const payload = {
      address: 'TESTADDR',
      query: 'test',
      result: {},
      timestamp: 1234567890,
      network: 'testnet-v1.0',
      version: '1',
    };

    const isValid = verifyAttestation(payload, 'aW52YWxpZHNpZ25hdHVyZQ==', 'TESTADDR');

    expect(isValid).toBe(false);
  });
});
