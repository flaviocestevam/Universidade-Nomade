import crypto from "node:crypto";

export const CATS = [
  "Carro / Motorhome / Vanlife",
  "Casal",
  "Mulher solo",
  "Homem solo",
  "Com pet",
  "40+ / 50+ / Aposentados",
  "Jovens / Recém-chegados",
];

export const PROF_ORDER = [
  "Programador / TI",
  "Designer",
  "Marketing / Tráfego",
  "Fotógrafo / Videomaker",
  "Psicólogo(a)",
  "Professor(a)",
  "Advogado(a)",
  "Contador(a)",
  "Jornalista / Redator(a)",
  "Arquiteto(a)",
  "Saúde / Medicina / Nutrição",
  "Engenheiro(a)",
  "Empreendedor(a) / Consultor(a)",
  "Artista / Músico(a)",
  "Gastronomia / Chef",
  "Tradução / Idiomas",
];

const RESERVED_IG = new Set([
  "p", "reel", "reels", "stories", "explore", "tv", "accounts", "direct", "about", "legal", "developer", "api",
]);

const BLOCKLIST_NOMADES = new Set([
  "nomaderaiz",
  "onomaderaiz",
]);

export function normKey(s) {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function normText(s) {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function isBloqueado(slug = "", nome = "") {
  const ns = normKey(slug);
  const nn = normKey(nome);
  return BLOCKLIST_NOMADES.has(ns) || ns.includes("nomaderaiz") || nn.includes("nomaderaiz");
}

export function verifyAuth(req) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected) return { ok: false, reason: "ADMIN_PASSWORD não configurada no servidor." };
  let provided = "";
  const headerPwd = req.headers["x-admin-password"];
  if (typeof headerPwd === "string" && headerPwd.trim()) {
    provided = headerPwd.trim();
  } else {
    const auth = req.headers["authorization"];
    if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
      provided = auth.slice(7).trim();
    }
  }
  if (!provided) return { ok: false, reason: "Senha não informada." };
  const h1 = crypto.createHash("sha256").update(expected, "utf8").digest();
  const h2 = crypto.createHash("sha256").update(provided, "utf8").digest();
  if (!crypto.timingSafeEqual(h1, h2)) {
    return { ok: false, reason: "Senha incorreta." };
  }
  return { ok: true };
}

export function parseHandle(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  if (m) {
    s = m[1];
  } else {
    s = s.replace(/^@+/, "").split(/[/?#\s]/)[0];
  }
  s = s.toLowerCase().trim();
  if (!s || RESERVED_IG.has(s) || !/^[a-z0-9._]{1,30}$/.test(s)) return "";
  return s;
}

export function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "object") return req.body;
  try {
    return JSON.parse(String(req.body));
  } catch {
    return {};
  }
}

export function cleanBio(raw) {
  let b = String(raw || "").replace(/\r/g, "");
  if (/Followers,\s*.*Following/i.test(b) || /seguidores,\s*.*seguindo/i.test(b)) {
    const m = b.match(/from\s+[^:]+:\s*"?([\s\S]+?)"?$/i);
    b = m ? m[1] : "";
  }
  b = b.replace(/https?:\/\/\S+|\bwww\.\S+|\b[\w.-]+\.(?:com|com\.br|site|ly)\/\S*/gi, " ");
  b = b.replace(/\S+@\S+\.\w+/g, " ");
  b = b.replace(/[+]?\s*(?:de\s+)?\d[\d.,]*\s*(?:mil|k|m|mi)?\s*(?:de\s+)?(?:seguidores|seguidor|inscritos|inscrito|assinantes|followers|subscribers)\b(?:\s+no\s+\w+)?/gi, " ");
  b = b.replace(/[+]?\s*(?:de\s+)?\d[\d.,]*\s*(?:mil|k)\s*(?:de\s+vizinhos(?:\s+no\s+\w+)?|na\s+rede\s+vizinha)/gi, " ");
  b = b.replace(/\b(tiktok|instagram|youtube)\s+\d[\d.,]*\s*(?:mil|k)\b/gi, "$1");
  b = b.replace(/\bcom\s+\d[\d.,]*\s*k(?=[^\w\s]|\s)/gi, " ");

  const lines = [];
  for (let ln of b.split("\n")) {
    ln = ln.replace(/[ \t]+/g, " ").trim();
    ln = ln.replace(/^[\s•·|/↓↳—\-_:;,.>⋗➙]+/, "").replace(/[\s•·|/↓↳—\-_:;,]+$/, "");
    if (!ln || !/[\p{L}\p{N}]/u.test(ln)) continue;
    if (/^(links?( e mais)?|link na bio|clique (aqui )?.*|saiba mais.*|veja .*|confira.*)$/i.test(ln)) continue;
    lines.push(ln);
  }
  let t = lines.join(" · ").replace(/\s+/g, " ").replace(/(\s*·\s*){2,}/g, " · ").replace(/^[\s·]+|[\s·]+$/g, "");
  t = t.replace(/\b(?:seguidores|seguidor|inscritos|inscrito|followers|subscribers)\b/gi, "").replace(/\s{2,}/g, " ").trim();
  return t;
}

