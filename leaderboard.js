const { pipeline, parseTop } = require("./_redis");

module.exports = async (req, res) => {
  try {
    const [raw] = await pipeline([["ZREVRANGE", "lb", 0, 9, "WITHSCORES"]]);
    // Cached at the edge for 15s so many viewers cost very few Redis commands.
    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=30");
    res.status(200).json({ top: parseTop(raw) });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(500).json({ error: "server" });
  }
};
