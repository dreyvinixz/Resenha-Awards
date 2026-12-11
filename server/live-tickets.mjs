import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

const cookies = { audience: 'resenha_live_audience', director: 'resenha_live_local_director' }
const maxAge = 8 * 60 * 60

// Tickets carry no user input. The signing scope prevents using a public ticket for the local desk.
export function createLiveTickets(secure) {
  const secret = randomBytes(32)
  const signature = (kind, value) => createHmac('sha256', secret).update(kind + ':' + value).digest('hex')

  function read(req, kind) {
    const name = cookies[kind]
    const match = new RegExp('(?:^|;\\s*)' + name + '=([a-zA-Z0-9_-]{22}\\.\\d{13})\\.([a-f0-9]{64})(?:;|$)').exec(req.headers.cookie || '')
    if (!match) return null
    const [, payload, mac] = match
    const [id, rawExpiry] = payload.split('.')
    const exp = Number(rawExpiry)
    if (exp <= Date.now() || !timingSafeEqual(Buffer.from(mac), Buffer.from(signature(kind, payload)))) return null
    return {
      key: `${kind}:${id}`, exp,
      name: kind === 'director' ? 'Direção local' : `Visitante ${id.slice(0, 5).toUpperCase()}`,
      role: kind === 'director' ? 'Director' : 'Participant',
    }
  }

  function issue(req, res, kind) {
    if (read(req, kind)) return
    const id = randomBytes(16).toString('base64url')
    const value = `${id}.${Date.now() + maxAge * 1000}`
    res.appendHeader('Set-Cookie', `${cookies[kind]}=${value}.${signature(kind, value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`)
  }

  return { read, issue }
}
