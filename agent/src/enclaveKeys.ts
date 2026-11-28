import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  address,
  createKeyPairSignerFromPrivateKeyBytes,
  generateKeyPairSigner,
  getAddressEncoder,
  getBase58Decoder,
  getBase58Encoder,
  getProgramDerivedAddress,
  getPublicKeyFromAddress,
  isAddress,
  signatureBytes,
  signBytes,
  verifySignature,
  type Address,
  type KeyPairSigner,
} from '@solana/kit';
import type { AgentConfig, TeeAttestationMode } from './config.js';

export type HardwareType = 'intel-tdx' | 'amd-sev-snp' | 'sim';
export type RuntimeMode = 'live' | 'devnet-sim';

export interface HardwareEvidence {
  readonly requestedMode: TeeAttestationMode;
  readonly socketPresent: boolean;
  readonly socketPath: string | null;
  readonly reason: string;
}

export interface EnclaveKeyMaterial {
  readonly enclaveSigner: KeyPairSigner;
  readonly enclavePubkey: Address;
  readonly x25519PrivateKey: crypto.KeyObject;
  readonly x25519PublicKeyObj: crypto.KeyObject;
  readonly x25519PublicKey: string; // raw 32-byte base64
  readonly x25519PublicKeySpkiBase64: string; // SPKI DER base64
  readonly hardwareType: HardwareType;
  readonly mode: RuntimeMode;
  readonly ccVerified: boolean;
  readonly hardwareEvidence: HardwareEvidence;
  readonly verifierProgram: string;
  readonly attestationPda: Address;
  readonly measurement: string;
}

export interface AttestationPayload {
  readonly quote: string;
  readonly measurement: string;
  readonly enclavePubkey: string;
  readonly x25519PublicKey: string;
  readonly attestationPda: string;
  readonly slot: number;
  readonly expiresAt: string;
  readonly verifierProgram: string;
  readonly hardwareType: HardwareType;
  readonly mode: RuntimeMode;
  readonly ccVerified: boolean;
  readonly hardwareEvidence: HardwareEvidence;
}

const X25519_SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex');
const X25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b656e04220420', 'hex');
const HARDWARE_PATHS: Readonly<Record<Exclude<TeeAttestationMode, 'devnet-sim'>, readonly string[]>> = {
  tdx: ['/var/run/tappd.sock', '/dev/tdx_guest', '/dev/tdx-guest'],
  'sev-snp': ['/dev/sev-guest'],
};

/**
 * Checks whether real TDX / SEV-SNP hardware device or CVM socket is present.
 * Never claims live hardware verification unless the device socket exists AND CC verifier is configured.
 */
export function detectHardwareEvidence(
  config: AgentConfig,
  existsSync: (path: string) => boolean = fs.existsSync
): {
  hardwareType: HardwareType;
  mode: RuntimeMode;
  ccVerified: boolean;
  evidence: HardwareEvidence;
} {
  if (config.teeAttestationMode === 'devnet-sim') {
    return {
      hardwareType: 'sim',
      mode: 'devnet-sim',
      ccVerified: false,
      evidence: {
        requestedMode: config.teeAttestationMode,
        socketPresent: false,
        socketPath: null,
        reason: 'Configured in devnet-sim mode',
      },
    };
  }

  const candidates = HARDWARE_PATHS[config.teeAttestationMode];
  const foundPath = candidates.find((candidate) => existsSync(candidate)) ?? null;
  const hasVerifier = Boolean(config.ccVerifierProgramId && isAddress(config.ccVerifierProgramId));

  if (foundPath && hasVerifier && Boolean(config.teeInferenceApiKey)) {
    return {
      hardwareType: config.teeAttestationMode === 'tdx' ? 'intel-tdx' : 'amd-sev-snp',
      mode: 'live',
      ccVerified: false, // becomes true only after on-chain CC PDA lookup confirms slot & expiry
      evidence: {
        requestedMode: config.teeAttestationMode,
        socketPresent: true,
        socketPath: foundPath,
        reason: `Detected hardware device at ${foundPath}`,
      },
    };
  }

  return {
    hardwareType: 'sim',
    mode: 'devnet-sim',
    ccVerified: false,
    evidence: {
      requestedMode: config.teeAttestationMode,
      socketPresent: Boolean(foundPath),
      socketPath: foundPath,
      reason: foundPath
        ? 'Hardware socket present, but CC_VERIFIER_PROGRAM_ID or TEE_INFERENCE_API_KEY missing; running in devnet-sim'
        : `Requested ${config.teeAttestationMode} but no hardware socket/device found; falling back to devnet-sim`,
    },
  };
}

