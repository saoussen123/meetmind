import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { join } from 'path';

type EnvReader = (key: string) => string | undefined;

// Migrations live in src/database/migrations. The app runs the compiled .js
// files (dist/), the TypeORM CLI runs the .ts sources: never both, because
// the build also emits .d.ts files next to the .js ones.
export function migrationsGlob(extension: 'js' | 'ts'): string {
  return join(__dirname, '..', 'database', 'migrations', `*.${extension}`);
}

// PostgreSQL connection, shared by the Nest app and the TypeORM CLI (data-source.ts)
export function postgresConnection(env: EnvReader) {
  return {
    type: 'postgres' as const,
    host: env('DB_HOST') ?? 'localhost',
    port: Number(env('DB_PORT') ?? 5432),
    username: env('DB_USER') ?? 'postgres',
    password: env('DB_PASSWORD') ?? '',
    database: env('DB_NAME') ?? 'meetmind',
    // uuid defaults use gen_random_uuid(), built into PostgreSQL 13+
    uuidExtension: 'pgcrypto' as const,
  };
}

export function databaseConfig(config: ConfigService): TypeOrmModuleOptions {
  return {
    ...postgresConnection((key) => config.get<string>(key)),
    // Registers every entity declared with TypeOrmModule.forFeature()
    autoLoadEntities: true,
    migrations: [migrationsGlob('js')],
    // Applies pending migrations when the backend starts
    migrationsRun: config.get<string>('DB_MIGRATIONS_RUN') === 'true',
    // Never in shared databases: tables come from the migrations
    synchronize: config.get<string>('DB_SYNCHRONIZE') === 'true',
  };
}
