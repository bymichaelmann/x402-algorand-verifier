import { fetchAccountInfo, fetchAssetInfo } from './algorand';
import {
  CredentialVerificationResult,
  QueryMatch,
  AssetVerificationResult,
  AssetAttributeResult,
} from '../types';

/**
 * Parse a query string and extract the conditions to check.
 * Supported query types:
 *   - 'holdings >= X ALGO' or 'balance >= X'
 *   - 'has TOKEN' or 'holds ASA'
 *   - 'active last N days'
 *   - 'created_asset'
 *   - 'opted_into ASA N'
 */
interface ParsedQuery {
  type: 'balance' | 'holdings' | 'activity' | 'created_asset' | 'opted_into_asa';
  value?: string | number;
  threshold?: number;
}

function parseQuery(query: string): ParsedQuery {
  const lower = query.toLowerCase().trim();

  // 'holdings >= X ALGO' or 'balance >= X'
  const balanceMatch = lower.match(/(?:holdings|balance)\s*(>=|>|==|=)\s*(\d+(?:\.\d+)?)\s*(?:algo)?/);
  if (balanceMatch) {
    return {
      type: 'balance',
      threshold: parseFloat(balanceMatch[2]),
    };
  }

  // 'has TOKEN' or 'holds ASA ID'
  const hasTokenMatch = lower.match(/(?:has|holds)\s+(.+)/);
  if (hasTokenMatch) {
    return {
      type: 'holdings',
      value: hasTokenMatch[1].trim(),
    };
  }

  // 'active last N days'
  const activityMatch = lower.match(/active\s+last\s+(\d+)\s*days?/);
  if (activityMatch) {
    return {
      type: 'activity',
      threshold: parseInt(activityMatch[1], 10),
    };
  }

  // 'created_asset'
  if (lower === 'created_asset') {
    return {
      type: 'created_asset',
    };
  }

  // 'opted_into ASA N' or 'opted_in ASA N'
  const optInMatch = lower.match(/opted_?i?n?to?\s+(?:asa\s+)?(\d+)/);
  if (optInMatch) {
    return {
      type: 'opted_into_asa',
      value: parseInt(optInMatch[1], 10),
    };
  }

  // Default: treat as holdings check with the raw string
  return {
    type: 'holdings',
    value: query.trim(),
  };
}

/**
 * Verify credentials for a given Algorand address against a query.
 */
