import { existsSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { migrationsGlob, postgresConnection } from './database.config';

// Used by the TypeORM CLI (npm run migration:*), which runs the .ts sources
// outside Nest, so it loads backend/.env itself
const envFile = join(__dirname, '..', '..', '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export default new DataSource({
  ...postgresConnection((key) => process.env[key]),
  entities: [join(__dirname, '..', 'modules', '**', '*.entity.ts')],
  migrations: [migrationsGlob('ts')],
});
