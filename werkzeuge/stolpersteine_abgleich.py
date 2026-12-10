"""Stolpersteine ⇄ Adressbuch 1936: Kandidaten für die Personenebene (Handprüfung in werkzeuge/stolpersteine.html).

Aufruf:  python3 werkzeuge/stolpersteine_abgleich.py   → build/stolpersteine_abgleich.csv (alle Steine mit Stufe)
         und, falls noch nicht vorhanden, kuratierung/stolpersteine_personen.csv (Vorschläge, Status „vorschlag“)

Stufen je Stein: name_und_adresse (Nachname gleich, Vorname verträglich, heutige Adresse samt Hausnummer gleich),
name_und_strasse_ohne_hausnr (Stein ohne Hausnummer, Straße gleich), name_andere_adresse, nur_familienname_an_adresse,
kein_treffer. Nur die ersten beiden werden Vorschläge; die übrigen enthalten viele Namensvettern und gehen nicht auf
die Seite. Namen normalisiert (ß=ss, Umlaute, y=i, Doppelbuchstaben); Vorname verträglich, wenn gleich oder als
Abkürzung passend; Einträge ohne Vornamen (Witwen) nur über den Vornamen der Bezugsperson. Teil I fehlt für H–J
fast ganz (Lücke der Transkription) — kein Treffer heißt dort wenig.
"""
from __future__ import annotations

import collections
import csv
import re
import unicodedata
from pathlib import Path

W = Path(__file__).resolve().parent.parent
B = W / "build"
ab=list(csv.DictReader(open(B / 'eintraege.csv',encoding='utf-8')))
st=list(csv.DictReader(open(W / 'kuratierung' / 'stolpersteine.csv',encoding='utf-8')))
def base(s):
    s=s.lower().replace('ß','ss')
    s=unicodedata.normalize('NFKD',s); s=''.join(c for c in s if not unicodedata.combining(c))
    return s
def nn(s):  # Nachname
    s=base(s); s=re.sub(r'ae','a',s); s=re.sub(r'oe','o',s); s=re.sub(r'ue','u',s)
    s=s.replace('y','i'); s=re.sub(r'[^a-z]','',s); s=re.sub(r'(.)\1+',r'\1',s); return s
def fn(s):
    s=base(s); s=re.sub(r'ae','a',s); s=re.sub(r'oe','o',s); s=re.sub(r'ue','u',s)
    s=s.replace('c','k').replace('ph','f').replace('th','t').replace('y','i'); s=re.sub(r'[^a-z]','',s); s=re.sub(r'(.)\1+',r'\1',s); return s
def skey(s):
    s=base(s); s=re.sub(r'[\s\-\.]','',s); s=s.replace('strasse','str'); return s
def hn(t):
    """-> set of (num,letter), Hinweis"""
    t=(t or '').replace('–','-').replace(' ',' ')
    out=set(); hint=''
    m=re.match(r'^\s*(\d+)\s*([a-zA-Z]?)\s*[-/]\s*(\d+)\s*([a-zA-Z]?)\s*$',t)
    if m:
        a,la,b,lb=int(m.group(1)),m.group(2).lower(),int(m.group(3)),m.group(4).lower()
        if a<=b and b-a<=30:
            for n in range(a,b+1,2 if (b-a)%2==0 else 1): out.add((n,''))
            out.add((a,la)); out.add((b,lb)); hint='Bereich'
            return out,hint
    for n,l in re.findall(r'(\d+)\s*([a-zA-Z]?)(?![a-zA-Z])',t): out.add((int(n),l.lower()))
    return out,hint
ignore={'wwe','dr','fr','frau','frl','witwe','vw'}
def toks(f):
    r=[]
    for t in re.split(r'[\s,]+',f.strip()):
        if not t: continue
        b=t.rstrip('.'); 
        if base(b) in ignore: continue
        r.append((fn(b), t.endswith('.') or len(b)==1, len(b)))
    return r
def fcompat(stonef,abf):
    """-> (compat, qualitaet)"""
    at=toks(abf)
    if not at: return True,'leer'
    sn=[fn(x) for x in re.split(r'[\s\-]+',re.sub(r'\(.*?\)','',stonef)) if x]
    best=None
    for t,abbr,l in at:
        if not t: continue
        for s in sn:
            if t==s and not (abbr and l==1): q='voll' if not abbr else 'abgekuerzt'; 
            elif abbr and s.startswith(t): q='initiale' if l==1 else 'abgekuerzt'
            elif l>=4 and len(t)>=4 and (t==s): q='voll'
            else: continue
            rank={'voll':0,'abgekuerzt':1,'initiale':2}[q]
            if best is None or rank<best[0]: best=(rank,q)
    if best: return True,best[1]
    return False,''
