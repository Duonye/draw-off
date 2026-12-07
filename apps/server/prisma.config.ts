import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Generation/validation work without a database. Database commands require a URL.
  datasource: { url: process.env.DATABASE_URL ?? '' },
})
