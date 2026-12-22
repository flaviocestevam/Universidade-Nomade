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
  ["Psicólogo(a)", /\b(psicolog[oa]|psicologia|psicoterapia|terapia cognitivo)\b/g],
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
  "maria","ana","julia","juliana","fernanda","camila","amanda","bruna","larissa","leticia","beatriz","gabriela","mariana","patricia","carolina","carol","aline","vanessa","natalia","luiza","luisa","helena","sofia","laura","isabella","isabela","manoela","manuela","rafaela","daniela","dani","paula","carla","claudia","raquel","renata","simone","tatiane","thais","vitoria","yasmin","nayara","nay","laissa","stephanie","ste","damaris","damy","joana","ingrid","livia","barbara","bianca","cecilia","clara","debora","eduarda","elisa","flavia","fla","giovanna","giovana","jessica","lorena","luana","marcela","milena","nicole","priscila","sabrina","sara","sarah","taina","talita","alessandra","alice","andreia","andressa","angelica","ariane","brenda","cintia","cristiane","dayane","diana","elaine","erica","erika","fabiana","fabi","gisele","heloisa","isis","janaina","karen","karina","kelly","leila","liliane","luciana","luciane","marina","mayara","melissa","michele","michelle","monica","nadia","pamela","poliana","rebeca","regina","roberta","rosana","samara","silvia","solange","suelen","tamires","tatiana","tereza","valeria","viviane","mila","nati","nataly","alline","layane","nayane","thayna","mirele","madalena","paola","sophia","jaqueline","fabiola","mari","mary","gabi","babi","bella","isa","ju","sthe","denise","eliete","kelli","marcia","iza","cristina","adriana","adriane","ivone","vilma","cida","glauce","lais","bia","duda","malu","manu","luh","cris","paty","nanda","isadora","lara","antonella","agatha","emanuelle","franciele","graziele","karine","micheli","sheila","suellen","vera","raissa","isabel","isabele","silvana","eliane","neuza","neusa","soni","sonia","marta","angela","andrea","andréa","aparecida","fatima","fátima","conceicao","socorro","cleide","cleusa","dirce","edna","elaide","geni","ilda","ilza","ines","inês","ivete","janete","jussara","lena","ligia","lourdes","lucia","lurdes","mara","margarida","marilene","marilia","marisa","marlene","nadir","neide","nilza","noemia","odete","olga","raimunda","regiane","rita","rosa","rose","roseli","sandra","selma","suzana","tania","terezinha","valquiria","vania","zilda",
]);

const MALE_NAMES = new Set([
  "flavio","lucas","pedro","joao","gabriel","rafael","matheus","mateus","bruno","tiago","thiago","felipe","rodrigo","eduardo","guilherme","gui","gustavo","marcelo","victor","vitor","diego","diogo","jorge","natan","nathan","allan","alan","murilo","yan","henrique","carlos","andre","daniel","fernando","leonardo","leo","renato","ricardo","sergio","paulo","marcos","marco","vinicius","vini","caio","igor","breno","davi","david","arthur","artur","miguel","bernardo","heitor","samuel","enzo","alexandre","alex","anderson","antonio","augusto","cesar","claudio","cristiano","danilo","douglas","edson","elias","emerson","erick","eric","evandro","fabio","fabricio","francisco","fred","gilberto","hugo","ivan","jeferson","jefferson","jonas","jonathan","jose","julio","junior","leandro","luiz","luis","manoel","manuel","marcio","mario","mauricio","mauro","mikis","nelson","otavio","patrick","raul","renan","roberto","robson","rodolfo","rogerio","romulo","ronaldo","ruan","sandro","silvio","tales","thales","vagner","valter","wagner","wallace","wellington","wendell","wesley","william","yuri","nando","pablo","marlon","luciano","johnny","jhonny","tobias","bryan","wander","wanderson","nicolas","levy","jonathas","simao","natanael","neemias","reinan","fillipe","alyson","christhofer","dener","denner","rogo","giovanni","helio","ademir","adriano","agenor","ailton","airton","alberto","alcides","aldo","alfredo","almir","altair","alvaro","amilcar","amilton","anselmo","aristides","arnaldo","benedito","benicio","bento","caetano","cassio","celso","cicero","ciro","dario","deivid","denilson","dirceu","domingos","edmilson","ednaldo","edvaldo","elton","enoque","evaldo","everton","ezequiel","geraldo","gerson","getulio","gilmar","gilson","helder","humberto","ildo","isaias","ivanildo","jadson","jair","jairo","jean","joaquim","joel","josue","juarez","kleber","lino","marcelino","marino","milton","moacir","nilton","odair","orlando","osmar","osvaldo","raimundo","reginaldo","rivaldo","romario","rubens","saulo","sebastiao","sidnei","silas","silvano","ubirajara","valdir","valmir","vanderlei","vicente","virgilio","waldir","wilson","ademar",
]);

