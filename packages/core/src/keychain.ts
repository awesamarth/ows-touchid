import { spawnSync } from 'child_process'
import { readFileSync, unlinkSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BINARY = path.join(__dirname, '../bin/ows-keychain')

export function storeKey(walletId: string, key: Buffer): void {
    const proc = spawnSync(BINARY, ['store', walletId], {
        input: key.toString('hex') + '\n',
        stdio: ['pipe', 'pipe', 'pipe']
    })
    if (proc.status !== 0) {
        const err = proc.stderr?.toString() ?? proc.error?.message ?? 'unknown error'
        throw new Error(`Keychain store failed: ${err}`)
    }
}

export function retrieveKey(walletId: string): Buffer {
    const proc = spawnSync(BINARY, ['retrieve', walletId], {
        stdio: ['pipe', 'pipe', 'pipe']
    })
    if (proc.status !== 0) {
        const err = proc.stderr?.toString() ?? proc.error?.message ?? 'unknown error'
        throw new Error(`Keychain retrieve failed: ${err}`)
    }
    const tempPath = proc.stdout.toString().trim()
    const key = readFileSync(tempPath)
    unlinkSync(tempPath)
    return key
}

export function deleteKey(walletId: string): void {
    const proc = spawnSync(BINARY, ['delete', walletId], {
        stdio: ['pipe', 'pipe', 'pipe']
    })
    if (proc.status !== 0) {
        const err = proc.stderr?.toString() ?? proc.error?.message ?? 'unknown error'
        throw new Error(`Keychain delete failed: ${err}`)
    }
}

export function deleteKeyNoAuth(walletId: string): void {
    const proc = spawnSync(BINARY, ['delete-no-auth', walletId], {
        stdio: ['pipe', 'pipe', 'pipe']
    })
    if (proc.status !== 0) {
        const err = proc.stderr?.toString() ?? proc.error?.message ?? 'unknown error'
        throw new Error(`Keychain delete failed: ${err}`)
    }
}
