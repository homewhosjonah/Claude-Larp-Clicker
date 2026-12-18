const crypto = require("crypto");
const { pipeline, parseTop, cleanName } = require("./_redis");

const MAX_FIRST = 3000000; // most a brand-new name can start with

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  try {
    const b = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const name = cleanName(b.name);
    const secret = typeof b.secret === "string" ? b.secret : "";
    let score = Math.floor(Number(b.score));
    if (!name || secret.length < 16 || secret.length > 64 || !Number.isFinite(score) || score < 0) {
      return res.status(400).json({ error: "bad" });
    }

    const key = "p:" + name.toLowerCase();
    const hash = crypto.createHash("sha256").update(secret).digest("hex");
    const now = Date.now();

    // First person to use a name claims it; only their secret works afterwards.
    const [claimed, f] = await pipeline([
      ["HSETNX", key, "secret", hash],
      ["HMGET", key, "secret", "name", "score", "ts"],
    ]);
    if (f[0] !== hash) return res.status(403).json({ error: "taken" });

    const prev = Number(f[2]) || 0;
    const ts = Number(f[3]) || 0;
    const display = claimed === 1 ? name : f[1] || name;

    if (ts && now - ts < 10000) return res.status(429).json({ error: "slow" });

    // Growth cap: stops someone just sending 999999999.
    const elapsed = ts ? Math.min((now - ts) / 1000, 86400) : 0;
    const cap = ts ? prev + 2000 + elapsed * (200 + prev * 0.05) : MAX_FIRST;
    score = Math.min(score, Math.floor(cap));

    const cmds = [];
    if (claimed === 1) cmds.push(["HSET", key, "name", name]);
    if (score > prev || claimed === 1) {
      cmds.push(["HSET", key, "score", Math.max(score, prev), "ts", now]);
      cmds.push(["ZADD", "lb", Math.max(score, prev), display]);
    } else {
      cmds.push(["HSET", key, "ts", now]);
    }
    cmds.push(["ZREVRANGE", "lb", 0, 9, "WITHSCORES"]);
    cmds.push(["ZREVRANK", "lb", display]);

    const out = await pipeline(cmds);
    const rank = out[out.length - 1];
    const top = parseTop(out[out.length - 2]);
    res.status(200).json({ ok: true, best: Math.max(score, prev), rank: rank === null ? null : rank + 1, top });
  } catch (e) {
    res.status(500).json({ error: "server" });
  }
};
