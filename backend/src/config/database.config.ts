import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export function databaseConfig(config: ConfigService): TypeOrmModuleOptions {
  return {
    type: 'postgres',
    host: config.get<string>('DB_HOST', 'localhost'),
    port: Number(config.get('DB_PORT', 5432)),
    username: config.get<string>('DB_USER', 'postgres'),
    password: config.get<string>('DB_PASSWORD', ''),
    database: config.get<string>('DB_NAME', 'meetmind'),
    // Registers every entity declared with TypeOrmModule.forFeature()
    autoLoadEntities: true,
    // Development only: creates/updates tables from the entities
    synchronize: config.get<string>('DB_SYNCHRONIZE') === 'true',
  };
}
