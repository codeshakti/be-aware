// Uso: node reset-password.js email@ejemplo.com nueva-contraseña
import { randomBytes, scryptSync } from 'node:crypto'
import { openDb } from './server/db.js'

const [email, password] = process.argv.slice(2)
if (!email || !password || password.length < 8) {
  console.error('Uso: node reset-password.js <email> <contraseña de 8 caracteres o más>')
  process.exit(1)
}
const db = openDb(process.env.DB_PATH ?? 'be-aware.db')
const salt = randomBytes(16).toString('hex')
const user = db.prepare('UPDATE users SET password = ? WHERE email = ? RETURNING id')
  .get(`${salt}:${scryptSync(password, salt, 64).toString('hex')}`, email.toLowerCase())
if (user) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id)
console.log(user ? 'Contraseña cambiada' : 'No existe ningún usuario con ese email')
