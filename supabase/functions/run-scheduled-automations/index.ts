import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface AutomationAction {
  deviceId: string;
  actionType: string;
}

interface Automation {
  id: string;
  name: string;
  enabled: boolean;
  trigger_type: string;
  schedule_time: string;
  schedule_days: number[];
  actions: AutomationAction[];
}

interface Device {
  id: string;
  name: string;
  state: Record<string, unknown>;
}

function getWebhookForAction(device: Device, actionType: string): string {
  const state = device.state || {};
  const root = (state && typeof state === 'object') ? (state as Record<string, unknown>) : {};
  const nested = (root.webhooks && typeof root.webhooks === 'object') ? (root.webhooks as Record<string, unknown>) : {};
  const source = Object.keys(nested).length > 0 ? nested : root;
  const get = (key: string) => typeof source[key] === 'string' ? (source[key] as string) : '';
  switch (actionType) {
    case 'on': return get('webhookOn') || get('webhook100') || '';
    case 'off': return get('webhookOff') || '';
    case 'open': return get('webhookOpen') || '';
    case 'close': return get('webhookClose') || '';
    case 'run': return get('webhookRun') || '';
    case '25': return get('webhook25') || '';
    case '50': return get('webhook50') || '';
    case '75': return get('webhook75') || '';
    case '100': return get('webhook100') || '';
    default: return '';
  }
}

Deno.serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Use America/Chicago (CT) as the cottage timezone
    const tz = 'America/Chicago';
    // deno-lint-ignore no-explicit-any
    const formatter = new (Intl as any).DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
    const parts: { type: string; value: string }[] = formatter.formatToParts(new Date());
    const get = (t: string) => parts.find(p => p.type === t)?.value || '';

    const currentDay = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    const currentHour = parseInt(get('hour'), 10);
    const currentMinute = parseInt(get('minute'), 10);
    const currentTimeStr = `${String(currentHour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`;

    console.log(`Running scheduled automations check at ${currentTimeStr} on day ${currentDay}`);

    // Fetch enabled scheduled automations
    const { data: automations, error: automationsError } = await supabase
      .from('automations')
      .select('*')
      .eq('enabled', true)
      .eq('trigger_type', 'scheduled');

    if (automationsError) {
      console.error('Error fetching automations:', automationsError);
      throw automationsError;
    }

    console.log(`Found ${automations?.length || 0} enabled scheduled automations`);

    // Filter automations that should run now
    const automationsToRun = (automations || []).filter((automation: Automation) => {
      // Check if current day is in schedule_days
      if (!automation.schedule_days.includes(currentDay)) {
        return false;
      }

      // Check if schedule_time matches current time (within the same minute)
      const scheduleTime = automation.schedule_time.substring(0, 5); // Get HH:MM
      return scheduleTime === currentTimeStr;
    });

    console.log(`${automationsToRun.length} automations scheduled to run now`);

    if (automationsToRun.length === 0) {
      return new Response(
        JSON.stringify({ 
          success: true, 
          message: 'No automations scheduled for this time',
          checked_time: currentTimeStr,
          checked_day: currentDay 
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Fetch all devices to get webhook URLs
    const { data: devices, error: devicesError } = await supabase
      .from('devices')
      .select('id, name, state');

    if (devicesError) {
      console.error('Error fetching devices:', devicesError);
      throw devicesError;
    }

    const deviceMap = new Map((devices || []).map((d: Device) => [d.id, d]));

    // Execute each automation
    const results = [];
    for (const automation of automationsToRun) {
      console.log(`Running automation: ${automation.name}`);
      
      const actions = automation.actions as AutomationAction[];
      const actionResults = [];

      for (const action of actions) {
        const device = deviceMap.get(action.deviceId) as Device | undefined;
        if (!device) {
          console.log(`Device not found: ${action.deviceId}`);
          actionResults.push({ 
            deviceId: action.deviceId, 
            actionType: action.actionType, 
            success: false, 
            error: 'Device not found' 
          });
          continue;
        }

        const webhookUrl = getWebhookForAction(device, action.actionType);
        if (!webhookUrl) {
          console.log(`No webhook URL for device ${device.name}, action ${action.actionType}`);
          actionResults.push({ 
            deviceId: action.deviceId, 
            deviceName: device.name,
            actionType: action.actionType, 
            success: false, 
            error: 'No webhook URL configured' 
          });
          continue;
        }

        try {
          console.log(`Triggering webhook for ${device.name}: ${action.actionType}`);
          const response = await fetch(webhookUrl, { method: 'GET' });
          console.log(`Webhook response status: ${response.status}`);
          
          // Log the action to device_action_logs with automation info
          const { error: logError } = await supabase
            .from('device_action_logs')
            .insert({
              user_id: automation.created_by,
              device_id: action.deviceId,
              action_type: action.actionType,
              automation_id: automation.id,
              performer_name: `Automation: ${automation.name}`,
            });
          
          if (logError) {
            console.error('Error logging automation action:', logError);
          }
          
          actionResults.push({ 
            deviceId: action.deviceId, 
            deviceName: device.name,
            actionType: action.actionType, 
            success: true 
          });
        } catch (webhookError) {
          const errorMessage = webhookError instanceof Error ? webhookError.message : 'Unknown error';
          console.error(`Webhook error for ${device.name}:`, webhookError);
          actionResults.push({ 
            deviceId: action.deviceId, 
            deviceName: device.name,
            actionType: action.actionType, 
            success: false, 
            error: errorMessage 
          });
        }
      }

      results.push({
        automationId: automation.id,
        automationName: automation.name,
        actions: actionResults
      });
    }

    console.log('Scheduled automations execution complete');

    return new Response(
      JSON.stringify({ 
        success: true, 
        executed: results,
        checked_time: currentTimeStr,
        checked_day: currentDay
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error in run-scheduled-automations:', error);
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