const NOT_NAMES = new Set([
  "nomade","nomades","digital","digitais","viagem","viagens","vida","mundo","turismo","trip","trips","travel","travels","dicas","roteiro","roteiros","lifestyle","aventura","aventuras","mochilao","mochileiro","mochileira","familia","pet","pets","dog","cafe","praia","sol","mar","arte","cultura","musica","foto","fotos","video","videos","films","film","studio","blog","canal","oficial","brasil","br","by","the","and","de","da","do","com","para","por","em","um","uma","mais","low","cost","role","food","chef","fit","saude","bem","estar","alma","coracao","liberdade","estrada","rodas","kombi","motorhome","van","trailer","bike","trekking","montanha","natureza","ecoturismo","hostel","hostels","trabalho","remoto","home","office","tech","ia","design","marketing","social","media","conteudo","criador","criadora","mentor","mentoria","consultoria","escola","curso","cursos","ingles","portugues","idiomas","podcast","loja",
]);

export function classifyCategory(handle = "", nome = "", bio = "") {
  const full = normText(nome + " " + bio + " " + handle);
  const bioNorm = normText(nome + " " + bio);

  const mCarro = full.match(/\b(motorhome|kombi|kombihome|vanlife|van life|van|motor home|camper|campervan|trailer|overland|4x4|casa sobre rodas|morando na kombi|morando no carro|morando na van|morando de carro|vivendo na estrada|buslife|motohome|expedicao de carro|sprinter|furgao)\b/);
  if (mCarro) {
    return {
      categoria: "Carro / Motorhome / Vanlife",
      confianca: "alta",
      motivo: 'Menção a "' + mCarro[1] + '" no perfil',
    };
  }

  const mPet = bioNorm.match(/\b(com pet|com pets|com cachorro|com cachorra|com caes|com cao|com gato|com gata|pet friendly|petfriendly|cachorro viajante|gato viajante|meu cachorro|minha cachorra|meus caes)\b/) || /🐾|🐶|🐕|🐩|🐈|🦮|🐕‍🦺/u.exec(nome + " " + bio);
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
  // Casal: "X e Y" / "X & Y" em qualquer parte do nome (ex.: "Bolando um Plano | Mari e João")
  const nomeAll = String(nome || "");
  const pairRx = /([A-Za-zÀ-ÿ]{2,})\s*(?:\be\b|&|\+)\s*([A-Za-zÀ-ÿ]{2,})/gi;
  let pm;
  while ((pm = pairRx.exec(nomeAll)) !== null) {
    const n1 = normText(pm[1]);
    const n2 = normText(pm[2]);
    const k1 = FEMALE_NAMES.has(n1) || MALE_NAMES.has(n1);
    const k2 = FEMALE_NAMES.has(n2) || MALE_NAMES.has(n2);
    const cap1 = /^[A-ZÀ-Ý]/.test(pm[1]);
    const cap2 = /^[A-ZÀ-Ý]/.test(pm[2]);
    const generic = (t) => NOT_NAMES.has(t);
    if ((k1 && k2) || (cap1 && cap2 && (k1 || k2) && !generic(n1) && !generic(n2)) || (/&/.test(pm[0]) && cap1 && cap2 && !generic(n1) && !generic(n2))) {
      return {
        categoria: "Casal",
        confianca: "alta",
        motivo: 'Dois nomes no perfil ("' + pm[1] + ' e ' + pm[2] + '")',
      };
    }
  }
  // Dois nomes conhecidos ligados por "e"/"&" na bio (ex.: "por Flávio & Geisi")
  const bioPairRx = /([A-Za-zÀ-ÿ]{2,})\s*(?:\be\b|&)\s*([A-Za-zÀ-ÿ]{2,})/gi;
  const bioStr = String(bio || "");
  let bp;
  while ((bp = bioPairRx.exec(bioStr)) !== null) {
    const n1 = normText(bp[1]);
    const n2 = normText(bp[2]);
    const k1 = FEMALE_NAMES.has(n1) || MALE_NAMES.has(n1);
    const k2 = FEMALE_NAMES.has(n2) || MALE_NAMES.has(n2);
    const cap = /^[A-ZÀ-Ý]/.test(bp[1]) && /^[A-ZÀ-Ý]/.test(bp[2]);
    if ((k1 || k2) && cap && !NOT_NAMES.has(n1) && !NOT_NAMES.has(n2)) {
      return {
        categoria: "Casal",
        confianca: "media",
        motivo: 'Dois nomes na bio ("' + bp[1] + ' e ' + bp[2] + '") — confirme',
      };
    }
  }

  const mCasalPlural = normText(nome + " " + bio).match(/\b(nomades digitais|viajantes|aventureiros|mochilando juntos|viajamos|moramos|largamos|decidimos|nosso sonho|nossa casa|nossa vida|juntos pelo mundo)\b/);
  if (mCasalPlural && /\b(nos|nossa|nosso|juntos|somos)\b/.test(normText(bio))) {
    return {
      categoria: "Casal",
      confianca: "media",
      motivo: 'Texto no plural de casal ("' + mCasalPlural[1] + '") — confirme',
    };
  }

  const mJovem = bioNorm.match(/\b(18 anos|19 anos|20 anos|21 anos|22 anos|23 anos|24 anos|universitari[oa]|recem chegado|recem-chegado|primeiro mochilao|comecando no nomadismo|jovem nomade|gen z|geracao z)\b/);
  if (mJovem) {
    return {
      categoria: "Jovens / Recém-chegados",
      confianca: "alta",
      motivo: 'Menção a "' + mJovem[1] + '" no perfil',
    };
  }

  const femRx = /\b(viajando sozinha|mulher solo|mochileira|brasileira|ela\/dela|she\/her|empreendedora|desenvolvedora|programadora|psicologa|advogada|professora|nutricionista|medica|arquiteta|fotografa|jornalista|mae|mulher|mulheres|garota|menina|mina|gata|ella|dela|sozinha|aposentada|viajante solo feminina|nomade feminina|aventureira|cicloviajante ela|empresaria|autonoma|nomadedigital ela|mamae|esposa|namorada|filha|irma|tia|vo|vovo coruja|dona|senhora|lady|girl|woman|she|her|feminina|feminino)\b/g;
  const mascRx = /\b(viajando sozinho|homem solo|mochileiro|brasileiro|ele\/dele|he\/him|empreendedor|desenvolvedor|programador|psicologo|advogado|professor|medico|arquiteto|fotografo|pai|homem|homens|garoto|menino|cara|dele|sozinho|aposentado|aventureiro|empresario|autonomo|papai|marido|namorado|filho|irmao|tio|senhor|boy|man|guy|he|his|masculino)\b/g;

  const textNM = normText(nome + " " + bio);
  const femHits = textNM.match(femRx) || [];
  const mascHits = textNM.match(mascRx) || [];

  // nomes próprios em qualquer posição do nome exibido
  const nomeTokens = normText(nome).split(/[^a-z]+/).filter(Boolean);
  const femName = nomeTokens.find((t) => FEMALE_NAMES.has(t) && !MALE_NAMES.has(t));
  const mascName = nomeTokens.find((t) => MALE_NAMES.has(t) && !FEMALE_NAMES.has(t));

  // pistas no @handle (ex.: garota.nomade, viajante.soloo)
  const hTokens = normText(String(handle || "").replace(/[._]+/g, " ")).split(/[^a-z]+/).filter(Boolean);
  const hJoined = normText(String(handle || "")).replace(/[^a-z]/g, "");
  const FEM_HANDLE = ["garota", "mulher", "menina", "mochileira", "viajante", "nomade"];
  let femHandle = hTokens.find((t) => ["garota", "mulher", "menina", "mochileira", "garotas", "mulheres", "ela", "dela", "lady", "girl"].includes(t));
  if (!femHandle) {
    const mh = hJoined.match(/^(garota|mulher|menina|mochileira|agarota|amulher)/) || hJoined.match(/(garota|mochileira)/);
    if (mh) femHandle = mh[1];
  }
  const femHandleName = hTokens.find((t) => FEMALE_NAMES.has(t) && !MALE_NAMES.has(t) && t.length >= 3);
  let mascHandle = hTokens.find((t) => ["homem", "garoto", "menino", "mochileiro", "rapaz", "boy", "guy"].includes(t));
  if (!mascHandle) {
    const mh = hJoined.match(/^(homem|garoto|menino|mochileiro|ohomem|ogaroto)/);
    if (mh) mascHandle = mh[1];
  }
  const mascHandleName = hTokens.find((t) => MALE_NAMES.has(t) && !FEMALE_NAMES.has(t) && t.length >= 3);

  let femScore = 0;
  let mascScore = 0;
  const femWhy = [];
  const mascWhy = [];
  if (femHits.length) { femScore += 2; femWhy.push('"' + femHits[0] + '"'); }
  if (mascHits.length) { mascScore += 2; mascWhy.push('"' + mascHits[0] + '"'); }
  if (femName) { femScore += 2; femWhy.push('nome "' + femName + '"'); }
  if (mascName) { mascScore += 2; mascWhy.push('nome "' + mascName + '"'); }
  if (femHandle) { femScore += 2; femWhy.push('@ com "' + femHandle + '"'); }
  if (mascHandle) { mascScore += 2; mascWhy.push('@ com "' + mascHandle + '"'); }
  if (femHandleName && femHandleName !== femName) { femScore += 1; femWhy.push('@ com "' + femHandleName + '"'); }
  if (mascHandleName && mascHandleName !== mascName) { mascScore += 1; mascWhy.push('@ com "' + mascHandleName + '"'); }

  if (femScore > mascScore) {
    return {
      categoria: "Mulher solo",
      confianca: femScore >= 2 && mascScore === 0 ? "alta" : "media",
      motivo: "Perfil feminino solo (" + femWhy.join(", ") + ")",
    };
  }
  if (mascScore > femScore) {
    return {
      categoria: "Homem solo",
      confianca: mascScore >= 2 && femScore === 0 ? "alta" : "media",
      motivo: "Perfil masculino solo (" + mascWhy.join(", ") + ")",
    };
  }

  return {
    categoria: "",
    confianca: "revisar",
    motivo: femScore ? "Pistas femininas e masculinas empatadas — escolha a categoria" : "Sem pista clara na bio, nome ou @ — escolha a categoria manualmente",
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

const TWITTERBOT = "Twitterbot/1.0";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getText(url, ua, timeoutMs = 9000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers: { "User-Agent": ua },
      redirect: "follow",
      signal: ctrl.signal,
    });
    const text = await resp.text();
    return { status: resp.status, url: resp.url, text };
  } catch (err) {
    return { status: 0, url: "", text: "", error: err?.name === "AbortError" ? "timeout" : "erro de rede" };
  } finally {
    clearTimeout(timer);
  }
}

