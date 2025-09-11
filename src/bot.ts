import { genNonceHex8, isValidEip55, isValidSolPubkey, sha256Hex, verifyEvmSignature, verifySolSignature } from './crypto';
import { Storage } from './storage';
import { Bindings } from './types';

export class Bot {
  constructor(private storage: Storage) {}

  async handleCommand(tgId: number, text: string): Promise<string | undefined> {
    try {
      const [cmd, ...rest] = text.trim().split(/\s+/);
      switch (cmd) {
        case '/bind_evm': {
          const addr = rest[0];
          if (!addr || !isValidEip55(addr)) return 'ERR EVM_ADDR';
          const ts = Math.floor(Date.now() / 1000);
          const nonce = genNonceHex8();
          const msg = `msg=BindEVM;tg=${tgId};addr=${addr};ts=${ts};nonce=${nonce}`;
          this.storage.setPendingEvm(tgId, { msg, ts, nonce, address: addr });
          return `CHALLENGE EVM\n${msg}`;
        }
        case '/sig_evm': {
          const sig = rest[0];
          const pending = this.storage.getPendingEvm(tgId);
          if (!pending || !sig) return 'ERR EVM_SIG';
          const ok = verifyEvmSignature(pending.msg, sig, pending.address);
          if (!ok) return 'ERR EVM_SIG';
          this.storage.completeEvmBind(tgId);
          return `EVM OK ${pending.address}`;
        }
        case '/bind_solana': {
          const pub = rest[0];
          if (!pub || !isValidSolPubkey(pub)) return 'ERR SOL_ADDR';
          const ts = Math.floor(Date.now() / 1000);
          const nonce = genNonceHex8();
          const msg = `msg=BindSOL;tg=${tgId};pub=${pub};ts=${ts};nonce=${nonce}`;
          this.storage.setPendingSol(tgId, { msg, ts, nonce, pubkey: pub });
          return `CHALLENGE SOL\n${msg}`;
        }
        case '/sig_solana': {
          const sigB64 = rest[0];
          const pending = this.storage.getPendingSol(tgId);
          if (!pending || !sigB64) return 'ERR SOL_SIG';
          const ok = verifySolSignature(pending.msg, sigB64, pending.pubkey);
          if (!ok) return 'ERR SOL_SIG';
          this.storage.completeSolBind(tgId);
          return `SOL OK ${pending.pubkey}`;
        }
        case '/proof': {
          const b = this.storage.getBindings(tgId);
          if (!b || !b.evm_addr || !b.sol_pub || !b.evm_ts || !b.sol_ts || !b.evm_nonce || !b.sol_nonce) {
            return 'ERR NOT_BOUND';
          }
          const json = this.buildProofJson(b);
          const checksum = sha256Hex(json);
          return `OK\n${json} #${checksum}`;
        }
        default:
          return undefined;
      }
    } catch (e) {
      return 'ERR INTERNAL';
    }
  }

  private buildProofJson(b: Bindings): string {
    // Maintain deterministic property order by constructing object in spec order
    const obj: any = {
      tg: b.tg_id,
      evm: b.evm_addr!,
      sol: b.sol_pub!,
      evm_challenge_ts: b.evm_ts!,
      sol_challenge_ts: b.sol_ts!,
      evm_nonce: b.evm_nonce!,
      sol_nonce: b.sol_nonce!,
      algo_evm: 'EIP-191',
      algo_sol: 'ed25519',
    };
    return JSON.stringify(obj);
  }
}

