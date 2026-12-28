import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createMailer } from './mail.js'

const HOUR = 3600 * 1000
const WEEK = 7 * 24 * HOUR
const dist = fileURLToPath(new URL('../dist', import.meta.url))
const sha = (value) => createHash('sha256').update(value).digest('hex')
const random = () => randomBytes(32).toString('hex')

const hash = (password, salt = randomBytes(16).toString('hex')) =>
  `${salt}:${scryptSync(password, salt, 64).toString('hex')}`
const matches = (password, stored) =>
  timingSafeEqual(Buffer.from(hash(password, stored.split(':')[0])), Buffer.from(stored))

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

const LETTERS = 'TRWAGMYFPDXBNJZSQVHLCKE'
// Comprueba el formato y la letra de control de DNI/NIE. Los CIF solo se revisan por formato.
export function validNif(value) {
  if (/^\d{8}[A-Z]$/.test(value)) return LETTERS[Number(value.slice(0, 8)) % 23] === value[8]
  if (/^[XYZ]\d{7}[A-Z]$/.test(value)) return LETTERS[Number(`${'XYZ'.indexOf(value[0])}${value.slice(1, 8)}`) % 23] === value[8]
  return /^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(value)
}

function read(body, spec) {
  const out = {}
  for (const [key, { required = false, max = 200 }] of Object.entries(spec)) {
    const value = body?.[key] ?? ''
    if (typeof value !== 'string' || value.length > max) throw new HttpError(400, `Campo no válido: ${key}`)
    out[key] = value.trim()
    if (required && !out[key]) throw new HttpError(400, `Falta el campo: ${key}`)
  }
  for (const key of ['website', 'image']) {
    if (out[key] && !/^https?:\/\//i.test(out[key])) throw new HttpError(400, 'Las URL deben empezar por http:// o https://')
  }
  if (out.email !== undefined) {
    out.email = out.email.toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(out.email)) throw new HttpError(400, 'Email no válido')
  }
  return out
}

function checkPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) {
    throw new HttpError(400, 'La contraseña necesita entre 8 y 200 caracteres')
  }
  return password
}

