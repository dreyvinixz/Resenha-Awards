import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { setTimeout as wait } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import { scheduleTicks } from '../../src/live/multiplayer/rules.mjs'
import { guest, startServer, trackedClient, eventually } from './harness.mjs'

const round = number => Number(number.toFixed(2))
const p95 = values => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * 0.95) - 1]
}
const total = clients => clients.reduce((out, { network }) => {
  for (const key of Object.keys(out)) out[key] += network[key]
  return out
}, { received: 0, sent: 0, receivedBytes: 0, sentBytes: 0 })

async function measure(count, duration = 10000) {
  const server = await startServer()
  const clients = []
  try {
    await Promise.all(Array.from({ length: count }, async () => {
      const connected = trackedClient(server.base, await guest(server.base))
      clients.push(connected)
      await connected.connect()
    }))
    await eventually(() => clients.every(client => client.read.roster.people.length === count), 'Contagem de presença inconsistente')
    const rtts = []
    const receive = () => Promise.all(clients.map(async client => rtts.push(await client.rtt())))
    let step = 0
    const stopMovement = scheduleTicks(20, () => {
      const direction = Math.floor(step++ / 24) % 4
      clients.forEach((client, index) => client.input(direction % 2 ? 0 : 1, direction % 2 ? 1 : 0, (index % 2 ? 1 : -1) * direction * 0.45))
    })
    try {
      await wait(1250)
      const start = await server.measure()
      const before = total(clients)
      for (let sample = 0; sample < duration / 1000; sample++) { await receive(); await wait(1000) }
      const end = await server.measure()
      const after = total(clients)
      const seconds = (end.at - start.at) / 1000
      const rate = key => round((after[key] - before[key]) / seconds)
      assert.equal(clients.filter(client => client.client.connected).length, count)
      assert.ok(clients.every(client => client.read.frame.poses.length === count))
      return {
        clients: count, seconds: round(seconds),
        rttMeanMs: round(rtts.reduce((a, b) => a + b, 0) / rtts.length), rttP95Ms: round(p95(rtts)),
        inboundMessagesPerSecond: rate('sent'), outboundMessagesPerSecond: rate('received'),
        inboundBytesPerSecond: rate('sentBytes'), outboundBytesPerSecond: rate('receivedBytes'),
        cpuOneCorePercent: round((end.cpu.user + end.cpu.system - start.cpu.user - start.cpu.system) / (seconds * 10000)),
        rssMiB: round(end.rss / (1024 * 1024)),
      }
    } finally { stopMovement() }
  } finally {
    clients.forEach(({ client }) => client.disconnect())
    await server.close()
  }
}

async function impaired() {
  const server = await startServer()
  const clients = []
  try {
    for (let index = 0; index < 4; index++) {
      const client = trackedClient(server.base, await guest(server.base))
      clients.push(client)
      await client.connect()
    }
    const observers = clients.slice(1)
    const results = []
    for (const rttMs of [50, 100, 200]) {
      let dropped = 0
      let delivered = 0
      const sent = new Map()
      const received = []
      const sender = clients[0]
      const samples = []
      for (let index = 0; index < 48; index++) {
        const first = performance.now()
        if (index % 10 === 3) dropped++
        else {
          await wait(rttMs / 2)
          sender.input(1, 0, Math.PI / 2)
          const seq = sender.read.seq
          sent.set(seq, first)
          delivered++
          await eventually(() => observers.every(other => other.read.frame.poses.some(
            pose => pose[0] === sender.read.welcome.self && pose[6] >= seq)), 'Atualização não chegou sob atraso')
          await wait(rttMs / 2)
          received.push(seq)
          samples.push(performance.now() - sent.get(seq))
        }
        await wait(23)
      }
      sender.input(0, 0, 0)
      assert.equal(received.length, delivered)
      assert.ok(clients.every(client => client.client.connected))
      results.push({ simulatedRttMs: rttMs, dropped, delivered, observedUpdateP95Ms: round(p95(samples)) })
    }
    return results
  } finally {
    clients.forEach(({client}) => client.disconnect())
    await server.close()
  }
}

const results = { load: [], impairment: [] }
for (const count of [8, 16, 32]) {
  const data = await measure(count)
  console.log(JSON.stringify(data))
  results.load.push(data)
}
results.impairment = await impaired()
console.log(JSON.stringify(results.impairment))
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(results, null, 2))