function metaContent(html, attr, value) {
  const v = value.replace(/[.*+?^()|[\]\\]/g, "\\$&");
  const a = html.match(new RegExp('<meta\\s+' + attr + '="' + v + '"\\s+content="([^"]*)"', "i"));
  if (a) return unescapeHtml(a[1]).trim();
  const b = html.match(new RegExp('<meta\\s+content="([^"]*)"\\s+' + attr + '="' + v + '"', "i"));
  return b ? unescapeHtml(b[1]).trim() : "";
}

function nameFromTitle(title, slug) {
  const t = String(title || "")
    .replace(/\s*\(@[^)]+\).*$/i, "")
    .replace(/\s*[•·|]\s*(?:Instagram|Fotos e v[ií]deos).*$/i, "")
    .trim();
  if (t && !/^(instagram|entrar|login|login • instagram)$/i.test(t)) return t;
  return "";
}

function decodeJsonString(s) {
  try {
    return JSON.parse('"' + s + '"');
  } catch {
    return s;
  }
}

// Página do perfil servida a crawlers de preview (Twitterbot): traz og:title (nome),
// og:image (foto) e <meta name="description"> com a bio completa entre aspas.
function parseProfilePage(slug, r) {
  if (!r || r.status !== 200 || !r.text) return null;
  if (/\/accounts\/login/i.test(r.url || "")) return null;
  const html = r.text;
  const ogTitle = metaContent(html, "property", "og:title");
  if (!ogTitle || /^login\b|^entrar\b/i.test(ogTitle)) return null;
  const ogUrl = metaContent(html, "property", "og:url");
  if (ogUrl && !ogUrl.toLowerCase().includes("/" + slug.toLowerCase())) return null;

  const nome = nameFromTitle(ogTitle, slug);
  let foto = metaContent(html, "property", "og:image");
  if (/rsrc\.php|static\.cdninstagram\.com\/rsrc/i.test(foto)) foto = "";

  let bio = "";
  let bioFound = false;
  const desc = metaContent(html, "name", "description");
  if (desc) {
    const m = desc.match(/(?:on Instagram|no Instagram|sur Instagram|en Instagram)\s*:\s*"([\s\S]*)"\s*$/i);
    if (m) {
      bio = m[1];
      bioFound = true;
    } else if (/\(@/i.test(desc) && !/welcome back|bem-vindo/i.test(desc)) {
      // perfil sem bio: a descrição termina no (@handle)
      bioFound = true;
    }
  }
  if (!bio) {
    const slugEsc = slug.replace(/[.*+?^()|[\]\\]/g, "\\$&");
    const mj =
      html.match(new RegExp('"username":"' + slugEsc + '"[^{}]*?"biography":"((?:\\\\.|[^"\\\\])*)"', "i")) ||
      html.match(/"biography":"((?:\\.|[^"\\])*)"/);
    if (mj) {
      bio = decodeJsonString(mj[1]);
      bioFound = true;
    }
  }
  if (!nome && !foto) return null;
  return { nome, foto, bio, bioFound };
}

