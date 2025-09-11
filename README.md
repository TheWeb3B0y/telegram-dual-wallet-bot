## Telegram Dual‑Wallet Proof of Ownership Bot

A production‑ready Telegram webhook bot that proves ownership of both an EVM address and a Solana address via pure cryptographic verification. It outputs deterministic JSON proofs with SHA‑256 checksums, verifies webhooks with HMAC‑SHA256, and prevents duplicate processing via idempotency checks.

### Features
- EVM EIP‑191 `personal_sign` verification (ethers)
- Solana ed25519 verification (tweetnacl)
- Deterministic JSON proof + SHA‑256 checksum
- Webhook HMAC verification via `X-Telegram-Bot-Signature`
- SQLite persistence (better‑sqlite3) incl. idempotent `update_id` handling

### Commands
- `/bind_evm <checksummed_address>` → returns challenge with exact `msg=` bytes
- `/sig_evm <0xsignature>` → verifies EIP‑191 signature
- `/bind_solana <base58_pubkey>` → returns challenge with exact `msg=` bytes
- `/sig_solana <base64_signature>` → verifies ed25519 signature
- `/proof` → returns `OK` + deterministic JSON + checksum

### Challenge Formats
EVM
```
CHALLENGE EVM
msg=BindEVM;tg=<telegram_user_id>;addr=<address>;ts=<unix>;nonce=<8-hex>
```
Solana
```
CHALLENGE SOL
msg=BindSOL;tg=<telegram_user_id>;pub=<base58>;ts=<unix>;nonce=<8-hex>
```

### Proof Output
Two lines exactly:
```
OK
{"tg":<id>,"evm":"0x...","sol":"<base58>","evm_challenge_ts":<int>,"sol_challenge_ts":<int>,"evm_nonce":"<8-hex>","sol_nonce":"<8-hex>","algo_evm":"EIP-191","algo_sol":"ed25519"} #<sha256_hex_checksum>
```

---

## Quick Start

1) Copy environment template
```
cp bot/.env.example bot/.env
```
Set values:
- `TELEGRAM_BOT_TOKEN` — your bot token
- `TELEGRAM_WEBHOOK_SECRET` — HMAC secret used to validate incoming webhooks
- `BOT_PORT` (optional, default 8080)
- `BOT_DB_PATH` (optional, default bot.db)
- `WEBHOOK_PATH` (optional, default /webhook)

2) Install and run
```
npm install
npm start
```

3) Expose the bot (ngrok example)
```
ngrok http 8080
```

4) Configure Telegram webhook
You must ensure Telegram requests include an `X-Telegram-Bot-Signature` header: a hex HMAC‑SHA256 over the raw request body using your `TELEGRAM_WEBHOOK_SECRET`.

- If you control an edge/proxy, configure it to compute and attach this header.
- For local testing, you can replay updates with the header yourself.

Set Telegram webhook target to your public URL (no secret_token is required by this bot):
```
curl -X POST "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
  -H 'content-type: application/json' \
  -d '{"url":"https://<YOUR_NGROK_SUBDOMAIN>.ngrok.io/webhook"}'
```

Health check:
```
curl http://localhost:8080/health
```

---

## Signing Instructions

### MetaMask (EVM)
Use `personal_sign` on the exact `msg=` bytes from the challenge second line.
Example (browser console):
```js
ethereum.request({
  method: 'personal_sign',
  params: [
    'msg=BindEVM;tg=<tgid>;addr=<addr>;ts=<ts>;nonce=<nonce>',
    '<your_address>'
  ]
});
```
Then send `/sig_evm <0xsignature>`.

### Phantom (Solana)
Use `signMessage` on the exact `msg=` bytes.
```js
const msg = new TextEncoder().encode('msg=BindSOL;tg=<tgid>;pub=<pub>;ts=<ts>;nonce=<nonce>');
const { signature } = await window.solana.signMessage(msg, 'utf8');
// Base64 encode the signature
const sigB64 = btoa(String.fromCharCode(...signature));
```
Then send `/sig_solana <base64_signature>`.

---

## API
- POST `${WEBHOOK_PATH}`: Telegram webhook endpoint
  - Requires `X-Telegram-Bot-Signature: <hex hmac sha256 of raw body>`
  - Idempotent by `update_id`
- GET `/health`: health probe

---

## Development & Testing

Run tests:
```
npm test
```

Project structure:
```
/bot/
  src/
    index.ts       # webhook server
    bot.ts         # command handlers
    crypto.ts      # signature + HMAC utils
    storage.ts     # SQLite persistence
    types.ts       # interfaces
  tests/
    crypto.test.ts
    bot.test.ts
    integration.test.ts
```

---

## Notes on Security and Determinism
- Webhooks must pass HMAC verification; otherwise 401.
- Duplicate `update_id`s are ignored (no replies, no state changes).
- Proof JSON is constructed in a fixed property order and checksum is over the exact JSON string.
- Bindings persist across restarts (SQLite).

---

## License
MIT