# Index
by_name=collections.defaultdict(list)
for e in ab: by_name[nn(e['lastname'])].append(e)
by_addr=collections.defaultdict(list)
for e in ab:
    if e['strasse_heute']: by_addr[skey(e['strasse_heute'])].append(e)
def ab_nums(e):
    s=set()
    if e['hausnr'].isdigit():
        a=int(e['hausnr']); z=e['hausnr_zusatz'].lower()
        s.add((a,z))
        bis=re.match(r'\d+',e['hausnr_bis'] or '')
        if bis:
            b=int(bis.group()); 
            if a<b<=a+30:
                for n in range(a,b+1,2): s.add((n,''))
    return s
def addr_match(e,streets,nums):
    if skey(e['strasse_heute']) not in streets: return None
    if not nums: return 'strasse'
    an=ab_nums(e)
    if not an: return None
    for n,l in nums:
        for m,z in an:
            if n==m and (l==z or not l or not z): return 'exakt' if l==z else 'zusatz'
    return None
def lev1(a,b):
    if a==b: return False
    if abs(len(a)-len(b))>1: return False
    if len(a)==len(b): return sum(x!=y for x,y in zip(a,b))<=1
    if len(a)>len(b): a,b=b,a
    return any(b[:i]+b[i+1:]==a for i in range(len(b)))
def short(e):
    z=f"{e['lastname']}, {e['firstname']}".strip(', ')
    if not e['firstname'].strip() and e['Vorname Bezugsperson'].strip(): z=f"{e['lastname']}, ({e['Familienstand']} des/von {e['Vorname Bezugsperson']})"
    return f"{z}; {e['Beruf o. ä.']}; {e['Adresse']}"+(f" [= {e['strasse_heute']} {e['hausnr']}{e['hausnr_zusatz']}]" if e['strasse_heute'] else ' [Straße nicht aufgelöst]')+f"; S. {e['seite']} (Teil {e['teil']})"
