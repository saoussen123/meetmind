import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMeetingDateAndParticipants1796708933847 implements MigrationInterface {
  name = 'AddMeetingDateAndParticipants1796708933847';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "meetings" ADD "meetingDate" date`);
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "participants" text array NOT NULL DEFAULT '{}'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "participants"`,
    );
    await queryRunner.query(`ALTER TABLE "meetings" DROP COLUMN "meetingDate"`);
  }
}
