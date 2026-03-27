import * as ows from '@open-wallet-standard/core'
import { randomBytes } from 'crypto'
import { storeKey, retrieveKey, deleteKey } from 'ows-touchid-core'

export type { WalletInfo, AccountInfo, SignResult, ApiKeyResult } from '@open-wallet-standard/core'

export async function createWallet(name: string) {
    const vaultKey = randomBytes(32)
    try {
        const wallet = ows.createWallet(name, vaultKey.toString('hex'))
        // Store by wallet UUID so retrieve always uses the same key
        storeKey(wallet.id, vaultKey)
        return wallet
    } finally {
        vaultKey.fill(0)
    }
}

export async function importWallet(name: string, mnemonic: string) {
    const vaultKey = randomBytes(32)
    try {
        const wallet = ows.importWalletMnemonic(name, mnemonic, vaultKey.toString('hex'))
        storeKey(wallet.id, vaultKey)
        return wallet
    } finally {
        vaultKey.fill(0)
    }
}

export async function sign(walletId: string, chain: string, txHex: string) {
    const vaultKey = retrieveKey(walletId) // Touch ID popup appears here
    try {
        return ows.signTransaction(walletId, chain, txHex, vaultKey.toString('hex'))
    } finally {
        vaultKey.fill(0)
    }
}

export async function signMessage(walletId: string, chain: string, message: string) {
    const vaultKey = retrieveKey(walletId)
    try {
        return ows.signMessage(walletId, chain, message, vaultKey.toString('hex'))
    } finally {
        vaultKey.fill(0)
    }
}

export async function signTypedData(walletId: string, chain: string, typedDataJson: string) {
    const vaultKey = retrieveKey(walletId)
    try {
        return ows.signTypedData(walletId, chain, typedDataJson, vaultKey.toString('hex'))
    } finally {
        vaultKey.fill(0)
    }
}

export async function createApiKey(
    name: string,
    walletId: string,
    policyIds: string[],
    expiresAt?: string
) {
    const vaultKey = retrieveKey(walletId) // Touch ID popup appears here
    try {
        return ows.createApiKey(name, [walletId], policyIds, vaultKey.toString('hex'), expiresAt)
    } finally {
        vaultKey.fill(0)
    }
}

export async function revokeApiKey(keyId: string) {
    ows.revokeApiKey(keyId)
}

export async function deleteWallet(nameOrId: string) {
    ows.deleteWallet(nameOrId)
    deleteKey(nameOrId)
}

export function listWallets() {
    return ows.listWallets()
}

export function getWallet(nameOrId: string) {
    return ows.getWallet(nameOrId)
}

export function listApiKeys() {
    return ows.listApiKeys()
}
