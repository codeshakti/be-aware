// Uso: node backup.js  →  crea backups/be-aware-FECHA.db (copia consistente aunque la web esté en marcha)
import { mkdirSync } from 'node:fs'
import { openDb } from './server/db.js'

mkdirSync('backups', { recursive: true })
const file = `backups/be-aware-${new Date().toISOString().replace(/[:.]/g, '-')}.db`
openDb(process.env.DB_PATH ?? 'be-aware.db').exec(`VACUUM INTO '${file}'`)
console.log('Copia creada en', file)
