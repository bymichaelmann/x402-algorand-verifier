import express from 'express';
import config from './config';
import { initializeSigner } from './services/attestation';
import verifyRouter from './routes/verify';

const app = express();

// Middleware
app.use(express.json());

// Health check endpoint (no x402 required)
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'x402-algorand-verifier',
    network: config.networkIdentifier,
    version: '1.0.0',
  });
});

// x402 payment info endpoint (no x402 required)
app.get('/x402/info', (_req, res) => {
  res.json({
    receiver: config.x402ReceiverAddress,
    amount_microalgos: config.x402AmountMicroAlgos,
    amount_algos: config.x402AmountMicroAlgos / 1_000_000,
    currency: 'ALGO',
    network: 'mainnet',
    protocol: 'x402-1.0',
  });
});

// Verification routes
app.use('/verify', verifyRouter);

// Initialize the server
async function start(): Promise<void> {
  try {
    // Initialize the signing keypair
    const account = initializeSigner();
    console.log(`Server signing address: ${account.addr}`);

    // Warn if x402 receiver address is not configured
    if (!config.x402ReceiverAddress) {
      console.warn(
        'WARNING: X402_RECEIVER_ADDRESS is not set. Set it in .env to receive payments.'
      );
    }

    app.listen(config.port, () => {
      console.log(`x402 Algorand Verifier API running on port ${config.port}`);
      console.log(`Network: ${config.networkIdentifier}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();

export default app;