out=[]
for s in st:
    r=dict(s); an=[]
    nach=s['nachname']; 
    if not nach:
        r.update(stufe='kein_person',eintrag_ids='',adressbuch_text='',anmerkung='Sammelstein ohne Einzelperson, nicht abgeglichen',treffer_vornamen='');out.append(r);continue
    names={nn(nach)}
    if s['nachname_inschrift']: names.add(nn(s['nachname_inschrift']))
    for x in list(names): pass
    # Präfixe (van, von, de) auch ohne
    for pre in ('van ','von ','de ','der ','ten ','ter '):
        if nach.lower().startswith(pre): names.add(nn(nach[len(pre):]))
    if nach.lower().endswith(' van'): names.add(nn(nach[:-4]))
    cands=[e for n in names for e in by_name.get(n,[])]
    streets=set()
    for part in re.split(r'\s*/\s*|,\s*',s['strasse_heute']):
        part=part.strip()
        if part: streets.add(skey(part))
    nums,hint=hn(s['hausnr']) 
    if s['hausnr']=='' : nums=set()
    comp=[];
    for e in cands:
        if not e['firstname'].strip() and e['Vorname Bezugsperson'].strip():
            ok,q=fcompat(s['vornamen'],e['Vorname Bezugsperson'])
            if ok: q='ueber_bezugsperson'
        else:
            ok,q=fcompat(s['vornamen'],e['firstname'])
        if ok: comp.append((e,q))
    t1=[(e,q,addr_match(e,streets,nums)) for e,q in comp]
    t1=[x for x in t1 if x[2]]
    fam=[e for e in cands if addr_match(e,streets,nums) and not any(e is c for c,_ in comp)]
    first=s['nachname'][:1].upper(); hij = (first in 'HIJ') or any(nn(x)[:1] in 'hij' for x in names if x)
    if t1:
        exact=[x for x in t1 if x[2] in('exakt','zusatz')]
        if exact: stufe='name_und_adresse'; use=exact
        else: stufe='name_und_strasse_ohne_hausnr'; use=t1
        an.append('Vornamen im Adressbuch: '+', '.join(sorted({q for _,q,_ in use})))
        if any(x[2]=='zusatz' for x in use): an.append('Hausnummern-Zusatz (a/b) abweicht oder fehlt auf einer Seite')
        if hint: an.append('Stolperstein-Hausnummer ist Bereich')
        ents=[e for e,_,_ in use]
        qual=','.join(sorted({q for _,q,_ in use}))
    elif comp:
        stufe='name_andere_adresse'; ents=[e for e,_ in comp]; qual=','.join(sorted({q for _,q in comp}))
        if len(ents)>25: an.append(f'{len(ents)} Kandidaten, Text auf 25 gekürzt, alle ids angegeben')
        same=[e for e in ents if skey(e['strasse_heute']) in streets]
        if same: an.append('Gleiche Straße, andere Hausnummer bei: '+' || '.join(short(e) for e in same[:5]))
        unres=[e for e in ents if not e['strasse_heute']]
        if unres: an.append(f'{len(unres)} Kandidat(en) mit nicht aufgelöster Straße (Adresse könnte gleich sein)')
    elif fam:
        stufe='nur_familienname_an_adresse'; ents=fam; qual=''
    else:
        stufe='kein_treffer'; ents=[]; qual=''
    if stufe in('name_und_adresse','name_und_strasse_ohne_hausnr','name_andere_adresse') and fam:
        an.append('Weitere Personen gleichen Nachnamens an der Stolperstein-Adresse: '+' || '.join(short(e) for e in fam[:5]))
    if stufe=='kein_treffer' and hij: an.append('Nachname mit H/I/J: Teil I (Einwohner) der Transkription fehlt fast vollständig; kein Treffer ist daher kaum aussagekräftig')
    elif hij and stufe!='name_und_adresse': an.append('Nachname mit H/I/J: Teil I fehlt fast vollständig, nur Teil II/III durchsuchbar')
    if stufe in ('kein_treffer','name_andere_adresse','nur_familienname_an_adresse'):
        # ähnliche Namen an der Adresse (OCR/Schreibvarianten)
        sim=[]
        for e in by_addr.get(next(iter(streets),''),[]) if len(streets)==1 else [e for k in streets for e in by_addr.get(k,[])]:
            if addr_match(e,streets,nums) and any(lev1(nn(e['lastname']),x) for x in names) :
                sim.append(e)
        if sim: an.append('Ähnlich geschriebener Nachname an der Adresse (Edit-Distanz 1, ungeprüft): '+' || '.join(short(e) for e in sim[:5]))
    if not s['hausnr'] and stufe!='kein_treffer': pass
    if not s['hausnr']: an.append('Stolperstein-Adresse ohne Hausnummer')
    if s['verlegedatum']=='' : pass
    r['_vorschlaege']=[(e['id'],q,short(e)) for e,q,_ in use] if stufe in('name_und_adresse','name_und_strasse_ohne_hausnr') else []
    r.update(stufe=stufe,eintrag_ids=';'.join(e['id'] for e in ents),
       adressbuch_text=' || '.join(short(e) for e in ents[:25]),anmerkung=' | '.join(an),treffer_vornamen=qual)
    out.append(r)
cols=[k for k in out[0].keys() if k!='_vorschlaege']
with open(B / 'stolpersteine_abgleich.csv','w',newline='',encoding='utf-8') as f:
    w=csv.DictWriter(f,fieldnames=cols,extrasaction='ignore'); w.writeheader(); w.writerows(out)
print(collections.Counter(o['stufe'] for o in out))

ziel = W / "kuratierung" / "stolpersteine_personen.csv"
if ziel.exists():
    print(f"{ziel.relative_to(W)} besteht schon — nicht überschrieben")
else:
    import sys
    sys.path.insert(0, str(W))
    from pipeline.lib.stolpersteine import PERSONEN_FELDER
    zeilen = [dict(stein_id=o['stein_id'], eintrag_id=eid, status='vorschlag', regel=o['stufe'], vornamen_treffer=q,
                   adressbuch_text=text, anmerkung=o['anmerkung'], bearbeiter='Claude', datum='')
              for o in out for eid, q, text in o.get('_vorschlaege', [])]
    with ziel.open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=PERSONEN_FELDER); w.writeheader(); w.writerows(zeilen)
    print(f"{len(zeilen)} Vorschläge → {ziel.relative_to(W)}")
