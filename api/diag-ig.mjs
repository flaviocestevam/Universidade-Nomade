export default async function handler(req, res) {
  const H = String((req.query && req.query.h) || "garota.nomade").replace(/[^a-z0-9._]/gi, "");
  const UA = {
    twitterbot: "Twitterbot/1.0",
    googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    bingbot: "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    fb: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    slack: "Slackbot-LinkExpanding 1.0",
    discord: "Discordbot/2.0",
    telegram: "TelegramBot (like TwitterBot)",
    linkedin: "LinkedInBot/1.0",
    applebot: "Mozilla/5.0 (compatible; Applebot/0.1; +http://www.apple.com/go/applebot)",
    whatsapp: "WhatsApp/2.23.20.0 A",
    chrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
  };
  const only = req.query && req.query.ua ? String(req.query.ua).split(",") : Object.keys(UA);
  const out = [];
  for (const k of only) {
    const url = "https://www.instagram.com/" + H + "/";
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA[k] || k, "Accept-Language": "en-US,en;q=0.9" }, redirect: "follow" });
      const txt = await r.text();
      const desc = ((txt.match(/<meta\s+content="([^"]*)"\s+name="description"/i) || txt.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || "");
      const og = ((txt.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i) || [])[1] || "");
      out.push({ ua: k, status: r.status, final: r.url.slice(0, 70), len: txt.length, og: og.slice(0, 70), desc: desc.slice(0, 300), biojson: /"biography"/.test(txt) });
    } catch (e) { out.push({ ua: k, error: String(e) }); }
  }
  res.setHeader("Content-Type", "application/json");
  res.status(200).json({ region: process.env.VERCEL_REGION || "", out });
}
