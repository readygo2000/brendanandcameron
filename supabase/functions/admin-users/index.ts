import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    
    // Get auth header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      console.error('Missing or invalid authorization header');
      throw new Error('No authorization header');
    }

    // Create client with user's token to verify they're authenticated
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // Validate user using getUser
    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();
    if (authError) {
      console.error('Auth error:', authError.message);
      throw new Error('Not authenticated');
    }
    if (!user) {
      console.error('No user found');
      throw new Error('Not authenticated');
    }
    
    const callerUserId = user.id;
    console.log('Authenticated user:', callerUserId);

    // Create admin client for privileged operations
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Check if user is admin using the security definer function
    const { data: isAdmin, error: roleError } = await supabaseAdmin.rpc('has_role', {
      _user_id: callerUserId,
      _role: 'admin'
    });

    if (roleError || !isAdmin) {
      console.log('Role check failed:', roleError, 'isAdmin:', isAdmin);
      throw new Error('Not authorized - admin access required');
    }

    const { action, userId, approved, accessExpiresAt, firstName, lastName, pin, profileId, newEmail, newPassword, frontDoorCode, frontDoorCodeExpiresAt, previewOnly } = await req.json();
    console.log('Admin action:', action, 'userId:', userId, 'approved:', approved, 'accessExpiresAt:', accessExpiresAt);

    switch (action) {
      case 'create_pending_user': {
        // Create a new pending user with first name, last name, PIN, and optional end date
        if (!firstName || !lastName || !pin) {
          throw new Error('firstName, lastName, and pin are required');
        }
        
        // Validate PIN format
        if (!/^\d{5}$/.test(pin)) {
          throw new Error('PIN must be exactly 5 digits');
        }
        
        // Check if PIN already exists
        const { data: existingPin } = await supabaseAdmin
          .from('profiles')
          .select('id')
          .eq('pin', pin)
          .maybeSingle();
        
        if (existingPin) {
          throw new Error('This PIN is already in use. Please choose a different PIN.');
        }
        
        // Create the pending profile (no user_id or email yet)
        const insertData: Record<string, unknown> = {
          first_name: firstName,
          last_name: lastName,
          pin: pin,
          approved: false,
          access_expires_at: accessExpiresAt || null,
          email: `pending-${pin}@placeholder.local`, // Placeholder email, will be replaced on signup
          preview_only: previewOnly === true,
        };
        
        // Add front door code if provided
        if (frontDoorCode && /^\d{4}$/.test(frontDoorCode)) {
          insertData.front_door_code = frontDoorCode;
          insertData.front_door_code_expires_at = frontDoorCodeExpiresAt || null;
        }
        
        const { error: insertError } = await supabaseAdmin
          .from('profiles')
          .insert(insertData);
        
        if (insertError) throw insertError;
        
        console.log('Pending user created:', firstName, lastName, 'PIN:', pin);
        return new Response(JSON.stringify({ 
          success: true, 
          message: `User ${firstName} ${lastName} created with PIN ${pin}` 
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'delete_pending_user': {
        if (!profileId) throw new Error('profileId is required');

        const { data: profile, error: profileError } = await supabaseAdmin
          .from('profiles')
          .select('id, user_id, pin, first_name, last_name')
          .eq('id', profileId)
          .maybeSingle();

        if (profileError) throw profileError;
        if (!profile) throw new Error('Pending user not found');
        if (profile.user_id) throw new Error('Cannot delete: user has already claimed this signup');

        const { error: deleteError } = await supabaseAdmin
          .from('profiles')
          .delete()
          .eq('id', profileId);

        if (deleteError) throw deleteError;

        return new Response(JSON.stringify({
          success: true,
          message: `Pending signup deleted for ${profile.first_name || ''} ${profile.last_name || ''}`.trim(),
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'list_pending': {
        // Get all pending users
        const { data: profiles, error } = await supabaseAdmin
          .from('profiles')
          .select('*')
          .eq('approved', false)
          .order('created_at', { ascending: false });

        if (error) throw error;
        
        return new Response(JSON.stringify({ success: true, users: profiles }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'list_all': {
        // Get all users with their roles
        const { data: profiles, error } = await supabaseAdmin
          .from('profiles')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) throw error;

        // Get roles for each user
        const { data: roles } = await supabaseAdmin
          .from('user_roles')
          .select('*');

        // Check which users signed up with Google by looking at auth.users identities
        const googleUserIds = new Set<string>();
        if (profiles) {
          for (const profile of profiles) {
            if (profile.user_id) {
              const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(profile.user_id);
              if (authUser?.user?.app_metadata?.provider === 'google' || 
                  authUser?.user?.identities?.some((i: { provider: string }) => i.provider === 'google')) {
                googleUserIds.add(profile.user_id);
              }
            }
          }
        }

        const usersWithRoles = profiles?.map(profile => ({
          ...profile,
          roles: roles?.filter(r => r.user_id === profile.user_id).map(r => r.role) || [],
          is_google_user: profile.user_id ? googleUserIds.has(profile.user_id) : false,
        }));
        
        return new Response(JSON.stringify({ success: true, users: usersWithRoles }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'approve': {
        if (!userId) throw new Error('userId is required');
        
        const updateData: { approved: boolean; access_expires_at?: string | null } = { approved: true };
        
        // If accessExpiresAt is provided, set it; otherwise clear any existing expiration
        if (accessExpiresAt) {
          updateData.access_expires_at = accessExpiresAt;
        } else {
          updateData.access_expires_at = null;
        }
        
        const { error } = await supabaseAdmin
          .from('profiles')
          .update(updateData)
          .eq('user_id', userId);

        if (error) throw error;
        
        // Check if user is admin to determine which devices to push
        const { data: isUserAdmin } = await supabaseAdmin.rpc('has_role', {
          _user_id: userId,
          _role: 'admin'
        });
        
        // Push devices based on visibility settings
        const visibilityType = isUserAdmin ? 'push_admins' : 'push_guests';
        const { data: devicesToPush } = await supabaseAdmin
          .from('devices')
          .select('id')
          .eq('dashboard_visibility', visibilityType);
        
        if (devicesToPush && devicesToPush.length > 0) {
          // Get max favorites limit
          const { data: settingData } = await supabaseAdmin
            .from('app_settings')
            .select('value')
            .eq('key', 'max_device_favorites')
            .maybeSingle();
          
          const maxFavorites = settingData ? parseInt(settingData.value, 10) : 6;
          
          // Get current favorite count
          const { count: currentCount } = await supabaseAdmin
            .from('user_device_favorites')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', userId);
          
          // Only add favorites up to the limit
          const availableSlots = maxFavorites - (currentCount || 0);
          const devicesToAdd = devicesToPush.slice(0, availableSlots);
          
          if (devicesToAdd.length > 0) {
            const favoritesToInsert = devicesToAdd.map(device => ({
              user_id: userId,
              device_id: device.id,
            }));
            
            await supabaseAdmin
              .from('user_device_favorites')
              .insert(favoritesToInsert);
              
            console.log(`Pushed ${devicesToAdd.length} device favorites to user ${userId}`);
          }
        }
        
        const message = accessExpiresAt 
          ? `User approved with access until ${new Date(accessExpiresAt).toLocaleDateString()}`
          : 'User approved with permanent access';
        
        console.log('User approved:', userId, 'expires:', accessExpiresAt);
        return new Response(JSON.stringify({ success: true, message }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'update_expiration': {
        if (!userId) throw new Error('userId is required');
        
        const { error } = await supabaseAdmin
          .from('profiles')
          .update({ access_expires_at: accessExpiresAt || null })
          .eq('user_id', userId);

        if (error) throw error;
        
        const message = accessExpiresAt 
          ? `Access expiration set to ${new Date(accessExpiresAt).toLocaleDateString()}`
          : 'Access expiration removed';
        
        return new Response(JSON.stringify({ success: true, message }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'revoke': {
        if (!userId) throw new Error('userId is required');
        
        const { error } = await supabaseAdmin
          .from('profiles')
          .update({ approved: false })
          .eq('user_id', userId);

        if (error) throw error;
        
        console.log('User access revoked:', userId);
        return new Response(JSON.stringify({ success: true, message: 'User access revoked' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'make_admin': {
        if (!userId) throw new Error('userId is required');
        
        const { error } = await supabaseAdmin
          .from('user_roles')
          .insert({ user_id: userId, role: 'admin' });

        if (error && error.code !== '23505') throw error; // Ignore duplicate key error
        
        // Push admin devices to the user
        await supabaseAdmin.rpc('push_device_favorites_to_user', {
          _user_id: userId,
          _is_admin: true
        });
        
        return new Response(JSON.stringify({ success: true, message: 'User is now admin' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'remove_admin': {
        if (!userId) throw new Error('userId is required');
        
        // Don't allow removing own admin role
        if (userId === callerUserId) {
          throw new Error("You cannot remove your own admin role");
        }
        
        const { error } = await supabaseAdmin
          .from('user_roles')
          .delete()
          .eq('user_id', userId)
          .eq('role', 'admin');

        if (error) throw error;
        
        return new Response(JSON.stringify({ success: true, message: 'Admin role removed' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'update_user': {
        // Update user profile and optionally auth credentials
        if (!profileId) throw new Error('profileId is required');
        
        // Update profile first/last name and front door code
        const profileUpdate: { 
          first_name?: string; 
          last_name?: string;
          front_door_code?: string | null;
          front_door_code_expires_at?: string | null;
          preview_only?: boolean;
        } = {};
        
        if (typeof firstName === 'string') {
          profileUpdate.first_name = firstName.trim().slice(0, 100);
        }
        if (typeof lastName === 'string') {
          profileUpdate.last_name = lastName.trim().slice(0, 100);
        }
        
        // Handle front door code - can be set, updated, or cleared
        if (frontDoorCode !== undefined) {
          if (frontDoorCode === null || frontDoorCode === '') {
            profileUpdate.front_door_code = null;
            profileUpdate.front_door_code_expires_at = null;
          } else if (/^\d{4}$/.test(frontDoorCode)) {
            profileUpdate.front_door_code = frontDoorCode;
            profileUpdate.front_door_code_expires_at = frontDoorCodeExpiresAt || null;
          }
        }
        
        // Handle preview_only toggle
        if (typeof previewOnly === 'boolean') {
          profileUpdate.preview_only = previewOnly;
        }
        
        if (Object.keys(profileUpdate).length > 0) {
          const { error: profileError } = await supabaseAdmin
            .from('profiles')
            .update(profileUpdate)
            .eq('id', profileId);
          
          if (profileError) throw profileError;
        }
        
        // If userId provided and email/password changes requested, update auth.users
        if (userId) {
          const authUpdate: { email?: string; password?: string } = {};
          
          if (newEmail && typeof newEmail === 'string') {
            // Validate email format
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(newEmail)) {
              throw new Error('Invalid email format');
            }
            authUpdate.email = newEmail.trim().slice(0, 255);
          }
          
          if (newPassword && typeof newPassword === 'string') {
            if (newPassword.length < 6) {
              throw new Error('Password must be at least 6 characters');
            }
            authUpdate.password = newPassword.slice(0, 128);
          }
          
          if (Object.keys(authUpdate).length > 0) {
            const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(userId, authUpdate);
            if (authError) {
              console.error('Auth update error:', authError);
              throw new Error(authError.message || 'Failed to update authentication credentials');
            }
            
            // Also update email in profiles table if changed
            if (authUpdate.email) {
              await supabaseAdmin
                .from('profiles')
                .update({ email: authUpdate.email })
                .eq('user_id', userId);
            }
          }
        }
        
        console.log('User updated:', profileId);
        return new Response(JSON.stringify({ success: true, message: 'User updated successfully' }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } catch (error) {
    console.error('Admin users error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { 
        status: errorMessage.includes('Not authorized') ? 403 : 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
