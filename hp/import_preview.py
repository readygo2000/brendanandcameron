"""Prepare only the reviewed Cottage Control snapshot. No raw CSV is transferred."""
import base64,csv,hashlib,json,pathlib,re,sys,uuid
root=pathlib.Path(__file__).resolve().parents[1]
tables={
'devices':(__CC_DEVICES__,'id user_id platform external_id name room category state status last_updated created_at device_type dashboard_visibility'),
'automations':(__CC_AUTOMATIONS__,'id name enabled schedule_time schedule_days actions created_by created_at updated_at trigger_type default_for_new_users'),
'device_options':(__CC_DEVICE_OPTIONS__,'id option_type value sort_order created_at updated_at'),
'guide_sections':(__CC_GUIDE_SECTIONS__,'id title content sort_order created_at updated_at default_for_new_users'),
'transit_guide':(__CC_TRANSIT_GUIDE__,'id title content updated_at updated_by'),
'transit_stops':(__CC_TRANSIT_STOPS__,'id name transit_type stop_id route_id route_name direction destination walking_time_minutes google_maps_url schedule_url sort_order created_at created_by updated_at default_for_new_users'),
'app_settings':(__CC_APP_SETTINGS__,'id key value created_at updated_at')}
def check(ok,msg):
    if not ok: raise SystemExit(msg)
def prepare():
    data={}
    for name,(count,fields) in tables.items():
        files=list((pathlib.Path.home()/'Downloads').glob(name+'-export-__CC_DATE___*.csv'))
        check(len(files)==1,name+': expected one reviewed export')
        f=files[0]
        check(hashlib.sha256(f.read_bytes()).hexdigest()==digests[name],name+': export changed')
        with f.open(encoding='utf-8-sig',newline='') as stream:
            rows=list(csv.DictReader(stream,delimiter=';',strict=True))
        check(len(rows)==count and all(set(row)==set(fields.split()) and None not in row.values() for row in rows),name+': unexpected export format')
        check(len({uuid.UUID(r['id']) for r in rows})==count,name+': duplicate IDs')
        for row in rows:
            for k in ('user_id','created_by','updated_by'):
                if k in row:row[k]=None
            for k in ('route_name','destination','device_type','room'):
                if k in row and not row[k]:row[k]=None
            for k in ('sort_order','walking_time_minutes'):
                if k in row:row[k]=int(row[k])
            if 'default_for_new_users' in row:row['default_for_new_users']={'true':True,'false':False}[row['default_for_new_users']]
            if name=='devices':
                row.update(state={},status='offline')
            if name=='automations':
                row.update(enabled=False,schedule_days=json.loads(row['schedule_days']),actions=json.loads(row['actions']))
                check(all(set(a)=={'deviceId','actionType'} and a['deviceId'] in {d['id'] for d in data['devices']} for a in row['actions']),'Check device references')
            if name=='guide_sections' and re.search(r'password|passcode|\bpin\b|door code|access code|keypad|\b\d{4,6}\b',row['content'],re.I):
                row['content']='Private details withheld from this preview.'
        data[name]=rows
    check(sum(r['content'].startswith('Private details withheld') for r in data['guide_sections'])==__CC_REDACTIONS__,'Review private guide text')
    check(sum(len(a['actions']) for a in data['automations'])==__CC_ACTIONS__,'Review actions')
    check({r['key'] for r in data['app_settings']}=={'max_device_favorites','default_dashboard_order','session_length_days'},'Review settings')
    check('webhook' not in json.dumps(data).lower(),'Review webhook references')
    return data
