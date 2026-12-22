export default async function handler(req, res) {
  const H = String((req.query && req.query.h) || "garota.nomade").replace(/[^a-z0-9._]/gi, "");
  const variants = {
    plain: ["https://www.instagram.com/" + H + "/", { "User-Agent": "Twitterbot/1.0" }],
    lang: ["https://www.instagram.com/" + H + "/", { "User-Agent": "Twitterbot/1.0", "Accept-Language": "en-US,en;q=0.9" }],
    accept: ["https://www.instagram.com/" + H + "/", { "User-Agent": "Twitterbot/1.0", Accept: "text/html,application/xhtml+xml" }],
    nofollow: ["https://www.instagram.com/" + H + "/", { "User-Agent": "Twitterbot/1.0" }, "manual"],
    noWww: ["https://instagram.com/" + H + "/", { "User-Agent": "Twitterbot/1.0" }],
    hl: ["https://www.instagram.com/" + H + "/?hl=en", { "User-Agent": "Twitterbot/1.0" }],
    igsh: ["https://www.instagram.com/" + H + "/?igsh=1", { "User-Agent": "Twitterbot/1.0" }],
    http: ["http://www.instagram.com/" + H + "/", { "User-Agent": "Twitterbot/1.0" }],
  };
  const n = Math.min(Number((req.query && req.query.n) || 3), 6);
  const out = {};
  for (const [k, [url, headers, redirect]] of Object.entries(variants)) {
    out[k] = [];
    for (let i = 0; i < n; i++) {
      try {
        const r = await fetch(url, { headers, redirect: redirect || "follow" });
        const t = await r.text();
        const loc = r.headers.get("location") || "";
        out[k].push(r.status + (r.url.includes("/accounts/login") || loc.includes("/accounts/login") ? " LOGIN" : " ok") + (t.includes("on Instagram: &quot;") ? " BIO" : "") + (loc ? " loc=" + loc.slice(0, 50) : ""));
      } catch (e) { out[k].push("ERR " + e.message); }
    }
  }
  res.status(200).json({ out });
}
