import { MigrationInterface, QueryRunner } from 'typeorm';

// meetings.participants: text[] (names or emails) → jsonb [{ name, email? }], existing values converted:
// "Feriel" → { name: "Feriel" }; "saoussen.mraihi@example.com" → { name: "Saoussen Mraihi", email: "saoussen.mraihi@example.com" }.
// tasks.notifiedAt / notifyError and users.emailAssignees: emails to the assignees.
export class EmailNotifications1797923866416 implements MigrationInterface {
  name = 'EmailNotifications1797923866416';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "emailAssignees" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD "notifiedAt" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "tasks" ADD "notifyError" text`);

    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "participantsJson" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(`
      UPDATE "meetings" m SET "participantsJson" = COALESCE((
        SELECT jsonb_agg(
          CASE
            WHEN p ~ '^[^@[:space:]]+@[^@[:space:]]+\\.[^@[:space:]]+$' THEN jsonb_build_object(
              'name', COALESCE(
                NULLIF(btrim(initcap(regexp_replace(split_part(p, '@', 1), '[0-9._+-]+', ' ', 'g'))), ''),
                p
              ),
              'email', lower(p)
            )
            ELSE jsonb_build_object('name', p)
          END
          ORDER BY ord
        )
        FROM unnest(m."participants") WITH ORDINALITY AS u(p, ord)
        WHERE btrim(p) <> ''
      ), '[]'::jsonb)
    `);
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "participants"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" RENAME COLUMN "participantsJson" TO "participants"`,
    );
  }

  // Back to text[]: the email when there is one (it identifies the person), else the name
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD "participantsText" text array NOT NULL DEFAULT '{}'`,
    );
    await queryRunner.query(`
      UPDATE "meetings" m SET "participantsText" = COALESCE(ARRAY(
        SELECT COALESCE(e->>'email', e->>'name')
        FROM jsonb_array_elements(m."participants") WITH ORDINALITY AS u(e, ord)
        ORDER BY ord
      ), '{}')
    `);
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP COLUMN "participants"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" RENAME COLUMN "participantsText" TO "participants"`,
    );
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "notifyError"`);
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "notifiedAt"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "emailAssignees"`);
  }
}