const PROF_RULES = [
  ["Programador / TI", /\b(programador|programadora|developer|desenvolvedor|desenvolvedora|software engineer|engenheir[oa] de software|dev sr|dev\b(?! ?devagar)|trabalho remoto como ti|cientista de dados|engenheir[oa] de inteligencia artificial|cientista da computacao)\b/g],
  ["Designer", /\b(designer|design grafico)\b/g],
  ["Marketing / Tráfego", /\b(trafego pago|gestao de trafego|gestor de trafego|gestora de trafego|social midia|social media|publicitari[oa]|marketing digital|digital ?marketing|consultor de growth|afiliad[oa] de marketing)\b/g],
  ["Fotógrafo / Videomaker", /\b(fotograf[oa]|videomaker|videomakers|video maker|filmmaker|videographer|produtor audiovisual|produtora audiovisual)\b/g],
  ["Psicólogo(a)", /\b(psicolog[oa]|psicoterapia|terapia cognitivo)\b/g],
  ["Professor(a)", /\b(professor|professora|teacher|profe de|ensino ingles|ensinando portugues e ingles)\b/g],
  ["Advogado(a)", /\b(advogad[oa]|adv nomade)\b/g],
  ["Contador(a)", /\b(contador|contadora|ciencias contabeis)\b/g],
  ["Jornalista / Redator(a)", /\b(jornalista|redator|redatora|copywriter)\b/g],
  ["Arquiteto(a)", /\b(arquitet[oa]s?)\b/g],
  ["Saúde / Medicina / Nutrição", /\b(farmaceutic[oa]|nutricionista|medic[oa] veterinari[oa]|medicina veterinaria|fisioterapeuta|dentista|enfermeir[oa]|medic[oa])\b/g],
  ["Engenheiro(a)", /\b(engenheir[oa]|engineer)\b/g],
  ["Empreendedor(a) / Consultor(a)", /\b(empreendedor|empreendedora|empreendedores|empresari[oa]|entrepreneur|ceo|founder|fundador|fundadora|consultoria de viagem|consultor de viagem|consultora de viagem)\b/g],
  ["Artista / Músico(a)", /\b(tatuador|tatuadora|tatuadores|artista|artistas|rapper|baterista|music[oa]|cantor|cantora|atriz|ator)\b/g],
  ["Gastronomia / Chef", /\b(chef de cozinha|cozinheir[oa]|gastronom[oa])\b/g],
  ["Tradução / Idiomas", /\b(tradutor|tradutora|interprete)\b/g],
];
const PROF_NEG = /(ex-|ex |para quem|quer ser|ser |futur[oa] |de advogad[oa] a|historias inspiradoras de |inspiradoras de )/;

export function classifyProfession(bio, nome) {
  for (const src of [bio || "", nome || ""]) {
    const t = normText(src);
    const hits = [];
    PROF_RULES.forEach(([prof, rx], idx) => {
      rx.lastIndex = 0;
      let m;
      while ((m = rx.exec(t)) !== null) {
        const pre = t.slice(Math.max(0, m.index - 25), m.index);
        if (PROF_NEG.test(pre)) continue;
        if (prof === "Advogado(a)" && /^\s+a\s+\w+/.test(t.slice(m.index + m[0].length))) continue;
        if (prof === "Saúde / Medicina / Nutrição" && (/estudante de $/.test(pre) || pre.trimEnd().endsWith("/"))) continue;
        hits.push([m.index, idx, prof]);
      }
    });
    if (hits.length) {
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      return hits[0][2];
    }
  }
  return "";
}

