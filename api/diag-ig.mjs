export default async function handler(req, res) {
  const H = String((req.query && req.query.h) || "garota.nomade").replace(/[^a-z0-9._]/gi, "");
  const UAS = {
    tb: "Twitterbot/1.0",
    tb2: "Mozilla/5.0 (compatible; Twitterbot/1.0)",
    gb: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    sl: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
    tg: "TelegramBot (like TwitterBot)",
    pi: "Pinterestbot/1.0",
    sk: "SkypeUriPreview Preview/0.5",
    rd: "redditbot/1.0",
    vk: "vkShare; +http://vk.com/dev/Share",
    ifr: "Iframely/1.3.1 (+https://iframely.com/docs/about)",
    emb: "Embedly/0.2",
    ya: "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)",
    ddg: "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)",
    mea: "meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)",
    fbc: "facebookcatalog/1.0",
    gp: "Google-InspectionTool",
    li: "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
    wa: "WhatsApp/2.23.20.0 A",
  };
  const paths = { p: "/" + H + "/", e: "/" + H + "/embed/", c: "/" + H + "/embed/captioned/" };
  const jobs = [];
  const sel = req.query && req.query.ua ? String(req.query.ua).split(",") : Object.keys(UAS);
  const psel = req.query && req.query.path ? String(req.query.path).split(",") : ["p"];
  for (const pk of psel) for (const uk of sel) jobs.push([pk, uk]);
  const out = await Promise.all(jobs.map(async ([pk, uk]) => {
    try {
      const r = await fetch("https://www.instagram.com" + paths[pk], { headers: { "User-Agent": UAS[uk] || uk, "Accept-Language": "en-US,en;q=0.9" }, redirect: "follow" });
      const t = await r.text();
      const desc = ((t.match(/<meta\s+content="([^"]*)"\s+name="description"/i) || t.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || "");
      return pk + "/" + uk + " " + r.status + " " + (r.url.includes("/accounts/login") ? "LOGIN" : "ok") + " len=" + t.length + " bio=" + (/on Instagram: &quot;|biography/.test(t) ? "Y" : "n") + " desc=" + desc.slice(0, 60);
    } catch (e) { return pk + "/" + uk + " ERR " + e.message; }
  }));
  res.status(200).json({ region: process.env.VERCEL_REGION, out });
}
