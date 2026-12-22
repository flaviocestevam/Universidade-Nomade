#!/usr/bin/env python3
"""
Cadastra novos nômades no diretório da Universidade Nômade e regenera o site estático.
Uso no GitHub Actions: lê PAYLOAD_JSON do ambiente (JSON: {"perfis": [...]} ou [...]).
Uso local: python3 _scripts/cadastrar_nomades.py --payload-file perfis.json
"""
import argparse
import csv
import datetime
import hashlib
import html
import json
import os
import re
import sys
import unicodedata
import urllib.request
from collections import Counter

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPTS_DIR)
from profissao import ORDER as PROF_ORDER, classify as classify_prof

BASE = 'https://universidadenomade.com.br'
JSON_PATH = os.path.join(REPO, 'assets', 'dados', 'nomades.json')
CSV_PATH = os.path.join(SCRIPTS_DIR, 'dados_nomades.csv')
PHOTOS_DIR = os.path.join(REPO, 'assets', 'nomades')
UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'

CATS = [
    'Carro / Motorhome / Vanlife',
    'Casal',
    'Mulher solo',
    'Homem solo',
    'Com pet',
    '40+ / 50+ / Aposentados',
    'Jovens / Recém-chegados',
]
CATKEY = {
    'Carro / Motorhome / Vanlife': 'carro',
    'Casal': 'casal',
    'Mulher solo': 'mulher',
    'Homem solo': 'homem',
    'Com pet': 'pet',
    '40+ / 50+ / Aposentados': 'senior',
    'Jovens / Recém-chegados': 'jovens',
}

BLOCKLIST_NOMADES = {'nomaderaiz', 'nomade.raiz', 'o.nomade.raiz', 'onomaderaiz', 'nomade_raiz'}


