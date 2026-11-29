const url = process.env.TEST_BASE_URL || "http://localhost:3000";
let ready = false;
for (let attempt = 0; attempt < 60; attempt++) {
  try { const response = await fetch(url); if (response.ok) { ready = true; break; } } catch {}
  await new Promise((resolve) => setTimeout(resolve, 1000));
}
if (!ready) {
  console.error(`Server did not become ready: ${url}`);
  process.exitCode = 1;
}
