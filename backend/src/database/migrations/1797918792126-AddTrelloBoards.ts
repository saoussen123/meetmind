import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTrelloBoards1797918792126 implements MigrationInterface {
  name = 'AddTrelloBoards1797918792126';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "trelloBoardId" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "trelloBoardName" character varying(200)`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "trelloBoardUrl" character varying(500)`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "trelloListId" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "trelloListName" character varying(200)`,
    );
    await queryRunner.query(
      `ALTER TABLE "trello_connections" ADD "boardUrl" character varying(500)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "trello_connections" DROP COLUMN "boardUrl"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "trelloListName"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "trelloListId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "trelloBoardUrl"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "trelloBoardName"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "trelloBoardId"`,
    );
  }
}
