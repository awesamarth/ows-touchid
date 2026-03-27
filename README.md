# ows-touchid

Touch ID wrapper for the [Open Wallet Standard (OWS)](https://github.com/open-wallet-standard/core). Replaces passphrase-based vault encryption with macOS Touch ID + Keychain — one tap to create a wallet, one tap to sign, zero passphrases to remember.

Agents continue to operate autonomously via OWS API keys — no biometric involved.

**macOS only. Requires Touch ID or device password.**

---

## Install

```bash
npm install -g ows-touchid
```

A Swift binary is compiled automatically on install via `swiftc` (included with Xcode Command Line Tools).

---

## Usage

### Wallet

```bash
# Create — Touch ID once to store the vault key
ows-touchid wallet create --name my-wallet

# List — no Touch ID needed
ows-touchid wallet list

# Delete — Touch ID once to confirm ownership
ows-touchid wallet delete --wallet my-wallet
```

### Sign

```bash
# Sign a message (Touch ID)
ows-touchid sign message --wallet my-wallet --chain evm --message "hello world"

# Sign a raw transaction (Touch ID)
ows-touchid sign tx --wallet my-wallet --chain evm --tx 02f8...
```

### Agent Keys

Create an API key for autonomous agent access — no Touch ID required at signing time:

```bash
# Create key (Touch ID once)
ows-touchid key create --name my-agent --wallet my-wallet
# Output: ows_key_a1b2c3d4... — save this, shown once

# List keys
ows-touchid key list

# Revoke
ows-touchid key revoke --id <key-id>
```

### Agent Signing (no Touch ID)

```bash
OWS_AGENT_KEY="ows_key_..." ows-touchid sign message --wallet my-wallet --chain evm --message "hello"
OWS_AGENT_KEY="ows_key_..." ows-touchid sign tx --wallet my-wallet --chain evm --tx 02f8...
```

### Policies

```bash
ows-touchid policy create --file policy.json
ows-touchid policy list
ows-touchid policy delete --id <id>
```

---

## How It Works

OWS normally uses a passphrase to encrypt the wallet mnemonic (AES-256-GCM + scrypt). `ows-touchid` replaces that:

1. A random 32-byte key is generated at wallet creation
2. The key is stored in macOS Keychain via a small Swift binary
3. Touch ID (or device password) is required to retrieve the key
4. The key is passed to the OWS SDK as the passphrase — wallet file format is unchanged

For agent access, `ows key create` re-encrypts the mnemonic under the API token and stores it separately in `~/.ows/keys/`. The agent uses that copy directly — no Keychain, no Touch ID.

---

## Supported Chains

All chains supported by OWS: EVM, Solana, Bitcoin, Cosmos, Tron, TON, Filecoin, Sui.

---

## Example: Send a Transaction on Sepolia

See [`sign-and-send.ts`](./sign-and-send.ts) — builds an unsigned EIP-1559 tx, signs via `ows-touchid` using an agent key, broadcasts to Sepolia.

```bash
OWS_AGENT_KEY="ows_key_..." bun run sign-and-send.ts
```

---

## Packages

| Package | Description |
|---------|-------------|
| [`ows-touchid`](https://www.npmjs.com/package/ows-touchid) | CLI |
| [`ows-touchid-core`](https://www.npmjs.com/package/ows-touchid-core) | Swift binary + keychain wrapper |
| [`ows-touchid-sdk`](https://www.npmjs.com/package/ows-touchid-sdk) | Node.js SDK |

---

## Requirements

- macOS with Touch ID (or password fallback)
- Xcode Command Line Tools (`xcode-select --install`)
- Node.js ≥ 18
