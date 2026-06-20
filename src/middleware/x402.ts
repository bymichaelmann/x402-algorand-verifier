import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import config from '../config';
import { verifyPaymentTransaction } from '../services/algorand';

/**
 * x402 middleware - HTTP 402 Payment Required protocol for Algorand micro-payments.
 *
 * Flow:
 * 1. Client sends request without x402-txid header
 * 2. Server responds with 402 + x402 header containing payment details
 * 3. Client creates an Algorand payment transaction to the receiver address
 * 4. Client retries request with x402-txid header containing the transaction ID
 * 5. Server verifies the transaction on-chain, then calls next()
 *
 * Routes should be annotated by setting req.x402Required = true or via app.locals.
 * This middleware checks for a flag on req (set by route) or looks for a route-level flag.
 */

// Store the x402 configuration
const x402Config = {
  receiverAddress: config.x402ReceiverAddress,
  amountMicroAlgos: config.x402AmountMicroAlgos,
};

/**
 * Express middleware for x402 payment enforcement.
 *
 * Usage:
 *   router.post('/verify/credentials', x402Middleware, handler);
 *
 * Or if you need conditional behavior:
 *   app.use('/verify', x402Middleware);
 */
export async function x402Middleware(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  // Allow OPTIONS preflight
  if (req.method === 'OPTIONS') {
    next();
    return;
  }

  const txid = req.headers['x402-txid'] as string | undefined;

  if (!txid) {
    // No payment provided - return 402 with payment details
    const paymentInfo = {
      version: 'x402-1.0',
      receiver: x402Config.receiverAddress,
      amount: x402Config.amountMicroAlgos,
      currency: 'ALGO',
      network: 'mainnet',
      description: 'Payment required for verification service',
    };

    res.setHeader('x402', JSON.stringify(paymentInfo));
    res.status(402).json({
      error: 'Payment Required',
      message: 'This endpoint requires a micro-payment via the Algorand blockchain.',
      payment: paymentInfo,
    });
    return;
  }

  try {
    // Validate the transaction
    const result = await verifyPaymentTransaction(txid);

    if (!result.valid) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid or insufficient payment transaction.',
        details: `Transaction ${txid} could not be verified. Ensure it pays at least ${x402Config.amountMicroAlgos} microAlgos to ${x402Config.receiverAddress}.`,
      });
      return;
    }

    // Payment verified - attach to request and continue
    req.algorandPayment = {
      txid,
      amount: result.amount,
      sender: result.sender,
    };

    next();
  } catch (error) {
    console.error('x402 verification error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to verify payment transaction.',
    });
  }
}

/**
 * Helper to get the x402 payment info (for server status endpoints).
 */
export function getX402PaymentInfo(): { receiver: string; amount: number; currency: string } {
  return {
    receiver: x402Config.receiverAddress,
    amount: x402Config.amountMicroAlgos,
    currency: 'ALGO',
  };
}
