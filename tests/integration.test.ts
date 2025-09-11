import { Storage } from '../src/storage';
import { hmacValid, sha256Hex } from '../src/crypto';

describe('integration-ish tests', () => {
  test('idempotency via updates table', () => {
    const store = new Storage(':memory:');
    const first = store.recordUpdate(1001);
    const dup = store.recordUpdate(1001);
    expect(first).toBe(true);
    expect(dup).toBe(false);
  });

  test('deterministic checksum from JSON', () => {
    const json = JSON.stringify({ tg: 1, evm: '0xA', sol: 'SoL', evm_challenge_ts: 1, sol_challenge_ts: 2, evm_nonce: 'aaaaaaaa', sol_nonce: 'bbbbbbbb', algo_evm: 'EIP-191', algo_sol: 'ed25519' });
    const h1 = sha256Hex(json);
    const h2 = sha256Hex(json);
    expect(h1).toBe(h2);
  });

  test('HMAC header format acceptance', () => {
    const body = Buffer.from('{"a":1}');
    const secret = 's3cr3t';
    const hex = require('crypto').createHmac('sha256', Buffer.from(secret)).update(body).digest('hex');
    expect(hmacValid(body, hex, secret)).toBe(true);
    expect(hmacValid(body, 'sha256=' + hex, secret)).toBe(true);
  });
});

