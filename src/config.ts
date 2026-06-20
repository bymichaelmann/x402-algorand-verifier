import dotenv from 'dotenv';
import path from 'path';
import { AppConfig } from './types';

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

export function loadConfig(): AppConfig {
  return {
    port: parseInt(process.env.PORT || '3000', 10),
    algodServer: process.env.ALGOD_SERVER || 'https://mainnet-api.algonode.cloud',
    algodPort: parseInt(process.env.ALGOD_PORT || '443', 10),
    algodToken: process.env.ALGOD_TOKEN || '',
    indexerServer: process.env.INDEXER_SERVER || 'https://mainnet-idx.algonode.cloud',
    indexerPort: parseInt(process.env.INDEXER_PORT || '443', 10),
    indexerToken: process.env.INDEXER_TOKEN || '',
    serverMnemonic: process.env.ALGORAND_SERVER_MNEMONIC || undefined,
    x402ReceiverAddress: process.env.X402_RECEIVER_ADDRESS || '',
    x402AmountMicroAlgos: parseInt(process.env.X402_AMOUNT_MICROALGOS || '100000', 10),
    networkIdentifier: process.env.NETWORK_IDENTIFIER || 'mainnet-v1.0',
  };
}

const config = loadConfig();
export default config;
