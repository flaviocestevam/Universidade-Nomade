import {
  CATS,
  PROF_ORDER,
  classifyCategory,
  classifyProfession,
  fetchInstagramProfile,
  isBloqueado,
  loadExistingNomades,
  parseBody,
  parseHandle,
  verifyAuth,
} from "./_lib/nomades.mjs";

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido. Use POST." });
  }

  const auth = verifyAuth(req);
  if (!auth.ok) {
    return res.status(401).json({ error: auth.reason });
  }

  const body = parseBody(req);
  const existing = await loadExistingNomades();

  if (body.ping) {
    return res.status(200).json({
      ok: true,
      total_atual: existing.total,
      categorias: CATS,
      profissoes: PROF_ORDER,
    });
  }

  let rawLines = [];
  if (Array.isArray(body.urls)) {
    rawLines = body.urls.map(String);
  } else if (typeof body.urls === "string") {
    rawLines = body.urls.split(/[\n,;]+/);
  }
  rawLines = rawLines.map((s) => s.trim()).filter(Boolean);

  if (!rawLines.length) {
    return res.status(400).json({ error: "Cole pelo menos uma URL ou @handle do Instagram." });
  }

  const seen = new Set();
  const toFetch = [];
  const duplicados = [];
  const bloqueados = [];
  const invalidos = [];

  for (const raw of rawLines.slice(0, 35)) {
    const slug = parseHandle(raw);
    if (!slug) {
      invalidos.push({ entrada: raw, motivo: "URL ou @handle inválido" });
      continue;
    }
    if (seen.has(slug)) continue;
    seen.add(slug);

    if (isBloqueado(slug, "")) {
      bloqueados.push({ handle: "@" + slug, motivo: "Perfil na lista de bloqueio permanente (Nômade Raiz)" });
      continue;
    }
    if (existing.slugs.has(slug)) {
      duplicados.push({ handle: "@" + slug, motivo: "Já cadastrado no diretório" });
      continue;
    }
    toFetch.push(slug);
  }

  const novos = [];
  const CONCURRENCY = 5;
  for (let i = 0; i < toFetch.length; i += CONCURRENCY) {
    const batch = toFetch.slice(i, i + CONCURRENCY);
    const results = await Promise.all(batch.map((slug) => fetchInstagramProfile(slug)));
    for (const p of results) {
      if (isBloqueado(p.slug, p.nome)) {
        bloqueados.push({ handle: "@" + p.slug, motivo: "Nome/perfil na lista de bloqueio permanente (Nômade Raiz)" });
        continue;
      }
      const catInfo = classifyCategory(p.slug, p.nome, p.bio);
      const profissao = classifyProfession(p.bio, p.nome);
      novos.push({
        handle: p.slug,
        nome: p.nome,
        bio: p.bio,
        foto_url: p.foto_url,
        youtube: "",
        profissao,
        categoria: catInfo.categoria,
        confianca: catInfo.confianca,
        motivo: catInfo.motivo,
        ig_ok: p.ig_ok,
        aviso: p.aviso,
      });
    }
  }

  return res.status(200).json({
    ok: true,
    total_atual: existing.total,
    categorias: CATS,
    profissoes: PROF_ORDER,
    novos,
    duplicados,
    bloqueados,
    invalidos,
  });
}
