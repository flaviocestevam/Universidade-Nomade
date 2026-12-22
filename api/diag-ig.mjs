export default async function handler(req, res) {
  const H = String((req.query && req.query.h) || "garota.nomade").replace(/[^a-z0-9._]/gi, "");
  const GB = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
  const tests = [
    ["profile-googlebot", "https://www.instagram.com/" + H + "/", { "User-Agent": GB, "Accept-Language": "en-US,en;q=0.9" }],
    ["profile-fb", "https://www.instagram.com/" + H + "/", { "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)" }],
    ["profile-bingbot", "https://www.instagram.com/" + H + "/", { "User-Agent": "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)" }],
    ["profile-twitterbot", "https://www.instagram.com/" + H + "/", { "User-Agent": "Twitterbot/1.0" }],
    ["embed-googlebot", "https://www.instagram.com/" + H + "/embed/", { "User-Agent": GB }],
    ["embed-browser", "https://www.instagram.com/" + H + "/embed/", { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36" }],
    ["wpi-www", "https://www.instagram.com/api/v1/users/web_profile_info/?username=" + H, { "User-Agent": "Mozilla/5.0", "x-ig-app-id": "936619743392459" }],
    ["wpi-i", "https://i.instagram.com/api/v1/users/web_profile_info/?username=" + H, { "User-Agent": "Mozilla/5.0", "x-ig-app-id": "936619743392459" }],
    ["jina-embed", "https://r.jina.ai/https://www.instagram.com/" + H + "/embed/", {}],
  ];
  const out = await Promise.all(tests.map(async ([name, url, headers]) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 15000);
    try {
      const r = await fetch(url, { headers, redirect: "follow", signal: ctrl.signal });
      const txt = await r.text();
      const bio = (txt.match(/"biography":"((?:\\.|[^"\\])*)"/) || [])[1] || "";
      const og = (txt.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i) || [])[1] || "";
      return { name, status: r.status, final: r.url, len: txt.length, bio: bio.slice(0, 120), og: og.slice(0, 100), mila: txt.includes("Mila"), desc: ((txt.match(/<meta\s+content="([^"]*)"\s+name="description"/i)||txt.match(/<meta\s+name="description"\s+content="([^"]*)"/i)||[])[1]||"").slice(0,400), img: ((txt.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i)||[])[1]||"").slice(0,80), ctx: txt.includes("contextJSON") };
    } catch (e) {
      return { name, error: String(e && e.message || e) };
    } finally { clearTimeout(t); }
  }));
  res.setHeader("Content-Type", "application/json");
  res.status(200).json({ region: process.env.VERCEL_REGION || "", out });
}