export function createApp(db, { mailer = createMailer() } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)
  app.use(helmet({
    contentSecurityPolicy: {
      directives: { defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'https:'], upgradeInsecureRequests: null },
    },
  }))
  app.use(express.json({ limit: '20kb' }))

  // En tests no se limita para poder crear muchas cuentas seguidas
  const limit = (max, windowMs = 15 * 60 * 1000) => process.env.NODE_ENV === 'test'
    ? (req, res, next) => next()
    : rateLimit({ windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
        message: { error: 'Demasiadas peticiones. Espera unos minutos y vuelve a intentarlo.' } })
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

  const one = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const token = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie ?? '')?.[1]
  const currentUser = (req) => {
    const row = token(req) && one(
      `SELECT u.id, u.firstname, u.lastname, u.email, u.country, u.verified, u.is_admin
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?`,
      sha(token(req)), Date.now())
    return row && { ...row, verified: !!row.verified, is_admin: !!row.is_admin }
  }
  const auth = (req, res, next) => {
    req.user = currentUser(req)
    if (!req.user) throw new HttpError(401, 'Inicia sesión para continuar')
    next()
  }
  const admin = (req, res, next) => {
    req.user = currentUser(req)
    if (!req.user) throw new HttpError(401, 'Inicia sesión para continuar')
    if (!req.user.is_admin) throw new HttpError(403, 'Solo para administradores')
    next()
  }
  const audit = (req, action, target) =>
    run('INSERT INTO admin_log (admin_id, action, target) VALUES (?,?,?)', req.user.id, action, String(target))
  const startSession = (res, userId) => {
    const value = random()
    run('DELETE FROM sessions WHERE expires < ?', Date.now())
    run('INSERT INTO sessions VALUES (?,?,?)', sha(value), userId, Date.now() + WEEK)
    res.cookie('sid', value, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: WEEK })
  }
  const attempts = new Map()

  // Tokens de un solo uso (confirmar email, restablecer contraseña). Se guardan con hash.
  const issue = (userId, purpose, hours) => {
    const value = random()
    run('DELETE FROM tokens WHERE user_id = ? AND purpose = ?', userId, purpose)
    run('INSERT INTO tokens (hash, user_id, purpose, expires) VALUES (?,?,?,?)', sha(value), userId, purpose, Date.now() + hours * HOUR)
    return value
  }
  const findToken = (value, purpose) => {
    const row = typeof value === 'string' && value.length === 64 && one(
      'SELECT user_id FROM tokens WHERE hash = ? AND purpose = ? AND used = 0 AND expires > ?',
      sha(value), purpose, Date.now())
    if (!row) throw new HttpError(400, 'El enlace no es válido o ha caducado')
    return row.user_id
  }
  const consume = (value) => run('UPDATE tokens SET used = 1 WHERE hash = ?', sha(value))
  const link = (path) => `${process.env.APP_URL ?? 'http://localhost:3006'}${path}`
  const sendVerification = (user) => {
    const t = issue(user.id, 'verify', 48)
    return mailer({
      to: user.email,
      subject: 'Confirma tu email en Be Aware',
      text: `Hola ${user.firstname}:\n\nConfirma tu cuenta en este enlace (válido 48 horas):\n${link(`/verificar?token=${t}`)}\n\nSi no has creado esta cuenta, ignora este mensaje.`,
    })
  }
  const sendReset = (user) => {
    const t = issue(user.id, 'reset', 1)
    return mailer({
      to: user.email,
      subject: 'Recupera tu contraseña de Be Aware',
      text: `Usa este enlace para elegir una contraseña nueva (válido 1 hora):\n${link(`/nueva-contrasena?token=${t}`)}\n\nSi no lo has pedido tú, ignora este mensaje: tu contraseña no cambiará.`,
    })
  }

  app.get('/api/health', (req, res) => res.json({ ok: true }))

  app.post('/api/users', limit(20), wrap(async (req, res) => {
    const u = read(req.body, {
      firstname: { required: true }, lastname: { required: true }, email: { required: true }, country: {},
    })
    const { password, confirm_password } = req.body
    checkPassword(password)
    if (password !== confirm_password) throw new HttpError(400, 'Las contraseñas no coinciden')
    if (one('SELECT 1 FROM users WHERE email = ?', u.email)) throw new HttpError(409, 'Ese email ya está registrado')
    const { lastInsertRowid } = run('INSERT INTO users(firstname, lastname, email, country, password) VALUES (?,?,?,?,?)',
      u.firstname, u.lastname, u.email, u.country, hash(password))
    const id = Number(lastInsertRowid)
    startSession(res, id)
    await sendVerification({ id, firstname: u.firstname, email: u.email })
      .catch((e) => console.error('No se pudo enviar el email de confirmación:', e.message))
    res.status(201).json({ id })
  }))

  app.post('/api/session', limit(30), (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase()
    const key = `${req.ip}|${email}`
    const a = attempts.get(key)
    if (a && a.count >= 5 && a.until > Date.now()) throw new HttpError(429, 'Demasiados intentos. Espera 15 minutos')
    const user = one('SELECT id, password FROM users WHERE email = ?', email)
    if (!user || !matches(String(req.body?.password ?? '').slice(0, 200), user.password)) {
      attempts.set(key, { count: a && a.until > Date.now() ? a.count + 1 : 1, until: Date.now() + 15 * 60000 })
      throw new HttpError(401, 'Email o contraseña incorrectos')
    }
    attempts.delete(key)
    startSession(res, user.id)
    res.status(204).end()
  })

  app.delete('/api/session', (req, res) => {
    if (token(req)) run('DELETE FROM sessions WHERE token = ?', sha(token(req)))
    res.clearCookie('sid').status(204).end()
  })

  app.get('/api/me', (req, res) => {
    const user = currentUser(req)
    if (!user) return res.json(null)
    res.json({ ...user, orgs: all('SELECT id, name FROM orgs WHERE owner_id = ?', user.id) })
  })

  app.post('/api/verify/resend', limit(5), auth, wrap(async (req, res) => {
    if (!req.user.verified) {
      await sendVerification({ id: req.user.id, firstname: req.user.firstname, email: req.user.email })
        .catch((e) => console.error('No se pudo enviar el email de confirmación:', e.message))
    }
    res.status(204).end()
  }))

  app.post('/api/verify', limit(20), (req, res) => {
    const userId = findToken(req.body?.token, 'verify')
    run('UPDATE users SET verified = 1 WHERE id = ?', userId)
    consume(req.body.token)
    res.status(204).end()
  })

  app.post('/api/password-reset', limit(10), wrap(async (req, res) => {
    const { email } = read(req.body, { email: { required: true } })
    const user = one('SELECT id, firstname, email FROM users WHERE email = ?', email)
    // Siempre 204: no revela si el email está registrado
    if (user) await sendReset(user).catch((e) => console.error('No se pudo enviar el email:', e.message))
    res.status(204).end()
  }))

  app.post('/api/password-reset/confirm', limit(10), (req, res) => {
    const password = checkPassword(req.body?.password)
    const userId = findToken(req.body?.token, 'reset')
    run('UPDATE users SET password = ?, verified = 1 WHERE id = ?', hash(password), userId)
    consume(req.body.token)
    run('DELETE FROM sessions WHERE user_id = ?', userId)
    res.status(204).end()
  })

  const projectSql = 'SELECT p.*, o.name AS org FROM projects p JOIN orgs o ON o.id = p.org_id'
  app.get('/api/projects', (req, res) => res.json(all(`${projectSql} WHERE p.hidden = 0 ORDER BY p.id DESC`)))
  app.get('/api/projects/:id', (req, res) => {
    const project = one(`${projectSql} WHERE p.id = ? AND p.hidden = 0`, req.params.id)
    if (!project) throw new HttpError(404, 'Proyecto no encontrado')
    res.json(project)
  })
  app.post('/api/projects/:id/report', limit(10), (req, res) => {
    const project = one('SELECT id FROM projects WHERE id = ? AND hidden = 0', req.params.id)
    if (!project) throw new HttpError(404, 'Proyecto no encontrado')
    const { reason } = read(req.body, { reason: { required: true, max: 500 } })
    run('INSERT INTO reports (project_id, reason) VALUES (?,?)', project.id, reason)
    res.status(201).json({ ok: true })
  })

  const findOrg = (id) => {
    const org = one('SELECT * FROM orgs WHERE id = ?', id)
    if (!org) throw new HttpError(404, 'Organización no encontrada')
    return org
  }
  app.get('/api/orgs', (req, res) => res.json(all('SELECT id, name, country, website, description FROM orgs ORDER BY name')))
  app.get('/api/orgs/:id', (req, res) => {
    const { owner_id, nif, ...org } = findOrg(req.params.id)
    const mine = owner_id !== null && currentUser(req)?.id === owner_id
    res.json({ ...org, ...(mine && { nif }), mine, projects: all(`${projectSql} WHERE o.id = ? AND p.hidden = 0`, org.id) })
  })
  app.post('/api/orgs', auth, (req, res) => {
    if (!req.user.verified) throw new HttpError(403, 'Confirma tu email antes de registrar una organización')
    const o = read(req.body, {
      name: { required: true }, nif: { required: true, max: 20 }, website: {}, country: {}, description: { max: 2000 },
    })
    o.nif = o.nif.replace(/[\s-]/g, '').toUpperCase()
    if (!validNif(o.nif)) throw new HttpError(400, 'El NIF no tiene un formato válido')
    const { lastInsertRowid } = run('INSERT INTO orgs(owner_id, name, nif, website, country, description) VALUES (?,?,?,?,?,?)',
      req.user.id, o.name, o.nif, o.website, o.country, o.description)
    res.status(201).json({ id: Number(lastInsertRowid) })
  })

  const owned = (orgId, user) => {
    if (findOrg(orgId).owner_id !== user.id) throw new HttpError(403, 'No administras esta organización')
  }
  app.post('/api/orgs/:id/projects', auth, (req, res) => {
    owned(req.params.id, req.user)
    const p = read(req.body, {
      name: { required: true }, description: { required: true, max: 2000 },
      country: {}, city: {}, website: {}, image: { max: 500 },
    })
    const { lastInsertRowid } = run('INSERT INTO projects(org_id, name, description, country, city, website, image) VALUES (?,?,?,?,?,?,?)',
      req.params.id, p.name, p.description, p.country, p.city, p.website, p.image)
    res.status(201).json({ id: Number(lastInsertRowid) })
  })
  app.delete('/api/projects/:id', auth, (req, res) => {
    const project = one('SELECT org_id FROM projects WHERE id = ?', req.params.id)
    if (!project) throw new HttpError(404, 'Proyecto no encontrado')
    owned(project.org_id, req.user)
    run('DELETE FROM projects WHERE id = ?', req.params.id)
    res.status(204).end()
  })

  app.post('/api/messages', limit(5), (req, res) => {
    // Campo trampa: las personas no lo ven; si un bot lo rellena, se descarta sin error
    if (req.body?.nickname) return res.status(201).json({ ok: true })
    const m = read(req.body, { name: { required: true }, email: { required: true }, body: { required: true, max: 1000 } })
    run('INSERT INTO messages(name, email, body) VALUES (?,?,?)', m.name, m.email, m.body)
    res.status(201).json({ ok: true })
  })

  // Panel de administración: solo lectura de datos sin contraseñas, y acciones que quedan registradas
  app.get('/api/admin/overview', admin, (req, res) => {
    res.json({
      users: all('SELECT id, firstname, lastname, email, country, verified, is_admin FROM users ORDER BY id DESC')
        .map((u) => ({ ...u, verified: !!u.verified, is_admin: !!u.is_admin })),
      orgs: all('SELECT o.id, o.name, o.nif, o.website, o.country, u.email AS owner FROM orgs o LEFT JOIN users u ON u.id = o.owner_id ORDER BY o.id DESC'),
      projects: all(`${projectSql} ORDER BY p.id DESC`),
      messages: all('SELECT id, name, email, body, created FROM messages ORDER BY id DESC'),
      reports: all(`SELECT r.id, r.reason, r.created, r.project_id, p.name AS project
                    FROM reports r JOIN projects p ON p.id = r.project_id WHERE r.resolved = 0 ORDER BY r.id DESC`),
      log: all(`SELECT l.id, l.action, l.target, l.created, u.email AS admin
                FROM admin_log l LEFT JOIN users u ON u.id = l.admin_id ORDER BY l.id DESC LIMIT 50`),
    })
  })
  app.post('/api/admin/users/:id/send-reset', admin, wrap(async (req, res) => {
    const user = one('SELECT id, firstname, email FROM users WHERE id = ?', req.params.id)
    if (!user) throw new HttpError(404, 'Usuario no encontrado')
    await sendReset(user)
    audit(req, 'enviar enlace de restablecimiento', `usuario ${user.id}`)
    res.status(204).end()
  }))
  app.post('/api/admin/projects/:id/visibility', admin, (req, res) => {
    const hidden = req.body?.hidden === true ? 1 : 0
    if (run('UPDATE projects SET hidden = ? WHERE id = ?', hidden, req.params.id).changes === 0) {
      throw new HttpError(404, 'Proyecto no encontrado')
    }
    audit(req, hidden ? 'ocultar proyecto' : 'mostrar proyecto', `proyecto ${req.params.id}`)
    res.status(204).end()
  })
  app.delete('/api/admin/projects/:id', admin, (req, res) => {
    if (run('DELETE FROM projects WHERE id = ?', req.params.id).changes === 0) throw new HttpError(404, 'Proyecto no encontrado')
    audit(req, 'borrar proyecto', `proyecto ${req.params.id}`)
    res.status(204).end()
  })
  app.post('/api/admin/reports/:id/resolve', admin, (req, res) => {
    if (run('UPDATE reports SET resolved = 1 WHERE id = ?', req.params.id).changes === 0) throw new HttpError(404, 'Denuncia no encontrada')
    audit(req, 'resolver denuncia', `denuncia ${req.params.id}`)
    res.status(204).end()
  })
  app.delete('/api/admin/messages/:id', admin, (req, res) => {
    if (run('DELETE FROM messages WHERE id = ?', req.params.id).changes === 0) throw new HttpError(404, 'Mensaje no encontrado')
    audit(req, 'borrar mensaje', `mensaje ${req.params.id}`)
    res.status(204).end()
  })

  app.use('/api', () => { throw new HttpError(404, 'Ruta no encontrada') })
  if (existsSync(dist)) {
    app.use(express.static(dist))
    app.get('*', (req, res) => res.sendFile('index.html', { root: dist }))
  }
  app.use((err, req, res, next) => {
    const status = err.status ?? err.statusCode ?? 500
    if (status >= 500) console.error(err)
    res.status(status).json({ error: status >= 500 ? 'Error interno' : err.message })
  })
  return app
}
