"""Merge manual extracts (one text file per controller) into the seed spreadsheet.
Usage: python3 -I tools/merge_extracts.py data/controller-catalogue-seed.xlsx extracts/
File name = controller_id + .txt. Line formats:
  ACCESS|how to enter the parameter menu
  P|group|code|description|canonical|min|max|default|unit
  A|code|description|category|cause or action
Rows are written with verified = 'auto' and source_url = the controller's official manual_url.
Re-running replaces earlier 'auto' rows for the same controller; rows already marked yes/no are kept,
and alarm codes that already exist for a controller are not added twice."""
import sys, os, re, openpyxl
CANON = {'setpoint','differential','setpoint_min_limit','setpoint_max_limit','probe_calibration','display_unit',
 'high_temp_alarm','low_temp_alarm','alarm_delay','alarm_delay_after_defrost','door_alarm_delay',
 'compressor_min_on_time','compressor_min_off_time','compressor_start_delay','compressor_on_time_probe_fault',
 'compressor_off_time_probe_fault','defrost_type','defrost_interval','defrost_end_temp','defrost_max_duration',
 'drip_time','defrost_at_startup','display_during_defrost','fan_mode','fan_stop_temp','fan_delay_after_defrost',
 'digital_input_config','network_address','baud_rate','password','superheat_setpoint',
 'pressure_transmitter_range','refrigerant_type'}
# A canonical tag is only kept when the description supports it, so the compare view lines up like with like.
NEED = {'high_temp_alarm': r'high|upper|max', 'low_temp_alarm': r'low|min', 'door_alarm_delay': r'door|DI',
 'display_unit': r'unit|°F|fahrenheit', 'password': r'password|access|code|pass',
 'probe_calibration': r'correct|calibr|offset|adjust', 'fan_stop_temp': r'fan', 'fan_mode': r'fan',
 'fan_delay_after_defrost': r'fan', 'network_address': r'address|\bID\b', 'baud_rate': r'baud',
 'refrigerant_type': r'refrigerant', 'pressure_transmitter_range': r'range|transmitter|pressure|bar',
 'superheat_setpoint': r'superheat|\bSH\b', 'digital_input_config': r'\bDI|digital input|input'}
NOT = r'priority|humidity|override|\bRH\b'
CATS = {'sensor','temperature','pressure','defrost','door/DI','system/communication','other'}
def canon(c, desc, group):
    c = (c or '').strip()
    if c not in CANON: return 'other'
    if re.search(NOT, desc + ' ' + group, re.I): return 'other'
    if c in NEED and not re.search(NEED[c], desc, re.I): return 'other'
    return c
def num(v):
    v = (v or '').strip()
    if v in ('', '-', 'not stated', 'n/a'): return None
    return v
wb = openpyxl.load_workbook(sys.argv[1])
C, P, A = wb['Controllers'], wb['Parameters'], wb['Alarms']
ch = [c.value for c in C[1]]
for col in ('param_access', 'param_access_verified'):
    if col not in ch: C.cell(row=1, column=len(ch) + 1, value=col); ch.append(col)
ci = {k: i for i, k in enumerate(ch)}
rows = {r[0].value: r for r in C.iter_rows(min_row=2) if r[0].value}
def keep(ws, ids):
    data = [list(r) for r in ws.iter_rows(min_row=2, values_only=True) if r[0]]
    return [r for r in data if not (r[0] in ids and (r[-2] == 'auto'))]
files = sorted(f for f in os.listdir(sys.argv[2]) if f.endswith('.txt') and f[:-4] in rows)
ids = {f[:-4] for f in files}
params, alarms = keep(P, ids), keep(A, ids)
have_p = {r[0] for r in params}
# For a controller with a reviewed (partial) list, only add auto rows for parameters it does not have yet.
def toks(t):
    t = re.sub(r'\(.*?\)', ' ', str(t or '').lower())
    return {w[:5] for w in re.findall(r'[a-z0-9]+', t) if w not in ('of', 'the', 'and', 'for', 'on', 'in', 'to', 'a')}
known = {}
for r in params:
    known.setdefault(r[0], []).append((str(r[2] or '').strip().lower(), toks(r[2]) | toks(r[3]), toks(r[2])))
def already(cid, code, desc):
    for kc, kt, kct in known.get(cid, []):
        if code and code.lower() == kc: return True
        if not code:
            d = toks(desc)
            if d and kct and len(d & kt) / len(d) >= 0.75 and len(kct & d) / len(kct) >= 0.6: return True
    return False
have_a = {(r[0], str(r[1]).strip()) for r in alarms}  # case matters: Danfoss uses both A02 and a02
added = {}
for f in files:
    cid = f[:-4]; row = rows[cid]; src = row[ci['manual_url']].value
    np = na = 0
    for line in open(os.path.join(sys.argv[2], f), encoding='utf-8'):
        x = [t.strip() for t in line.rstrip('\n').split('|')]
        if x[0] == 'ACCESS' and len(x) > 1:
            row[ci['param_access']].value = '|'.join(x[1:]).strip()
            row[ci['param_access_verified']].value = 'auto'
        elif x[0] == 'P' and len(x) >= 5:
            x += [''] * (9 - len(x))
            _, g, code, desc, c, mn, mx, df, unit = x[:9]
            if cid in have_p and already(cid, code, desc): continue  # reviewed row wins
            params.append([cid, g or None, code or None, desc, canon(c, desc, g), num(mn), num(mx), num(df), unit or None,
                           None, 'auto', src]); np += 1
        elif x[0] == 'A' and len(x) >= 3:
            x += [''] * (5 - len(x))
            _, code, desc, cat, act = x[:5]
            k = (cid, code)
            if not code or k in have_a: continue
            have_a.add(k)
            alarms.append([cid, code, desc, cat if cat in CATS else 'other', act or None, 'auto', src]); na += 1
    if np: added[cid] = 1
    print(f'{cid}: +{np} parameters, +{na} alarms')
def write(ws, data):
    ws.delete_rows(2, ws.max_row)
    for r in data: ws.append(r)
write(P, params); write(A, alarms)
pc, ac = {}, {}
for r in params: pc[r[0]] = pc.get(r[0], 0) + 1
for r in alarms: ac[r[0]] = ac.get(r[0], 0) + 1
for cid, row in rows.items():
    row[ci['param_rows']].value = pc.get(cid, 0); row[ci['alarm_rows']].value = ac.get(cid, 0)
wb.save(sys.argv[1])
print(len(params), 'parameter rows,', len(alarms), 'alarm rows')
