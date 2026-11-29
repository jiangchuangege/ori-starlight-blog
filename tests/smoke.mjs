const base = (process.env.TEST_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const checks = [
  ["home", "/"], ["article API", "/api/v1/posts?page=1&pageSize=3"], ["music API", "/api/v1/music"],
  ["public settings", "/api/v1/settings?public=true"], ["health", "/api/v1/health"], ["RSS", "/rss.xml"], ["sitemap", "/sitemap.xml"], ["robots", "/robots.txt"],
];
let failed = 0;

function check(condition, name, detail = "") {
  if (condition) console.log(`PASS ${name}${detail ? `: ${detail}` : ""}`);
  else { failed++; console.error(`FAIL ${name}${detail ? `: ${detail}` : ""}`); }
  return condition;
}

async function api(path, { method = "GET", cookie = "", body, expected } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(method !== "GET" && method !== "HEAD" ? { origin: base } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* 非 JSON 响应由调用方检查 */ }
  if (expected !== undefined && response.status !== expected) {
    throw new Error(`${method} ${path} 预期 HTTP ${expected}，实际 ${response.status}: ${text.slice(0, 500)}`);
  }
  return { response, data, text };
}

async function login(username, password) {
  const { response, data } = await api("/api/v1/auth/login", { method: "POST", body: { username, password, remember: false }, expected: 200 });
  const cookie = response.headers.get("set-cookie")?.split(";", 1)[0];
  if (!cookie?.startsWith("ori_session=")) throw new Error("登录成功但没有返回会话 Cookie");
  return { cookie, user: data.data };
}

for (const [name, path] of checks) {
  try {
    const response = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(10000) });
    const body = await response.text();
    check(response.ok && Boolean(body), name, `HTTP ${response.status}, ${body.length} bytes`);
  } catch (error) { check(false, name, error.message); }
}
const unauthorized = await fetch(`${base}/api/v1/users`).catch(() => null);
check(Boolean(unauthorized && [401, 403].includes(unauthorized.status)), "permission guard: anonymous users", unauthorized ? `HTTP ${unauthorized.status}` : "network error");
const publicRedirects = await fetch(`${base}/api/v1/public/resources/redirects`).catch(() => null);
check(publicRedirects?.status === 404, "redirect administration is not a public resource", publicRedirects ? `HTTP ${publicRedirects.status}` : "network error");