digests=__CC_DIGESTS__
def sql(data):
    seeds=[]
    for f in (root/'supabase/migrations').glob('*.sql'):
        for block in re.findall(r'INSERT INTO public.device_options .*?VALUES(.*?);',f.read_text(),re.S):
            seeds.extend(re.findall(r"\('([^']+)', '([^']+)', (\d+)\)",block))
    check(len(seeds)==26,'Unexpected initial device options')
    data['options_seed']=[dict(option_type=k,value=v,sort_order=int(n)) for k,v,n in seeds]
    payload=base64.b64encode(json.dumps(data,ensure_ascii=False).encode()).decode()
    print("""BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='25s';
LOCK TABLE public.devices, public.automations, public.device_options, public.guide_sections, public.transit_guide, public.transit_stops, public.app_settings IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE incoming (encoded text) ON COMMIT DROP;
COPY incoming FROM STDIN;""")
    print(payload)
    print(r'\.')
    print("""DO $load$
DECLARE
  owner_id uuid;
  snapshot jsonb;
BEGIN
  SELECT convert_from(decode(encoded,'base64'),'UTF8')::jsonb INTO STRICT snapshot FROM incoming;
  SELECT u.id INTO STRICT owner_id FROM auth.users u JOIN public.profiles p ON p.user_id=u.id
  WHERE lower(u.email)='__CC_ADMIN__' AND lower(p.email)=lower(u.email)
    AND p.approved AND public.has_role(u.id,'admin') AND u.email_confirmed_at IS NOT NULL
    AND u.deleted_at IS NULL AND EXISTS (SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
    AND lower(i.identity_data->>'email')=lower(u.email) AND i.identity_data->>'email_verified'='true');
  IF (SELECT count(*) FROM auth.users)<>1 OR EXISTS(SELECT FROM public.devices)
    OR EXISTS(SELECT FROM public.automations) OR EXISTS(SELECT FROM public.guide_sections)
    OR EXISTS(SELECT FROM public.transit_stops)
    OR (SELECT count(*) FROM public.transit_guide)<>1
    OR EXISTS(SELECT FROM public.transit_guide WHERE title<>'Transit Information' OR content<>'' OR updated_by IS NOT NULL)
    OR (SELECT count(*) FROM public.app_settings)<>2
    OR EXISTS(SELECT FROM public.app_settings WHERE (key,value) NOT IN (('max_device_favorites','6'),('session_length_days','5')))
    OR (SELECT count(*) FROM public.device_options)<>26
    OR EXISTS(SELECT option_type,value,sort_order FROM public.device_options EXCEPT
      SELECT * FROM jsonb_to_recordset(snapshot->'options_seed') AS opt(option_type text,value text,sort_order int))
    THEN RAISE EXCEPTION 'Preview contains other data or already imported. No changes.'; END IF;
  DELETE FROM public.device_options;
  DELETE FROM public.app_settings;
  DELETE FROM public.transit_guide;""")
    for name,(count,fields) in tables.items():
        cols=fields.split()
        expr=['owner_id' if c in ('user_id','updated_by','created_by') else 'r.'+c for c in cols]
        print(f"""  INSERT INTO public.{name} ({','.join(cols)}) SELECT {','.join(expr)}
    FROM jsonb_populate_recordset(NULL::public.{name},snapshot->'{name}') r;
  IF (SELECT count(*) FROM public.{name})<>{count} THEN RAISE EXCEPTION 'Count mismatch in {name}'; END IF;""")
    print("""  IF EXISTS(SELECT FROM public.automations WHERE enabled OR created_by IS DISTINCT FROM owner_id)
    OR EXISTS(SELECT FROM public.devices WHERE state<>'{}'::jsonb OR status<>'offline' OR user_id IS DISTINCT FROM owner_id)
    OR (SELECT count(*) FROM public.automations a CROSS JOIN LATERAL jsonb_array_elements(a.actions) AS act(item)
        JOIN public.devices d ON d.id=(act.item->>'deviceId')::uuid)<>__CC_ACTIONS__
    THEN RAISE EXCEPTION 'Safety or relationship check failed'; END IF;
END;
$load$;""")
    for name in tables: print(f"SELECT '{name}' AS preview_table, count(*) AS records FROM public.{name};")
    print("SELECT count(*) AS enabled_automations FROM public.automations WHERE enabled;")
    print("COMMIT;" if sys.argv[1]=='commit' else "ROLLBACK;")
if __name__=='__main__':
    check(sys.argv[1:] in (['commit'],['test']),'Select test or commit')
    sql(prepare())
