require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

async function runMigrations() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Configure it in the repository .env file.');
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const migrationDirectory = path.resolve(__dirname, '../../migrations');

  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    const migrations = fs.readdirSync(migrationDirectory)
      .filter((name) => /^\d+_[\w-]+\.sql$/.test(name))
      .sort();

    for (const version of migrations) {
      const applied = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]);
      if (applied.rowCount) {
        console.log(`Migration already applied: ${version}`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationDirectory, version), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [version]);
        await client.query('COMMIT');
        console.log(`Applied migration: ${version}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    await client.end();
  }
}

runMigrations().catch((error) => {
  console.error('Database migration failed:', error.message);
  process.exitCode = 1;
});