// Embed público do perfil: funciona em IPs de datacenter; traz nome e foto (sem bio).
function parseEmbed(slug, r) {
  if (!r || r.status !== 200 || !r.text) return null;
  const html = r.text;
  const i = html.indexOf('"contextJSON":"');
  if (i < 0) return null;
  let j = i + 15;
  while (j < html.length) {
    j = html.indexOf('"', j);
    if (j < 0) return null;
    let k = j - 1;
    let bs = 0;
    while (html[k] === "\\") {
      bs++;
      k--;
    }
    if (bs % 2 === 0) break;
    j++;
  }
  try {
    const raw = JSON.parse('"' + html.slice(i + 15, j) + '"');
    const ctx = JSON.parse(raw).context || {};
    if (ctx.username && String(ctx.username).toLowerCase() !== slug.toLowerCase()) return null;
    const foto = String(ctx.profile_pic_url || "");
    return { nome: String(ctx.full_name || "").trim(), foto: /rsrc\.php/.test(foto) ? "" : foto };
  } catch {
    return null;
  }
}

export async function fetchInstagramProfile(slug) {
  const profileUrl = "https://www.instagram.com/" + slug + "/";
  let page = null;
  let embed = null;
  let lastErr = "";

  const started = Date.now();
  for (let attempt = 0; attempt < 18 && !(page && page.bioFound && page.foto); attempt++) {
    if (attempt) await sleep(attempt < 6 ? 150 : 400);
    if (attempt >= 3 && Date.now() - started > 22000) break;
    const r = await getText(profileUrl, TWITTERBOT);
    const p = parseProfilePage(slug, r);
    if (p) {
      page = {
        nome: p.nome || page?.nome || "",
        foto: p.foto || page?.foto || "",
        bio: p.bio || page?.bio || "",
        bioFound: p.bioFound || page?.bioFound || false,
      };
    } else {
      lastErr = r.error || (r.status && r.status !== 200 ? "HTTP " + r.status : "login wall");
    }
  }

  if (!(page && page.nome && page.foto)) {
    const re = await getText("https://www.instagram.com/" + slug + "/embed/", GOOGLEBOT);
    embed = parseEmbed(slug, re);
    if (!embed) {
      const rp = await getText(profileUrl, GOOGLEBOT);
      const p = parseProfilePage(slug, rp);
      if (p) page = { nome: p.nome, foto: p.foto, bio: p.bio, bioFound: p.bioFound };
    }
  }

  const nome = (page && page.nome) || (embed && embed.nome) || "";
  const foto = (page && page.foto) || (embed && embed.foto) || "";
  const bioRaw = (page && page.bio) || "";
  const bio = cleanBio(bioRaw);

  if (!nome && !foto) {
    return {
      slug,
      ig_ok: false,
      nome: slug,
      bio: "",
      foto_url: "",
      aviso: "Não foi possível ler este perfil no Instagram agora (" + (lastErr || "sem dados") + "). Tente de novo em instantes.",
    };
  }
  let aviso = "";
  if (!bio && !(page && page.bioFound)) {
    aviso = "Nome e foto carregados do Instagram; a bio não veio nesta leitura.";
  }
  return {
    slug,
    ig_ok: true,
    nome: nome || slug,
    bio,
    foto_url: foto,
    aviso,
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