export async function verifyCredentials(address: string, query: string): Promise<CredentialVerificationResult> {
  const accountInfo = await fetchAccountInfo(address);
  const account = accountInfo.account || {};

  const balance = account.amount !== undefined
    ? { amount: account.amount, currency: 'microAlgos' }
    : null;

  const holdings: { assetId: number; name: string; unitName: string; amount: number }[] = [];
  if (account.assets) {
    for (const asset of account.assets) {
      holdings.push({
        assetId: asset['asset-id'],
        name: '', // Would need separate lookup for full details
        unitName: '',
        amount: asset.amount,
      });
    }
  }

  const lastActivity = account['last-activity'] || account['last-heartbeat'] || account['created-at-range']
    ? (account['last-activity'] || '').toString()
    : null;

  const createdAssets = account['created-assets'] ? account['created-assets'].length : 0;
  const optedInAssets = account['total-assets-opted-in'] || holdings.length;

  // Parse and check the query
  const parsed = parseQuery(query);
  const queryMatches: QueryMatch[] = [];

  switch (parsed.type) {
    case 'balance': {
      const currentBalance = account.amount !== undefined ? account.amount / 1_000_000 : 0;
      const threshold = parsed.threshold || 0;
      const matched = currentBalance >= threshold;
      queryMatches.push({
        query,
        matched,
        details: `Account balance: ${currentBalance} ALGO (threshold: ${threshold} ALGO)`,
      });
      break;
    }

    case 'holdings': {
      const tokenQuery = ((parsed.value as string) || '').toLowerCase();
      let matched = false;
      let details = `Checked for token: ${tokenQuery}. `;

      if (tokenQuery === 'usdc') {
        // USDC on Algorand mainnet has asset ID 31566704
        const usdcAsset = holdings.find((h) => h.assetId === 31566704);
        matched = !!usdcAsset;
        details += matched
          ? `USDC found with balance: ${usdcAsset!.amount}`
          : 'USDC not found in account holdings';
      } else if (tokenQuery === 'usdt' || tokenQuery === 'usdc') {
        // USDT on Algorand mainnet has asset ID 312769
        const usdtAsset = holdings.find((h) => h.assetId === 312769);
        matched = !!usdtAsset;
        details += matched
          ? `USDT found with balance: ${usdtAsset!.amount}`
          : 'USDT not found in account holdings';
      } else {
        // Try to parse as ASA ID number
        const asaId = parseInt(tokenQuery, 10);
        if (!isNaN(asaId)) {
          const foundAsset = holdings.find((h) => h.assetId === asaId);
          matched = !!foundAsset;
          details += matched
            ? `ASA ${asaId} found with balance: ${foundAsset!.amount}`
            : `ASA ${asaId} not found in account holdings`;
        } else {
          // Try to match by name/unit
          const foundAsset = holdings.find(
            (h) => h.name.toLowerCase().includes(tokenQuery) || h.unitName.toLowerCase().includes(tokenQuery)
          );
          matched = !!foundAsset;
          details += matched
            ? `Asset matching "${tokenQuery}" found: ID ${foundAsset!.assetId}`
            : `No assets matching "${tokenQuery}" found in account`;
        }
      }
      queryMatches.push({ query, matched, details });
      break;
    }

    case 'activity': {
      const days = parsed.threshold || 30;
      const now = Math.floor(Date.now() / 1000);
      const cutoff = now - (days * 24 * 60 * 60);
      let lastActiveTs: number | null = null;

      if (account['last-activity']) {
        lastActiveTs = parseInt(account['last-activity'], 10);
      } else if (account['last-heartbeat']) {
        lastActiveTs = parseInt(account['last-heartbeat'], 10);
      } else if (account['created-at-round']) {
        // Fallback: check recent transactions
        lastActiveTs = null;
      }

      const matched = lastActiveTs !== null && lastActiveTs >= cutoff;
      const lastActiveDate = lastActiveTs ? new Date(lastActiveTs * 1000).toISOString() : 'unknown';
      queryMatches.push({
        query,
        matched: matched || false,
        details: lastActiveTs
          ? `Last activity: ${lastActiveDate} (within last ${days} days: ${matched})`
          : `Unable to determine last activity for address ${address}`,
      });
      break;
    }

    case 'created_asset': {
      const matched = createdAssets > 0;
      queryMatches.push({
        query,
        matched,
        details: `Created assets count: ${createdAssets}`,
      });
      break;
    }

    case 'opted_into_asa': {
      const targetAsaId = parsed.value as number;
      const foundAsset = holdings.find((h) => h.assetId === targetAsaId);
      const matched = !!foundAsset;
      queryMatches.push({
        query,
        matched,
        details: matched
          ? `Account has opted into ASA ${targetAsaId} with balance: ${foundAsset!.amount}`
          : `Account has NOT opted into ASA ${targetAsaId}`,
      });
      break;
    }

    default: {
      queryMatches.push({
        query,
        matched: false,
        details: `Unable to parse query: ${query}`,
      });
    }
  }

  return {
    address,
    balance,
    holdings,
    lastActivity,
    createdAssets,
    optedInAssets,
    queryMatches,
  };
}

/**
 * Verify asset attributes for a given ASA.
 */
