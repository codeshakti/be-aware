import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createApp, validNif } from '../server/app.js'
import { openDb } from '../server/db.js'

process.env.NODE_ENV = 'test'
const db = openDb(':memory:')
const sent = []
const mailer = async (mail) => { sent.push(mail) }
let server, url
before(() => new Promise((ok) => {
  server = createApp(db, { mailer }).listen(0, () => { url = `http://127.0.0.1:${server.address().port}`; ok() })
}))
after(() => { server.close(); db.close() })

async function call(method, path, body, cookie) {
  const r = await fetch(`${url}/api${path}`, {
    method, headers: { 'content-type': 'application/json', ...(cookie && { cookie }) }, body: body && JSON.stringify(body),
  })
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0], data: r.status === 204 ? null : await r.json() }
}
const account = (email, extra = {}) => ({ firstname: 'Ana', lastname: 'Prueba', email, password: 'clave-de-test', confirm_password: 'clave-de-test', ...extra })
const tokenSent = (email) => {
  const mail = [...sent].reverse().find((m) => m.to === email)
  return mail.text.match(/token=([a-f0-9]{64})/)[1]
}
async function verifiedUser(email) {
  const { cookie } = await call('POST', '/users', account(email))
  await call('POST', '/verify', { token: tokenSent(email) })
  return cookie
}

test('las contraseñas se guardan cifradas y nunca salen por la API', async () => {
  const { cookie, status } = await call('POST', '/users', account('ana@example.com'))
  assert.equal(status, 201)
  assert.ok(!db.prepare('SELECT password FROM users').get().password.includes('clave-de-test'))
  assert.ok(!('password' in (await call('GET', '/me', undefined, cookie)).data))
  assert.equal((await call('GET', '/users')).status, 404)
})

test('registro y login validan los datos', async () => {
  assert.equal((await call('POST', '/users', account('ana@example.com'))).status, 409)
  assert.equal((await call('POST', '/users', account('b@example.com', { confirm_password: 'otra-clave' }))).status, 400)
  assert.equal((await call('POST', '/users', account('c@example.com', { password: 'corta', confirm_password: 'corta' }))).status, 400)
  assert.equal((await call('POST', '/session', { email: 'ana@example.com', password: 'mala' })).status, 401)
  assert.equal((await call('POST', '/session', { email: 'ana@example.com', password: 'clave-de-test' })).status, 204)
})

test('registrar una organización exige confirmar el email', async () => {
  const { cookie } = await call('POST', '/users', account('pendiente@example.com'))
  const org = { name: 'ONG pendiente', nif: '12345678Z' }
  assert.equal((await call('POST', '/orgs', org, cookie)).status, 403)
  assert.equal((await call('POST', '/verify', { token: 'x'.repeat(64) })).status, 400)
  assert.equal((await call('POST', '/verify', { token: tokenSent('pendiente@example.com') })).status, 204)
  assert.equal((await call('POST', '/orgs', org, cookie)).status, 201)
  assert.equal((await call('POST', '/verify', { token: tokenSent('pendiente@example.com') })).status, 400)
})

test('solo el propietario gestiona los proyectos de su organización', async () => {
  const a = await verifiedUser('duena@example.com')
  const b = await verifiedUser('otro@example.com')
  const org = (await call('POST', '/orgs', { name: 'ONG Test', nif: '12345678Z' }, a)).data.id
  const project = { name: 'P', description: 'D' }
  assert.equal((await call('POST', `/orgs/${org}/projects`, project)).status, 401)
  assert.equal((await call('POST', `/orgs/${org}/projects`, project, b)).status, 403)
  const id = (await call('POST', `/orgs/${org}/projects`, project, a)).data.id
  assert.equal((await call('GET', `/projects/${id}`)).data.org, 'ONG Test')
  assert.equal((await call('DELETE', `/projects/${id}`, undefined, b)).status, 403)
  assert.equal((await call('DELETE', `/projects/${id}`, undefined, a)).status, 204)
  assert.equal((await call('GET', `/orgs/${org}`, undefined, a)).data.nif, '12345678Z')
  assert.ok(!('nif' in (await call('GET', `/orgs/${org}`)).data))
})

test('valida NIF y URL', async () => {
  assert.ok(validNif('12345678Z') && validNif('X0000000T') && validNif('B12345678'))
  assert.ok(!validNif('12345678A') && !validNif('ABC'))
  const c = await verifiedUser('url@example.com')
  assert.equal((await call('POST', '/orgs', { name: 'X', nif: '12345678Z', website: 'javascript:alert(1)' }, c)).status, 400)
  assert.equal((await call('POST', '/orgs', { name: 'X', nif: '12345678A' }, c)).status, 400)
  assert.equal((await call('POST', '/orgs', { name: 'X', nif: '12345678-z' }, c)).status, 201)
})

test('cerrar sesión invalida la cookie y se limita la fuerza bruta', async () => {
  const c = await verifiedUser('out@example.com')
  await call('DELETE', '/session', undefined, c)
  assert.equal((await call('GET', '/me', undefined, c)).data, null)
  for (let i = 0; i < 5; i++) await call('POST', '/session', { email: 'out@example.com', password: 'x' })
  assert.equal((await call('POST', '/session', { email: 'out@example.com', password: 'x' })).status, 429)
})

