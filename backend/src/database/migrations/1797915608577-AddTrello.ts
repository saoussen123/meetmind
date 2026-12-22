import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTrello1797915608577 implements MigrationInterface {
  name = 'AddTrello1797915608577';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "trello_connections" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "userId" uuid NOT NULL, "tokenEncrypted" text NOT NULL, "trelloMemberId" character varying(64) NOT NULL, "trelloUsername" character varying(100) NOT NULL, "boardId" character varying(64), "boardName" character varying(200), "listId" character varying(64), "listName" character varying(200), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "REL_e597e28102d56765921afb94ee" UNIQUE ("userId"), CONSTRAINT "PK_2477981303ee20d52e0e835a432" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD "trelloCardId" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD "trelloCardUrl" character varying(500)`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD "sentToTrelloAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "tasks" ADD "trelloError" text`);
    await queryRunner.query(
      `ALTER TABLE "trello_connections" ADD CONSTRAINT "FK_e597e28102d56765921afb94ee9" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "trello_connections" DROP CONSTRAINT "FK_e597e28102d56765921afb94ee9"`,
    );
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "trelloError"`);
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "sentToTrelloAt"`);
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "trelloCardUrl"`);
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "trelloCardId"`);
    await queryRunner.query(`DROP TABLE "trello_connections"`);
  }
}
