import { describe, expect, it } from "vitest";
import { backupDelegates, backupTables, validateBackup } from "../../src/lib/backup";

describe("备份格式", () => {
  it("为每个公开备份键映射真实 Prisma delegate", () => {
    expect(Object.keys(backupDelegates)).toHaveLength(backupTables.length);
    expect(backupDelegates.users).toBe("user");
    expect(backupDelegates.categories).toBe("category");
    expect(backupDelegates.posts).toBe("post");
    expect(backupDelegates.postTags).toBe("postTag");
    expect(backupDelegates.auditLogs).toBe("auditLog");
  });

  it("接受带版本的有效快照", () => {
    const value = validateBackup({ meta: { format: "ori-starlight-backup", version: 1 }, users: [{ id: "user_1" }], postTags: [{ postId: "post_1", tagId: "tag_1" }] });
    expect(value.users).toHaveLength(1);
    expect(value.postTags).toHaveLength(1);
  });

  it("拒绝未知表、错误版本与缺失 ID", () => {
    expect(() => validateBackup({ unknown: [] })).toThrow("未知数据表");
    expect(() => validateBackup({ meta: { format: "ori-starlight-backup", version: 2 } })).toThrow("版本");
    expect(() => validateBackup({ posts: [{ title: "缺少 ID" }] })).toThrow("缺少有效 ID");
  });
});