def _nk(t):
    t = unicodedata.normalize('NFD', t or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', t)


def is_bloqueado(slug='', nome=''):
    nk_slug = _nk(slug)
    nk_nome = _nk(nome)
    bl = {_nk(b) for b in BLOCKLIST_NOMADES}
    return (nk_slug in bl) or ('nomaderaiz' in nk_slug) or ('nomaderaiz' in nk_nome)


def normalize_handle(raw):
    s = (raw or '').strip()
    m = re.search(r'instagram\.com/([A-Za-z0-9._]+)', s, re.I)
    if m:
        s = m.group(1)
    s = s.lstrip('@').split('?')[0].split('/')[0].strip().lower()
    if not re.fullmatch(r'[a-z0-9._]{1,30}', s):
        return ''
    return s


def initials(nome, slug):
    words = [w for w in re.split(r'[\s._-]+', (nome or '').strip()) if w and re.search(r'[A-Za-zÀ-ÿ0-9]', w)]
    if len(words) >= 2:
        return (words[0][0] + words[1][0]).upper()
    src = (words[0] if words else slug or 'UN')
    return src[:2].upper()


CNT_RE = re.compile(
    r'(?:cerca de |mais de |aproximadamente |~|\+)?\s*\d[\d.,]*\s*(?:mil|mi|k|m)?\s*'
    r'(?:de\s+)?(?:seguidores|seguidor|inscritos|inscrito|followers|subscribers)\b'
    r'(?:\s+no\s+(?:Instagram|YouTube))?',
    re.I,
)


def sem_contagens(t):
    if not CNT_RE.search(t):
        return t
    t = re.sub(r'\s*\(\s*' + CNT_RE.pattern + r'\s*\)', '', t, flags=re.I)
    t = re.sub(
        r',?\s*(?:com|e)\s+(?:canal no YouTube\s+)?(?:com\s+)?' + CNT_RE.pattern,
        lambda m: ', com canal no YouTube' if 'canal' in m.group(0).lower() else '',
        t,
        flags=re.I,
    )
    t = CNT_RE.sub('', t)
    t = re.sub(r'\s{2,}', ' ', t)
    t = re.sub(r'\s+([.,;])', r'\1', t)
    t = re.sub(r',\s*\.', '.', t)
    t = re.sub(r'\s*,\s*$', '', t).strip()
    if t and t[-1] not in '.!?…':
        t += '.'
    return t


def limpa_publico(t):
    t = sem_contagens(t or '')
    t = re.sub(r'\s*(?:que\s+)?n[aã]o\s+dependem?\s+de\s+seguidores', '', t, flags=re.I)
    t = re.sub(r'\s*(?:chegar em\s+)?\d[\d.,]*\s*(?:milh[aã]o|milh[oõ]es|mil|k)?\s*(?:de\s+)?(?:seguidores|inscritos)\b', '', t, flags=re.I)
    t = re.sub(r'\b(?:seguidores|seguidor|inscritos|inscrito|followers|subscribers)\b', '', t, flags=re.I)
    t = re.sub(r'\s{2,}', ' ', t)
    t = re.sub(r'\s+([.,;:])', r'\1', t)
    t = re.sub(r':\s*\.?', '.', t) if t.rstrip().endswith(':') else t
    return t.strip()


def clean_bio(b):
    b = (b or '').replace('\r', '')
    if re.search(r'Followers, .* Following', b):
        return ''
    b = re.sub(r'https?://\S+|\bwww\.\S+|\b[\w.-]+\.(?:com|com\.br|site|ly)/\S*', ' ', b)
    b = re.sub(r'\S+@\S+\.\w+', ' ', b)
    b = re.sub(r'[+]?\s*(?:de\s+)?\d[\d.,]*\s*(?:mil|k|m|mi)?\s*(?:de\s+)?(?:seguidores|inscritos|assinantes|followers|subscribers)\b(?:\s+no\s+\w+)?', ' ', b, flags=re.I)
    b = re.sub(r'[+]?\s*(?:de\s+)?\d[\d.,]*\s*(?:mil|k)\s*(?:de\s+vizinhos(?:\s+no\s+\w+)?|na\s+rede\s+vizinha)', ' ', b, flags=re.I)
    b = re.sub(r'\b(tiktok|instagram|youtube)\s+\d[\d.,]*\s*(?:mil|k)\b', r'\1', b, flags=re.I)
    b = re.sub(r'\bcom\s+\d[\d.,]*\s*k(?=[^\w\s]|\s)', ' ', b, flags=re.I)
    lines = []
    for ln in b.split('\n'):
        ln = re.sub(r'[ \t]+', ' ', ln).strip()
        ln = re.sub(r'^[\s•·|/↓↳—\-_:;,.>⋗➙]+', '', ln)
        ln = re.sub(r'[\s•·|/↓↳—\-_:;,]+$', '', ln)
        if not ln or not re.search(r'[\w]', ln):
            continue
        if re.fullmatch(r'(links?( e mais)?|link na bio|clique (aqui )?.*|saiba mais.*|veja .*|confira.*)', ln, re.I):
            continue
        lines.append(ln)
    t = ' · '.join(lines)
    t = re.sub(r'\s+', ' ', t).strip(' ·')
    t = re.sub(r'(\s*·\s*){2,}', ' · ', t)
    return limpa_publico(t)


def http_get(url, timeout=20):
    req = urllib.request.Request(
        url,
        headers={'User-Agent': UA, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8'},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.read(), resp.headers.get('Content-Type', '')


def fetch_og_image_url(slug):
    uas = [
        'Twitterbot/1.0',
        UA,
        'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
        'WhatsApp/2.23.20.0 A',
    ]
    for ua in uas:
        try:
            req = urllib.request.Request(
                f'https://www.instagram.com/{slug}/',
                headers={'User-Agent': ua, 'Accept-Language': 'en-US,en;q=0.9'},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                if resp.status != 200:
                    continue
                page = resp.read().decode('utf-8', errors='ignore')
                m = re.search(r'<meta property="og:image" content="([^"]*)"', page)
                if m:
                    u = html.unescape(m.group(1))
                    if u and 'rsrc.php' not in u:
                        return u
        except Exception:
            continue
    return ''


def download_photo(slug, foto_url, existing_hashes):
    urls_to_try = [u for u in [foto_url] if u]
    if not urls_to_try:
        og = fetch_og_image_url(slug)
        if og:
            urls_to_try.append(og)
    for u in urls_to_try:
        try:
            st, b, _ = http_get(u, timeout=20)
            if st != 200 or len(b) <= 500:
                continue
            # JPEG magic bytes
            if b[:3] != b'\xff\xd8\xff':
                continue
            h = hashlib.sha256(b).hexdigest()
            if h in existing_hashes:
                print(f'[foto ignorada - duplicada/placeholder] {slug} == {existing_hashes[h]}')
                continue
            os.makedirs(PHOTOS_DIR, exist_ok=True)
            out_path = os.path.join(PHOTOS_DIR, f'{slug}.jpg')
            with open(out_path, 'wb') as f:
                f.write(b)
            existing_hashes[h] = f'{slug}.jpg'
            return f'/assets/nomades/{slug}.jpg'
        except Exception as e:
            print(f'[foto erro] {slug}: {e}')
    return ''


def load_existing_photo_hashes():
    hashes = {}
    if not os.path.isdir(PHOTOS_DIR):
        return hashes
    for fn in os.listdir(PHOTOS_DIR):
        p = os.path.join(PHOTOS_DIR, fn)
        if os.path.isfile(p) and fn.lower().endswith(('.jpg', '.jpeg', '.png')):
            try:
                b = open(p, 'rb').read()
                hashes[hashlib.sha256(b).hexdigest()] = fn
            except Exception:
                pass
    return hashes


def regenerate_site(data):
    # Bloqueio permanente + @flaviocestevam SEMPRE em 1º lugar
    data = [d for d in data if not is_bloqueado(d.get('slug', ''), d.get('nome', ''))]
    data.sort(key=lambda d: 0 if d.get('slug') == 'flaviocestevam' else 1)
    total = len(data)
    E = html.escape

    for d in data:
        d['resumo'] = limpa_publico(d.get('resumo', ''))
        d['bio'] = limpa_publico(d.get('bio', ''))
        d['texto'] = d['bio'] or d['resumo']
        d.setdefault('profissao', '')
        d.setdefault('foto', '')
        d.setdefault('youtube', '')
        d['pkey'] = 'p' + str(PROF_ORDER.index(d['profissao'])) if d['profissao'] in PROF_ORDER else ''

    counts = Counter(d['categoria'] for d in data)
    yt_count = sum(1 for d in data if d.get('youtube'))

    SEARCH_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>'
    FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='18' fill='%23FF5A36'/%3E%3Ctext x='32' y='44' text-anchor='middle' font-size='36' font-weight='800' fill='white' font-family='Arial'%3EUN%3C/text%3E%3C/svg%3E"

    def head(title, desc, url, extra='', ogtype='website'):
        return f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<meta name="theme-color" content="#FF5A36">
<meta property="og:type" content="{ogtype}">
<meta property="og:url" content="{url}">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:image" content="{BASE}/assets/og-preview.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="Universidade Nômade">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{E(title)}">
<meta name="twitter:description" content="{E(desc)}">
<meta name="twitter:image" content="{BASE}/assets/og-preview.jpg">
<link rel="canonical" href="{url}">
<link rel="icon" href="{FAVICON}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/nomades.css">
{extra}<script defer src="/_vercel/insights/script.js"></script>
</head>
<body class="nm-body">
<header class="top nm-top">
  <a class="brand" href="/" aria-label="Universidade Nômade — página inicial"><span class="logo">UN</span><span>Universidade <b>Nômade</b></span></a>
  <nav><a class="nm-keep" href="/">Início</a><a href="/nomades" aria-current="page">Nômades</a></nav>
  <a class="btn btn-sm" href="/"><span class="lbl-long">Conhecer a Universidade Nômade</span><span class="lbl-short">Conhecer</span></a>
</header>
'''

    FOOT = '''<footer class="nm-foot">
  <a class="brand" href="/"><span class="logo">UN</span><span>Universidade <b>Nômade</b></span></a>
  <p>© 2026 Universidade Nômade · Diretório de nômades brasileiros</p>
  <p class="foot-links"><a href="/">Início</a><span aria-hidden="true">·</span><a href="/nomades">Nômades</a><span aria-hidden="true">·</span><a href="/privacidade">Política de Privacidade</a><span aria-hidden="true">·</span><a href="/termos">Termos de Uso</a></p>
</footer>
'''

    CTA = '''<section class="nm-cta">
  <div class="nm-cta-in">
    <h2>Quer viver e trabalhar pelo mundo?</h2>
    <p>A Universidade Nômade é a comunidade de quem constrói uma vida sem fronteiras geográficas. Conheça a página central e veja como fazer parte.</p>
    <a class="btn" href="/">Conhecer a Universidade Nômade →</a>
  </div>
</section>
'''

    def short(s, n=170):
        if len(s) <= n:
            return s
        cut = s[:n].rsplit(' ', 1)[0].rstrip(' ,;:—–-')
        return cut + '…'

    def stats_card(d):
        if d.get('youtube'):
            return '<div class="nm-stats"><span>Canal no <b>YouTube</b></span></div>'
        return '<div class="nm-stats"></div>'

    def avatar(d, eager=False):
        if d.get('foto'):
            return (
                f'<div class="nm-mono nm-photo"><img src="{E(d["foto"])}" alt="Foto de perfil de {E(d["nome"])} no Instagram" '
                f'width="150" height="150" loading="{"eager" if eager else "lazy"}" decoding="async"></div>'
            )
        return f'<div class="nm-mono" aria-hidden="true">{E(d["iniciais"])}</div>'

    def prof_badge(d):
        return f'<span class="nm-badge nm-profb">{E(d["profissao"])}</span>' if d.get('profissao') else ''

    def social_links(d, cls='nm-ico'):
        s = f'<a class="{cls}" href="{E(d["instagram"])}" target="_blank" rel="noopener nofollow">Instagram</a>'
        if d.get('youtube'):
            s += f'<a class="{cls}" href="{E(d["youtube"])}" target="_blank" rel="noopener nofollow">YouTube</a>'
        return s

    chips = [f'<button type="button" class="nm-chip" data-cat="todos" aria-pressed="true">Todos <span>({total})</span></button>']
    for c in CATS:
        key = CATKEY[c]
        chips.append(
            f'<button type="button" class="nm-chip" data-cat="{key}" aria-pressed="false">'
            f'<i class="nm-dot c-{key}" style="background:var(--c1)"></i>{E(c)} <span>({counts[c]})</span></button>'
        )
    chips.append(f'<button type="button" class="nm-chip yt" data-yt="1" aria-pressed="false">Com YouTube <span>({yt_count})</span></button>')

    pcounts = Counter(d['profissao'] for d in data if d.get('profissao'))
    prof_opts = ['<option value="">Todas as profissões</option>']
    for p in PROF_ORDER:
        if pcounts.get(p):
            prof_opts.append(f'<option value="p{PROF_ORDER.index(p)}">{E(p)} ({pcounts[p]})</option>')
    prof_select = (
        '<div class="nm-profsel"><label for="nm-prof">Profissão</label>'
        '<select id="nm-prof" aria-label="Filtrar por profissão">' + ''.join(prof_opts) + '</select></div>'
    )

    cards = []
    for d in data:
        url = f"/nomades/{d['slug']}"
        search = ' '.join([d['nome'], d['handle'], d['slug'], d['texto'], d['resumo'], d['categoria'], d['profissao']]).lower()
        cards.append(
            f'''<article class="nm-card c-{d['cat']}" data-cat="{d['cat']}" data-prof="{d['pkey']}" data-yt="{1 if d['youtube'] else 0}" data-s="{E(search)}">
  <div class="nm-head">{avatar(d)}<div class="nm-id"><h2 class="nm-name"><a href="{url}">{E(d['nome'])}</a></h2><div class="nm-handle">{E(d['handle'])}</div></div></div>
  <div class="nm-badges"><span class="nm-badge">{E(d['categoria'])}</span>{prof_badge(d)}</div>
  <p class="nm-sum">{E(short(d['texto']))}</p>
  {stats_card(d)}
  <div class="nm-actions"><a class="nm-more" href="{url}">Ver perfil →</a>{social_links(d)}</div>
</article>'''
        )

    list_ld = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": "Nômades brasileiros — Universidade Nômade",
        "url": BASE + "/nomades",
        "description": f"Diretório com {total} nômades brasileiros, com perfis no Instagram e no YouTube.",
        "isPartOf": {"@type": "WebSite", "name": "Universidade Nômade", "url": BASE + "/"},
    }
    listing = head(
        'Nômades brasileiros — Diretório da Universidade Nômade',
        f'Conheça {total} nômades brasileiros reais vivendo na estrada e pelo mundo: mulheres solo, homens solo, casais, motorhome e vanlife, com pet, 40+ e jovens.',
        BASE + '/nomades',
        '<script type="application/ld+json">' + json.dumps(list_ld, ensure_ascii=False) + '</script>\n',
    )
    listing += f'''<main>
<section class="nm-hero">
  <p class="eyebrow">Diretório da comunidade Universidade Nômade</p>
  <h1>Brasileiros reais vivendo <span class="grad">na estrada e pelo mundo</span></h1>
  <p class="lead2">Mulheres e homens viajando sozinhos, casais, famílias de motorhome e vanlife, nômades com pet, aposentados na estrada e jovens recém-chegados. Encontre perfis para acompanhar e se inspirar.</p>
  <div class="nm-count"><b>{total}</b> nômades brasileiros</div>
</section>
<section class="nm-tools" aria-label="Busca e filtros">
  <div class="nm-tools-in">
    <div class="nm-search">{SEARCH_SVG}<input id="nm-q" type="search" placeholder="Buscar nome, @perfil ou palavra" aria-label="Buscar nômades" autocomplete="off"></div>
    <div class="nm-chips" role="group" aria-label="Filtrar por categoria">{"".join(chips)}</div>
    {prof_select}
  </div>
</section>
<p class="nm-status" id="nm-status" aria-live="polite">Mostrando {total} de {total} nômades</p>
<section class="nm-grid" id="nm-grid">
{"".join(cards)}
<p class="nm-empty" id="nm-empty" hidden>Nenhum nômade encontrado com essa busca. Tente outro nome ou categoria.</p>
</section>
{CTA}</main>
{FOOT}<script>
(function(){{
  var q=document.getElementById('nm-q'),grid=document.getElementById('nm-grid'),status=document.getElementById('nm-status'),empty=document.getElementById('nm-empty');
  var cards=[].slice.call(grid.querySelectorAll('.nm-card'));
  var chips=[].slice.call(document.querySelectorAll('.nm-chip[data-cat]'));
  var ytBtn=document.querySelector('.nm-chip[data-yt]');
  var profSel=document.getElementById('nm-prof');
  var cat='todos',yt=false,prof='';
  function norm(s){{return s.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();}}
  cards.forEach(function(c){{c._s=norm(c.dataset.s);}});
  /* @flaviocestevam fixo em 1º lugar */
  cards.sort(function(a,b){{return (b.dataset.s.indexOf('@flaviocestevam')>-1?1:0)-(a.dataset.s.indexOf('@flaviocestevam')>-1?1:0);}});
  cards.forEach(function(c){{grid.insertBefore(c,empty);}});
  function apply(){{
    var terms=norm(q.value.trim()).split(/\\s+/).filter(Boolean),n=0;
    cards.forEach(function(c){{
      var ok=(cat==='todos'||c.dataset.cat===cat)&&(!prof||c.dataset.prof===prof)&&(!yt||c.dataset.yt==='1')&&terms.every(function(t){{return c._s.indexOf(t)>-1;}});
      c.hidden=!ok;if(ok)n++;
    }});
    empty.hidden=n>0;
    status.textContent='Mostrando '+n+' de '+cards.length+' nômades';
  }}
  chips.forEach(function(b){{b.addEventListener('click',function(){{cat=b.dataset.cat;chips.forEach(function(x){{x.setAttribute('aria-pressed',x===b?'true':'false');}});apply();}});}});
  ytBtn.addEventListener('click',function(){{yt=!yt;ytBtn.setAttribute('aria-pressed',yt?'true':'false');apply();}});
  q.addEventListener('input',apply);
  profSel.addEventListener('change',function(){{prof=profSel.value;apply();}});
  var p=new URLSearchParams(location.search),c0=p.get('categoria');
  if(c0){{var b=chips.filter(function(x){{return x.dataset.cat===c0;}})[0];if(b)b.click();}}
  var p0=p.get('profissao');
  if(p0){{var o=[].slice.call(profSel.options).filter(function(x){{return x.value===p0;}})[0];if(o){{profSel.value=p0;prof=p0;apply();}}}}
}})();
</script>
</body>
</html>
'''
    os.makedirs(os.path.join(REPO, 'nomades'), exist_ok=True)
    with open(os.path.join(REPO, 'nomades', 'index.html'), 'w', encoding='utf-8') as f:
        f.write(listing)

    by_cat = {}
    for i, d in enumerate(data):
        by_cat.setdefault(d['cat'], []).append(i)

    for i, d in enumerate(data):
        slug = d['slug']
        url = f"{BASE}/nomades/{slug}"
        title = f"{d['nome']} ({d['handle']}) — Nômades | Universidade Nômade"
        desc = short(f"{d['nome']}, {d['categoria']}: {d['texto']}", 158)
        ld = {
            "@context": "https://schema.org",
            "@type": "ProfilePage",
            "url": url,
            "name": title,
            "mainEntity": {
                "@type": "Person",
                "name": d['nome'],
                "alternateName": d['handle'],
                "description": d['texto'],
                "sameAs": [u for u in [d['instagram'], d['youtube']] if u],
            },
            "breadcrumb": {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Início", "item": BASE + "/"},
                    {"@type": "ListItem", "position": 2, "name": "Nômades", "item": BASE + "/nomades"},
                    {"@type": "ListItem", "position": 3, "name": d['nome'], "item": url},
                ],
            },
        }
        page = head(
            title,
            desc,
            url,
            '<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace('</', '<\\/') + '</script>\n',
            'profile',
        )
        btns = f'<a class="nm-pbtn ig" href="{E(d["instagram"])}" target="_blank" rel="noopener nofollow">Abrir Instagram {E(d["handle"])} ↗</a>'
        if d.get('youtube'):
            btns += f'<a class="nm-pbtn yt" href="{E(d["youtube"])}" target="_blank" rel="noopener nofollow">Abrir canal no YouTube ↗</a>'
        btns += '<a class="nm-pbtn" href="/nomades">← Voltar para todos os nômades</a>'
        group = by_cat[d['cat']]
        pos = group.index(i)
        rel = [data[group[(pos + k) % len(group)]] for k in range(1, min(5, len(group)))]
        rel_html = ''.join(
            f'<a class="nm-rel-card c-{r["cat"]}" href="/nomades/{r["slug"]}">{avatar(r)}<div><strong>{E(r["nome"])}</strong><span>{E(r["handle"])}</span></div></a>'
            for r in rel
        )
        page += f'''<main>
<article class="nm-prof c-{d['cat']}">
  <a class="nm-back" href="/nomades">← Voltar para todos os nômades</a>
  <div class="nm-pcard">
    {avatar(d, eager=True)}
    <div>
      <div class="nm-badges"><span class="nm-badge">{E(d['categoria'])}</span>{prof_badge(d)}</div>
      <h1>{E(d['nome'])}</h1>
      <div class="nm-handle">{E(d['handle'])}</div>
      <p class="nm-psum">{E(d['texto'])}</p>

      <div class="nm-pbtns">{btns}</div>
    </div>
  </div>
</article>
{f'<section class="nm-rel"><h2>Outros nômades na mesma categoria</h2><div class="nm-rel-grid">{rel_html}</div></section>' if rel else ''}
{CTA}</main>
{FOOT}</body>
</html>
'''
        folder = os.path.join(REPO, 'nomades', slug)
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, 'index.html'), 'w', encoding='utf-8') as f:
            f.write(page)

    today = datetime.date.today().isoformat()
    urls = [('/', '1.0'), ('/nomades', '0.9'), ('/privacidade', '0.3'), ('/termos', '0.3')] + [
        (f"/nomades/{d['slug']}", '0.6') for d in data
    ]
    sm = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + ''.join(f'  <url><loc>{BASE}{u}</loc><lastmod>{today}</lastmod><priority>{p}</priority></url>\n' for u, p in urls)
        + '</urlset>\n'
    )
    with open(os.path.join(REPO, 'sitemap.xml'), 'w', encoding='utf-8') as f:
        f.write(sm)

    # Limpar campos temporários antes de salvar nomades.json
    clean_data = []
    for d in data:
        clean_data.append({
            'n': d['n'],
            'slug': d['slug'],
            'nome': d['nome'],
            'handle': d['handle'],
            'instagram': d['instagram'],
            'youtube': d.get('youtube', ''),
            'categoria': d['categoria'],
            'cat': d['cat'],
            'resumo': d['resumo'],
            'iniciais': d['iniciais'],
            'bio': d.get('bio', ''),
            'profissao': d.get('profissao', ''),
            'foto': d.get('foto', ''),
        })
    with open(JSON_PATH, 'w', encoding='utf-8') as f:
        json.dump(clean_data, f, ensure_ascii=False, separators=(',', ':'))

    print(f'[site regenerado] total={total} primeiro={clean_data[0]["slug"]} categorias={dict(counts)} yt={yt_count}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--payload-file', help='Arquivo JSON com lista de perfis')
    args = ap.parse_args()

    raw_payload = ''
    if args.payload_file:
        raw_payload = open(args.payload_file, encoding='utf-8').read()
    else:
        raw_payload = os.environ.get('PAYLOAD_JSON', '').strip()

    if not raw_payload:
        print('Nenhum payload recebido (PAYLOAD_JSON vazio).')
        sys.exit(1)

    parsed = json.loads(raw_payload)
    perfis = parsed.get('perfis', parsed) if isinstance(parsed, dict) else parsed
    if not isinstance(perfis, list) or not perfis:
        print('Lista de perfis vazia.')
        sys.exit(1)

    data = json.load(open(JSON_PATH, encoding='utf-8'))
    have = {d['slug'].lower() for d in data}
    max_n = max((int(d.get('n', 0)) for d in data), default=0)
    hashes = load_existing_photo_hashes()

    csv_rows = []
    csv_fields = ['numero', 'nome', 'instagram_handle', 'instagram_url', 'youtube_url', 'categoria', 'seguidores_instagram', 'inscritos_youtube', 'resumo_perfil']
    if os.path.exists(CSV_PATH):
        with open(CSV_PATH, encoding='utf-8-sig', newline='') as f:
            r = csv.DictReader(f)
            if r.fieldnames:
                csv_fields = r.fieldnames
            csv_rows = list(r)

    added = []
    skipped = []

    for item in perfis:
        slug = normalize_handle(item.get('handle') or item.get('slug') or item.get('url') or '')
        nome = (item.get('nome') or '').strip() or slug
        cat = (item.get('categoria') or '').strip()
        if not slug:
            skipped.append(('invalido', str(item)))
            continue
        if is_bloqueado(slug, nome):
            skipped.append((slug, 'bloqueado'))
            continue
        if slug in have:
            skipped.append((slug, 'duplicado'))
            continue
        if cat not in CATKEY:
            skipped.append((slug, f'categoria_invalida:{cat}'))
            continue

        bio_raw = (item.get('bio') or '').strip()
        bio = clean_bio(bio_raw)
        resumo = bio or f'{nome} no Instagram.'
        prof = (item.get('profissao') or '').strip()
        if prof and prof not in PROF_ORDER:
            prof = ''
        if not prof:
            prof = classify_prof(bio_raw, resumo, nome)[0]
        yt = (item.get('youtube') or '').strip()
        if yt and not re.match(r'^https?://', yt, re.I):
            yt = 'https://' + yt
        foto_url = (item.get('foto_url') or '').strip()
        foto = download_photo(slug, foto_url, hashes)

        max_n += 1
        d = {
            'n': max_n,
            'slug': slug,
            'nome': nome,
            'handle': '@' + slug,
            'instagram': f'https://www.instagram.com/{slug}/',
            'youtube': yt,
            'categoria': cat,
            'cat': CATKEY[cat],
            'resumo': resumo,
            'iniciais': initials(nome, slug),
            'bio': bio,
            'profissao': prof,
            'foto': foto,
        }
        data.append(d)
        have.add(slug)
        added.append(slug)

        csv_rows.append({
            'numero': str(max_n),
            'nome': nome,
            'instagram_handle': '@' + slug,
            'instagram_url': d['instagram'],
            'youtube_url': yt,
            'categoria': cat,
            'seguidores_instagram': '',
            'inscritos_youtube': '',
            'resumo_perfil': f'{nome} — bio: "{bio}"' if bio else f'{nome} — bio não disponível no Instagram.',
        })

    print(f'[resumo] adicionados={len(added)} ({added}) ignorados={len(skipped)} ({skipped})')
    if not added:
        print('Nenhum novo perfil para adicionar; encerrando sem alterações.')
        return

    regenerate_site(data)
    with open(CSV_PATH, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=csv_fields)
        w.writeheader()
        w.writerows(csv_rows)


if __name__ == '__main__':
    main()
