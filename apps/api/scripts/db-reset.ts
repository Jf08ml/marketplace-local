import { recreateDatabase, requireUrl, runMigrations } from './database.js';

await recreateDatabase(requireUrl('DATABASE_URL_ADMIN'));
await runMigrations(requireUrl('DATABASE_URL_OWNER'));
console.log('Base local recreada.');
