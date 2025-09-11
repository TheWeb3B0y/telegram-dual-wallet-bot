import express from 'express';
import dotenv from 'dotenv';
import { hmacValid } from './crypto';
import { Storage } from './storage';
import { Bot } from './bot';
import { TelegramUpdate } from './types';

dotenv.config();

// Use global fetch (Node 18+) without relying on DOM lib types
const fetchFn: any = (globalThis as any).fetch;

const PORT = parseInt(process.env.BOT_PORT || '8080', 10);
const DB_PATH = process.env.BOT_DB_PATH || 'bot.db';
const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const HMAC_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET || '';
const WEBHOOK_PATH = process.env.WEBHOOK_PATH || '/webhook';

if (!TELEGRAM_TOKEN) {
  console.error('Missing TELEGRAM_BOT_TOKEN');
}
if (!HMAC_SECRET) {
  console.error('Missing TELEGRAM_WEBHOOK_SECRET');
}

const storage = new Storage(DB_PATH);
const bot = new Bot(storage);

const app = express();

// Use raw body to compute HMAC
app.post(WEBHOOK_PATH, express.raw({ type: '*/*' }), async (req, res) => {
  try {
    const tgSecret = req.header('X-Telegram-Bot-Api-Secret-Token');
    const sig = req.header('X-Telegram-Bot-Signature');
    const raw = req.body as Buffer;
    const authorized = (tgSecret && HMAC_SECRET && tgSecret === HMAC_SECRET) || hmacValid(raw, sig || undefined, HMAC_SECRET);
    if (!authorized) {
      return res.status(401).send('unauthorized');
    }
    let update: TelegramUpdate;
    try {
      update = JSON.parse(raw.toString('utf8')) as TelegramUpdate;
    } catch {
      return res.status(400).send('bad request');
    }

    if (typeof update.update_id !== 'number') {
      return res.status(400).send('bad request');
    }

    // Idempotency check
    const firstTime = storage.recordUpdate(update.update_id);
    if (!firstTime) {
      // Duplicate: do nothing
      return res.status(200).json({ ok: true, duplicate: true });
    }

    const msg = update.message;
    if (!msg || !msg.text) {
      return res.status(200).json({ ok: true });
    }

    const fromId = msg.from?.id;
    const chatId = msg.chat.id;
    if (!fromId) {
      return res.status(200).json({ ok: true });
    }

    const out = await bot.handleCommand(fromId, msg.text);
    if (out) {
      await sendTelegramMessage(TELEGRAM_TOKEN, chatId, out);
    }

    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Unhandled error', e);
    res.status(500).send('error');
  }
});

app.get('/health', (_req, res) => res.status(200).send('ok'));

app.listen(PORT, () => {
  console.log(`Bot listening on :${PORT}${WEBHOOK_PATH}`);
});

async function sendTelegramMessage(token: string, chatId: number, text: string) {
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  const resp = await fetchFn(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  });
  if (!resp.ok) {
    const t = await resp.text();
    console.error('sendMessage failed', resp.status, t);
  }
}