const FEMALE_NAMES = new Set([
  "maria","ana","julia","juliana","fernanda","camila","amanda","bruna","larissa","leticia","beatriz","gabriela",
  "mariana","patricia","carolina","carol","aline","vanessa","natalia","luiza","luisa","helena","sofia","laura",
  "isabella","isabela","manoela","manuela","rafaela","daniela","dani","paula","carla","claudia","raquel","renata",
  "simone","tatiane","thais","vitoria","yasmin","nayara","nay","laissa","stephanie","ste","damaris","damy","joana",
  "ingrid","livia","barbara","bianca","cecilia","clara","debora","eduarda","elisa","flavia","fla","giovanna","giovana",
  "jessica","lorena","luana","marcela","milena","nicole","priscila","sabrina","sara","sarah","taina","talita",
  "alessandra","alice","andreia","andressa","angelica","ariane","brenda","cintia","cristiane","dayane","diana",
  "elaine","erica","erika","fabiana","fabi","gisele","heloisa","isis","janaina","karen","karina","kelly","leila",
  "liliane","luciana","luciane","marina","mayara","melissa","michele","michelle","monica","nadia","pamela","poliana",
  "rebeca","regina","roberta","rosana","samara","silvia","solange","suelen","tamires","tatiana","tereza","valeria","viviane",
]);

const MALE_NAMES = new Set([
  "flavio","lucas","pedro","joao","gabriel","rafael","matheus","mateus","bruno","tiago","thiago","felipe","rodrigo",
  "eduardo","guilherme","gui","gustavo","marcelo","victor","vitor","diego","diogo","jorge","natan","nathan","allan",
  "alan","murilo","yan","henrique","carlos","andre","daniel","fernando","leonardo","leo","renato","ricardo","sergio",
  "paulo","marcos","marco","vinicius","vini","caio","igor","breno","davi","david","arthur","artur","miguel","bernardo",
  "heitor","samuel","enzo","alexandre","alex","anderson","antonio","augusto","cesar","claudio","cristiano","danilo",
  "douglas","edson","elias","emerson","erick","eric","evandro","fabio","fabricio","francisco","fred","gilberto",
  "hugo","ivan","jeferson","jefferson","jonas","jonathan","jose","julio","junior","leandro",
  "luiz","luis","manoel","manuel","marcio","mario","mauricio","mauro","mikis","nelson","otavio","patrick","raul",
  "renan","roberto","robson","rodolfo","rogerio","romulo","ronaldo","ruan","sandro","silvio","tales","thales",
  "vagner","valter","wagner","wallace","wellington","wendell","wesley","william","yuri",
]);

