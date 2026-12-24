SET LOCAL lock_timeout='5s';
DO $check$
BEGIN
IF (SELECT count(*) FROM public.devices)<>__CC_DEVICES__ OR EXISTS (SELECT FROM public.devices WHERE state<>'{}'::jsonb)
 OR (SELECT count(*) FROM public.automations)<>__CC_AUTOMATIONS__ OR EXISTS (SELECT FROM public.automations WHERE enabled)
 OR (SELECT count(*) FROM public.guide_sections WHERE content='Private details withheld from this preview.')<>__CC_REDACTIONS__
 THEN RAISE EXCEPTION 'Expected the sanitized preview only'; END IF;
END;
$check$;
CREATE SCHEMA IF NOT EXISTS cottage_review;
REVOKE ALL ON SCHEMA cottage_review FROM PUBLIC, anon;
CREATE OR REPLACE VIEW cottage_review.profiles WITH (security_barrier=true) AS
SELECT p.id,p.user_id,p.email,p.first_name,p.last_name,p.avatar_url,p.approved,p.access_expires_at,
 true AS preview_only,NULL::text AS front_door_code,NULL::timestamptz AS front_door_code_expires_at
FROM public.profiles p JOIN auth.users u ON u.id=p.user_id
WHERE p.user_id=auth.uid() AND lower(u.email)='__CC_ADMIN__'
 AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until < now())
 AND lower(p.email)=lower(u.email) AND p.approved AND NOT p.preview_only
 AND (p.access_expires_at IS NULL OR p.access_expires_at>now())
 AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role='admin')
 AND EXISTS (SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google' AND lower(i.identity_data->>'email')=lower(u.email) AND i.identity_data->>'email_verified'='true');
CREATE OR REPLACE VIEW cottage_review.devices WITH (security_barrier=true) AS
SELECT id,user_id,platform,''::text AS external_id,name,room,category,'{}'::jsonb AS state,'offline'::text AS status,
 last_updated,created_at,device_type,dashboard_visibility FROM public.devices WHERE id <> ALL('__CC_EXCLUDED__'::uuid[]) AND EXISTS (SELECT FROM cottage_review.profiles);
CREATE OR REPLACE VIEW cottage_review.user_device_favorites WITH (security_barrier=true) AS
SELECT f.* FROM public.user_device_favorites f JOIN cottage_review.devices d ON d.id=f.device_id
WHERE f.user_id=auth.uid();
CREATE OR REPLACE VIEW cottage_review.automations WITH (security_barrier=true) AS
SELECT (jsonb_populate_record(a,jsonb_build_object('actions',COALESCE((
 SELECT jsonb_agg(item ORDER BY ord) FROM jsonb_array_elements(a.actions) WITH ORDINALITY AS x(item,ord)
 WHERE (item->>'deviceId')::uuid <> ALL('__CC_EXCLUDED__'::uuid[])
),'[]'::jsonb)))).*
FROM public.automations a WHERE EXISTS (SELECT FROM cottage_review.profiles);
DO $views$
DECLARE tbl text;
BEGIN
 FOREACH tbl IN ARRAY ARRAY['guide_sections','transit_guide','transit_stops','app_settings','device_options','user_settings','user_roles','user_shortcuts','user_transit_favorites','user_guide_favorites']
 LOOP
 EXECUTE format('CREATE OR REPLACE VIEW cottage_review.%I WITH (security_barrier=true) AS SELECT * FROM public.%I WHERE EXISTS (SELECT FROM cottage_review.profiles) %s',tbl,tbl,
 CASE WHEN left(tbl,5)='user_' THEN 'AND user_id=auth.uid()' ELSE '' END);
 END LOOP;
END;
$views$;
REVOKE ALL ON ALL TABLES IN SCHEMA cottage_review FROM anon, PUBLIC, authenticated;
GRANT USAGE ON SCHEMA cottage_review TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA cottage_review TO authenticated;
DO $test$
DECLARE uid uuid;
BEGIN
 SELECT id INTO STRICT uid FROM auth.users WHERE lower(email)='__CC_ADMIN__';
 PERFORM set_config('request.jwt.claim.sub',uid::text,true);
 SET LOCAL ROLE authenticated;
 IF (SELECT count(*) FROM cottage_review.devices)<>__CC_VISIBLE__
 OR (SELECT sum(jsonb_array_length(actions)) FROM cottage_review.automations)<>__CC_VISIBLE_ACTIONS__ OR (SELECT count(*) FROM cottage_review.automations)<>__CC_AUTOMATIONS__
 OR has_table_privilege('authenticated','cottage_review.devices','INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Admin preview check failed'; END IF;
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 IF EXISTS (SELECT FROM cottage_review.devices) OR EXISTS (SELECT FROM cottage_review.profiles)
 OR EXISTS (SELECT FROM cottage_review.automations) THEN RAISE EXCEPTION 'Access check failed'; END IF;
 RESET ROLE;
END;
$test$;
