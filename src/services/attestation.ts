import algosdk from 'algosdk';
import config from '../config';

// Server keypair loaded at startup
let serverAccount: algosdk.Account | null = null;

/**
 * Initialize the server account from mnemonic or generate a new one.
 */
export function initializeSigner(): algosdk.Account {
  if (serverAccount) {
    return serverAccount;
  }

  if (config.serverMnemonic) {
    const seed = algosdk.mnemonicToSecretKey(config.serverMnemonic);
    serverAccount = seed;
  } else {
    // Generate a new account
    serverAccount = algosdk.generateAccount();
    console.log('Generated new server account:', serverAccount.addr);
    console.log('SAVE THIS MNEMONIC:', algosdk.secretKeyToMnemonic(serverAccount.sk));
  }

  return serverAccount;
}

/**
 * Get the server account (must be initialized first).
 */
export function getServerAccount(): algosdk.Account {
  if (!serverAccount) {
    return initializeSigner();
  }
  return serverAccount;
}

/**
 * Sign an attestation payload and return the signed response.
 *
 * @param payload - The attestation object (without signature/signer)
 * @returns AttestationResponse with signature
 */
export function signAttestation(payload: Record<string, any>): { attestation: Record<string, any>; signature: string; signer: string } {
  const account = getServerAccount();

  // Serialize the payload to bytes for signing
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));

  // Sign using algosdk's signBytes
  const signatureBytes = algosdk.signBytes(payloadBytes, account.sk);

  // Convert signature to base64
  const signature = Buffer.from(signatureBytes).toString('base64');

  return {
    attestation: payload,
    signature,
    signer: account.addr,
  };
}

/**
 * Verify a signed attestation.
 * Returns true if the signature is valid for the given payload and signer.
 */
export function verifyAttestation(
  attestation: Record<string, any>,
  signature: string,
  signer: string
): boolean {
  try {
    const payloadBytes = new TextEncoder().encode(JSON.stringify(attestation));
    const signatureBytes = Buffer.from(signature, 'base64');

    return algosdk.verifyBytes(payloadBytes, signatureBytes, signer);
  } catch {
    return false;
  }
}
