import { createHash, createHmac, timingSafeEqual, randomBytes } from 'crypto';
import { getAddress, verifyMessage } from 'ethers/lib/utils';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

export function isValidEip55(address: string): boolean {
  try {
    // getAddress throws if invalid; also returns checksum format
    const checksummed = getAddress(address);
    // Require caller provided checksummed address exactly as returned
    return checksummed === address;
  } catch {
    return false;
  }
}

export function verifyEvmSignature(msg: string, signature: string, expectedChecksummedAddr: string): boolean {
  try {
    const recovered = verifyMessage(msg, signature);
    const recChecksum = getAddress(recovered);
    return recChecksum === expectedChecksummedAddr;
  } catch {
    return false;
  }
}

export function isValidSolPubkey(base58: string): boolean {
  try {
    const bytes = bs58.decode(base58);
    return bytes.length === 32;
  } catch {
    return false;
  }
}

export function verifySolSignature(msg: string, base64Signature: string, base58Pubkey: string): boolean {
  try {
    const sig = Buffer.from(base64Signature, 'base64');
    const pub = bs58.decode(base58Pubkey);
    if (sig.length !== 64 || pub.length !== 32) return false;
    const ok = nacl.sign.detached.verify(Buffer.from(msg, 'utf8'), new Uint8Array(sig), new Uint8Array(pub));
    return ok;
  } catch {
    return false;
  }
}

export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

export function hmacValid(rawBody: Buffer, headerValue: string | undefined, secret: string): boolean {
  if (!headerValue) return false;
  const expected = createHmac('sha256', Buffer.from(secret, 'utf8')).update(rawBody).digest();
  // Accept either plain hex or prefixed form 'sha256=...'
  let providedHex = headerValue.trim();
  if (providedHex.startsWith('sha256=')) providedHex = providedHex.slice(7);
  let provided: Buffer;
  try {
    provided = Buffer.from(providedHex, 'hex');
  } catch {
    return false;
  }
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}

export function genNonceHex8(): string {
  return randomBytes(4).toString('hex');
}

