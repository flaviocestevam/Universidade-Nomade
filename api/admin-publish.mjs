import {
  CATS,
  PROF_ORDER,
  cleanBio,
  isBloqueado,
  loadExistingNomades,
  parseBody,
  parseHandle,
  verifyAuth,
} from "./_lib/nomades.mjs";

const REPO = "flaviocestevam/Universidade-Nomade";
const VALID_CATS = new Set(CATS);
const VALID_PROFS = new Set(PROF_ORDER);

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido. Use POST." });
  }

  const auth = verifyAuth(req);
  if (!auth.ok) {
    return res.status(401).json({ error: auth.reason });
  }

  const ghToken = process.env.GITHUB_DISPATCH_TOKEN || "";
  if (!ghToken) {
    return res.status(500).json({ error: "GITHUB_DISPATCH_TOKEN não configurado na Vercel." });
  }

  const body = parseBody(req);
  const items = Array.isArray(body.perfis) ? body.perfis : [];
  if (!items.length) {
    return res.status(400).json({ error: "Nenhum perfil enviado para publicação." });
  }
  if (items.length > 35) {
    return res.status(400).json({ error: "Envie no máximo 35 perfis por lote." });
  }

  const existing = await loadExistingNomades();
  const seen = new Set();
  const sanitized = [];
  const errors = [];

  for (const item of items) {
    const slug = parseHandle(item?.handle || item?.slug || item?.url || "");
    const nome = String(item?.nome || "").trim() || slug;
    const categoria = String(item?.categoria || "").trim();
    const bio = cleanBio(item?.bio || "");
    let profissao = String(item?.profissao || "").trim();
    if (profissao && !VALID_PROFS.has(profissao)) profissao = "";
    const fotoUrl = String(item?.foto_url || "").trim();
    let youtube = String(item?.youtube || "").trim();
    if (youtube && !/^https?:\/\//i.test(youtube)) youtube = "https://" + youtube;

    if (!slug) {
      errors.push("Handle inválido na lista.");
      continue;
    }
    if (seen.has(slug)) continue;
    seen.add(slug);

    if (isBloqueado(slug, nome)) {
      errors.push("@" + slug + " está na lista de bloqueio permanente (Nômade Raiz) e não pode ser cadastrado.");
      continue;
    }
    if (existing.slugs.has(slug)) {
      errors.push("@" + slug + " já está cadastrado no diretório.");
      continue;
    }
    if (!VALID_CATS.has(categoria)) {
      errors.push("@" + slug + ": escolha uma das 7 categorias oficiais antes de publicar.");
      continue;
    }

    sanitized.push({
      handle: slug,
      nome,
      bio,
      categoria,
      profissao,
      foto_url: fotoUrl,
      youtube,
    });
  }

  if (errors.length) {
    return res.status(400).json({ error: errors.join(" | "), errors });
  }
  if (!sanitized.length) {
    return res.status(400).json({ error: "Nenhum perfil novo válido para publicar." });
  }

  const ghResp = await fetch("https://api.github.com/repos/" + REPO + "/dispatches", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + ghToken,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "universidade-nomade-admin",
    },
    body: JSON.stringify({
      event_type: "cadastrar-nomades",
      client_payload: { perfis: sanitized },
    }),
  });

  if (!ghResp.ok) {
    const txt = await ghResp.text().catch(() => "");
    return res.status(502).json({
      error: "Falha ao disparar GitHub Actions (HTTP " + ghResp.status + ").",
      detail: txt.slice(0, 300),
    });
  }

  return res.status(200).json({
    ok: true,
    enviados: sanitized.length,
    handles: sanitized.map((p) => "@" + p.handle),
    actions_url: "https://github.com/" + REPO + "/actions/workflows/cadastrar-nomades.yml",
    nomades_url: "https://universidadenomade.com.br/nomades",
  });
}
