import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { seedUser, seedWorkspace, storeTestFile } from "../../test/fixtures";
import { privacyFixture } from "../../test/privacy-fixtures";
import { sendFeedback } from "../feedback";
import { createFileRecord } from "../files";
import { writeExportArchive } from "./write-export-archive";

describe("writeExportArchive", () => {
  it("exports only the sender's feedback and screenshots, never through a workspace", async () => {
    const { deps, person, actor } = await privacyFixture();
    const other = await seedUser("Other");
    const screenshot = {
      contentType: "image/png",
      base64:
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    } as const;
    const { id } = await sendFeedback(deps, person.id, {
      message: "private idea",
      screenshot,
    });
    const hidden = await sendFeedback(deps, other.id, {
      message: "other idea",
      screenshot,
    });
    for (const scope of ["workspace", "user"] as const) {
      const multipart = await deps.bucket.createMultipartUpload(`${scope}.zip`);
      await writeExportArchive(
        deps,
        {
          scope,
          userId: person.id,
          workspaceId: scope === "workspace" ? actor.workspaceId : null,
        },
        { multipart, createdAt: deps.clock.now().toISOString() }
      );
      const text = new TextDecoder().decode(
        deps.zip.entries.get("data/feedback/000001.ndjson")
      );
      expect(text.includes("private idea")).toBe(scope === "user");
      expect(text).not.toContain("other idea");
      expect(deps.zip.entries.has(`feedback/${id}`)).toBe(scope === "user");
      expect(deps.zip.entries.has(`feedback/${hidden.id}`)).toBe(false);
    }
  });
  it("includes manifest, safe data and personal files; excludes another user's bytes", async () => {
    const { deps, person, actor } = await privacyFixture();
    const file = await storeTestFile(actor, "mine.txt", "my private bytes");
    const other = await seedWorkspace(
      (await seedUser("Private other", "private-other@example.test")).id,
      { kind: "personal" }
    );
    const secret = await storeTestFile(other, "other.txt", "never export me");
    const multipart =
      await deps.bucket.createMultipartUpload("test-export.zip");
    const result = await writeExportArchive(
      deps,
      { userId: person.id, scope: "user", workspaceId: null },
      { multipart, createdAt: deps.clock.now().toISOString() }
    );
    expect(result.bytes).toBeGreaterThan(0);
    expect(deps.zip.entries.has("manifest.json")).toBe(true);
    expect(
      new TextDecoder().decode(
        deps.zip.entries.get(`files/${encodeURIComponent(file.fileId)}`)
      )
    ).toBe("my private bytes");
    expect(
      deps.zip.entries.has(`files/${encodeURIComponent(secret.fileId)}`)
    ).toBe(false);
    expect(
      new TextDecoder().decode(deps.zip.entries.get("data/user/000001.ndjson"))
    ).not.toContain("password");
    expect(await deps.bucket.head("test-export.zip")).not.toBeNull();
  });
  it("paginates rows, excludes own shared-file bytes, and reports unfinished uploads", async () => {
    const { deps, person, actor } = await privacyFixture();
    const shared = await seedWorkspace(person.id, {
      id: "shared-export",
      kind: "shared",
    });
    const sharedFile = await storeTestFile(
      shared,
      "shared.txt",
      "shared bytes"
    );
    for (let i = 0; i < 12; i++)
      await storeTestFile(actor, `row-${i}.txt`, String(i));
    const pending = await createFileRecord(deps, actor, {
      filename: "unfinished.txt",
      mimeType: "text/plain",
      sizeBytes: 100,
    });
    const multipart =
      await deps.bucket.createMultipartUpload("paged-export.zip");
    await writeExportArchive(
      deps,
      { userId: person.id, scope: "user", workspaceId: null },
      { multipart, createdAt: deps.clock.now().toISOString() }
    );
    expect(deps.zip.entries.has("data/files/000002.ndjson")).toBe(true);
    expect(
      [...deps.zip.entries.values()].some((bytes) =>
        new TextDecoder().decode(bytes).includes(sharedFile.fileId)
      )
    ).toBe(true);
    expect(
      deps.zip.entries.has(`files/${encodeURIComponent(sharedFile.fileId)}`)
    ).toBe(false);
    expect(
      deps.zip.entries.has(
        `missing-files/${encodeURIComponent(pending.fileId)}.json`
      )
    ).toBe(true);
  });
  it("flushes full 5 MiB parts and streams a larger file without a whole-archive buffer", async () => {
    const { deps, person, actor } = await privacyFixture();
    await storeTestFile(actor, "large.txt", "x".repeat(6 * 1024 * 1024));
    const real = await deps.bucket.createMultipartUpload(
      "multipart-export.zip"
    );
    const sizes: number[] = [];
    const multipart = new Proxy(real, {
      get(target, key) {
        if (key === "uploadPart")
          return async (n: number, value: Uint8Array) => {
            sizes.push(value.byteLength);
            return target.uploadPart(n, value);
          };
        const v = Reflect.get(target, key, target);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    await writeExportArchive(
      deps,
      { userId: person.id, scope: "user", workspaceId: null },
      { multipart, createdAt: deps.clock.now().toISOString() }
    );
    expect(sizes[0]).toBe(5 * 1024 * 1024);
    expect(sizes.length).toBeGreaterThan(1);
    expect(sizes.at(-1)).toBeLessThan(5 * 1024 * 1024);
  });
});

it("exports 10,000 notes within a single delivery's D1 budget", async () => {
  const { deps, actor, person } = await privacyFixture();
  await env.DB.prepare(
    "WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<10000) INSERT INTO notes(id,workspace_id,title,created_at,updated_at) SELECT 'n'||i,?,'Small note',1,1 FROM seq"
  )
    .bind(actor.workspaceId)
    .run();
  const calls = vi.spyOn(deps.db, "all");
  const multipart = await deps.bucket.createMultipartUpload("many-notes.zip");
  await writeExportArchive(
    deps,
    { userId: person.id, workspaceId: actor.workspaceId, scope: "workspace" },
    { multipart, createdAt: deps.clock.now().toISOString() }
  );
  expect(calls.mock.calls.length).toBeLessThan(850);
  const ids = [...deps.zip.entries]
    .filter(([name]) => name.startsWith("data/notes/"))
    .flatMap(([, data]) =>
      new TextDecoder()
        .decode(data)
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line).id)
    );
  expect(new Set(ids).size).toBe(10000);
  expect(ids).toHaveLength(10000);
});
