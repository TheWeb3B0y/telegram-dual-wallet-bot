import { Wallet } from 'ethers';
import { getAddress } from 'ethers/lib/utils';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { hmacValid, isValidEip55, isValidSolPubkey, sha256Hex, verifyEvmSignature, verifySolSignature } from '../src/crypto';

describe('crypto utils', () => {
  test('EIP-191 verification happy path', async () => {
    const wallet = Wallet.createRandom();
    const addr = getAddress(wallet.address);
    const msg = `msg=BindEVM;tg=1;addr=${addr};ts=1700000000;nonce=deadbeef`;
    const sig = await wallet.signMessage(msg);
    expect(verifyEvmSignature(msg, sig, addr)).toBe(true);
  });

  test('EIP-191 verification sad path (wrong signer)', async () => {
    const w1 = Wallet.createRandom();
    const w2 = Wallet.createRandom();
    const addr1 = getAddress(w1.address);
    const msg = `msg=BindEVM;tg=1;addr=${addr1};ts=1700000000;nonce=deadbeef`;
    const sig2 = await w2.signMessage(msg);
    expect(verifyEvmSignature(msg, sig2, addr1)).toBe(false);
  });

  test('EIP-55 checksum validation', () => {
    // Mixed-case checksum valid vs lower-case invalid
    const wallet = Wallet.createRandom();
    const checksummed = getAddress(wallet.address);
    expect(isValidEip55(checksummed)).toBe(true);
    expect(isValidEip55(checksummed.toLowerCase())).toBe(false);
  });

  test('ed25519 verification happy/sad', () => {
    const kp = nacl.sign.keyPair();
    const pub58 = bs58.encode(Buffer.from(kp.publicKey));
    const msg = 'msg=BindSOL;tg=1;pub=' + pub58 + ';ts=1700000000;nonce=deadbeef';
    const sig = nacl.sign.detached(Buffer.from(msg, 'utf8'), kp.secretKey);
    const sigB64 = Buffer.from(sig).toString('base64');
    expect(isValidSolPubkey(pub58)).toBe(true);
    expect(verifySolSignature(msg, sigB64, pub58)).toBe(true);
    // sad: mutate signature
    const bad = Buffer.from(sig);
    bad[0] ^= 0xff;
    expect(verifySolSignature(msg, Buffer.from(bad).toString('base64'), pub58)).toBe(false);
  });

  test('HMAC verification', () => {
    const secret = 'testsecret';
    const body = Buffer.from(JSON.stringify({ ok: true }));
    const hex = require('crypto').createHmac('sha256', Buffer.from(secret)).update(body).digest('hex');
    expect(hmacValid(body, hex, secret)).toBe(true);
    expect(hmacValid(body, 'sha256=' + hex, secret)).toBe(true);
    expect(hmacValid(body, '00'.repeat(32), secret)).toBe(false);
  });

  test('sha256 determinism', () => {
    const json = JSON.stringify({a:1,b:2});
    const h1 = sha256Hex(json);
    const h2 = sha256Hex(json);
    expect(h1).toBe(h2);
  });
});

