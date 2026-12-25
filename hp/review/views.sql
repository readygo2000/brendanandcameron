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
-- Explicit grants are maintained by the server operator, outside the REST schema.
CREATE SCHEMA IF NOT EXISTS cottage_private;
REVOKE ALL ON SCHEMA cottage_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS cottage_private.members (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 email text UNIQUE NOT NULL,
 tier text NOT NULL CHECK (tier IN ('guest','household')),
 expires timestamptz,
 CHECK ((tier='guest' AND expires IS NOT NULL AND isfinite(expires))
     OR (tier='household' AND expires IS NULL))
);
REVOKE ALL ON cottage_private.members FROM PUBLIC,anon,authenticated;

-- Keep the original profiles view admin-only for the pilot authorization check.
CREATE OR REPLACE VIEW cottage_review.app_profiles WITH (security_barrier=true) AS
SELECT a.*, 'admin'::text AS access_tier FROM cottage_review.profiles a
UNION ALL
SELECT p.id,p.user_id,p.email,p.first_name,p.last_name,p.avatar_url,p.approved,
 least(p.access_expires_at,m.expires),true,NULL::text,NULL::timestamptz,m.tier
FROM cottage_private.members m JOIN auth.users u ON u.id=m.user_id
 JOIN public.profiles p ON p.user_id=u.id
WHERE m.user_id=auth.uid() AND m.email=lower(u.email) AND m.email=lower(p.email)
 AND m.email<>'__CC_ADMIN__' AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
 AND (u.banned_until IS NULL OR u.banned_until < now())
 AND p.approved AND NOT p.preview_only
 AND (m.expires IS NULL OR m.expires>now())
 AND (p.access_expires_at IS NULL OR p.access_expires_at>now())
 AND NOT EXISTS (SELECT FROM public.user_roles r WHERE r.user_id=u.id AND r.role='admin')
 AND EXISTS (SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
    AND lower(i.identity_data->>'email')=m.email AND i.identity_data->>'email_verified'='true');

CREATE OR REPLACE VIEW cottage_review.member_switches WITH (security_barrier=true) AS
SELECT d.id FROM public.devices d WHERE d.id=ANY('__CC_SWITCH_UUIDS__'::uuid[])
 AND d.device_type IN ('Light-Dimmable','Light-On/Off')
 AND lower(trim(d.room)) NOT IN ('master bedroom','master bathroom','')
 AND EXISTS (SELECT FROM cottage_review.app_profiles WHERE access_tier IN ('guest','household'));

CREATE OR REPLACE VIEW cottage_review.devices WITH (security_barrier=true) AS
SELECT id,user_id,platform,''::text AS external_id,name,room,category,'{}'::jsonb AS state,'offline'::text AS status,
 last_updated,created_at,device_type,dashboard_visibility FROM public.devices WHERE id <> ALL('__CC_EXCLUDED__'::uuid[]) AND
 (EXISTS (SELECT FROM cottage_review.profiles) OR id IN (SELECT id FROM cottage_review.member_switches));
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
 EXECUTE format('CREATE OR REPLACE VIEW cottage_review.%I WITH (security_barrier=true) AS SELECT * FROM public.%I WHERE EXISTS (SELECT FROM cottage_review.%I) %s',tbl,tbl,
 CASE WHEN tbl IN ('guide_sections','transit_guide','transit_stops','app_settings','device_options')
 THEN 'app_profiles' ELSE 'profiles' END,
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

-- The caller supplies a device and desired state only. Serialize each user's changes.
CREATE OR REPLACE FUNCTION cottage_review.set_device_favorite(target uuid, wanted boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $favorite$
DECLARE who uuid := auth.uid(); maximum integer;
BEGIN
 IF who IS NULL OR wanted IS NULL THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(who::text));
 IF NOT EXISTS (SELECT FROM cottage_review.devices WHERE id=target)
 THEN RAISE insufficient_privilege; END IF;
 IF wanted THEN
   IF EXISTS (SELECT FROM public.user_device_favorites WHERE user_id=who AND device_id=target) THEN RETURN; END IF;
   SELECT value::integer INTO STRICT maximum FROM public.app_settings WHERE key='max_device_favorites';
   IF maximum IS NULL OR (SELECT count(*) FROM cottage_review.user_device_favorites)>=maximum
   THEN RAISE EXCEPTION 'Favorite limit reached'; END IF;
   INSERT INTO public.user_device_favorites(user_id,device_id) VALUES(who,target);
 ELSE
   DELETE FROM public.user_device_favorites WHERE user_id=who AND device_id=target;
 END IF;
END;
$favorite$;
REVOKE ALL ON FUNCTION cottage_review.set_device_favorite(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cottage_review.set_device_favorite(uuid,boolean) TO authenticated;
NOTIFY pgrst, 'reload schema';

-- Only the server operator can invoke this through a local PostgreSQL session.
CREATE OR REPLACE FUNCTION cottage_private.set_access(address text, mode text, until_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $grant$
DECLARE target uuid;
BEGIN
 IF address IS NULL OR address<>lower(address) OR address='__CC_ADMIN__' THEN
   RAISE EXCEPTION 'Choose a non-owner account';
 END IF;
 IF mode='revoke' THEN
   DELETE FROM cottage_private.members WHERE email=address RETURNING user_id INTO target;
   IF NOT FOUND THEN RAISE EXCEPTION 'No matching membership'; END IF;
   UPDATE public.profiles SET approved=false WHERE user_id=target AND lower(email)=address
     AND NOT EXISTS (SELECT FROM public.user_roles WHERE user_id=target AND role='admin');
   RETURN;
 END IF;
 IF mode IS NULL OR mode NOT IN ('guest','household')
    OR (mode='guest' AND (until_at IS NULL OR NOT isfinite(until_at) OR until_at<=now()))
    OR (mode='household' AND until_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Guests need a future expiration. Household members have no expiration.'; END IF;
 SELECT u.id INTO STRICT target FROM auth.users u
 WHERE lower(u.email)=address AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
 AND (u.banned_until IS NULL OR u.banned_until < now())
 AND EXISTS (SELECT FROM auth.identities i WHERE i.user_id=u.id AND i.provider='google'
   AND lower(i.identity_data->>'email')=address AND i.identity_data->>'email_verified'='true')
 FOR UPDATE;
 IF EXISTS (SELECT FROM public.user_roles WHERE user_id=target AND role='admin') THEN
   RAISE EXCEPTION 'Cannot change administrators';
 END IF;
 INSERT INTO public.profiles(user_id,email,approved,access_expires_at)
 VALUES(target,address,true,until_at)
 ON CONFLICT (user_id) DO UPDATE SET approved=true, access_expires_at=until_at
 WHERE lower(public.profiles.email)=address AND NOT public.profiles.preview_only;
 IF NOT FOUND THEN RAISE EXCEPTION 'Ineligible profile'; END IF;
 INSERT INTO cottage_private.members(user_id,email,tier,expires) VALUES(target,address,mode,until_at)
 ON CONFLICT (user_id) DO UPDATE SET tier=mode,expires=until_at
 WHERE cottage_private.members.email=address;
 IF NOT FOUND THEN RAISE EXCEPTION 'Revoke the previous membership first'; END IF;
END;
$grant$;
REVOKE ALL ON FUNCTION cottage_private.set_access(text,text,timestamptz) FROM PUBLIC, anon, authenticated;
