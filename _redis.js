// Shared helpers. Works with either set of env var names Vercel/Upstash may create.
const URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function pipeline(cmds) {
  if (!URL || !TOKEN) throw new Error("Missing Upstash env vars");
  const r = await fetch(URL + "/pipeline", {
    method: "POST",
    headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error("Upstash " + r.status);
  const out = await r.json();
  return out.map((o) => {
    if (o.error) throw new Error(o.error);
    return o.result;
  });
}

function parseTop(arr) {
  const top = [];
  for (let i = 0; i < (arr || []).length; i += 2) top.push({ name: arr[i], score: Number(arr[i + 1]) });
  return top;
}

function cleanName(n) {
  if (typeof n !== "string") return null;
  n = n.replace(/\s+/g, " ").trim();
  return /^[A-Za-z0-9 _-]{3,16}$/.test(n) ? n : null;
}

module.exports = { pipeline, parseTop, cleanName };
