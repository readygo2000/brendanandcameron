
-- Add is_access_valid() to all user-scoped RLS policies
-- EXCLUDING profiles and user_roles (needed for auth bootstrapping)

-- ============================================================
-- platform_connections (4 policies)
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own connections" ON public.platform_connections;
CREATE POLICY "Users can view their own connections" ON public.platform_connections FOR SELECT
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own connections" ON public.platform_connections;
CREATE POLICY "Users can insert their own connections" ON public.platform_connections FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can update their own connections" ON public.platform_connections;
CREATE POLICY "Users can update their own connections" ON public.platform_connections FOR UPDATE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own connections" ON public.platform_connections;
CREATE POLICY "Users can delete their own connections" ON public.platform_connections FOR DELETE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- user_settings (3 policies)
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own settings" ON public.user_settings;
CREATE POLICY "Users can view their own settings" ON public.user_settings FOR SELECT
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own settings" ON public.user_settings;
CREATE POLICY "Users can insert their own settings" ON public.user_settings FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can update their own settings" ON public.user_settings;
CREATE POLICY "Users can update their own settings" ON public.user_settings FOR UPDATE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- user_device_favorites (3 policies)
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own favorites" ON public.user_device_favorites;
CREATE POLICY "Users can view their own favorites" ON public.user_device_favorites FOR SELECT
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can add their own favorites" ON public.user_device_favorites;
CREATE POLICY "Users can add their own favorites" ON public.user_device_favorites FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own favorites" ON public.user_device_favorites;
CREATE POLICY "Users can delete their own favorites" ON public.user_device_favorites FOR DELETE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- user_shortcuts (4 policies)
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own shortcuts" ON public.user_shortcuts;
CREATE POLICY "Users can view their own shortcuts" ON public.user_shortcuts FOR SELECT
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can manage their own shortcuts" ON public.user_shortcuts;
CREATE POLICY "Users can manage their own shortcuts" ON public.user_shortcuts FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can update their own shortcuts" ON public.user_shortcuts;
CREATE POLICY "Users can update their own shortcuts" ON public.user_shortcuts FOR UPDATE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own shortcuts" ON public.user_shortcuts;
CREATE POLICY "Users can delete their own shortcuts" ON public.user_shortcuts FOR DELETE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- user_guide_favorites (4 policies)
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own guide favorites" ON public.user_guide_favorites;
CREATE POLICY "Users can view their own guide favorites" ON public.user_guide_favorites FOR SELECT
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own guide favorites" ON public.user_guide_favorites;
CREATE POLICY "Users can insert their own guide favorites" ON public.user_guide_favorites FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can update their own guide favorites" ON public.user_guide_favorites;
CREATE POLICY "Users can update their own guide favorites" ON public.user_guide_favorites FOR UPDATE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own guide favorites" ON public.user_guide_favorites;
CREATE POLICY "Users can delete their own guide favorites" ON public.user_guide_favorites FOR DELETE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- user_transit_favorites (4 policies)
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own transit favorites" ON public.user_transit_favorites;
CREATE POLICY "Users can view their own transit favorites" ON public.user_transit_favorites FOR SELECT
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can add their own transit favorites" ON public.user_transit_favorites;
CREATE POLICY "Users can add their own transit favorites" ON public.user_transit_favorites FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can update their own transit favorites" ON public.user_transit_favorites;
CREATE POLICY "Users can update their own transit favorites" ON public.user_transit_favorites FOR UPDATE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own transit favorites" ON public.user_transit_favorites;
CREATE POLICY "Users can delete their own transit favorites" ON public.user_transit_favorites FOR DELETE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- help_chat_messages (3 policies)
-- ============================================================
DROP POLICY IF EXISTS "Users can view their own chat messages" ON public.help_chat_messages;
CREATE POLICY "Users can view their own chat messages" ON public.help_chat_messages FOR SELECT
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can insert their own chat messages" ON public.help_chat_messages;
CREATE POLICY "Users can insert their own chat messages" ON public.help_chat_messages FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Users can delete their own chat messages" ON public.help_chat_messages;
CREATE POLICY "Users can delete their own chat messages" ON public.help_chat_messages FOR DELETE
USING (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- device_action_logs - INSERT policy (user-scoped)
-- ============================================================
DROP POLICY IF EXISTS "Users can insert their own action logs" ON public.device_action_logs;
CREATE POLICY "Users can insert their own action logs" ON public.device_action_logs FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- user_activity_logs - INSERT policy (user-scoped)
-- ============================================================
DROP POLICY IF EXISTS "Users can insert their own activity logs" ON public.user_activity_logs;
CREATE POLICY "Users can insert their own activity logs" ON public.user_activity_logs FOR INSERT
WITH CHECK (auth.uid() = user_id AND public.is_access_valid(auth.uid()));

-- ============================================================
-- Shared data SELECT policies - add access validity check
-- (Expired users should not access any app data)
-- ============================================================
DROP POLICY IF EXISTS "Authenticated users can view all devices" ON public.devices;
CREATE POLICY "Authenticated users can view all devices" ON public.devices FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view settings" ON public.app_settings;
CREATE POLICY "Authenticated users can view settings" ON public.app_settings FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view guide sections" ON public.guide_sections;
CREATE POLICY "Authenticated users can view guide sections" ON public.guide_sections FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view transit stops" ON public.transit_stops;
CREATE POLICY "Authenticated users can view transit stops" ON public.transit_stops FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view transit guide" ON public.transit_guide;
CREATE POLICY "Authenticated users can view transit guide" ON public.transit_guide FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view all automations" ON public.automations;
CREATE POLICY "Authenticated users can view all automations" ON public.automations FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view device options" ON public.device_options;
CREATE POLICY "Authenticated users can view device options" ON public.device_options FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can view all action logs" ON public.device_action_logs;
CREATE POLICY "Authenticated users can view all action logs" ON public.device_action_logs FOR SELECT
USING (public.has_role(auth.uid(), 'admin') OR public.is_access_valid(auth.uid()));
