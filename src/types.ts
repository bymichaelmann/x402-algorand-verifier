import { Request } from 'express';

// x402 payment info attached to request by middleware
export interface AlgorandPayment {
  txid: string;
  amount: number; // microAlgos
  sender: string;
}

// Extended Express Request with payment info
export interface AuthenticatedRequest extends Request {
  algorandPayment?: AlgorandPayment;
}

// Credential verification request body
export interface CredentialVerifyRequest {
  address: string;
  query: string;
}

// Asset verification request body
export interface AssetVerifyRequest {
  asset_id: number;
  attributes: string[];
}

// Result of credential verification
export interface CredentialVerificationResult {
  address: string;
  balance: { amount: number; currency: string } | null;
  holdings: { assetId: number; name: string; unitName: string; amount: number }[];
  lastActivity: string | null;
  createdAssets: number;
  optedInAssets: number;
  queryMatches: QueryMatch[];
}

// A single query match result
export interface QueryMatch {
  query: string;
  matched: boolean;
  details: string;
}

// Result of asset verification
export interface AssetVerificationResult {
  assetId: number;
  assetName: string;
  unitName: string;
  totalSupply: number;
  decimals: number;
  creator: string;
  manager: string | null;
  reserve: string | null;
  freeze: string | null;
  clawback: string | null;
  metadataUrl: string | null;
  metadataHash: string | null;
  attributes: AssetAttributeResult[];
}

export interface AssetAttributeResult {
  attribute: string;
  verified: boolean;
  details: string;
}

// The full attestation response
export interface AttestationResponse {
  attestation: {
    address?: string;
    asset_id?: number;
    query: string;
    result: CredentialVerificationResult | AssetVerificationResult;
    timestamp: number;
    network: string;
    version: string;
  };
  signature: string;
  signer: string;
}

// Configuration
export interface AppConfig {
  port: number;
  algodServer: string;
  algodPort: number;
  algodToken: string;
  indexerServer: string;
  indexerPort: number;
  indexerToken: string;
  serverMnemonic: string | undefined;
  x402ReceiverAddress: string;
  x402AmountMicroAlgos: number;
  networkIdentifier: string;
}
