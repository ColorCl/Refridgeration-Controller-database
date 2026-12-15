// Serves the catalogue data only to signed-in users with a confirmed email.
// The data file lives in /private, which is not part of the public site.
const fs = require("fs");
const path = require("path");

const SUPABASE_URL = process.env.SUPABASE_URL || "https://mrcwbelknxmuvnitirpg.supabase.co";
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_5n1cYc68zLjpERIbgcLGrQ_BeFXnAgV";
let data = null;

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  const m = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(req.headers.authorization || "");
  if (!m) return res.status(401).json({ error: "Sign in required" });
  let user;
  try {
    const r = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + m[1] } });
    if (!r.ok) return res.status(401).json({ error: "Session expired. Sign in again." });
    user = await r.json();
  } catch (e) {
    return res.status(502).json({ error: "Could not check your sign-in. Try again." });
  }
  if (!user || !user.id || !(user.email_confirmed_at || user.confirmed_at)) {
    return res.status(403).json({ error: "Confirm your email first." });
  }
  data = data || fs.readFileSync(path.join(process.cwd(), "private", "catalogue.json"));
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(200).send(data);
};
