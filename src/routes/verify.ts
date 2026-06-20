import { Router, Response } from 'express';
import algosdk from 'algosdk';
import { AuthenticatedRequest, CredentialVerifyRequest, AssetVerifyRequest } from '../types';
import { x402Middleware } from '../middleware/x402';
import { verifyCredentials, verifyAsset } from '../services/verifier';
import { signAttestation } from '../services/attestation';
import config from '../config';

const router = Router();

/**
 * POST /verify/credentials
 *
 * Verify counterparty credentials for a given Algorand address.
 * Requires x402 micro-payment.
 *
 * Body: { address: string, query: string }
 */
router.post('/credentials', x402Middleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { address, query } = req.body as CredentialVerifyRequest;

    // Validate input
    if (!address || !query) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Both "address" and "query" fields are required.',
      });
      return;
    }

    // Basic Algorand address validation
    if (!validateAlgorandAddress(address)) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Invalid Algorand address format.',
      });
      return;
    }

    // Perform verification
    const result = await verifyCredentials(address, query);

    // Build attestation
    const attestationPayload = {
      address,
      query,
      result,
      timestamp: Math.floor(Date.now() / 1000),
      network: config.networkIdentifier,
      version: '1',
    };

    // Sign and return
    const signed = signAttestation(attestationPayload);
    res.json(signed);
  } catch (error: any) {
    console.error('Credential verification error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to verify credentials.',
    });
  }
});

/**
 * POST /verify/asset
 *
 * Verify asset attributes for a given ASA.
 * Requires x402 micro-payment.
 *
 * Body: { asset_id: number, attributes: string[] }
 */
router.post('/asset', x402Middleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { asset_id, attributes } = req.body as AssetVerifyRequest;

    // Validate input
    if (asset_id === undefined || asset_id === null || !attributes || !Array.isArray(attributes) || attributes.length === 0) {
      res.status(400).json({
        error: 'Bad Request',
        message: 'Both "asset_id" (number) and "attributes" (non-empty array) are required.',
      });
      return;
    }

    if (typeof asset_id !== 'number' || asset_id <= 0) {
      res.status(400).json({
        error: 'Bad Request',
        message: '"asset_id" must be a positive number.',
      });
      return;
    }

    // Perform verification
    const result = await verifyAsset(asset_id, attributes);

    // Build attestation
    const attestationPayload = {
      asset_id,
      query: `attributes: ${attributes.join(', ')}`,
      result,
      timestamp: Math.floor(Date.now() / 1000),
      network: config.networkIdentifier,
      version: '1',
    };

    // Sign and return
    const signed = signAttestation(attestationPayload);
    res.json(signed);
  } catch (error: any) {
    console.error('Asset verification error:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error.message || 'Failed to verify asset.',
    });
  }
});

/**
 * Basic Algorand address validation (checks length and base32 encoding).
 */
function validateAlgorandAddress(address: string): boolean {
  try {
    return algosdk.isValidAddress(address);
  } catch {
    // Basic length check as fallback
    return /^[A-Z2-7]{58}$/.test(address);
  }
}

export default router;
