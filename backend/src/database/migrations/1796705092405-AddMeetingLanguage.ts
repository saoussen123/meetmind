import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMeetingLanguage1796705092405 implements MigrationInterface {
  name = 'AddMeetingLanguage1796705092405';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."meetings_language_enum" AS ENUM('en', 'fr', 'ar')`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "language" "public"."meetings_language_enum" NOT NULL DEFAULT 'en'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "meetings" DROP COLUMN "language"`);
    await queryRunner.query(`DROP TYPE "public"."meetings_language_enum"`);
  }
}
