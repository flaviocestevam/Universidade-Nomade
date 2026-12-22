async function one(H, ua = "Twitterbot/1.0") {
  try {
    const r = await fetch("https://www.instagram.com/" + H + "/", { headers: { "User-Agent": ua } });
    const t = await r.text();
    return t.includes("on Instagram: &quot;") ? t : "";
  } catch { return ""; }
}
export default async function handler(req, res) {
  const H = String((req.query && req.query.h) || "garota.nomade").replace(/[^a-z0-9._]/gi, "");
  const mode = String((req.query && req.query.mode) || "par");
  const t0 = Date.now();
  let tries = 0, got = "";
  if (mode === "par") {
    // rounds of 3 parallel requests, up to 6 rounds
    for (let round = 0; round < 6 && !got; round++) {
      const rs = await Promise.all([one(H), one(H), one(H)]);
      tries += 3;
      got = rs.find(Boolean) || "";
    }
  } else if (mode === "hedge") {
    // sequential with small spacing, up to 18
    while (tries < 18 && !got) { tries++; got = await one(H); if (!got) await new Promise((r) => setTimeout(r, 150)); }
  }
  const desc = (got.match(/<meta\s+content="([^"]*)"\s+name="description"/i) || [])[1] || "";
  res.status(200).json({ mode, tries, got: !!got, ms: Date.now() - t0, desc: desc.slice(0, 200) });
}
