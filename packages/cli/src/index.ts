#!/usr/bin/env node
import * as ows from '@open-wallet-standard/core'
import { storeKey, retrieveKey, deleteKey, deleteKeyNoAuth } from 'ows-touchid-core'
import { randomBytes } from 'crypto'
import { readFileSync } from 'fs'

// Simple flag parser
function parseFlags(args: string[]): { flags: Record<string, string | boolean>, positional: string[] } {
    const flags: Record<string, string | boolean> = {}
    const positional: string[] = []
    let i = 0
    while (i < args.length) {
        const arg = args[i]!
        if (arg.startsWith('--')) {
            const key = arg.slice(2)
            const next = args[i + 1]
            if (next && !next.startsWith('--')) {
                flags[key] = next
                i += 2
            } else {
                flags[key] = true
                i++
            }
        } else {
            positional.push(arg)
            i++
        }
    }
    return { flags, positional }
}

// Collect all values for a repeatable flag (e.g. --policy a --policy b)
function collectRepeatable(argv: string[], flag: string): string[] {
    const results: string[] = []
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === `--${flag}` && argv[i + 1]) {
            results.push(argv[i + 1]!)
            i++
        }
    }
    return results
}

const AGENT_KEY = process.env['OWS_AGENT_KEY']

function getPassphrase(walletId: string): string {
    if (AGENT_KEY) return AGENT_KEY
    return retrieveKey(walletId).toString('hex')
}

function printWallet(wallet: ows.WalletInfo) {
    console.log(`\nCreated wallet ${wallet.id}`)
    for (const acc of wallet.accounts) {
        console.log(`  ${acc.chainId.padEnd(50)} ${acc.address.padEnd(45)} ${acc.derivationPath}`)
    }
}

function err(msg: string): never {
    console.error(`error: ${msg}`)
    process.exit(1)
}

const argv = process.argv.slice(2)
const [command, subcommand, ...rest] = argv

function usage(): never {
    console.error(`
ows-touchid — OWS CLI with Touch ID

Usage: ows-touchid <command> <subcommand> [flags]

Wallet Commands:
  ows-touchid wallet create --name <name> [--words <12|24>] [--show-mnemonic]
  ows-touchid wallet import --name <name> --mnemonic [--index <n>]
  ows-touchid wallet import --name <name> --private-key [--chain <chain>]
  ows-touchid wallet export --wallet <name>
  ows-touchid wallet list
  ows-touchid wallet delete --wallet <name>
  ows-touchid wallet rename --wallet <name> --new-name <name>
  ows-touchid wallet info

Policy Commands:
  ows-touchid policy create --file <path>
  ows-touchid policy list
  ows-touchid policy show --id <id>
  ows-touchid policy delete --id <id> --confirm

Key Commands:
  ows-touchid key create --name <name> --wallet <id> [--policy <id>]... [--expires-at <ts>]
  ows-touchid key list
  ows-touchid key revoke --id <key-id> --confirm

Sign Commands:
  ows-touchid sign message --wallet <name> --chain <chain> --message <msg> [--encoding <utf8|hex>]
  ows-touchid sign tx --wallet <name> --chain <chain> --tx <hex>
  ows-touchid sign typed-data --wallet <name> --chain <chain> --typed-data <json>

Mnemonic Commands:
  ows-touchid mnemonic generate [--words <12|24>]
  ows-touchid mnemonic derive --chain <chain> [--index <n>]
`.trim())
    process.exit(1)
}

