-- Apply after review/views.sql in the same transaction. No bearer invitation links.
CREATE TABLE IF NOT EXISTS cottage_private.invites (
 email text PRIMARY KEY, expires timestamptz NOT NULL CHECK (isfinite(expires))
);
REVOKE ALL ON cottage_private.invites FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION cottage_review.guest_list()
RETURNS TABLE(address text, until_at timestamptz, pending boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS (SELECT FROM cottage_review.profiles) THEN RAISE insufficient_privilege; END IF;
 RETURN QUERY
 SELECT email,expires,false FROM cottage_private.members WHERE tier='guest'
 UNION ALL SELECT email,expires,true FROM cottage_private.invites ORDER BY 2;
END;
$$;

CREATE OR REPLACE FUNCTION cottage_review.manage_guest(address text, action text, until_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE mail text := lower(trim(address)); existing boolean;
BEGIN
 IF NOT EXISTS (SELECT FROM cottage_review.profiles) OR mail IS NULL OR mail='__CC_ADMIN__'
 OR length(mail)>254 OR mail !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
 THEN RAISE insufficient_privilege; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(mail));
 PERFORM 1 FROM cottage_private.members WHERE email=mail AND tier='guest' FOR UPDATE;
 existing := FOUND;
 IF action='revoke' THEN
   DELETE FROM cottage_private.invites WHERE email=mail;
   IF existing THEN PERFORM cottage_private.set_access(mail,'revoke',NULL); END IF;
   RETURN;
 END IF;
 IF action IS DISTINCT FROM 'grant' OR until_at IS NULL OR NOT isfinite(until_at) OR until_at<=now()
 OR EXISTS (SELECT FROM cottage_private.members WHERE email=mail AND tier<>'guest')
 OR EXISTS (SELECT FROM public.user_roles r JOIN auth.users u ON u.id=r.user_id
            WHERE lower(u.email)=mail AND r.role='admin')
 THEN RAISE insufficient_privilege; END IF;
 IF existing THEN
   PERFORM cottage_private.set_access(mail,'guest',until_at);
 ELSE
   INSERT INTO cottage_private.invites VALUES(mail,until_at)
   ON CONFLICT (email) DO UPDATE SET expires=excluded.expires;
 END IF;
END;
$$;

CREATE OR REPLACE FUNCTION cottage_review.claim_guest()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE mail text; deadline timestamptz;
BEGIN
 SELECT lower(email) INTO mail FROM auth.users WHERE id=auth.uid();
 IF mail IS NULL THEN RETURN false; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(mail));
 DELETE FROM cottage_private.invites WHERE email=mail AND expires>now() RETURNING expires INTO deadline;
 IF NOT FOUND THEN RETURN false; END IF;
 IF EXISTS (SELECT FROM cottage_private.members WHERE email=mail OR user_id=auth.uid())
 THEN RAISE insufficient_privilege; END IF;
 -- Reuse the verified Google identity checks. Any failure rolls back the deletion.
 PERFORM cottage_private.set_access(mail,'guest',deadline);
 IF NOT EXISTS (SELECT FROM cottage_review.app_profiles WHERE user_id=auth.uid() AND access_tier='guest')
 THEN RAISE insufficient_privilege; END IF;
 RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION cottage_review.guest_list(),cottage_review.manage_guest(text,text,timestamptz),
 cottage_review.claim_guest() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cottage_review.guest_list(),cottage_review.manage_guest(text,text,timestamptz),
 cottage_review.claim_guest() TO authenticated;
NOTIFY pgrst,'reload schema';

CREATE OR REPLACE VIEW cottage_review.live_devices WITH (security_barrier=true) AS
SELECT id,name,room,device_type FROM cottage_review.devices
WHERE id=ANY('__CC_SWITCH_UUIDS__'::uuid[]) AND device_type IN ('Light-Dimmable','Light-On/Off');
CREATE OR REPLACE VIEW cottage_review.live_favorites WITH (security_barrier=true) AS
SELECT * FROM cottage_review.user_device_favorites WHERE device_id IN (SELECT id FROM cottage_review.live_devices);
REVOKE ALL ON cottage_review.live_devices,cottage_review.live_favorites FROM PUBLIC,anon,authenticated;
GRANT SELECT ON cottage_review.live_devices,cottage_review.live_favorites TO authenticated;
CREATE OR REPLACE FUNCTION cottage_review.live_favorite(target uuid, wanted boolean)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS (SELECT FROM cottage_review.live_devices WHERE id=target) THEN RAISE insufficient_privilege; END IF;
 PERFORM cottage_review.set_device_favorite(target,wanted);
END;
$$;
REVOKE ALL ON FUNCTION cottage_review.live_favorite(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION cottage_review.live_favorite(uuid,boolean) TO authenticated;

DO $verify$
DECLARE uid uuid;
BEGIN
 SELECT id INTO STRICT uid FROM auth.users WHERE lower(email)='__CC_ADMIN__';
 PERFORM set_config('request.jwt.claim.sub',uid::text,true);
 SET LOCAL ROLE authenticated;
 IF (SELECT count(*) FROM cottage_review.live_devices)<>__CC_SWITCH_COUNT__ THEN
   RAISE EXCEPTION 'Production switch count mismatch';
 END IF;
 PERFORM * FROM cottage_review.guest_list();
 PERFORM set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 IF EXISTS (SELECT FROM cottage_review.live_devices) THEN RAISE EXCEPTION 'Unapproved access'; END IF;
 RESET ROLE;
END;
$verify$;
