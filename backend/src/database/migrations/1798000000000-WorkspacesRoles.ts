import { MigrationInterface, QueryRunner } from 'typeorm';

// Teams: workspaces, their members (role manager | member | viewer) and invite links.
// meetings / tasks get a workspaceId (every query is scoped to it), tasks an assigneeUserId, users a jobTitle.
// The Trello board target moves from trello_connections (per user) to workspace_trello_targets (per workspace).
//
// Backfill: every existing user gets "<first name>'s workspace" as its manager; their meetings and tasks move
// into it, and their Trello board target becomes the workspace's (their token sends the cards).
export class WorkspacesRoles1798000000000 implements MigrationInterface {
  name = 'WorkspacesRoles1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ===== New tables =====
    await queryRunner.query(`
      CREATE TABLE "workspaces" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" character varying(60) NOT NULL,
        "createdById" uuid,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_workspaces" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_workspaces_name" CHECK (char_length(btrim("name")) BETWEEN 1 AND 60),
        CONSTRAINT "FK_workspaces_createdBy" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL
      )`);

    await queryRunner.query(
      `CREATE TYPE "public"."workspace_members_role_enum" AS ENUM('manager', 'member', 'viewer')`,
    );
    await queryRunner.query(`
      CREATE TABLE "workspace_members" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "workspaceId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "role" "public"."workspace_members_role_enum" NOT NULL DEFAULT 'member',
        "joinedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_workspace_members" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_workspace_members_workspace_user" UNIQUE ("workspaceId", "userId"),
        CONSTRAINT "FK_workspace_members_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_workspace_members_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_workspace_members_user" ON "workspace_members" ("userId")`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."workspace_invites_role_enum" AS ENUM('manager', 'member', 'viewer')`,
    );
    await queryRunner.query(`
      CREATE TABLE "workspace_invites" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "workspaceId" uuid NOT NULL,
        "token" character varying(64) NOT NULL,
        "role" "public"."workspace_invites_role_enum" NOT NULL DEFAULT 'member',
        "email" character varying(254),
        "createdById" uuid NOT NULL,
        "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "usedAt" TIMESTAMP WITH TIME ZONE,
        "usedById" uuid,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_workspace_invites" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_workspace_invites_token" UNIQUE ("token"),
        CONSTRAINT "FK_workspace_invites_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_workspace_invites_createdBy" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_workspace_invites_usedBy" FOREIGN KEY ("usedById") REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_workspace_invites_workspace" ON "workspace_invites" ("workspaceId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "workspace_trello_targets" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "workspaceId" uuid NOT NULL,
        "boardId" character varying(64) NOT NULL,
        "boardName" character varying(200) NOT NULL,
        "boardUrl" character varying(500),
        "listId" character varying(64) NOT NULL,
        "listName" character varying(200) NOT NULL,
        "connectedUserId" uuid NOT NULL,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_workspace_trello_targets" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_workspace_trello_targets_workspace" UNIQUE ("workspaceId"),
        CONSTRAINT "FK_workspace_trello_targets_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_workspace_trello_targets_user" FOREIGN KEY ("connectedUserId") REFERENCES "users"("id") ON DELETE CASCADE
      )`);

    // ===== New columns =====
    await queryRunner.query(
      `ALTER TABLE "users" ADD "jobTitle" character varying(50)`,
    );
    await queryRunner.query(`ALTER TABLE "meetings" ADD "workspaceId" uuid`);
    await queryRunner.query(`ALTER TABLE "tasks" ADD "workspaceId" uuid`);
    await queryRunner.query(`ALTER TABLE "tasks" ADD "assigneeUserId" uuid`);

    // ===== Backfill: one workspace per existing user, its manager =====
    await queryRunner.query(`
      INSERT INTO "workspaces" ("name", "createdById", "createdAt")
      SELECT
        btrim(left(COALESCE(NULLIF(btrim(u."firstName"), ''), split_part(u."email", '@', 1)), 48)) || '''s workspace',
        u."id",
        u."createdAt"
      FROM "users" u`);
    await queryRunner.query(`
      INSERT INTO "workspace_members" ("workspaceId", "userId", "role", "joinedAt")
      SELECT w."id", w."createdById", 'manager', w."createdAt"
      FROM "workspaces" w`);
    await queryRunner.query(`
      UPDATE "meetings" m SET "workspaceId" = w."id"
      FROM "workspaces" w
      WHERE w."createdById" = m."createdById"`);
    // A task is always in its meeting's workspace
    await queryRunner.query(`
      UPDATE "tasks" t SET "workspaceId" = m."workspaceId"
      FROM "meetings" m
      WHERE m."id" = t."meetingId"`);
    await queryRunner.query(`
      INSERT INTO "workspace_trello_targets"
        ("workspaceId", "boardId", "boardName", "boardUrl", "listId", "listName", "connectedUserId")
      SELECT w."id", c."boardId", COALESCE(c."boardName", ''), c."boardUrl", c."listId", COALESCE(c."listName", ''), c."userId"
      FROM "trello_connections" c
      JOIN "workspaces" w ON w."createdById" = c."userId"
      WHERE c."boardId" IS NOT NULL AND c."listId" IS NOT NULL`);

    // ===== Constraints, once every row has a workspace =====
    await queryRunner.query(
      `ALTER TABLE "meetings" ALTER COLUMN "workspaceId" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ALTER COLUMN "workspaceId" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" ADD CONSTRAINT "FK_meetings_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD CONSTRAINT "FK_tasks_workspace" FOREIGN KEY ("workspaceId") REFERENCES "workspaces"("id") ON DELETE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" ADD CONSTRAINT "FK_tasks_assigneeUser" FOREIGN KEY ("assigneeUserId") REFERENCES "users"("id") ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_meetings_workspace" ON "meetings" ("workspaceId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_tasks_workspace" ON "tasks" ("workspaceId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_tasks_assigneeUser" ON "tasks" ("assigneeUserId")`,
    );

    // The board target now lives in workspace_trello_targets
    for (const column of [
      'boardId',
      'boardName',
      'boardUrl',
      'listId',
      'listName',
    ]) {
      await queryRunner.query(
        `ALTER TABLE "trello_connections" DROP COLUMN "${column}"`,
      );
    }
  }

  // Back to one owner per meeting: meetings and tasks keep createdById, so nothing is lost but the
  // memberships, invites and job titles. Each user gets back the target of a workspace they created.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "trello_connections" ADD "boardId" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "trello_connections" ADD "boardName" character varying(200)`,
    );
    await queryRunner.query(
      `ALTER TABLE "trello_connections" ADD "boardUrl" character varying(500)`,
    );
    await queryRunner.query(
      `ALTER TABLE "trello_connections" ADD "listId" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "trello_connections" ADD "listName" character varying(200)`,
    );
    await queryRunner.query(`
      UPDATE "trello_connections" c
      SET "boardId" = t."boardId", "boardName" = t."boardName", "boardUrl" = t."boardUrl",
          "listId" = t."listId", "listName" = t."listName"
      FROM (
        SELECT DISTINCT ON (t."connectedUserId") t.*
        FROM "workspace_trello_targets" t
        JOIN "workspaces" w ON w."id" = t."workspaceId"
        ORDER BY t."connectedUserId", (w."createdById" = t."connectedUserId") DESC, w."createdAt"
      ) t
      WHERE t."connectedUserId" = c."userId"`);

    await queryRunner.query(`DROP INDEX "public"."IDX_tasks_assigneeUser"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_tasks_workspace"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_meetings_workspace"`);
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP CONSTRAINT "FK_tasks_assigneeUser"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tasks" DROP CONSTRAINT "FK_tasks_workspace"`,
    );
    await queryRunner.query(
      `ALTER TABLE "meetings" DROP CONSTRAINT "FK_meetings_workspace"`,
    );
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "assigneeUserId"`);
    await queryRunner.query(`ALTER TABLE "tasks" DROP COLUMN "workspaceId"`);
    await queryRunner.query(`ALTER TABLE "meetings" DROP COLUMN "workspaceId"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "jobTitle"`);

    await queryRunner.query(`DROP TABLE "workspace_trello_targets"`);
    await queryRunner.query(`DROP TABLE "workspace_invites"`);
    await queryRunner.query(`DROP TYPE "public"."workspace_invites_role_enum"`);
    await queryRunner.query(`DROP TABLE "workspace_members"`);
    await queryRunner.query(`DROP TYPE "public"."workspace_members_role_enum"`);
    await queryRunner.query(`DROP TABLE "workspaces"`);
  }
}
