import './setup-env.js';
import { recreateDatabase, requireUrl, runMigrations } from '../scripts/database.js';
import { setupLocalStorage } from '../scripts/storage.js';

export default async function setup(): Promise<void> {
  await setupLocalStorage();
  await recreateDatabase(requireUrl('DATABASE_URL_ADMIN'));
  const owner = requireUrl('DATABASE_URL_OWNER');
  await runMigrations(owner);
  // Repetirlas no debe fallar ni cambiar nada.
  await runMigrations(owner);
}
