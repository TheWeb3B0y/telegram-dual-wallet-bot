export interface TelegramUser {
  id: number;
}

export interface TelegramChat {
  id: number;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  date: number;
  text?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

export type BindType = 'EVM' | 'SOL';

export interface PendingEvm {
  msg: string;
  ts: number;
  nonce: string;
  address: string; // checksummed
}

export interface PendingSol {
  msg: string;
  ts: number;
  nonce: string;
  pubkey: string; // base58
}

export interface Bindings {
  tg_id: number;
  evm_addr?: string;
  evm_ts?: number;
  evm_nonce?: string;
  sol_pub?: string;
  sol_ts?: number;
  sol_nonce?: string;
}