export function exportX25519PublicKeyBase64(publicKey: crypto.KeyObject): string {
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const raw = Buffer.from(spki).subarray(X25519_SPKI_PREFIX.length);
  if (raw.length !== 32) {
    throw new Error(`Unexpected X25519 raw public key length: ${raw.length}`);
  }
  return raw.toString('base64');
}

export function parseX25519PublicKey(keyBase64: string): crypto.KeyObject {
  const buf = Buffer.from(keyBase64, 'base64');
  if (buf.length === 32) {
    const spki = Buffer.concat([X25519_SPKI_PREFIX, buf]);
    return crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' });
  }
  if (buf.length === 44 && buf.subarray(0, X25519_SPKI_PREFIX.length).equals(X25519_SPKI_PREFIX)) {
    return crypto.createPublicKey({ key: buf, format: 'der', type: 'spki' });
  }
  throw new Error('Invalid X25519 public key: expected 32-byte raw or 44-byte SPKI base64');
}

/**
 * Derives a 32-byte AES-256-GCM symmetric key from ECDH(enclaveX25519, clientX25519) + HKDF-SHA256.
 */
export function deriveE2eeAesKey(
  privateKey: crypto.KeyObject,
  peerPublicKeyBase64: string,
  salt: Buffer = Buffer.alloc(0)
): Buffer {
  const peerKey = parseX25519PublicKey(peerPublicKeyBase64);
  const sharedSecret = crypto.diffieHellman({
    privateKey,
    publicKey: peerKey,
  });
  const derived = crypto.hkdfSync(
    'sha256',
    sharedSecret,
    salt,
    Buffer.from('sassol-e2ee-v1', 'utf8'),
    32
  );
  return Buffer.from(derived);
}

/**
 * Generates or seeds the enclave Ed25519 signing identity and X25519 E2EE keypair,
 * and derives the expected Confidential Compute attestation PDA.
 */
