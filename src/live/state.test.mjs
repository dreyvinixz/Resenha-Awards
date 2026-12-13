import assert from 'node:assert/strict'
import test from 'node:test'
import { cameras, floorHeight, qualities, seating, slides } from './configuration.ts'
import { applySeatCommand, applyShowCommand, createLiveStore, createSeats, nearestSeat, walkable } from './state.ts'
import { hasBackgroundSpectator } from './multiplayer/rules.mjs'

test('creates 32 uniquely identified seats and accepts a different layout', () => {
  const seats = createSeats()
  assert.equal(seats.length, 32)
  assert.equal(new Set(seats.map(seat => seat.id)).size, 32)
  assert.deepEqual(seats[0], {
    id: 'A-1', row: 'A', number: 1, position: [-6.09, 0, 0.8], yaw: 0,
    anchor: [-6.09, 0.47, 0.7100000000000001], exit: [-6.09, 0, -0.16999999999999993], occupant: null,
  })
  assert.equal(createSeats({ ...seating, rows: 2, perSide: 3 }).length, 12)
})

test('finds available seats within reach and keeps exit positions walkable', () => {
  const seats = createSeats()
  for (const seat of seats) {
    const [x, y, z] = seat.exit
    assert.equal(nearestSeat(seats, x, z)?.id, hasBackgroundSpectator(seat.id) ? undefined : seat.id)
    assert.equal(walkable(x, z, y, seats), true)
    assert.equal(walkable(seat.position[0], seat.position[2], y, seats), false)
  }
  assert.equal(nearestSeat(seats, 0, 11.3), undefined)
})

test('keep both front rows for participants and fill both rear rows with the background audience', () => {
  const seats = createSeats()
  assert.equal(seats.filter(seat => ['A', 'B'].includes(seat.row) && !hasBackgroundSpectator(seat.id)).length, 16)
  assert.deepEqual(seats.filter(seat => hasBackgroundSpectator(seat.id)).map(seat => seat.id),
    seats.filter(seat => ['C', 'D'].includes(seat.row)).map(seat => seat.id))
  const reserved = seats.find(seat => hasBackgroundSpectator(seat.id))
  assert.equal(applySeatCommand(seats, { type: 'sit', seatId: reserved.id, participantId: 'p1' }, reserved.exit), seats)
})

test('validates occupancy, reach, duplicate claims and release ownership', () => {
  const seats = createSeats()
  const [first, second] = seats
  const request = { type: 'sit', seatId: first.id, participantId: 'p1' }
  assert.equal(applySeatCommand(seats, request, [0, 0, 0]), seats)
  assert.equal(applySeatCommand(seats, request, [first.exit[0], 1, first.exit[2]]), seats)
  assert.equal(applySeatCommand(seats, { ...request, seatId: 'unknown' }, first.exit), seats)
  const occupied = applySeatCommand(seats, request, first.exit)
  assert.equal(seats[0].occupant, null)
  assert.equal(occupied[0].occupant, 'p1')
  assert.equal(nearestSeat(occupied, first.exit[0], first.exit[2]), undefined)
  assert.equal(applySeatCommand(occupied, { ...request, participantId: 'p2' }, first.exit), occupied)
  assert.equal(applySeatCommand(occupied, { ...request, seatId: second.id }, second.exit), occupied)
  assert.equal(applySeatCommand(occupied, { ...request, type: 'stand', participantId: 'p2' }, first.anchor), occupied)
  assert.equal(applySeatCommand(occupied, { ...request, type: 'stand' }, first.anchor)[0].occupant, null)
})

test('walkable stage rises one step at a time and walls block player movement', () => {
  const seats = createSeats()
  assert.equal(walkable(14, 0, 0, seats), false)
  assert.equal(walkable(0, 16, 0, seats), false)
  assert.equal(walkable(0, -14, 1.05, seats), false)
  let elevation = 0
  for (const z of [-4.7, -5.1, -5.5, -6, -6.4]) {
    assert.equal(walkable(0, z, elevation, seats), true)
    assert.ok(floorHeight(0, z) > elevation)
    elevation = floorHeight(0, z)
  }
  assert.equal(elevation, 1.05)
  assert.equal(walkable(10, -7, 0, seats), false)
})

test('presentation accepts supported cues and rejects malformed values', () => {
  const { show } = createLiveStore().getState()
  for (const [type, choices] of [['camera', cameras], ['slide', slides], ['quality', qualities]]) {
    for (const value of Object.keys(choices)) assert.equal(applyShowCommand(show, { type, value })[type], value)
    assert.equal(applyShowCommand(show, { type, value: 'invalid' }), show)
  }
  assert.deepEqual(applyShowCommand(show, { type: 'effects', value: false }), { ...show, effects: false })
  assert.equal(applyShowCommand(show, { type: 'effects', value: 'false' }), show)
  assert.equal(applyShowCommand(show, { type: 'unknown', value: null }), show)
  assert.equal(show.slide, 'logo')
  assert.equal(show.camera, 'official')
  for (const value of ['overview', 'stage', 'screen']) {
    assert.equal(applyShowCommand(show, { type: 'camera', value }), show)
  }
})
