// Uso: node make-admin.js email@ejemplo.com
// Único punto para dar acceso de administrador: no existe forma de hacerlo desde la web.
import { openDb } from './server/db.js'

const email = process.argv[2]?.trim().toLowerCase()
if (!email) {
  console.error('Uso: node make-admin.js <email>')
  process.exit(1)
}
const db = openDb(process.env.DB_PATH ?? 'be-aware.db')
const user = db.prepare('UPDATE users SET is_admin = 1, verified = 1 WHERE email = ? RETURNING id').get(email)
console.log(user ? 'Administrador activado' : 'No existe ningún usuario con ese email')
