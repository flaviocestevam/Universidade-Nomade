import re, unicodedata
def na(s):
    return unicodedata.normalize('NFD', s or '').encode('ascii', 'ignore').decode().lower()

P_TI = 'Programador / TI'
P_DES = 'Designer'
P_MKT = 'Marketing / Tráfego'
P_FOTO = 'Fotógrafo / Videomaker'
P_PSI = 'Psicólogo(a)'
P_PROF = 'Professor(a)'
P_ADV = 'Advogado(a)'
P_CONT = 'Contador(a)'
P_JOR = 'Jornalista / Redator(a)'
P_ARQ = 'Arquiteto(a)'
P_SAU = 'Saúde / Medicina / Nutrição'
P_ENG = 'Engenheiro(a)'
P_EMP = 'Empreendedor(a) / Consultor(a)'
P_ART = 'Artista / Músico(a)'
P_GAS = 'Gastronomia / Chef'
P_IDI = 'Tradução / Idiomas'
ORDER = [P_TI,P_DES,P_MKT,P_FOTO,P_PSI,P_PROF,P_ADV,P_CONT,P_JOR,P_ARQ,P_SAU,P_ENG,P_EMP,P_ART,P_GAS,P_IDI]

RULES = [
 (P_TI, r'\b(programador|programadora|developer|desenvolvedor|desenvolvedora|software engineer|engenheir[oa] de software|dev sr|dev\b(?! ?devagar)|trabalho remoto como ti|cientista de dados|engenheir[oa] de inteligencia artificial|cientista da computacao)\b'),
 (P_DES, r'\b(designer|design grafico)\b'),
 (P_MKT, r'\b(trafego pago|gestao de trafego|gestor de trafego|gestora de trafego|social midia|social media|publicitari[oa]|marketing digital|digital ?marketing|consultor de growth|afiliad[oa] de marketing)\b'),
 (P_FOTO, r'\b(fotograf[oa]|videomaker|videomakers|video maker|filmmaker|videographer|produtor audiovisual|produtora audiovisual)\b'),
 (P_PSI, r'\b(psicolog[oa]|psicoterapia|terapia cognitivo)\b'),
 (P_PROF, r'\b(professor|professora|teacher|profe de|ensino ingles|ensinando portugues e ingles)\b'),
 (P_ADV, r'\b(advogad[oa]|adv nomade)\b|(?<![a-z])adv\b'),
 (P_CONT, r'\b(contador|contadora|ciencias contabeis)\b'),
 (P_JOR, r'\b(jornalista|redator|redatora|copywriter)\b'),
 (P_ARQ, r'\b(arquitet[oa]s?)\b'),
 (P_SAU, r'\b(farmaceutic[oa]|nutricionista|medic[oa] veterinari[oa]|medicina veterinaria|fisioterapeuta|dentista|enfermeir[oa]|medic[oa])\b'),
 (P_ENG, r'\b(engenheir[oa]|engineer)\b'),
 (P_EMP, r'\b(empreendedor|empreendedora|empreendedores|empresari[oa]|entrepreneur|ceo|founder|fundador|fundadora|consultoria de viagem|consultor de viagem|consultora de viagem)\b'),
 (P_ART, r'\b(tatuador|tatuadora|tatuadores|artista|artistas|rapper|baterista|music[oa]|cantor|cantora|atriz|ator)\b'),
 (P_GAS, r'\b(chef de cozinha|cozinheir[oa]|gastronom[oa])\b'),
 (P_IDI, r'\b(tradutor|tradutora|interprete)\b'),
]
NEG = r'(ex-|ex |para quem|quer ser|ser |futur[oa] |de advogad[oa] a|historias inspiradoras de |inspiradoras de )'

def find(text):
    t = na(text)
    hits = []
    for idx, (prof, rx) in enumerate(RULES):
        for m in re.finditer(rx, t):
            pre = t[max(0, m.start()-25):m.start()]
            if re.search(NEG, pre):
                continue
            if prof == P_ADV and re.match(r'\s+a\s+\w+', t[m.end():]):
                continue  # "de advogada a copywriter" = profissão anterior
            if prof == P_ART and m.group(0).startswith('music') and 'premio da musica' in t[max(0,m.start()-12):m.end()]:
                continue
            if prof == P_SAU and re.search(r'estudante de $', pre):
                continue
            if prof == P_SAU and pre.rstrip().endswith('/'):
                continue
            hits.append((m.start(), idx, prof, m.group(0)))
    return hits

def classify(bio, resumo, nome):
    # prioridade: bio real do Instagram; depois resumo/nome da base
    for src, label in ((bio, 'bio'), ((nome or '') + ' | ' + (resumo or ''), 'base')):
        h = find(src)
        if h:
            h.sort()
            return h[0][2], label, h[0][3]
    return '', '', ''