test('recuperar contraseña: un solo uso y sin revelar si el email existe', async () => {
  await verifiedUser('reset@example.com')
  assert.equal((await call('POST', '/password-reset', { email: 'reset@example.com' })).status, 204)
  const t = tokenSent('reset@example.com')
  assert.equal((await call('POST', '/password-reset/confirm', { token: t, password: 'nueva-clave-1' })).status, 204)
  assert.equal((await call('POST', '/session', { email: 'reset@example.com', password: 'clave-de-test' })).status, 401)
  assert.equal((await call('POST', '/session', { email: 'reset@example.com', password: 'nueva-clave-1' })).status, 204)
  assert.equal((await call('POST', '/password-reset/confirm', { token: t, password: 'otra-clave-2' })).status, 400)
  assert.equal((await call('POST', '/password-reset', { email: 'nadie@example.com' })).status, 204)
  assert.ok(!sent.some((m) => m.to === 'nadie@example.com'))
})

test('los enlaces caducan', async () => {
  await verifiedUser('caduca@example.com')
  await call('POST', '/password-reset', { email: 'caduca@example.com' })
  const t = tokenSent('caduca@example.com')
  db.prepare('UPDATE tokens SET expires = 0 WHERE user_id = (SELECT id FROM users WHERE email = ?)').run('caduca@example.com')
  assert.equal((await call('POST', '/password-reset/confirm', { token: t, password: 'nueva-clave-3' })).status, 400)
})

test('solo los administradores acceden al panel', async () => {
  const admin = await verifiedUser('admin@example.com')
  const normal = await verifiedUser('normal@example.com')
  assert.equal((await call('GET', '/admin/overview')).status, 401)
  assert.equal((await call('GET', '/admin/overview', undefined, normal)).status, 403)
  db.prepare('UPDATE users SET is_admin = 1 WHERE email = ?').run('admin@example.com')
  const r = await call('GET', '/admin/overview', undefined, admin)
  assert.equal(r.status, 200)
  assert.ok(!JSON.stringify(r.data).includes('"password"'))
  assert.ok(r.data.users.some((u) => u.email === 'normal@example.com'))
})

test('acciones de administración, denuncias y registro de actividad', async () => {
  const admin = (await call('POST', '/session', { email: 'admin@example.com', password: 'clave-de-test' })).cookie
  await verifiedUser('usuario@example.com')
  const userId = db.prepare('SELECT id FROM users WHERE email = ?').get('usuario@example.com').id
  assert.equal((await call('POST', `/admin/users/${userId}/send-reset`, undefined, admin)).status, 204)
  assert.ok(sent.some((m) => m.to === 'usuario@example.com' && m.subject.includes('contraseña')))

  const projectId = db.prepare('SELECT id FROM projects LIMIT 1').get().id
  assert.equal((await call('POST', `/admin/projects/${projectId}/visibility`, { hidden: true }, admin)).status, 204)
  assert.ok(!(await call('GET', '/projects')).data.some((p) => p.id === projectId))
  assert.equal((await call('GET', `/projects/${projectId}`)).status, 404)
  assert.equal((await call('POST', `/admin/projects/${projectId}/visibility`, { hidden: false }, admin)).status, 204)

  assert.equal((await call('POST', `/projects/${projectId}/report`, { reason: 'Contenido engañoso' })).status, 201)
  const report = (await call('GET', '/admin/overview', undefined, admin)).data.reports.find((r) => r.project_id === projectId)
  assert.ok(report)
  assert.equal((await call('POST', `/admin/reports/${report.id}/resolve`, undefined, admin)).status, 204)
  assert.ok(!(await call('GET', '/admin/overview', undefined, admin)).data.reports.some((r) => r.id === report.id))

  await call('POST', '/messages', { name: 'Lector', email: 'lector@example.com', body: 'Hola' })
  const msg = (await call('GET', '/admin/overview', undefined, admin)).data.messages[0]
  assert.equal((await call('DELETE', `/admin/messages/${msg.id}`, undefined, admin)).status, 204)

  const log = (await call('GET', '/admin/overview', undefined, admin)).data.log
  assert.ok(log.length >= 5)
  assert.ok(log.every((l) => l.admin === 'admin@example.com'))
})

test('el campo trampa descarta los mensajes de bots', async () => {
  const count = () => db.prepare('SELECT COUNT(*) AS n FROM messages').get().n
  const before = count()
  assert.equal((await call('POST', '/messages', { name: 'bot', email: 'bot@example.com', body: 'spam', nickname: 'x' })).status, 201)
  assert.equal(count(), before)
})

test('cabeceras de seguridad y sin pistas del servidor', async () => {
  const r = await fetch(`${url}/api/health`)
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/)
  assert.equal(r.headers.get('x-powered-by'), null)
  assert.equal((await r.json()).ok, true)
})