if (process.env.TEST_SECURITY === "1") {
  const adminPassword = process.env.TEST_ADMIN_PASSWORD;
  if (!adminPassword) {
    check(false, "security smoke configuration", "TEST_SECURITY=1 时必须提供 TEST_ADMIN_PASSWORD");
  } else {
    const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const marker = (kind) => `SECRET_${kind}_${token}`;
    const posts = {};
    const postIds = [];
    const reportIds = [];
    let regularUserId = "";
    let attachmentId = "";
    let attachmentMediaId = "";
    let adminCookie = "";
    try {
      const admin = await login(process.env.TEST_ADMIN_USERNAME || "admin", adminPassword);
      adminCookie = admin.cookie;
      const regularPassword = `Smoke_${token}A9`;
      const regular = await api("/api/v1/users", {
        method: "POST", cookie: adminCookie, expected: 201,
        body: { username: `smoke_${token}`.slice(0, 30), email: `smoke-${token}@example.test`, password: regularPassword, role: "user", status: "active" },
      });
      regularUserId = regular.data.data.id;
      const reader = await login(regular.data.data.username, regularPassword);
      const readerCookie = reader.cookie;
      const now = Date.now();
      const definitions = [
        ["public", { status: "published", visibility: "public", publishedAt: new Date(now - 120000).toISOString() }],
        ["private", { status: "published", visibility: "private", publishedAt: new Date(now - 120000).toISOString() }],
        ["login", { status: "published", visibility: "login", publishedAt: new Date(now - 120000).toISOString() }],
        ["password", { status: "published", visibility: "password", accessPassword: `Unlock_${token}A9`, publishedAt: new Date(now - 120000).toISOString() }],
        ["scheduled", { status: "scheduled", visibility: "password", accessPassword: `Unlock_${token}A9`, scheduledAt: new Date(now + 86400000).toISOString() }],
        ["expired", { status: "published", visibility: "password", accessPassword: `Unlock_${token}A9`, publishedAt: new Date(now - 120000).toISOString(), unpublishAt: new Date(now - 60000).toISOString() }],
        ["draft", { status: "draft", visibility: "public" }],
      ];
      for (const [kind, values] of definitions) {
        const created = await api("/api/v1/posts", {
          method: "POST", cookie: adminCookie, expected: 201,
          body: { title: `Smoke ${kind} ${token}`, slug: `smoke-${kind}-${token}`, content: marker(kind), excerpt: `Smoke ${kind} ${token}`, ...values },
        });
        posts[kind] = created.data.data;
        postIds.push(created.data.data.id);
      }

      for (const [kind, expected] of Object.entries({ public: 200, private: 404, login: 401, password: 200, scheduled: 404, expired: 404, draft: 404 })) {
        const result = await api(`/api/v1/posts/${posts[kind].id}`);
        check(result.response.status === expected, `anonymous ${kind} article guard`, `HTTP ${result.response.status}`);
        if (kind === "password") check(result.data?.data?.accessRequired === true && result.data?.data?.content === "", "anonymous password content is withheld");
        if (kind !== "public") check(!result.text.includes(marker(kind)), `anonymous ${kind} body is not leaked`);
      }
      for (const [kind, expected] of Object.entries({ public: 200, private: 404, login: 200, password: 200, scheduled: 404, expired: 404, draft: 404 })) {
        const result = await api(`/api/v1/posts/${posts[kind].id}`, { cookie: readerCookie });
        check(result.response.status === expected, `reader ${kind} article guard`, `HTTP ${result.response.status}`);
        if (["private", "scheduled", "expired", "draft"].includes(kind)) check(!result.text.includes(marker(kind)), `reader ${kind} body is not leaked`);
      }

      const anonymousList = await api(`/api/v1/posts?search=${token}&pageSize=100`, { expected: 200 });
      const anonymousIds = anonymousList.data.data.items.map((item) => item.id);
      check(anonymousIds.includes(posts.public.id) && anonymousIds.includes(posts.password.id), "anonymous list includes public/password metadata");
      check(["private", "login", "scheduled", "expired", "draft"].every((kind) => !anonymousIds.includes(posts[kind].id)), "anonymous list hides restricted states");
      const readerList = await api(`/api/v1/posts?search=${token}&pageSize=100`, { cookie: readerCookie, expected: 200 });
      const readerIds = readerList.data.data.items.map((item) => item.id);
      check(readerIds.includes(posts.login.id), "reader list includes login-only metadata");
      check(["private", "scheduled", "expired", "draft"].every((kind) => !readerIds.includes(posts[kind].id)), "reader list hides private and unpublished states");

      for (const [label, cookie] of [["anonymous", ""], ["reader", readerCookie]]) {
        const result = await api(`/api/v1/search?q=${token}&pageSize=100`, { cookie });
        const items = result.data?.data?.items || [];
        const ids = items.map((item) => item.id);
        check(result.response.status === 200 && ids.includes(posts.public.id), `${label} search returns public article`, `HTTP ${result.response.status}`);
        check(["private", "scheduled", "expired", "draft"].every((kind) => !ids.includes(posts[kind].id) && !result.text.includes(marker(kind))), `${label} search excludes private/unpublished content`);
        if (label === "anonymous") check(!ids.includes(posts.login.id), "anonymous search excludes login-only article");
        else check(ids.includes(posts.login.id) && !ids.includes(posts.private.id), "reader search visibility is scoped");
      }

      for (const kind of ["scheduled", "expired"]) {
        const result = await api(`/api/v1/posts/${posts[kind].id}/access`, { method: "POST", body: { password: `Unlock_${token}A9` } });
        check(result.response.status === 404, `${kind} article cannot be password-unlocked`, `HTTP ${result.response.status}`);
      }
      const wrongPassword = await api(`/api/v1/posts/${posts.password.id}/access`, { method: "POST", body: { password: "wrong-password" } });
      check(wrongPassword.response.status === 403, "wrong article password is rejected", `HTTP ${wrongPassword.response.status}`);
      const unlocked = await api(`/api/v1/posts/${posts.password.id}/access`, { method: "POST", body: { password: `Unlock_${token}A9` }, expected: 200 });
      const accessCookie = `${unlocked.response.headers.get("set-cookie")?.split(";", 1)[0] || ""}`;
      const unlockedContent = await api(`/api/v1/posts/${posts.password.id}`, { cookie: accessCookie, expected: 200 });
      check(unlockedContent.text.includes(marker("password")), "correct article password unlocks only the protected article");

      const attachmentForm = new FormData();
      attachmentForm.append("file", new Blob([`Attachment ${marker("password")}`], { type: "text/plain" }), "smoke-secret.txt");
      attachmentForm.append("name", "Smoke protected attachment");
      const uploadResponse = await fetch(`${base}/api/v1/posts/${posts.password.id}/attachments`, { method: "POST", headers: { origin: base, cookie: adminCookie }, body: attachmentForm, signal: AbortSignal.timeout(15000) });
      const uploadedAttachment = await uploadResponse.json();
      attachmentId = uploadedAttachment.data?.id || "";
      const attachmentUrl = uploadedAttachment.data?.url || "";
      if (uploadResponse.status !== 201) throw new Error(`受保护附件上传失败: HTTP ${uploadResponse.status} ${JSON.stringify(uploadedAttachment).slice(0, 300)}`);
      if (!attachmentId || !attachmentUrl) throw new Error("附件响应缺少 id/url");
      const attachedMedia = await api(`/api/v1/media?groupName=${encodeURIComponent(`post:${posts.password.id}`)}&pageSize=100`, { cookie: adminCookie, expected: 200 });
      attachmentMediaId = attachedMedia.data.data.items.find((item) => item.url === attachmentUrl)?.id || "";
      const anonymousFile = await api(attachmentUrl);
      check(anonymousFile.response.status === 403 && !anonymousFile.text.includes(marker("password")), "attachment direct URL rejects anonymous access", `HTTP ${anonymousFile.response.status}`);
      const readerFile = await api(attachmentUrl, { cookie: readerCookie });
      check(readerFile.response.status === 403 && !readerFile.text.includes(marker("password")), "attachment direct URL rejects locked reader access", `HTTP ${readerFile.response.status}`);
      const unlockedFile = await api(attachmentUrl, { cookie: accessCookie });
      check(unlockedFile.response.status === 200 && unlockedFile.text.includes(marker("password")), "attachment direct URL honors unlocked access", `HTTP ${unlockedFile.response.status}`);
      const unlockedDownload = await api(`/api/v1/attachments/${attachmentId}/download`, { cookie: accessCookie });
      check(unlockedDownload.response.status === 200 && unlockedDownload.text.includes(marker("password")), "attachment download honors unlocked access", `HTTP ${unlockedDownload.response.status}`);

      const approved = await api("/api/v1/comments", {
        method: "POST", cookie: adminCookie, expected: 201,
        body: { postId: posts.public.id, nickname: "Smoke admin", email: "admin@example.test", content: `Approved ${token}`, status: "approved" },
      });
      check(approved.data?.data?.status === "approved", "admin can publish an approved comment");
      const pending = await api("/api/v1/comments", {
        method: "POST", cookie: readerCookie, expected: 201,
        body: { postId: posts.public.id, nickname: "Smoke reader", email: `reader-${token}@example.test`, content: `Pending ${token}`, status: "approved" },
      });
      check(pending.data?.data?.status === "pending", "ordinary reader cannot self-approve a comment");
      check(pending.data?.data && !("email" in pending.data.data) && !("ip" in pending.data.data) && !("userAgent" in pending.data.data), "reader comment submission response omits email/IP/UA");
      const readerComments = await api(`/api/v1/comments?postId=${posts.public.id}&status=pending&pageSize=100`, { cookie: readerCookie, expected: 200 });
      const commentItems = readerComments.data.data.items;
      check(commentItems.every((item) => item.status === "approved"), "reader comment list ignores staff-only status filters");
      check(commentItems.some((item) => item.id === approved.data.data.id) && commentItems.every((item) => item.id !== pending.data.data.id), "reader comments contain approved but not pending entries");
      check(commentItems.every((item) => !("email" in item) && !("ip" in item) && !("userAgent" in item)), "public comment payload omits email/IP/UA");
      const privateReport = await api("/api/v1/reports", { method: "POST", body: { targetType: "Post", targetId: posts.private.id, reason: "验证私密文章举报边界" } });
      if (privateReport.data?.data?.id) reportIds.push(privateReport.data.data.id);
      check(privateReport.response.status === 404, "reports do not expose private articles", `HTTP ${privateReport.response.status}`);
      const pendingReport = await api("/api/v1/reports", { method: "POST", body: { targetType: "Comment", targetId: pending.data.data.id, reason: "验证待审评论举报边界" } });
      if (pendingReport.data?.data?.id) reportIds.push(pendingReport.data.data.id);
      check(pendingReport.response.status === 404, "reports do not expose pending comments", `HTTP ${pendingReport.response.status}`);
      const validReport = await api("/api/v1/reports", { method: "POST", body: { targetType: "Comment", targetId: approved.data.data.id, reason: "安全冒烟测试举报记录", reporterEmail: `reporter-${token}@example.test` } });
      if (validReport.data?.data?.id) reportIds.push(validReport.data.data.id);
      check(validReport.response.status === 201 && Boolean(validReport.data?.data?.id), "approved public comment can be reported", `HTTP ${validReport.response.status}`);

      const anonymousFavorite = await api(`/api/v1/posts/${posts.public.id}/favorite`, { method: "POST" });
      check(anonymousFavorite.response.status === 401, "anonymous favorite requires login", `HTTP ${anonymousFavorite.response.status}`);
      const favorite = await api(`/api/v1/posts/${posts.public.id}/favorite`, { method: "POST", cookie: readerCookie, expected: 201 });
      check(favorite.data?.data?.favorited === true, "reader can favorite a public article");
      const favoriteList = await api("/api/v1/me/favorites", { cookie: readerCookie, expected: 200 });
      check(favoriteList.data.data.items.some((item) => item.post.id === posts.public.id), "favorites list contains the article");
      const privateFavorite = await api(`/api/v1/posts/${posts.private.id}/favorite`, { method: "POST", cookie: readerCookie });
      check(privateFavorite.response.status === 404, "cannot favorite a private article", `HTTP ${privateFavorite.response.status}`);
      const unfavorite = await api(`/api/v1/posts/${posts.public.id}/favorite`, { method: "DELETE", cookie: readerCookie, expected: 200 });
      check(unfavorite.data?.data?.favorited === false, "reader can unfavorite the article");
      await api(`/api/v1/posts/${posts.public.id}/view`, { method: "POST", cookie: readerCookie }).catch(() => null);
      const historyList = await api("/api/v1/me/history", { cookie: readerCookie, expected: 200 });
      check(historyList.data.data.items.some((item) => item.post.id === posts.public.id), "reading history records logged-in views");
      const clearHistory = await api("/api/v1/me/history", { method: "DELETE", cookie: readerCookie, expected: 200 });
      check(typeof clearHistory.data?.data?.cleared === "number", "reading history can be cleared");
      const share = await api(`/api/v1/posts/${posts.public.id}/share`, { method: "POST", body: { channel: "copy" }, expected: 201 });
      check(share.data?.data?.recorded === true, "share events are recorded");
      for (const kind of ["private", "scheduled", "expired"]) {
        const result = await api("/api/v1/comments", {
          method: "POST", body: { postId: posts[kind].id, nickname: "Smoke", email: `anonymous-${token}@example.test`, content: `Blocked ${kind} ${token}` },
        });
        check([400, 401, 403, 404].includes(result.response.status), `comments reject ${kind} article`, `HTTP ${result.response.status}`);
      }
    } catch (error) {
      check(false, "security smoke execution", error.message);
    } finally {
      if (adminCookie) {
        for (const id of reportIds) await api("/api/v1/admin/resources/reports", { method: "DELETE", cookie: adminCookie, body: { id } }).catch((error) => check(false, "security report cleanup", error.message));
        if (attachmentId) await api(`/api/v1/attachments/${attachmentId}?force=true`, { method: "DELETE", cookie: adminCookie }).catch((error) => check(false, "security attachment cleanup", error.message));
        else if (attachmentMediaId) await api(`/api/v1/media/${attachmentMediaId}?force=true`, { method: "DELETE", cookie: adminCookie }).catch(() => null);
        if (!attachmentMediaId && posts.password?.id) {
          const trashedMedia = await api(`/api/v1/media?trash=true&groupName=${encodeURIComponent(`post:${posts.password.id}`)}&pageSize=100`, { cookie: adminCookie }).catch(() => null);
          attachmentMediaId = trashedMedia?.data?.data?.items?.find((item) => item.originalName === "smoke-secret.txt")?.id || "";
        }
        if (attachmentMediaId) await api("/api/v1/recycle", { method: "POST", cookie: adminCookie, body: { type: "media", action: "permanent", ids: [attachmentMediaId], confirmation: "彻底删除" } }).catch((error) => check(false, "security media cleanup", error.message));
        for (const id of postIds) await api(`/api/v1/posts/${id}`, { method: "DELETE", cookie: adminCookie }).catch(() => null);
        if (postIds.length) await api("/api/v1/recycle", { method: "POST", cookie: adminCookie, body: { type: "posts", action: "permanent", ids: postIds, confirmation: "彻底删除" } }).catch((error) => check(false, "security post cleanup", error.message));
        if (regularUserId) {
          await api(`/api/v1/users/${regularUserId}`, { method: "DELETE", cookie: adminCookie }).catch(() => null);
          await api("/api/v1/recycle", { method: "POST", cookie: adminCookie, body: { type: "users", action: "permanent", ids: [regularUserId], confirmation: "彻底删除" } }).catch((error) => check(false, "security user cleanup", error.message));
        }
      }
    }
  }
} else {
  console.log("SKIP role/visibility smoke: set TEST_SECURITY=1 and TEST_ADMIN_PASSWORD to enable");
}

process.exitCode = failed ? 1 : 0;
