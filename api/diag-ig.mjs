export default async function handler(req, res) {
  const H = String((req.query && req.query.h) || "garota.nomade").replace(/[^a-z0-9._]/gi, "");
  const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";
  const qs = [
    ["bing", "https://www.bing.com/search?q=" + encodeURIComponent("instagram " + H) + "&setlang=pt-BR", UA],
    ["bing2", "https://www.bing.com/search?q=" + encodeURIComponent('"' + H + '" instagram'), UA],
    ["ddg", "https://html.duckduckgo.com/html/?q=" + encodeURIComponent("instagram " + H), UA],
    ["ddglite", "https://lite.duckduckgo.com/lite/?q=" + encodeURIComponent("instagram " + H), UA],
    ["brave", "https://search.brave.com/search?q=" + encodeURIComponent("instagram " + H), UA],
    ["yahoo", "https://search.yahoo.com/search?p=" + encodeURIComponent("instagram " + H), UA],
    ["mojeek", "https://www.mojeek.com/search?q=" + encodeURIComponent("instagram " + H), UA],
    ["startpage", "https://www.startpage.com/do/search?q=" + encodeURIComponent("instagram " + H), UA],
    ["google", "https://www.google.com/search?q=" + encodeURIComponent("instagram " + H) + "&hl=pt-BR", UA],
    ["yandex", "https://yandex.com/search/?text=" + encodeURIComponent("instagram " + H), UA],
    ["ecosia", "https://www.ecosia.org/search?q=" + encodeURIComponent("instagram " + H), UA],
  ];
  const out = await Promise.all(qs.map(async ([k, url, ua]) => {
    try {
      const r = await fetch(url, { headers: { "User-Agent": ua, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8", Accept: "text/html" }, redirect: "follow" });
      const t = await r.text();
      const hits = [];
      const re = /(Garota n[^<"]{0,80}|Mila Pelo[^<"]{0,80}|on Instagram[^<"]{0,120})/g;
      let m; while ((m = re.exec(t)) && hits.length < 3) hits.push(m[1]);
      return k + " " + r.status + " len=" + t.length + " hits=" + JSON.stringify(hits);
    } catch (e) { return k + " ERR " + e.message; }
  }));
  res.status(200).json({ out });
}
