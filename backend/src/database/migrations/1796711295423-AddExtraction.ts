import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddExtraction1796711295423 implements MigrationInterface {
  name = 'AddExtraction1796711295423';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "decisions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "meetingId" uuid NOT NULL, "position" integer NOT NULL, "text" text NOT NULL, "sourceQuote" text NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_48eee6fa229cd5e43648f6a2ec3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7ec2e4227b315346a555bd5b35" ON "decisions"  ("meetingId", "position") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."tasks_status_enum" AS ENUM('proposed', 'todo', 'in_progress', 'done', 'rejected')`,
    );
    await queryRunner.query(
      `CREATE TABLE "tasks" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "meetingId" uuid NOT NULL, "position" integer NOT NULL, "title" character varying(300) NOT NULL, "description" text, "assigneeName" character varying(200), "assigneeEmail" character varying(254), "dueDate" date, "sourceQuote" text NOT NULL, "status" "public"."tasks_status_enum" NOT NULL DEFAULT 'proposed', "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8d12ff38fcc62aaba2cab748772" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_231ffef09dbaef0b344a0f05e8" ON "tasks"  ("meetingId", "position") `,
    );
    await queryRunner.query(`ALTER TABLE "meetings" ADD "summary" text`);
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "errorMessage" character varying(500)`,
    );
    await queryRunner.query(
      `ALTER TABLE "decisions" ADD CONSTRAINT "FK_578c7b04a5782188e6aa33f5cda" FOREIGN KEY ("meetingId") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD CONSTRAINT "FK_5c147107ef712580d6b98bb8ce6" FOREIGN KEY ("meetingId") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP CONSTRAINT "FK_5c147107ef712580d6b98bb8ce6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "decisions" DROP CONSTRAINT "FK_578c7b04a5782188e6aa33f5cda"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "errorMessage"`,
    );
    await queryRunner.query(`ALTER TABLE "meetings" DROP COLUMN "summary"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_231ffef09dbaef0b344a0f05e8"`,
    );
    await queryRunner.query(`DROP TABLE "tasks"`);
    await queryRunner.query(`DROP TYPE "public"."tasks_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7ec2e4227b315346a555bd5b35"`,
    );
    await queryRunner.query(`DROP TABLE "decisions"`);
  }
}
