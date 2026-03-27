# ows-touchid

A Touch ID wrapper around the Open Wallet Standard (OWS) Node.js SDK. Replaces passphrase-based vault encryption with macOS Touch ID + Keychain for owner operations. Agents continue to operate autonomously via API keys — no biometric involved.

## Project Structure

Bun monorepo with three packages:

```
packages/
  core/     # ows-touchid-core — Swift binary + TypeScript keychain wrapper
  cli/      # ows-touchid — CLI (published to npm as `ows-touchid`)
  sdk/      # ows-touchid-sdk — SDK for programmatic use
sign-and-send.ts  # Example script: sign + broadcast an EIP-1559 tx on Sepolia
```

## How It Works

OWS normally uses a passphrase to encrypt the wallet mnemonic (AES-256-GCM + scrypt). We replace that:

1. A random 32-byte key is generated and stored in macOS Keychain via a Swift binary
2. Touch ID (or device password) gates retrieval of that key
3. The key is passed to the OWS SDK as the "passphrase" — OWS doesn't know it came from Keychain
4. Agent access: `OWS_AGENT_KEY=ows_key_...` bypasses Touch ID entirely — the token is its own encrypted mnemonic copy in `~/.ows/keys/`

## Packages

### `ows-touchid-core` (`packages/core`)

- `src/native/ows-keychain.swift` — Swift binary with `store`, `retrieve`, `delete`, `delete-no-auth` commands
- `src/keychain.ts` — TypeScript wrapper using `spawnSync`
- `bin/ows-keychain` — compiled binary (compiled via `postinstall` using `swiftc`)
- Compile: `swiftc packages/core/src/native/ows-keychain.swift -o packages/core/bin/ows-keychain -framework Security -framework LocalAuthentication`

### `ows-touchid` CLI (`packages/cli`)

Install: `npm install -g ows-touchid`

Commands mirror OWS CLI:
```bash
ows-touchid wallet create --name <name>
ows-touchid wallet list
ows-touchid wallet delete --wallet <name>
ows-touchid key create --name <name> --wallet <wallet> [--policy <id>]
ows-touchid key list
ows-touchid key revoke --id <key-id>
ows-touchid sign message --wallet <name> --chain <chain> --message <msg>
ows-touchid sign tx --wallet <name> --chain <chain> --tx <hex>
ows-touchid policy create --file <path>
ows-touchid policy list
ows-touchid policy delete --id <id>
```

Agent mode (no Touch ID):
```bash
OWS_AGENT_KEY="ows_key_..." ows-touchid sign tx --wallet <name> --chain evm --tx <hex>
```

### `ows-touchid-sdk` (`packages/sdk`)

Programmatic API wrapping the same Touch ID flow for use in Node.js projects.

## Key Implementation Details

- **Double Touch ID fix**: `wallet delete` uses `deleteKeyNoAuth` after authenticating via `retrieveKey` — avoids a second prompt for keychain deletion
- **`OWS_AGENT_KEY`**: If set, `getPassphrase()` returns it directly, skipping all keychain/Touch ID logic
- **Binary path**: Uses `path.dirname(fileURLToPath(import.meta.url))` — not `import.meta.dir` (Bun-specific)
- **`spawnSync` with `stdio: ['pipe','pipe','pipe']`** — `encoding: 'utf-8'` returns null stderr on some systems

## Publishing

```bash
# Compile Swift binary
swiftc packages/core/src/native/ows-keychain.swift -o packages/core/bin/ows-keychain -framework Security -framework LocalAuthentication

# Build + publish core
cd packages/core && bunx tsc && npm publish --access public

# Build + publish CLI
cd packages/cli && bunx tsc && npm publish --ignore-scripts --access public
```

Note: `npm publish` inside Bun monorepo workspaces can fail with arborist errors — use `--ignore-scripts` for CLI publish.

Use `npm install -g ows-touchid` to install globally (not `bun add -g` inside the monorepo).

## Demo

### Wallet
```bash
ows-touchid wallet create --name my-wallet   # Touch ID once
ows-touchid wallet list
ows-touchid wallet delete --wallet my-wallet  # Touch ID once
```

### Agent Key
```bash
ows-touchid key create --name my-agent --wallet my-wallet  # Touch ID once
ows-touchid key list
```

### Sign
```bash
# Owner (Touch ID)
ows-touchid sign message --wallet my-wallet --chain evm --message "hello world"

# Agent (no Touch ID)
OWS_AGENT_KEY="ows_key_..." ows-touchid sign message --wallet my-wallet --chain evm --message "hello world"
```

### Send a transaction on Sepolia
```bash
OWS_AGENT_KEY="ows_key_..." bun run sign-and-send.ts
```
Builds an unsigned EIP-1559 tx (send 0.001 ETH to self), signs via CLI using agent key, broadcasts to Sepolia. TX hash printed + verifiable on sepolia.etherscan.io.

## Bun

Default to using Bun instead of Node.js.

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun install` instead of `npm install` or `yarn install`
- Use `bun run <script>` instead of `npm run <script>`
- Bun automatically loads .env, so don't use dotenv.
- `Bun.serve()` for servers — don't use `express`
- `bun:sqlite` for SQLite, `Bun.sql` for Postgres, `Bun.file` over `node:fs`