export async function verifyAsset(assetId: number, attributes: string[]): Promise<AssetVerificationResult> {
  const assetInfo = await fetchAssetInfo(assetId);
  const asset = assetInfo.asset || assetInfo.params || {};

  const params = asset.params || asset;
  const assetName = params.name || 'Unknown';
  const unitName = params['unit-name'] || 'Unknown';
  const totalSupply = params.total ? parseInt(params.total, 10) / Math.pow(10, params.decimals || 0) : 0;
  const decimals = params.decimals || 0;
  const creator = params.creator || asset.creator || '';
  const manager = params.manager || null;
  const reserve = params.reserve || null;
  const freeze = params.freeze || null;
  const clawback = params.clawback || null;
  const metadataUrl = params.url || null;
  const metadataHash = params['metadata-hash'] || null;

  const attributeResults: AssetAttributeResult[] = [];

  for (const attr of attributes) {
    switch (attr.toLowerCase()) {
      case 'verified_rwa': {
        // Check if ASA has a metadata URL pointing to verifiable content
        const hasMetadataUrl = !!metadataUrl;
        const hasMetadataHash = !!metadataHash;
        const matched = hasMetadataUrl && hasMetadataHash;
        attributeResults.push({
          attribute: attr,
          verified: matched,
          details: matched
            ? `Asset has metadata URL (${metadataUrl}) and metadata hash`
            : hasMetadataUrl
              ? 'Asset has metadata URL but no metadata hash'
              : 'Asset has no metadata URL/hash for RWA verification',
        });
        break;
      }

      case 'acl_managed': {
        // Check if manager/clawback/freeze are set (access control list)
        const hasManager = !!manager;
        const hasClawback = !!clawback;
        const hasFreeze = !!freeze;
        const matched = hasManager || hasClawback || hasFreeze;
        attributeResults.push({
          attribute: attr,
          verified: matched,
          details: matched
            ? `Manager: ${manager || 'none'}, Freeze: ${freeze || 'none'}, Clawback: ${clawback || 'none'}`
            : 'No manager, freeze, or clawback addresses configured',
        });
        break;
      }

      case 'compliance_kyc': {
        // Check if freeze/clawback addresses exist (indicates KYC capability)
        const hasFreeze = !!freeze;
        const hasClawback = !!clawback;
        const matched = hasFreeze && hasClawback;
        attributeResults.push({
          attribute: attr,
          verified: matched,
          details: matched
            ? `Freeze: ${freeze}, Clawback: ${clawback} - KYC compliance enabled`
            : hasFreeze || hasClawback
              ? `Partial KYC: Freeze=${freeze || 'none'}, Clawback=${clawback || 'none'}`
              : 'No freeze/clawback addresses - KYC compliance not configured',
        });
        break;
      }

      case 'compliance_accredited': {
        // Check reserve address behavior - if reserve is set and distinct from creator
        const hasReserve = !!reserve;
        const isDistinctReserve = hasReserve && reserve !== creator;
        const matched = hasReserve && isDistinctReserve;
        attributeResults.push({
          attribute: attr,
          verified: matched,
          details: matched
            ? `Reserve address (${reserve}) is set and distinct from creator (${creator})`
            : hasReserve
              ? `Reserve address (${reserve}) same as creator - not a distinct reserve`
              : 'No reserve address configured',
        });
        break;
      }

      case 'compliance_jurisdiction': {
        // Check freeze address - can indicate geo-restriction capability
        const hasFreeze = !!freeze;
        const matched = hasFreeze;
        attributeResults.push({
          attribute: attr,
          verified: matched,
          details: matched
            ? `Freeze address (${freeze}) configured - jurisdiction-based restrictions possible`
            : 'No freeze address - jurisdiction restriction not configured',
        });
        break;
      }

      default:
        attributeResults.push({
          attribute: attr,
          verified: false,
          details: `Unknown attribute: ${attr}`,
        });
    }
  }

  return {
    assetId,
    assetName,
    unitName,
    totalSupply,
    decimals,
    creator,
    manager,
    reserve,
    freeze,
    clawback,
    metadataUrl,
    metadataHash,
    attributes: attributeResults,
  };
}
