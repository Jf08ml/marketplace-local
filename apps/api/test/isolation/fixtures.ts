import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { requireUrl } from '../../scripts/database.js';

/** Conexión de app_owner: solo prepara datos y comprueba resultados. */
export const owner = new pg.Pool({
  connectionString: requireUrl('DATABASE_URL_OWNER').href,
  max: 2,
});

export async function createUser(status = 'ACTIVE'): Promise<string> {
  const id = randomUUID();
  await owner.query('insert into users (id, email, status) values ($1, $2, $3)', [
    id,
    `${id}@example.test`,
    status,
  ]);
  await owner.query('insert into user_profiles (user_id, full_name) values ($1, $2)', [
    id,
    'Prueba',
  ]);
  return id;
}

export async function createOrganization(): Promise<string> {
  const { rows } = await owner.query(
    "insert into organizations (name, type) values ('Prueba', 'COMPANY') returning id",
  );
  return rows[0].id;
}

export async function addMember(orgId: string, userId: string, role: string): Promise<void> {
  await owner.query(
    `insert into memberships (organization_id, user_id, role_id)
     select $1, $2, id from roles where code = $3`,
    [orgId, userId, role],
  );
}

export async function createJob(orgId: string | null, status: string, subjectId?: string) {
  const { rows } = await owner.query(
    `insert into jobs (type, organization_id, status, subject_type, subject_id)
     values ('test.run', $1, $2, $3, $4) returning id`,
    [orgId, status, subjectId ? 'MEDIA' : null, subjectId ?? null],
  );
  return rows[0].id as string;
}
