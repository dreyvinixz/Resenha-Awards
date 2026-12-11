import assert from 'node:assert/strict'
import test from 'node:test'
import { poseAt } from './interpolation.ts'
import { replayMovement } from './prediction.ts'
import { createSeats, jumpDuration, move, playerSpeed } from './rules.mjs'

test('interpolates at render time, takes the shorter yaw arc and does not extrapolate stale packets', () => {
  const pose = {}
  const history = [
    { at: 1000, value: ['1', 0, 0, 11000, 3100, 1, 3] },
    { at: 1050, value: ['1', 100, 0, 10900, -3100, 1, 4] },
  ]
  poseAt(history, 1025, pose)
  assert.equal(pose.x, 0.05)
  assert.equal(pose.z, 10.95)
  assert.ok(Math.abs(pose.yaw - Math.PI) < 0.001)
  poseAt(history, 5000, pose)
  assert.equal(pose.x, 0.1)
  assert.equal(pose.z, 10.9)
  poseAt([], 5000, pose)
  assert.equal(pose.visible, false)
})

test('keeps the transition to a chair on its authoritative frame', () => {
  const pose = {}
  const history = [
    { at: 1000, value: ['1', 1950, 0, 6580, 0, 0, 4] },
    { at: 1050, value: ['1', 1950, 470, 7460, 0, 2, 4] },
  ]
  poseAt(history, 1025, pose)
  assert.equal(pose.seated, false)
  assert.equal(pose.y, 0)
  poseAt(history, 1050, pose)
  assert.equal(pose.seated, true)
  assert.equal(pose.y, 0.47)
})

test('renders the authoritative jump arc over the ground and lands even without a fresh packet', () => {
  const rendered = {}
  const start = 1100
  const history = [{ at: 1050, value: ['1', 0, 210, 0, 0, 0, 4, start] }]
  poseAt(history, start - 1, rendered)
  assert.equal(rendered.y, 0.21)
  poseAt(history, start + jumpDuration / 2, rendered)
  assert.ok(Math.abs(rendered.y - 0.91) < 1e-9)
  poseAt(history, start + jumpDuration, rendered)
  assert.equal(rendered.y, 0.21)
})

test('shared movement limits diagonals and blocks the wall independently of FPS', () => {
  const a = [0, 0, 11.3]
  const b = [...a]
  const seats = createSeats()
  for (let frame = 0; frame < 60; frame++) move(a, { forward: -1, strafe: 1, yaw: 0 }, 1 / 60, seats)
  for (let frame = 0; frame < 20; frame++) move(b, { forward: -1, strafe: 1, yaw: 0 }, 1 / 20, seats)
  assert.ok(Math.abs(Math.hypot(a[0], a[2] - 11.3) - playerSpeed) < 1e-8)
  assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) < 1e-8)
  move(b, { forward: -1, strafe: 0, yaw: 0 }, 10, seats)
  assert.ok(b[2] <= 15.35 && b[2] > 15.28)
})

test('analog input preserves intermediate headings and walking speed', () => {
  const actor = [0, 0, 11.3]
  move(actor, { forward: 0.5, strafe: 0.25, yaw: 0 }, 0.4, createSeats())
  assert.ok(Math.abs(actor[0] - playerSpeed * 0.4 * 0.25) < 1e-9)
  assert.ok(Math.abs(actor[2] - (11.3 - playerSpeed * 0.4 * 0.5)) < 1e-9)
})

test('replays unacknowledged movement, including direction changes and stopping', () => {
  const actor = [0, 0, 11.3]
  const forward = { at: 100, forward: 1, strafe: 0, yaw: 0 }
  const right = { at: 200, forward: 0, strafe: 1, yaw: 0 }
  const stop = { at: 250, forward: 0, strafe: 0, yaw: 0 }
  replayMovement(actor, forward, [forward, right], stop, 300, createSeats(), false, false)
  assert.ok(Math.abs(actor[0] - playerSpeed * 0.05) < 1e-9)
  assert.ok(Math.abs(actor[2] - (11.3 - playerSpeed * 0.1)) < 1e-9)
})
