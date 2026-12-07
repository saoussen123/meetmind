import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

// Needs the database from backend/.env
describe('Meetings (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/meetings (GET) without a token is rejected', () => {
    return request(app.getHttpServer()).get('/meetings').expect(401);
  });

  afterEach(async () => {
    await app.close();
  });
});