export function classifyCategory(handle = "", nome = "", bio = "") {
  const full = normText(nome + " " + bio + " " + handle);
  const bioNorm = normText(nome + " " + bio);

  const mCarro = full.match(/\b(motorhome|kombi|kombihome|vanlife|van life|camper|campervan|trailer|overland|4x4|casa sobre rodas|morando na kombi|morando no carro|morando na van|morando de carro|vivendo na estrada|buslife|motohome|expedicao de carro|sprinter|furgao)\b/);
  if (mCarro) {
    return {
      categoria: "Carro / Motorhome / Vanlife",
      confianca: "alta",
      motivo: 'Menção a "' + mCarro[1] + '" no perfil',
    };
  }

  const mPet = bioNorm.match(/\b(com pet|com pets|com cachorro|com cachorra|com caes|com cao|com gato|com gata|pet friendly|petfriendly|cachorro viajante|gato viajante|meu cachorro|minha cachorra|meus caes)\b/) || /[🐾🐶🐕🐈]/.exec(nome + " " + bio);
  if (mPet) {
    return {
      categoria: "Com pet",
      confianca: "alta",
      motivo: 'Menção a pet ("' + mPet[0] + '") no perfil',
    };
  }

  const mSenior = bioNorm.match(/\b(aposentad[oa]s?|40\+|50\+|60\+|40 anos|50 anos|60 anos|terceira idade|melhor idade|depois dos 40|depois dos 50|aos 50|aos 60|maturidade)\b/);
  if (mSenior) {
    return {
      categoria: "40+ / 50+ / Aposentados",
      confianca: "alta",
      motivo: 'Menção a "' + mSenior[1] + '" no perfil',
    };
  }

  const mCasal = full.match(/\b(casal|nos dois|somos um casal|marido e mulher|vida a dois|viajando a dois|por ai a dois|2 brasileiros|dois brasileiros|couple|namorados|noivos|esposa e|esposo e)\b/);
  if (mCasal) {
    return {
      categoria: "Casal",
      confianca: "alta",
      motivo: 'Menção a "' + mCasal[1] + '" no perfil',
    };
  }
  const nomeTwo = (nome || "").match(/^([A-ZÀ-Ý][a-zà-ÿ]{2,})\s*(?:e|&|\+)\s*([A-ZÀ-Ý][a-zà-ÿ]{2,})\b/);
  if (nomeTwo) {
    const n1 = normText(nomeTwo[1]);
    const n2 = normText(nomeTwo[2]);
    if ((FEMALE_NAMES.has(n1) || MALE_NAMES.has(n1)) && (FEMALE_NAMES.has(n2) || MALE_NAMES.has(n2))) {
      return {
        categoria: "Casal",
        confianca: "alta",
        motivo: 'Dois nomes no perfil ("' + nomeTwo[1] + ' e ' + nomeTwo[2] + '")',
      };
    }
  }

  const mJovem = bioNorm.match(/\b(18 anos|19 anos|20 anos|21 anos|22 anos|23 anos|24 anos|universitari[oa]|recem chegado|recem-chegado|primeiro mochilao|comecando no nomadismo|jovem nomade|gen z|geracao z)\b/);
  if (mJovem) {
    return {
      categoria: "Jovens / Recém-chegados",
      confianca: "alta",
      motivo: 'Menção a "' + mJovem[1] + '" no perfil',
    };
  }

  const mFem = bioNorm.match(/\b(viajando sozinha|mulher solo|mochileira|brasileira|ela\/dela|she\/her|empreendedora|desenvolvedora|programadora|psicologa|advogada|professora|nutricionista|medica|arquiteta|fotografa|jornalista|mae|mulher)\b/);
  const mMasc = bioNorm.match(/\b(viajando sozinho|homem solo|mochileiro|brasileiro|ele\/dele|he\/him|empreendedor|desenvolvedor|programador|psicologo|advogado|professor|medico|arquiteto|fotografo|pai|homem)\b/);

  if (mFem && !mMasc) {
    return {
      categoria: "Mulher solo",
      confianca: "alta",
      motivo: 'Bio indica perfil feminino solo ("' + mFem[1] + '")',
    };
  }
  if (mMasc && !mFem) {
    return {
      categoria: "Homem solo",
      confianca: "alta",
      motivo: 'Bio indica perfil masculino solo ("' + mMasc[1] + '")',
    };
  }

  const firstWord = normText((nome || "").trim().split(/[\s|•·\-–—/(),]+/)[0] || "");
  if (FEMALE_NAMES.has(firstWord)) {
    return {
      categoria: "Mulher solo",
      confianca: "media",
      motivo: 'Primeiro nome "' + firstWord + '" sugere Mulher solo — confirme se viaja solo',
    };
  }
  if (MALE_NAMES.has(firstWord)) {
    return {
      categoria: "Homem solo",
      confianca: "media",
      motivo: 'Primeiro nome "' + firstWord + '" sugere Homem solo — confirme se viaja solo',
    };
  }

  return {
    categoria: "",
    confianca: "revisar",
    motivo: "Sem pista clara na bio ou nome — escolha a categoria manualmente",
  };
}

function unescapeHtml(s) {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));
}

