import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { io } from 'socket.io-client'
import { liveSocketPath, scheduleTicks } from '../../src/live/multiplayer/rules.mjs'
import { discordCookie, eventually, guest, startServer, testDirector, trackedClient } from './harness.mjs'

const server = await startServer()
const viewers = []
const director = io(server.base, {
  transports: ['websocket'], path: liveSocketPath, autoConnect: false,
  auth: { mode: 'control' }, extraHeaders: { Cookie: discordCookie(testDirector) },
})
const sum = key => viewers.reduce((total, client) => total + client.network[key], 0)
const round = n => Number(n.toFixed(2))
const sample = values => ({ mean: round(values.reduce((a, b) => a + b, 0) / values.length),
  p95: round(values.toSorted((a, b) => a - b)[Math.ceil(values.length * .95) - 1]) })
const keys = ['received', 'sent', 'receivedBytes', 'sentBytes']
let stop
try {
  let desk
  director.on('show:welcome', value => { desk = value.desk })
  director.on('show:desk', value => { desk = value })
  const welcome = once(director, 'show:welcome')
  director.connect()
  await welcome
  const logs = new Map()
  await Promise.all(Array.from({ length: 32 }, async () => {
    const client = trackedClient(server.base, await guest(server.base))
    viewers.push(client)
    client.client.on('room:show', program => {
      const group = logs.get(program.version) ?? []
      group.push({ at: Date.now(), start: program.startsAt })
      logs.set(program.version, group)
    })
    await client.connect()
  }))
  await eventually(() => viewers.every(viewer => viewer.read.roster.people.length === 32), 'O roster não chegou em todos os clientes')
  let tick = 0
  stop = scheduleTicks(20, () => {
    const section = Math.floor(tick++ / 24) % 4
    viewers.forEach((client, index) => client.input(1, 0, (index % 2 ? -1 : 1) * section * 0.35))
  })
  await wait(600)
  const baseline = await server.measure()
  const first = keys.map(sum)
  const rtt = []
  const commands = [
    { action: 'take', cueId: 'opening' },
    { action: 'media', channel: 'video', op: 'seek', value: 2.5 },
    { action: 'media', channel: 'video', op: 'pause' },
    { action: 'take', cueId: 'reveal' },
    { action: 'effect', kind: 'confetti', duration: 3000 },
  ]
  for (const request of commands) {
    assert.equal((await director.timeout(1800).emitWithAck('show:command', {
      ...request, id: randomUUID(), revision: desk.revision,
    })).ok, true)
    await wait(580)
    const version = desk.program.version
    await eventually(() => (
      viewers.every(viewer => viewer.read.presentation.version === version) && logs.get(version)?.length === 32
    ), 'Clientes divergiram na revisão do Program')
    await Promise.all(viewers.map(async viewer => rtt.push(await viewer.rtt())))
    await wait(1450)
  }
  const end = await server.measure()
  const seconds = (end.at - baseline.at) / 1000
  const rates = Object.fromEntries(keys.map((key, index) => [key, round((sum(key) - first[index]) / seconds)]))
  const result = {
    simulatedViewers: viewers.length, graphicalViewers: 0, directorSockets: 1,
    seconds: round(seconds), commands: commands.length, rates, rttMs: sample(rtt),
    programArrivalMs: sample([...logs.values()].flat().map(item => item.at - item.start)),
    programDeliverySpreadMs: sample([...logs.values()].map(group => Math.max(...group.map(x => x.at)) - Math.min(...group.map(x => x.at)))),
    cpuOneCorePercent: round((end.cpu.user - baseline.cpu.user + end.cpu.system - baseline.cpu.system) / (seconds * 10000)),
    rssMiB: round(end.rss / 1048576),
  }
  console.log(JSON.stringify(result, null, 2))
  if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(result, null, 2))
} finally {
  stop?.()
  director.disconnect()
  viewers.forEach(viewer => viewer.client.disconnect())
  await server.close()
}
