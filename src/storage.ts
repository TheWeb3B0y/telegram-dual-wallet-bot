// eslint-disable-next-line @typescript-eslint/no-var-requires
const Database = require('better-sqlite3');
import { Bindings, PendingEvm, PendingSol } from './types';

export class Storage {
  private db: any;

  constructor(dbPath: string) {
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.init();
  }

  private init() {
    const ddl = `
      CREATE TABLE IF NOT EXISTS users (
        tg_id INTEGER PRIMARY KEY,
        evm_addr TEXT,
        evm_ts INTEGER,
        evm_nonce TEXT,
        sol_pub TEXT,
        sol_ts INTEGER,
        sol_nonce TEXT,
        pending_evm_msg TEXT,
        pending_evm_addr TEXT,
        pending_evm_ts INTEGER,
        pending_evm_nonce TEXT,
        pending_sol_msg TEXT,
        pending_sol_pub TEXT,
        pending_sol_ts INTEGER,
        pending_sol_nonce TEXT
      );
      CREATE TABLE IF NOT EXISTS updates (
        update_id INTEGER PRIMARY KEY
      );
    `;
    this.db.exec(ddl);
  }

  recordUpdate(updateId: number): boolean {
    try {
      const stmt = this.db.prepare('INSERT INTO updates (update_id) VALUES (?)');
      stmt.run(updateId);
      return true;
    } catch {
      return false; // duplicate
    }
  }

  private ensureUser(tgId: number) {
    const ins = this.db.prepare('INSERT INTO users (tg_id) VALUES (?) ON CONFLICT(tg_id) DO NOTHING');
    try { ins.run(tgId); } catch {}
  }

  setPendingEvm(tgId: number, pending: PendingEvm) {
    this.ensureUser(tgId);
    const stmt = this.db.prepare(`UPDATE users SET
      pending_evm_msg=?, pending_evm_addr=?, pending_evm_ts=?, pending_evm_nonce=?
      WHERE tg_id=?`);
    stmt.run(pending.msg, pending.address, pending.ts, pending.nonce, tgId);
  }

  setPendingSol(tgId: number, pending: PendingSol) {
    this.ensureUser(tgId);
    const stmt = this.db.prepare(`UPDATE users SET
      pending_sol_msg=?, pending_sol_pub=?, pending_sol_ts=?, pending_sol_nonce=?
      WHERE tg_id=?`);
    stmt.run(pending.msg, pending.pubkey, pending.ts, pending.nonce, tgId);
  }

  getPendingEvm(tgId: number): PendingEvm | undefined {
    const row = this.db.prepare(`SELECT pending_evm_msg AS msg, pending_evm_addr AS address, pending_evm_ts AS ts, pending_evm_nonce AS nonce FROM users WHERE tg_id=?`).get(tgId);
    if (!row || !row.msg || !row.address || !row.ts || !row.nonce) return undefined;
    return row as PendingEvm;
  }

  getPendingSol(tgId: number): PendingSol | undefined {
    const row = this.db.prepare(`SELECT pending_sol_msg AS msg, pending_sol_pub AS pubkey, pending_sol_ts AS ts, pending_sol_nonce AS nonce FROM users WHERE tg_id=?`).get(tgId);
    if (!row || !row.msg || !row.pubkey || !row.ts || !row.nonce) return undefined;
    return row as PendingSol;
  }

  completeEvmBind(tgId: number) {
    const row = this.db.prepare('SELECT pending_evm_addr AS addr, pending_evm_ts AS ts, pending_evm_nonce AS nonce FROM users WHERE tg_id=?').get(tgId);
    if (!row || !row.addr || !row.ts || !row.nonce) return false;
    const tx = this.db.transaction(() => {
      this.db.prepare(`UPDATE users SET
        evm_addr=?, evm_ts=?, evm_nonce=?,
        pending_evm_msg=NULL, pending_evm_addr=NULL, pending_evm_ts=NULL, pending_evm_nonce=NULL
        WHERE tg_id=?`).run(row.addr, row.ts, row.nonce, tgId);
    });
    tx();
    return true;
  }

  completeSolBind(tgId: number) {
    const row = this.db.prepare('SELECT pending_sol_pub AS pub, pending_sol_ts AS ts, pending_sol_nonce AS nonce FROM users WHERE tg_id=?').get(tgId);
    if (!row || !row.pub || !row.ts || !row.nonce) return false;
    const tx = this.db.transaction(() => {
      this.db.prepare(`UPDATE users SET
        sol_pub=?, sol_ts=?, sol_nonce=?,
        pending_sol_msg=NULL, pending_sol_pub=NULL, pending_sol_ts=NULL, pending_sol_nonce=NULL
        WHERE tg_id=?`).run(row.pub, row.ts, row.nonce, tgId);
    });
    tx();
    return true;
  }

  getBindings(tgId: number): Bindings | undefined {
    const row = this.db.prepare(`SELECT tg_id, evm_addr, evm_ts, evm_nonce, sol_pub, sol_ts, sol_nonce FROM users WHERE tg_id=?`).get(tgId);
    if (!row) return undefined;
    return {
      tg_id: tgId,
      evm_addr: row.evm_addr ?? undefined,
      evm_ts: row.evm_ts ?? undefined,
      evm_nonce: row.evm_nonce ?? undefined,
      sol_pub: row.sol_pub ?? undefined,
      sol_ts: row.sol_ts ?? undefined,
      sol_nonce: row.sol_nonce ?? undefined,
    };
  }
}

