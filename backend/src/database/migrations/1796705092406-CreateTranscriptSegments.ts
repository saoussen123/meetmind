import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateTranscriptSegments1796705092406 implements MigrationInterface {
  name = 'CreateTranscriptSegments1796705092406';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "transcript_segments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "meetingId" uuid NOT NULL, "speaker" character varying(20), "text" text NOT NULL, "startTime" double precision NOT NULL, "endTime" double precision NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_34cfd4b54a9857af7dfa443f3ed" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b0df9771224a7da78a322991ea" ON "transcript_segments"  ("meetingId", "startTime") `,
    );
    await queryRunner.query(
      `ALTER TABLE "transcript_segments" ADD CONSTRAINT "FK_9fd95e01d3b7cd6b732f7a7a7ee" FOREIGN KEY ("meetingId") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "transcript_segments" DROP CONSTRAINT "FK_9fd95e01d3b7cd6b732f7a7a7ee"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b0df9771224a7da78a322991ea"`,
    );
    await queryRunner.query(`DROP TABLE "transcript_segments"`);
  }
}
