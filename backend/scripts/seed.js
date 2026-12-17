require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const { Client } = require('pg');

async function seedAdmin() {
  const { DATABASE_URL, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } = process.env;
  const firstName = process.env.SEED_ADMIN_FIRST_NAME || 'Hospital';
  const lastName = process.env.SEED_ADMIN_LAST_NAME || 'Administrator';

  if (!DATABASE_URL || !SEED_ADMIN_EMAIL || !SEED_ADMIN_PASSWORD) {
    throw new Error('Set DATABASE_URL, SEED_ADMIN_EMAIL, and SEED_ADMIN_PASSWORD to seed the administrator.');
  }
  if (SEED_ADMIN_PASSWORD.length < 12 || /replace|change|example|your-/i.test(SEED_ADMIN_PASSWORD)) {
    throw new Error('SEED_ADMIN_PASSWORD must be a unique, non-placeholder value of at least 12 characters.');
  }

  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    const tenant = await client.query(
      `INSERT INTO tenants (name, slug)
       VALUES ($1, 'medicore-demo')
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [process.env.SEED_TENANT_NAME || 'MediCore Demo Hospital']
    );
    if (process.env.ENABLE_DEMO_ACCOUNTS === 'true') {
      const demoPassword = process.env.DEMO_PASSWORD || 'DemoPass123!';
      if (process.env.NODE_ENV === 'production' && !process.env.DEMO_PASSWORD) {
        throw new Error('Set DEMO_PASSWORD before seeding demo accounts in production.');
      }
      if (demoPassword.length < 12) {
        throw new Error('DEMO_PASSWORD must contain at least 12 characters.');
      }

      const demoUsers = [
        ['patient@demo.local', 'patient', 'Demo', 'Patient'],
        ['receptionist@demo.local', 'receptionist', 'Demo', 'Receptionist'],
        ['doctor@demo.local', 'doctor', 'Demo', 'Doctor'],
        ['nurse@demo.local', 'nurse', 'Demo', 'Nurse'],
        ['lab@demo.local', 'laboratory_technician', 'Demo', 'Technician'],
        ['billing@demo.local', 'billing_officer', 'Demo', 'Billing'],
        ['admin@demo.local', 'hospital_administrator', 'Demo', 'Administrator'],
      ];

      const demoHash = await bcrypt.hash(demoPassword, 12);
      for (const [email, role, firstName, lastName] of demoUsers) {
        await client.query(
          `INSERT INTO users (tenant_id, email, password_hash, role, first_name, last_name)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (email) DO UPDATE SET
             tenant_id = EXCLUDED.tenant_id,
             password_hash = EXCLUDED.password_hash,
             role = EXCLUDED.role,
             first_name = EXCLUDED.first_name,
             last_name = EXCLUDED.last_name,
             is_active = true`,
          [tenant.rows[0].id, email, demoHash, role, firstName, lastName]
        );
      }

      const patientUser = await client.query(
        'SELECT id FROM users WHERE tenant_id = $1 AND email = $2',
        [tenant.rows[0].id, 'patient@demo.local']
      );
      await client.query(
        `INSERT INTO patients (tenant_id, user_id, first_name, last_name, email, date_of_birth, gender, created_by)
         VALUES ($1, $2, 'Demo', 'Patient', 'patient@demo.local', '1990-01-01', 'not_specified', $2)
         ON CONFLICT (email) DO UPDATE SET
           tenant_id = EXCLUDED.tenant_id,
           first_name = EXCLUDED.first_name,
           user_id = EXCLUDED.user_id,
           last_name = EXCLUDED.last_name,
           date_of_birth = EXCLUDED.date_of_birth,
           gender = EXCLUDED.gender`,
        [tenant.rows[0].id, patientUser.rows[0].id]
      );
    }

    const passwordHash = await bcrypt.hash(SEED_ADMIN_PASSWORD, 12);
    const result = await client.query(
      `INSERT INTO users (tenant_id, email, password_hash, role, first_name, last_name)
       VALUES ($1, $2, $3, 'hospital_administrator', $4, $5)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [tenant.rows[0].id, SEED_ADMIN_EMAIL.toLowerCase(), passwordHash, firstName, lastName]
    );
    console.log(result.rowCount ? `Created administrator ${SEED_ADMIN_EMAIL}` : `Administrator already exists: ${SEED_ADMIN_EMAIL}`);
  } finally {
    await client.end();
  }
}

seedAdmin().catch((error) => {
  console.error('Admin seed failed:', error.message);
  process.exitCode = 1;
});
