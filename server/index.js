import { createApp } from './app.js'
import { openDb } from './db.js'

const port = process.env.PORT ?? 3006
if (!process.env.SMTP_URL) console.warn('Sin SMTP_URL: los emails se guardan en outbox.log y no se envían.')
createApp(openDb(process.env.DB_PATH ?? 'be-aware.db'))
  .listen(port, () => console.log(`Be Aware en http://localhost:${port}`))
