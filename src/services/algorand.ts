import algosdk from 'algosdk';
import config from '../config';

// Singleton instances
let algodClient: algosdk.Algodv2 | null = null;
let indexerClient: algosdk.Indexer | null = null;

/**
 * Get or create the algod client.
 */
export function getAlgodClient(): algosdk.Algodv2 {
  if (!algodClient) {
    const token = config.algodToken || '';
    const server = config.algodServer;
    const port = config.algodPort;
    const headers: Record<string, string> = {};
    if (token) {
      headers['X-API-Key'] = token;
    }
    algodClient = new algosdk.Algodv2(token, server, port, headers);
  }
  return algodClient;
}

/**
 * Get or create the indexer client.
 */
export function getIndexerClient(): algosdk.Indexer {
  if (!indexerClient) {
    const token = config.indexerToken || '';
    const server = config.indexerServer;
    const port = config.indexerPort;
    const headers: Record<string, string> = {};
    if (token) {
      headers['X-API-Key'] = token;
    }
    indexerClient = new algosdk.Indexer(token, server, port, headers);
  }
  return indexerClient;
}

/**
 * Fetch account information from the indexer.
 */
export async function fetchAccountInfo(address: string): Promise<any> {
  const indexer = getIndexerClient();
  const response = await indexer.lookupAccountByID(address).do();
  return response;
}

/**
 * Fetch asset information from the indexer.
 */
export async function fetchAssetInfo(assetId: number): Promise<any> {
  const indexer = getIndexerClient();
  const response = await indexer.lookupAssetByID(assetId).do();
  return response;
}

/**
 * Lookup a transaction by ID on the indexer.
 */
export async function lookupTransaction(txid: string): Promise<any> {
  const indexer = getIndexerClient();
  const response = await indexer.lookupTransactionByID(txid).do();
  return response;
}

/**
 * Check if a transaction is a valid payment to the x402 receiver with correct amount.
 * Returns { valid, sender } or throws.
 */
export async function verifyPaymentTransaction(txid: string): Promise<{ valid: boolean; sender: string; amount: number }> {
  try {
    const txInfo = await lookupTransaction(txid);
    const tx = txInfo.transaction;

    // Must be a payment transaction
    if (tx['tx-type'] !== 'pay') {
      return { valid: false, sender: '', amount: 0 };
    }

    const payment = tx['payment-transaction'] || {};
    const receiver = payment.receiver || '';
    const amount = parseInt(payment.amount || '0', 10);
    const sender = tx.sender || '';

    // Verify receiver address and minimum amount
    if (receiver !== config.x402ReceiverAddress) {
      return { valid: false, sender, amount };
    }

    if (amount < config.x402AmountMicroAlgos) {
      return { valid: false, sender, amount };
    }

    // Check that the transaction has been confirmed (round > 0)
    const confirmedRound = tx['confirmed-round'];
    if (!confirmedRound || confirmedRound <= 0) {
      return { valid: false, sender, amount };
    }

    return { valid: true, sender, amount };
  } catch (error: any) {
    // Transaction might not exist yet or indexer error
    return { valid: false, sender: '', amount: 0 };
  }
}

/**
 * Reset clients (useful for testing).
 */
export function resetClients(): void {
  algodClient = null;
  indexerClient = null;
}
