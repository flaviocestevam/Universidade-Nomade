// Proxy de fotos de perfil do Instagram para a prévia do painel (evita bloqueio de hotlink no navegador).
export default async function handler(req, res) {
  const raw = String((req.query && req.query.u) || "");
  let url;
  try {
    url = new URL(raw);
  } catch {
    return res.status(400).send("URL inválida");
  }
  const host = url.hostname.toLowerCase();
  const allowed = url.protocol === "https:" && (host.endsWith(".cdninstagram.com") || host.endsWith(".fbcdn.net"));
  if (!allowed) return res.status(400).send("Origem não permitida");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(url.toString(), {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", Accept: "image/*" },
      signal: ctrl.signal,
    });
    const ct = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\//i.test(ct)) return res.status(502).send("Imagem indisponível");
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", ct);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    return res.status(200).send(buf);
  } catch {
    return res.status(502).send("Imagem indisponível");
  } finally {
    clearTimeout(timer);
  }
}