export async function initializeEnclaveKeys(
  config: AgentConfig,
  options?: { existsSync?: (path: string) => boolean }
): Promise<EnclaveKeyMaterial> {
  const hw = detectHardwareEvidence(config, options?.existsSync);

  let enclaveSigner: KeyPairSigner;
  let x25519PrivateKey: crypto.KeyObject;
  let x25519PublicKeyObj: crypto.KeyObject;

  if (config.enclaveSeedHex) {
    const seedBytes = Uint8Array.from(Buffer.from(config.enclaveSeedHex, 'hex'));
    enclaveSigner = await createKeyPairSignerFromPrivateKeyBytes(seedBytes, false);

    const x25519Seed = Buffer.from(
      crypto.hkdfSync(
        'sha256',
        seedBytes,
        Buffer.from('sassol-x25519', 'utf8'),
        Buffer.from('enclave-e2ee', 'utf8'),
        32
      )
    );
    const pkcs8 = Buffer.concat([X25519_PKCS8_PREFIX, x25519Seed]);
    x25519PrivateKey = crypto.createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' });
    x25519PublicKeyObj = crypto.createPublicKey(x25519PrivateKey);
  } else {
    enclaveSigner = await generateKeyPairSigner(false);
    const x25519Pair = crypto.generateKeyPairSync('x25519');
    x25519PrivateKey = x25519Pair.privateKey;
    x25519PublicKeyObj = x25519Pair.publicKey;
  }

  const x25519PublicKey = exportX25519PublicKeyBase64(x25519PublicKeyObj);
  const x25519PublicKeySpkiBase64 = Buffer.from(
    x25519PublicKeyObj.export({ format: 'der', type: 'spki' })
  ).toString('base64');

  const verifierProgram =
    config.ccVerifierProgramId && isAddress(config.ccVerifierProgramId)
      ? config.ccVerifierProgramId
      : isAddress(config.escrowProgramId)
        ? config.escrowProgramId
        : '11111111111111111111111111111111';

  const addressEncoder = getAddressEncoder();
  const [attestationPda] = await getProgramDerivedAddress({
    programAddress: address(verifierProgram),
    seeds: ['attestation', addressEncoder.encode(enclaveSigner.address)],
  });

  const measurement =
    '0x' +
    crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          service: 'sassol-inference-enclave',
          enclavePubkey: enclaveSigner.address,
          x25519PublicKey,
          escrowProgramId: config.escrowProgramId,
          verifierProgram,
          hardwareType: hw.hardwareType,
          mode: hw.mode,
        })
      )
      .digest('hex');

  return {
    enclaveSigner,
    enclavePubkey: enclaveSigner.address,
    x25519PrivateKey,
    x25519PublicKeyObj,
    x25519PublicKey,
    x25519PublicKeySpkiBase64,
    hardwareType: hw.hardwareType,
    mode: hw.mode,
    ccVerified: hw.ccVerified,
    hardwareEvidence: hw.evidence,
    verifierProgram,
    attestationPda,
    measurement,
  };
}

export async function signDigestWithEnclave(
  keys: EnclaveKeyMaterial,
  data: Uint8Array
): Promise<string> {
  const sig = await signBytes(keys.enclaveSigner.keyPair.privateKey, data);
  return getBase58Decoder().decode(sig);
}

export async function verifyEd25519Signature(
  pubkey: Address,
  sigBase58: string,
  data: Uint8Array
): Promise<boolean> {
  try {
    const publicKey = await getPublicKeyFromAddress(pubkey);
    const decoded = getBase58Encoder().encode(sigBase58);
    if (decoded.length !== 64) {
      return false;
    }
    return await verifySignature(publicKey, signatureBytes(decoded), data);
  } catch {
    return false;
  }
}

export async function buildAttestationPayload(
  keys: EnclaveKeyMaterial,
  slot = 0,
  ttlSecs = 3600
): Promise<AttestationPayload> {
  const issuedAtMs = Date.now();
  const expiresAt = new Date(issuedAtMs + ttlSecs * 1000).toISOString();

  const quoteBody = {
    version: 'sassol-cc-quote-v1',
    mode: keys.mode,
    hardwareType: keys.hardwareType,
    measurement: keys.measurement,
    enclavePubkey: keys.enclavePubkey,
    x25519PublicKey: keys.x25519PublicKey,
    attestationPda: keys.attestationPda,
    verifierProgram: keys.verifierProgram,
    slot,
    expiresAt,
  };
  const quotePayloadBytes = new TextEncoder().encode(JSON.stringify(quoteBody));
  const quoteSig = await signDigestWithEnclave(keys, quotePayloadBytes);
  const quote = Buffer.from(
    JSON.stringify({
      payload: quoteBody,
      signature: quoteSig,
    }),
    'utf8'
  ).toString('base64');

  return {
    quote,
    measurement: keys.measurement,
    enclavePubkey: keys.enclavePubkey,
    x25519PublicKey: keys.x25519PublicKey,
    attestationPda: keys.attestationPda,
    slot,
    expiresAt,
    verifierProgram: keys.verifierProgram,
    hardwareType: keys.hardwareType,
    mode: keys.mode,
    ccVerified: keys.ccVerified,
    hardwareEvidence: keys.hardwareEvidence,
  };
}
