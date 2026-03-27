// example script 

import { createPublicClient, http, serializeTransaction, parseEther, hexToNumber } from 'viem'
import { sepolia } from 'viem/chains'

const RPC = 'https://ethereum-sepolia.gateway.tatum.io'
const address = 'your-address-here'

const client = createPublicClient({
  chain: sepolia,
  transport: http(RPC)
})

// 1. Get nonce + gas price
const nonce = await client.getTransactionCount({ address })
const gasPrice = await client.getGasPrice()

console.error('nonce:', nonce, 'gasPrice:', gasPrice)

// 2. Build unsigned tx
const unsignedTx = {
  chainId: 11155111,
  nonce,
  to: address as `0x${string}`,
  value: parseEther('0.001'),
  gas: 21000n,
  maxFeePerGas: gasPrice * 2n,
  maxPriorityFeePerGas: gasPrice,
  type: 'eip1559' as const
}

const unsignedHex = serializeTransaction(unsignedTx)
console.error('unsigned tx:', unsignedHex)

// 3. Sign via ows-touchid CLI
import { execSync } from 'child_process'

const agentKey = process.env['OWS_AGENT_KEY']!
const sigHex = execSync(
  `node /<this-repo's-path>/cli/dist/index.js sign tx --wallet my-wallet --chain evm --tx ${unsignedHex}`,
  { env: { ...process.env, OWS_AGENT_KEY: agentKey } }
).toString().trim()

console.error('signature:', sigHex)

// 4. Parse signature into r, s, v
const sig = sigHex.startsWith('0x') ? sigHex.slice(2) : sigHex
const r = `0x${sig.slice(0, 64)}` as `0x${string}`
const s = `0x${sig.slice(64, 128)}` as `0x${string}`
const v = BigInt(`0x${sig.slice(128, 130)}`)

// 5. Serialize signed tx
const signedTx = serializeTransaction(unsignedTx, { r, s, v })
console.error('signed tx:', signedTx)

// 6. Broadcast
const txHash = await client.request({
  method: 'eth_sendRawTransaction',
  params: [signedTx]
})

console.log(`tx hash: https://sepolia.etherscan.io/${txHash}`)