async function main() {
    if (!command) usage()

    // ── wallet ──────────────────────────────────────────────────────────────
    if (command === 'wallet') {
        if (!subcommand) usage()
        const { flags } = parseFlags(rest)

        if (subcommand === 'create') {
            const name = flags['name'] as string
            if (!name) err('--name is required')
            const words = flags['words'] ? Number(flags['words']) : 12
            const showMnemonic = flags['show-mnemonic'] === true

            const vaultKey = randomBytes(32)
            try {
                const wallet = ows.createWallet(name, vaultKey.toString('hex'), words)
                try {
                    storeKey(wallet.id, vaultKey) // Touch ID here — one time only
                } catch (e) {
                    ows.deleteWallet(wallet.id) // clean up if Touch ID denied
                    throw e
                }
                printWallet(wallet)
                if (showMnemonic) {
                    const mnemonic = ows.exportWallet(wallet.id, vaultKey.toString('hex'))
                    console.log(`\nMnemonic: ${mnemonic}`)
                }
            } finally {
                vaultKey.fill(0)
            }

        } else if (subcommand === 'import') {
            const name = flags['name'] as string
            if (!name) err('--name is required')

            const vaultKey = randomBytes(32)
            try {
                if (flags['mnemonic'] !== undefined) {
                    const mnemonic = flags['mnemonic'] === true
                        ? readFileSync('/dev/stdin', 'utf-8').trim()
                        : flags['mnemonic'] as string
                    const index = flags['index'] ? Number(flags['index']) : 0
                    const wallet = ows.importWalletMnemonic(name, mnemonic, vaultKey.toString('hex'), index)
                    try {
                        storeKey(wallet.id, vaultKey)
                    } catch (e) {
                        ows.deleteWallet(wallet.id)
                        throw e
                    }
                    printWallet(wallet)

                } else if (flags['private-key'] !== undefined) {
                    const privateKey = flags['private-key'] === true
                        ? readFileSync('/dev/stdin', 'utf-8').trim()
                        : flags['private-key'] as string
                    const chain = flags['chain'] as string | undefined
                    const wallet = ows.importWalletPrivateKey(name, privateKey, vaultKey.toString('hex'), undefined, chain)
                    try {
                        storeKey(wallet.id, vaultKey)
                    } catch (e) {
                        ows.deleteWallet(wallet.id)
                        throw e
                    }
                    printWallet(wallet)

                } else {
                    err('--mnemonic or --private-key is required')
                }
            } finally {
                vaultKey.fill(0)
            }

        } else if (subcommand === 'export') {
            const wallet = flags['wallet'] as string
            if (!wallet) err('--wallet is required')
            const w = ows.getWallet(wallet)
            const passphrase = getPassphrase(w.id)
            const secret = ows.exportWallet(wallet, passphrase)
            console.log(secret)

        } else if (subcommand === 'list') {
            const wallets = ows.listWallets()
            if (wallets.length === 0) {
                console.log('No wallets found.')
            } else {
                for (const w of wallets) {
                    console.log(`${w.id}  ${w.name}  (${w.accounts.length} accounts)  created ${w.createdAt}`)
                }
            }

        } else if (subcommand === 'delete') {
            const wallet = flags['wallet'] as string
            if (!wallet) err('--wallet is required')
            const w = ows.getWallet(wallet)
            getPassphrase(w.id) // Touch ID required (or agent key check)
            ows.deleteWallet(wallet)
            try { deleteKeyNoAuth(w.id) } catch {}
            console.log(`Deleted wallet ${wallet}.`)

        } else if (subcommand === 'rename') {
            const wallet = flags['wallet'] as string
            const newName = flags['new-name'] as string
            if (!wallet) err('--wallet is required')
            if (!newName) err('--new-name is required')
            ows.renameWallet(wallet, newName)
            console.log(`Renamed ${wallet} → ${newName}`)

        } else if (subcommand === 'info') {
            const wallets = ows.listWallets()
            console.log(`Vault: ~/.ows`)
            console.log(`Wallets: ${wallets.length}`)

        } else {
            usage()
        }

    // ── sign ────────────────────────────────────────────────────────────────
    } else if (command === 'sign') {
        if (!subcommand) usage()
        const { flags } = parseFlags(rest)
        const wallet = flags['wallet'] as string
        const chain = flags['chain'] as string
        const json = flags['json'] === true

        if (subcommand === 'message') {
            if (!wallet) err('--wallet is required')
            if (!chain) err('--chain is required')
            const message = flags['message'] as string
            if (!message) err('--message is required')
            const encoding = flags['encoding'] as string | undefined

            const w = ows.getWallet(wallet)
            const passphrase = getPassphrase(w.id)
            const result = ows.signMessage(wallet, chain, message, passphrase, encoding)
            if (json) {
                console.log(JSON.stringify(result, null, 2))
            } else {
                console.log(result.signature)
            }

        } else if (subcommand === 'tx') {
            if (!wallet) err('--wallet is required')
            if (!chain) err('--chain is required')
            const tx = flags['tx'] as string
            if (!tx) err('--tx is required')

            const w = ows.getWallet(wallet)
            const passphrase = getPassphrase(w.id)
            const result = ows.signTransaction(wallet, chain, tx, passphrase)
            if (json) {
                console.log(JSON.stringify(result, null, 2))
            } else {
                console.log(result.signature)
            }

        } else if (subcommand === 'typed-data') {
            if (!wallet) err('--wallet is required')
            if (!chain) err('--chain is required')
            const typedData = flags['typed-data'] as string
            if (!typedData) err('--typed-data is required')

            const w = ows.getWallet(wallet)
            const passphrase = getPassphrase(w.id)
            const result = ows.signTypedData(wallet, chain, typedData, passphrase)
            if (json) {
                console.log(JSON.stringify(result, null, 2))
            } else {
                console.log(result.signature)
            }

        } else {
            usage()
        }

    // ── key ─────────────────────────────────────────────────────────────────
    } else if (command === 'key') {
        if (!subcommand) usage()
        const { flags } = parseFlags(rest)

        if (subcommand === 'create') {
            const name = flags['name'] as string
            const wallet = flags['wallet'] as string
            if (!name) err('--name is required')
            if (!wallet) err('--wallet is required')
            const policyIds = collectRepeatable(argv, 'policy')
            const expiresAt = flags['expires-at'] as string | undefined

            const w = ows.getWallet(wallet)
            const passphrase = getPassphrase(w.id)
            const result = ows.createApiKey(name, [wallet], policyIds, passphrase, expiresAt)
            console.log(`\nAPI Key created: ${result.token}`)
            console.log(`(Save this token — it will not be shown again)`)
            console.log(`\nID:   ${result.id}`)
            console.log(`Name: ${result.name}`)

        } else if (subcommand === 'list') {
            const keys = ows.listApiKeys()
            if (keys.length === 0) {
                console.log('No API keys found.')
            } else {
                console.log(JSON.stringify(keys, null, 2))
            }

        } else if (subcommand === 'revoke') {
            const id = flags['id'] as string
            if (!id) err('--id is required')
            if (!flags['confirm']) err('--confirm is required to revoke a key')
            ows.revokeApiKey(id)
            console.log(`Revoked key ${id}.`)

        } else {
            usage()
        }

    // ── policy ──────────────────────────────────────────────────────────────
    } else if (command === 'policy') {
        if (!subcommand) usage()
        const { flags } = parseFlags(rest)

        if (subcommand === 'create') {
            const file = flags['file'] as string
            if (!file) err('--file is required')
            const policyJson = readFileSync(file, 'utf-8')
            ows.createPolicy(policyJson)
            const policy = JSON.parse(policyJson)
            console.log(`Policy '${policy.id}' registered.`)

        } else if (subcommand === 'list') {
            const policies = ows.listPolicies()
            if (policies.length === 0) {
                console.log('No policies found.')
            } else {
                console.log(JSON.stringify(policies, null, 2))
            }

        } else if (subcommand === 'show') {
            const id = flags['id'] as string
            if (!id) err('--id is required')
            console.log(JSON.stringify(ows.getPolicy(id), null, 2))

        } else if (subcommand === 'delete') {
            const id = flags['id'] as string
            if (!id) err('--id is required')
            if (!flags['confirm']) err('--confirm is required to delete a policy')
            ows.deletePolicy(id)
            console.log(`Deleted policy ${id}.`)

        } else {
            usage()
        }

    // ── mnemonic ─────────────────────────────────────────────────────────────
    } else if (command === 'mnemonic') {
        if (!subcommand) usage()
        const { flags } = parseFlags(rest)

        if (subcommand === 'generate') {
            const words = flags['words'] ? Number(flags['words']) : 12
            console.log(ows.generateMnemonic(words))

        } else if (subcommand === 'derive') {
            const chain = flags['chain'] as string
            if (!chain) err('--chain is required')
            const index = flags['index'] ? Number(flags['index']) : 0
            const mnemonic = readFileSync('/dev/stdin', 'utf-8').trim()
            console.log(ows.deriveAddress(mnemonic, chain, index))

        } else {
            usage()
        }

    } else {
        usage()
    }
}

main().catch(e => {
    console.error('error:', e.message)
    process.exit(1)
})
