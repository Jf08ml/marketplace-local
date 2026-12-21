import { prepareDatabase, requireUrl, runMigrations } from './database.js';

// En un ambiente alojado, ADMIN solo se entrega para la preparación inicial.
if (process.env.DATABASE_URL_ADMIN) await prepareDatabase(requireUrl('DATABASE_URL_ADMIN'));
await runMigrations(requireUrl('DATABASE_URL_OWNER'));
console.log('Migraciones aplicadas.');