export async function fetchInstagramProfile(slug) {
  const url = "https://www.instagram.com/" + slug + "/";
  const attempts = [
    {
      name: "googlebot-en",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
        "Accept-Language": "en-US,en;q=0.9",
      },
    },
    {
      name: "fbexternalhit",
      headers: {
        "User-Agent": "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
        "Accept-Language": "en-US,en;q=0.9",
      },
    },
    {
      name: "whatsapp",
      headers: {
        "User-Agent": "WhatsApp/2.23.20.0 A",
        "Accept-Language": "en-US,en;q=0.9",
      },
    },
  ];

  const isLoginWall = (respUrl, title, desc) => {
    const u = String(respUrl || "").toLowerCase();
    const t = String(title || "").trim().toLowerCase();
    const d = String(desc || "").toLowerCase();
    if (u.includes("/accounts/login")) return true;
    if (t === "entrar" || t === "login" || t === "instagram" || t.startsWith("login •")) return true;
    if (d.includes("bem-vindo novamente ao instagram") || d.includes("welcome back to instagram") || d.includes("create an account or log in")) return true;
    return false;
  };

  let best = null;
  let lastErr = "";

  for (const att of attempts) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const resp = await fetch(url, {
        headers: att.headers,
        redirect: "follow",
        signal: ctrl.signal,
      });
      const html = await resp.text();
      if (!resp.ok || !html) {
        lastErr = "HTTP " + resp.status;
        continue;
      }

      let rawTitle = "";
      const mTitle = html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i) || html.match(/<title>([^<]*)<\/title>/i);
      if (mTitle) rawTitle = unescapeHtml(mTitle[1]).trim();

      let rawDesc = "";
      const mDesc = html.match(/<meta\s+(?:property="og:description"|name="description")\s+content="([^"]*)"/i);
      if (mDesc) rawDesc = unescapeHtml(mDesc[1]).trim();

      if (isLoginWall(resp.url, rawTitle, rawDesc)) {
        lastErr = "login wall (" + att.name + ")";
        continue;
      }

      let nome = slug;
      if (rawTitle) {
        const t = rawTitle
          .replace(/\s*\(@[^)]+\).*$/i, "")
          .replace(/\s*[•·|]\s*(?:Instagram|Fotos e v[ií]deos).*$/i, "")
          .trim();
        if (t && !/^(instagram|entrar|login)$/i.test(t)) {
          nome = t;
        }
      }

      let bioRaw = "";
      const slugEsc = slug.replace(/[.*+?^()|[\]\\]/g, "\\$&");
      const mBioExact = html.match(new RegExp('"username":"' + slugEsc + '"[^{}]*?"biography":"((?:\\.|[^"\\])*)"', "i"));
      const mBioAny = mBioExact || html.match(/"biography":"((?:\\.|[^"\\])*)"/);
      if (mBioAny) {
        try {
          bioRaw = JSON.parse('"' + mBioAny[1] + '"');
        } catch {
          bioRaw = mBioAny[1];
        }
      }
      if (!bioRaw && rawDesc) {
        // Só usa og:description se houver bio depois do padrão de contagem
        const mAfter = rawDesc.match(/from\s+[^:]+:\s*"?([\s\S]+?)"?$/i) || rawDesc.match(/de\s+[^:]+:\s*"?([\s\S]+?)"?$/i);
        if (mAfter && !/^(?:See Instagram|Veja as fotos)/i.test(mAfter[1])) {
          bioRaw = mAfter[1];
        }
      }

      let fotoUrl = "";
      const mImg = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i);
      if (mImg) {
        const u = unescapeHtml(mImg[1]);
        if (u && !/rsrc\.php|static\.cdninstagram\.com\/rsrc/i.test(u)) {
          fotoUrl = u;
        }
      }

      const bio = cleanBio(bioRaw);
      const cand = {
        slug,
        ig_ok: nome !== slug || Boolean(bio) || Boolean(fotoUrl),
        nome,
        bio,
        foto_url: fotoUrl,
        aviso: "",
      };
      if (cand.ig_ok && cand.bio && cand.foto_url) {
        return cand;
      }
      if (!best || (cand.ig_ok && !best.ig_ok) || (cand.foto_url && !best.foto_url)) {
        best = cand;
      }
    } catch (err) {
      lastErr = err?.name === "AbortError" ? "timeout" : "erro de rede";
    } finally {
      clearTimeout(timer);
    }
  }

  if (best && best.ig_ok) {
    if (!best.bio) {
      best.aviso = "Foto e nome carregados do Instagram; a bio não veio pública (você pode colar ou editar abaixo).";
    }
    return best;
  }

  return {
    slug,
    ig_ok: false,
    nome: slug,
    bio: "",
    foto_url: "",
    aviso: "Instagram limitou a prévia pública (" + (lastErr || "sem dados") + ") — preencha nome/bio e escolha a categoria abaixo.",
  };
}

export async function loadExistingNomades() {
  const urls = [
    "https://raw.githubusercontent.com/flaviocestevam/Universidade-Nomade/main/assets/dados/nomades.json",
    "https://universidadenomade.com.br/assets/dados/nomades.json",
  ];
  for (const u of urls) {
    try {
      const resp = await fetch(u, { cache: "no-store" });
      if (resp.ok) {
        const list = await resp.json();
        if (Array.isArray(list)) {
          return {
            slugs: new Set(list.map((d) => String(d.slug || "").toLowerCase())),
            total: list.length,
          };
        }
      }
    } catch {
      // fallback
    }
  }
  return { slugs: new Set(), total: 0 };
}
