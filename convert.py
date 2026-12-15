"""Convert the seed spreadsheet to catalogue.json for the prototype site.
Usage: python3 -I convert.py seed.xlsx out/catalogue.json
Only manufacturer and distributor links are kept clickable; mirror links are removed."""
import sys, json, re, openpyxl, datetime
ALLOW = ['danfoss.com','carel.com','eliwell.com','copeland.com','emerson.com','eckelmann.de','elreha.de',
 'wurm.de','siemens.com','bitzer.de','rs-online.com','directindustry.com','se.com','schneider-electric.com',
 'johnsoncontrols.com','ahlsell.no','ahlsell.se','ahlsell.dk','ahlsell.fi']
URL = re.compile(r'https?://[^\s,;]+')
def host(u):
    m = re.match(r'https?://([^/]+)', u); return m.group(1).lower() if m else ''
def ok(u): h = host(u); return any(h == d or h.endswith('.'+d) for d in ALLOW)
def clean_text(s):
    if not isinstance(s, str): return s
    return URL.sub(lambda m: m.group(0) if ok(m.group(0)) else '(third-party copy, not linked)', s)
def urls(s):
    return [u.rstrip('.)') for u in URL.findall(s or '') if ok(u)]
def split(s, sep=r'[;,]'):
    return [x.strip() for x in re.split(sep, s or '') if x.strip()]
PROTO = [('Modbus',r'modbus'),('LON',r'\blon'),('BACnet',r'bacnet'),('CANbus',r'\bcan\b|canbus'),
 ('TCP/IP',r'tcp|ethernet'),('RS485',r'rs.?485'),('DANBUSS',r'danbuss'),('tLAN',r'tlan'),('pLAN',r'plan\b'),
 ('Televis',r'televis'),('NFC',r'\bnfc'),('Bluetooth',r'bluetooth|\bble\b'),('Wi-Fi',r'wi-?fi'),('TTL',r'\bttl')]
def protos(s):
    s = (s or '').lower(); return [n for n,p in PROTO if re.search(p, s)]
def rtags(s):
    s = s or ''; t = set()
    for n, suf in re.findall(r'\bR\s?-?(\d{2,4})([A-Za-z]{0,2})\b', s):
        t.add('R' + n + (suf.upper() if n[0] in '45' and len(n) == 3 else suf.lower()))
    if re.search(r'\bany\b|user-defined|selectable', s, re.I): t.add('Any / selectable')
    return sorted(t)
FIELDS = ['order_codes','status','supply_voltage','inputs','outputs','eev_support','refrigerants','protocols','mounting','display','ip_rating','manual_title','manual_doc_id','manual_version_date','manual_url','product_page_url']
def sheet(wb, name):
    rows = list(wb[name].iter_rows(values_only=True)); h = rows[0]
    return [{k: (v.strip() if isinstance(v,str) else v) for k,v in zip(h,r)} for r in rows[1:] if r[0]]
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
ctrls = []
for c in sheet(wb, 'Controllers'):
    links = []
    for key, label in [('manual_url','Manual'),('product_page_url','Product page')]:
        for u in urls(c.get(key)): links.append({'label':label,'url':u})
    for u in urls(c.get('alt_manual_urls')): links.append({'label':'Alternative official/distributor copy','url':u})
    seen=set(); links=[l for l in links if not (l['url'] in seen or seen.add(l['url']))]
    unv = c.get('unverified_fields') or ''
    note = None
    unv_text = clean_text(unv).replace('_', ' ').replace(',', ', ') if unv else ''
    if unv and not re.search(r'\b(%s)\b' % '|'.join(FIELDS), unv): note, unv_text = clean_text(unv), ''
    unv_tags = [f for f in FIELDS if re.search(r'\b%s\b' % f, unv or '')]
    src = c.get('source_urls') or ''
    if src and not URL.search(src): note = (note + ' ' if note else '') + 'Source: ' + clean_text(src).strip('()')
    ctrls.append({
      'id': c['controller_id'], 'maker': c['manufacturer'], 'brand': c['brand'], 'series': c['series'], 'model': c['model'],
      'order_codes': c['order_codes'], 'application': sorted({a.lower() for a in split(c['application'], ';')}),
      'function': c['function'], 'status': c['status'], 'supply_voltage': c['supply_voltage'], 'inputs': c['inputs'],
      'outputs': c['outputs'], 'eev_support': c['eev_support'], 'refrigerants': split(c['refrigerants'], ','),
      'refrigerant_tags': rtags(c['refrigerants']), 'protocols_text': c['protocols'], 'protocols': protos(c['protocols']), 'mounting': c['mounting'],
      'display': c['display'], 'ip_rating': c['ip_rating'], 'manual_title': c['manual_title'],
      'manual_doc_id': c['manual_doc_id'], 'manual_version_date': c['manual_version_date'] and str(c['manual_version_date']),
      'manual_language': c['manual_language'], 'links': links, 'official_manual': bool(urls(c.get('manual_url'))),
      'verified_fields': split(c['verified_fields'], ','), 'unverified_fields': unv_tags, 'unverified_text': unv_text, 'note': note,
      'param_access': c.get('param_access'), 'param_access_ok': c.get('param_access_verified') == 'yes'})
def src(r):
    u = r.get('source_url') or ''
    if not u: return None, None
    return (u, None) if ok(u) else (None, 'third-party mirror (not linked)')
params = []
for p in sheet(wb, 'Parameters'):
    u, lab = src(p)
    params.append({'c': p['controller_id'], 'group': p['menu_group'], 'code': p['code'] and str(p['code']),
      'desc': p['description'], 'fn': p['canonical_function'], 'min': p['min'], 'max': p['max'], 'def': p['default'],
      'unit': p['unit'], 'notes': clean_text(p['notes']), 'ok': p['verified'] == 'yes', 'auto': p['verified'] == 'auto', 'src': u, 'srcNote': lab})
alarms = []
for a in sheet(wb, 'Alarms'):
    u, lab = src(a)
    alarms.append({'c': a['controller_id'], 'code': a['code'] and str(a['code']), 'desc': a['description'],
      'cat': a['category'], 'action': clean_text(a['action_or_cause']), 'ok': a['verified'] == 'yes', 'auto': a['verified'] == 'auto', 'src': u, 'srcNote': lab})
for x in params + alarms:
    for k, v in list(x.items()):
        if isinstance(v, (int, float)) and not isinstance(v, bool): x[k] = str(v)
out = {'built': datetime.date.today().isoformat(), 'controllers': ctrls, 'parameters': params, 'alarms': alarms}
s = json.dumps(out, ensure_ascii=False, separators=(',',':'))
import re as _r
for m in _r.finditer(r".{80}(manualslib|manualmachine|manuals.plus).{40}", s): print("LEAK", m.group(0))
open(sys.argv[2], 'w').write(s)
# Public counts for the welcome page (no catalogue content), written next to the site.
if len(sys.argv) > 3:
    stats = {'built': out['built'], 'controllers': len(ctrls), 'makers': sorted({c['maker'] for c in ctrls}),
             'parameters': len(params), 'alarms': len(alarms)}
    open(sys.argv[3], 'w').write(json.dumps(stats, ensure_ascii=False))
print(len(ctrls), len(params), len(alarms), len(s), 'bytes')
