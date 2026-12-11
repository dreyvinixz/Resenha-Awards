import { setTimeout as wait } from 'node:timers/promises'
import { guest, trackedClient } from './harness.mjs'

const url = new URL(process.argv[2] ?? 'http://127.0.0.1:4175')
const count = Number(process.argv[3] ?? 2)
const seconds = Number(process.argv[4] ?? 20)
if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  || !Number.isInteger(count) || count < 1 || count > 32 || !Number.isFinite(seconds) || seconds < 1 || seconds > 120) {
  throw new Error('Use uma URL HTTP local, 1–32 convidados e 1–120 segundos')
}
const clients = []
try {
  for (let i = 0; i < count; i++) {
    const client = trackedClient(url.origin, await guest(url.origin))
    clients.push(client)
    await client.connect()
  }
  console.log(`${clients.length} convidados sem renderização na sala local`)
  await wait(seconds * 1000)
} finally {
  clients.forEach(({ client }) => client.disconnect())
}
