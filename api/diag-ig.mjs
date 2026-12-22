export default async function handler(req, res) {
  const H = String((req.query && req.query.h) || "garota.nomade").replace(/[^a-z0-9._]/gi, "");
  const out = [];
  // A: embed first, reuse cookies
  for (let i = 0; i < 4; i++) {
    const e = await fetch("https://www.instagram.com/" + H + "/embed/", { headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" } });
    await e.text();
    const ck = (e.headers.getSetCookie ? e.headers.getSetCookie() : []).map((c) => c.split(";")[0]).join("; ");
    const r = await fetch("https://www.instagram.com/" + H + "/", { headers: { "User-Agent": "Twitterbot/1.0", ...(ck ? { Cookie: ck } : {}) } });
    const t = await r.text();
    out.push("embedcookies[" + (ck ? ck.split(";").length : 0) + "] " + (t.includes("on Instagram: &quot;") ? "BIO" : "LOGIN"));
  }
  // B: plain sequential retries up to 10, count attempts needed
  let tries = 0, got = false;
  while (tries < 10 && !got) {
    tries++;
    const r = await fetch("https://www.instagram.com/" + H + "/", { headers: { "User-Agent": "Twitterbot/1.0" } });
    const t = await r.text();
    if (t.includes("on Instagram: &quot;")) got = true;
  }
  out.push("retry10: got=" + got + " tries=" + tries);
  tries = 0; got = false;
  while (tries < 10 && !got) {
    tries++;
    const r = await fetch("https://www.instagram.com/" + H + "/", { headers: { "User-Agent": "Twitterbot/1.0" } });
    const t = await r.text();
    if (t.includes("on Instagram: &quot;")) got = true;
  }
  out.push("retry10b: got=" + got + " tries=" + tries);
  res.status(200).json({ out });
}
