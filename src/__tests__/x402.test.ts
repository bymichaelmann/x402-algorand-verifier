import { x402Middleware } from '../middleware/x402';
import * as algorand from '../services/algorand';

// Set test env vars
process.env.X402_RECEIVER_ADDRESS = 'X402TESTRECEIVERADDR12345678901234567890123';
process.env.X402_AMOUNT_MICROALGOS = '100000';
process.env.NETWORK_IDENTIFIER = 'testnet-v1.0';

// Mock the algorand module
jest.mock('../services/algorand', () => {
  const mockVerifyPaymentTransaction = jest.fn();
  return {
    __esModule: true,
    fetchAccountInfo: jest.fn(),
    fetchAssetInfo: jest.fn(),
    verifyPaymentTransaction: mockVerifyPaymentTransaction,
    getIndexerClient: jest.fn(),
    getAlgodClient: jest.fn(),
    resetClients: jest.fn(),
  };
});

const mockVerifyPaymentTransaction = algorand.verifyPaymentTransaction as jest.Mock;

describe('x402Middleware', () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    mockReq = {
      method: 'POST',
      headers: {},
    };

    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();
  });

  it('should return 402 when no x402-txid header is present', () => {
    x402Middleware(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(402);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Payment Required',
      })
    );
    expect(mockRes.setHeader).toHaveBeenCalledWith(
      'x402',
      expect.any(String)
    );
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('should set x402 header with payment info on 402 response', () => {
    x402Middleware(mockReq, mockRes, mockNext);

    expect(mockRes.setHeader).toHaveBeenCalledWith('x402', expect.any(String));

    const x402Header = mockRes.setHeader.mock.calls[0][1];
    const paymentInfo = JSON.parse(x402Header);

    expect(paymentInfo).toHaveProperty('version', 'x402-1.0');
    expect(paymentInfo).toHaveProperty('receiver');
    expect(paymentInfo).toHaveProperty('amount', 100000);
    expect(paymentInfo).toHaveProperty('currency', 'ALGO');
    expect(paymentInfo).toHaveProperty('network', 'mainnet');
  });

  it('should call next() when valid x402-txid header is present', async () => {
    mockReq.headers['x402-txid'] = 'VALIDTXID1234567890123456789012345678901234567890';
    mockVerifyPaymentTransaction.mockResolvedValue({
      valid: true,
      sender: 'SENDERADDR',
      amount: 200000,
    });

    await x402Middleware(mockReq, mockRes, mockNext);

    expect(mockVerifyPaymentTransaction).toHaveBeenCalledWith('VALIDTXID1234567890123456789012345678901234567890');
    expect(mockReq.algorandPayment).toBeDefined();
    expect(mockReq.algorandPayment.txid).toBe('VALIDTXID1234567890123456789012345678901234567890');
    expect(mockReq.algorandPayment.sender).toBe('SENDERADDR');
    expect(mockReq.algorandPayment.amount).toBe(200000);
    expect(mockNext).toHaveBeenCalled();
  });

  it('should return 403 when transaction is invalid', async () => {
    mockReq.headers['x402-txid'] = 'INVALIDTXID';
    mockVerifyPaymentTransaction.mockResolvedValue({
      valid: false,
      sender: '',
      amount: 0,
    });

    await x402Middleware(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: 'Forbidden',
      })
    );
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('should return 403 when amount is insufficient', async () => {
    mockReq.headers['x402-txid'] = 'SMALLTXID';
    mockVerifyPaymentTransaction.mockResolvedValue({
      valid: false,
      sender: 'SENDERADDR',
      amount: 50, // Too small
    });

    await x402Middleware(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(403);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('should return 500 on verification error', async () => {
    mockReq.headers['x402-txid'] = 'ERRORTXID';
    mockVerifyPaymentTransaction.mockRejectedValue(new Error('Network error'));

    await x402Middleware(mockReq, mockRes, mockNext);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('should skip OPTIONS requests', () => {
    mockReq.method = 'OPTIONS';

    x402Middleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    expect(mockRes.status).not.toHaveBeenCalled();
  });
});
