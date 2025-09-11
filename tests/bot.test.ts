import { Bot } from '../src/bot';
import { Storage } from '../src/storage';
import { Wallet } from 'ethers';
import { getAddress } from 'ethers/lib/utils';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

function makeStorage(): Storage {
  // Use in-memory database for tests
  // better-sqlite3 supports ':memory:'
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Storage(':memory:');
}

describe('bot command logic', () => {
  test('full EVM flow', async () => {
    const storage = makeStorage();
    const bot = new Bot(storage);
    const tgId = 123;
    const wallet = Wallet.createRandom();
    const addr = getAddress(wallet.address);

    const ch = await bot.handleCommand(tgId, `/bind_evm ${addr}`);
    expect(ch?.startsWith('CHALLENGE EVM\nmsg=BindEVM;tg=123;addr=')).toBe(true);
    const msg = ch!.split('\n')[1];
    const sig = await wallet.signMessage(msg);

    const ok = await bot.handleCommand(tgId, `/sig_evm ${sig}`);
    expect(ok).toBe(`EVM OK ${addr}`);
  });

  test('full SOL flow', async () => {
    const storage = makeStorage();
    const bot = new Bot(storage);
    const tgId = 456;
    const kp = nacl.sign.keyPair();
    const pub58 = bs58.encode(Buffer.from(kp.publicKey));

    const ch = await bot.handleCommand(tgId, `/bind_solana ${pub58}`);
    expect(ch?.startsWith('CHALLENGE SOL\nmsg=BindSOL;tg=456;pub=')).toBe(true);
    const msg = ch!.split('\n')[1];
    const sig = Buffer.from(nacl.sign.detached(Buffer.from(msg, 'utf8'), kp.secretKey)).toString('base64');

    const ok = await bot.handleCommand(tgId, `/sig_solana ${sig}`);
    expect(ok).toBe(`SOL OK ${pub58}`);
  });

  test('proof determinism', async () => {
    const storage = makeStorage();
    const bot = new Bot(storage);
    const tgId = 789;

    // Bind EVM
    const w = Wallet.createRandom();
    const addr = getAddress(w.address);
    const ch1 = await bot.handleCommand(tgId, `/bind_evm ${addr}`);
    const msg1 = ch1!.split('\n')[1];
    const sig1 = await w.signMessage(msg1);
    await bot.handleCommand(tgId, `/sig_evm ${sig1}`);

    // Bind SOL
    const kp = nacl.sign.keyPair();
    const pub58 = bs58.encode(Buffer.from(kp.publicKey));
    const ch2 = await bot.handleCommand(tgId, `/bind_solana ${pub58}`);
    const msg2 = ch2!.split('\n')[1];
    const sig2 = Buffer.from(nacl.sign.detached(Buffer.from(msg2, 'utf8'), kp.secretKey)).toString('base64');
    await bot.handleCommand(tgId, `/sig_solana ${sig2}`);

    const p1 = await bot.handleCommand(tgId, '/proof');
    const p2 = await bot.handleCommand(tgId, '/proof');
    expect(p1).toBeDefined();
    expect(p1).toBe(p2);
    expect(p1!.split('\n')[0]).toBe('OK');
    const line2 = p1!.split('\n')[1];
    const [json, hash] = line2.split(' #');
    expect(json).toContain('"algo_evm":"EIP-191"');
    expect(json).toContain('"algo_sol":"ed25519"');
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });

  test('error codes', async () => {
    const storage = makeStorage();
    const bot = new Bot(storage);
    const tgId = 42;

    // Invalid EVM addr
    expect(await bot.handleCommand(tgId, '/bind_evm 0x1234')).toBe('ERR EVM_ADDR');

    // Invalid SOL pub
    expect(await bot.handleCommand(tgId, '/bind_solana notbase58')).toBe('ERR SOL_ADDR');

    // Missing pending sig
    expect(await bot.handleCommand(tgId, '/sig_evm 0xdead')).toBe('ERR EVM_SIG');
    expect(await bot.handleCommand(tgId, '/sig_solana deadbeef')).toBe('ERR SOL_SIG');

    // Not bound proof
    expect(await bot.handleCommand(tgId, '/proof')).toBe('ERR NOT_BOUND');
  });
});

