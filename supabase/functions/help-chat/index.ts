import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface AutomationAction {
  deviceId: string;
  actionType: string;
}

interface Device {
  id: string;
  name: string;
  device_type: string | null;
  state: Record<string, unknown>;
}

interface Automation {
  id: string;
  name: string;
  trigger_type: string;
  actions: AutomationAction[];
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

function buildSystemPrompt(guideSections: GuideSection[], transitStops: TransitStop[]): string {
  let prompt = `You are a helpful assistant for CottageControl, a home control app. You can help users understand the app AND you can control devices and run automations when they ask.

**App Features:**
- **Dashboard (Home)**: Shows favorite devices, shortcuts to automations, transit arrivals, and recent actions. Route: /
- **Devices**: Control smart home devices like lights, locks, thermostats. Users can favorite devices to show on dashboard. Route: /devices
- **Automations**: Create scheduled or manual automations to control multiple devices at once. Route: /automations
- **Guide**: Reference information about the home (WiFi, appliances, house rules, etc.). Route: /guide
- **Transit**: Real-time CTA bus and train arrivals. Users can favorite up to 4 stops for their dashboard. Route: /transit
- **Settings**: Manage profile, choose default landing page, customize preferences. Route: /settings
- **Help**: This chat interface for getting assistance. Route: /help

**Action Capabilities:**
You can run manual automations and control individual devices when the user asks. Use the tools provided to:
- Run a manual automation by name (e.g., "run the Goodnight automation")
- Control a device directly (e.g., "turn on the living room lights", "turn off the kitchen lights")

When a user asks to control something:
1. First, identify if they want to run an automation or control a specific device
2. Use the appropriate tool to perform the action
3. Confirm what you did

**Key Tips:**
- Star/favorite items to show them on your dashboard
- Shortcuts on dashboard let you trigger automations with one tap
- Admins can manage users, create automations, and edit guide content

**IMPORTANT - Linking to App Sections:**
When referencing a page or section in the app, ALWAYS include a markdown link so users can navigate directly. Use these formats:
- General pages: [text](/route) - e.g., [View all devices](/devices), [Go to Transit](/transit)
- Guide sections: [section title](/guide?section=SECTION_ID) - use the actual section ID provided below
- Transit stops: [stop name](/transit) - link to the transit page

`;

  // Add Guide content
  if (guideSections.length > 0) {
    prompt += `\n**GUIDE CONTENT (from /guide):**\nThe following sections contain helpful information about the cottage. When users ask questions that relate to this content, provide the answer directly AND link to the relevant section.\n\n`;
    
    for (const section of guideSections) {
      // Strip HTML tags for cleaner context
      const plainContent = section.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      prompt += `Section: "${section.title}" (ID: ${section.id})\nContent: ${plainContent.substring(0, 1000)}${plainContent.length > 1000 ? '...' : ''}\n\n`;
    }
  }

  // Add Transit stops
  if (transitStops.length > 0) {
    prompt += `\n**TRANSIT STOPS (from /transit):**\nThese are the configured transit stops. When users ask about transit, buses, or trains, provide specific information about these stops.\n\n`;
    
    for (const stop of transitStops) {
      prompt += `- ${stop.name}: ${stop.transit_type} ${stop.route_name || stop.route_id} going ${stop.direction}${stop.destination ? ` to ${stop.destination}` : ''} (${stop.walking_time_minutes} min walk)\n`;
    }
    prompt += `\nLink users to [Transit](/transit) to see real-time arrivals.\n`;
  }

  prompt += `\nKeep answers concise and helpful. When performing actions, confirm what you did. Always provide direct answers using the content above rather than telling users to "check the Guide" - give them the information AND a link to learn more.`;

  return prompt;
}

interface GuideSection {
  id: string;
  title: string;
  content: string;
}

interface TransitStop {
  id: string;
  name: string;
  transit_type: string;
  route_id: string;
  route_name: string | null;
  direction: string;
  destination: string | null;
  walking_time_minutes: number;
}

const tools = [
  {
    type: "function",
    function: {
      name: "run_automation",
      description: "Run a manual automation by its name. Only works for manual (not scheduled) automations.",
      parameters: {
        type: "object",
        properties: {
          automation_name: {
            type: "string",
            description: "The name of the automation to run (case-insensitive match)"
          }
        },
        required: ["automation_name"]
      }
    }
  },
  {
    type: "function", 
    function: {
      name: "control_device",
      description: "Control a specific device by performing an action on it.",
      parameters: {
        type: "object",
        properties: {
          device_name: {
            type: "string",
            description: "The name of the device to control (case-insensitive match)"
          },
          action: {
            type: "string",
            enum: ["on", "off", "open", "close", "run", "25", "50", "75", "100"],
            description: "The action to perform: on/off for lights and switches, open/close for doors/locks, run for litter boxes, 25/50/75/100 for dimmable lights"
          }
        },
        required: ["device_name", "action"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "list_available_actions",
      description: "List available automations and devices the user can control",
      parameters: {
        type: "object",
        properties: {},
        required: []
      }
    }
  }
];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { message } = await req.json();
    
    if (!message) {
      return new Response(
        JSON.stringify({ error: "Message is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Get auth token for user context
    const authHeader = req.headers.get("Authorization");
    let userId: string | null = null;
    let isPreviewOnly = false;
    let isAdmin = false;
    let performerName = "Help Chat";
    
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (authHeader) {
      const token = authHeader.replace("Bearer ", "");
      const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!);
      const { data } = await userClient.auth.getUser(token);
      if (data?.user) {
        userId = data.user.id;
        // Get user profile for preview_only check and performer name
        const [profileResult, rolesResult] = await Promise.all([
          supabase
            .from("profiles")
            .select("preview_only, first_name, last_name")
            .eq("user_id", userId)
            .single(),
          supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", userId)
        ]);
        
        const profile = profileResult.data;
        isPreviewOnly = profile?.preview_only || false;
        // Build performer name from profile
        if (profile?.first_name || profile?.last_name) {
          performerName = [profile.first_name, profile.last_name].filter(Boolean).join(" ");
        }
        
        // Check if user is admin
        isAdmin = rolesResult.data?.some(r => r.role === 'admin') ?? false;
      }
    }

    // Fetch Guide sections and Transit stops for context
    const [guideSectionsResult, transitStopsResult] = await Promise.all([
      supabase
        .from("guide_sections")
        .select("id, title, content")
        .order("sort_order"),
      supabase
        .from("transit_stops")
        .select("id, name, transit_type, route_id, route_name, direction, destination, walking_time_minutes")
        .order("sort_order")
    ]);

    const guideSections: GuideSection[] = guideSectionsResult.data || [];
    const transitStops: TransitStop[] = transitStopsResult.data || [];

    // Build dynamic system prompt with app content
    const systemPrompt = buildSystemPrompt(guideSections, transitStops);

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      console.error("LOVABLE_API_KEY is not configured");
      return new Response(
        JSON.stringify({ error: "AI service not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("Sending help chat request to AI gateway with tools and app context");

    // First call with tools
    let response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message },
        ],
        tools: tools,
        tool_choice: "auto",
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Too many requests. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "AI service limit reached. Please try again later." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      
      return new Response(
        JSON.stringify({ error: "Failed to get AI response" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let data = await response.json();
    let assistantMessage = data.choices?.[0]?.message;

    // Check if AI wants to call a tool
    if (assistantMessage?.tool_calls && assistantMessage.tool_calls.length > 0) {
      const toolCall = assistantMessage.tool_calls[0];
      const functionName = toolCall.function.name;
      const args = JSON.parse(toolCall.function.arguments || "{}");
      
      console.log(`AI requested tool: ${functionName}`, args);

      let toolResult: string;

      if (isPreviewOnly && (functionName === "run_automation" || functionName === "control_device")) {
        toolResult = "Sorry, you're in preview-only mode and cannot control devices or run automations. Please ask an administrator for full access.";
      } else if (functionName === "run_automation") {
        toolResult = await handleRunAutomation(supabase, args.automation_name, userId, performerName, isAdmin);
      } else if (functionName === "control_device") {
        toolResult = await handleControlDevice(supabase, args.device_name, args.action, userId, performerName, isAdmin);
      } else if (functionName === "list_available_actions") {
        toolResult = await handleListActions(supabase);
      } else {
        toolResult = "Unknown function requested";
      }

      console.log("Tool result:", toolResult);

      // Second call with tool result
      response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: message },
            assistantMessage,
            {
              role: "tool",
              tool_call_id: toolCall.id,
              content: toolResult,
            },
          ],
        }),
      });

      if (!response.ok) {
        console.error("AI gateway error on second call:", response.status);
        return new Response(
          JSON.stringify({ reply: toolResult }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      data = await response.json();
      assistantMessage = data.choices?.[0]?.message;
    }

    const reply = assistantMessage?.content || "I couldn't generate a response.";
    console.log("AI response received successfully");

    return new Response(
      JSON.stringify({ reply }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Help chat error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// Rooms that are restricted to admin-only access
const RESTRICTED_ROOMS = ["Master Bedroom", "Master Bathroom"];

function isRestrictedRoom(room: string | null | undefined): boolean {
  if (!room) return false;
  return RESTRICTED_ROOMS.some(
    restricted => room.toLowerCase() === restricted.toLowerCase()
  );
}

async function handleRunAutomation(
  supabase: ReturnType<typeof createClient>,
  automationName: string,
  userId: string | null,
  performerName: string,
  isAdmin: boolean
): Promise<string> {
  try {
    // Find the automation by name (case-insensitive)
    const { data: automations, error: automationError } = await supabase
      .from("automations")
      .select("*")
      .eq("trigger_type", "manual")
      .ilike("name", `%${automationName}%`);

    if (automationError) {
      console.error("Error fetching automation:", automationError);
      return `Error finding automation: ${automationError.message}`;
    }

    if (!automations || automations.length === 0) {
      return `No manual automation found matching "${automationName}". Use list_available_actions to see available automations.`;
    }

    const automation = automations[0] as Automation;
    
    // Get devices for this automation (including room for restriction check)
    const deviceIds = automation.actions.map((a: AutomationAction) => a.deviceId);
    const { data: devices, error: devicesError } = await supabase
      .from("devices")
      .select("id, name, state, room")
      .in("id", deviceIds);

    if (devicesError) {
      console.error("Error fetching devices:", devicesError);
      return `Error fetching devices: ${devicesError.message}`;
    }

    const deviceMap = new Map((devices || []).map((d: Device & { room?: string | null }) => [d.id, d]));
    const results: string[] = [];
    const skippedDevices: string[] = [];

    // Execute each action
    for (const action of automation.actions) {
      const device = deviceMap.get(action.deviceId) as (Device & { room?: string | null }) | undefined;
      if (!device) {
        results.push(`Device not found for action`);
        continue;
      }

      // Check if device is in a restricted room for non-admins
      if (!isAdmin && isRestrictedRoom(device.room)) {
        skippedDevices.push(device.name);
        continue;
      }

      const webhookUrl = getWebhookForAction(device, action.actionType);
      if (!webhookUrl) {
        results.push(`${device.name}: No webhook configured for ${action.actionType}`);
        continue;
      }

      try {
        const response = await fetch(webhookUrl, { method: "GET" });
        if (response.ok) {
          results.push(`${device.name}: ${action.actionType} ✓`);
          
          // Log the action
          if (userId) {
            await supabase.from("device_action_logs").insert({
              user_id: userId,
              device_id: action.deviceId,
              action_type: action.actionType,
              automation_id: automation.id,
              performer_name: performerName,
            });
          }
        } else {
          results.push(`${device.name}: ${action.actionType} failed (${response.status})`);
        }
      } catch (err) {
        results.push(`${device.name}: ${action.actionType} error`);
      }
    }

    // Build response message
    let response = `Ran automation "${automation.name}":\n${results.join("\n")}`;
    if (skippedDevices.length > 0) {
      response += `\n\n⚠️ Skipped devices in restricted locations (Master Bedroom/Bathroom): ${skippedDevices.join(", ")}`;
    }

    return response;
  } catch (err) {
    console.error("Error running automation:", err);
    return `Error running automation: ${err instanceof Error ? err.message : "Unknown error"}`;
  }
}

async function handleControlDevice(
  supabase: ReturnType<typeof createClient>,
  deviceName: string,
  action: string,
  userId: string | null,
  performerName: string,
  isAdmin: boolean
): Promise<string> {
  try {
    // Find device by name (case-insensitive), include room for restriction check
    const { data: devices, error: deviceError } = await supabase
      .from("devices")
      .select("id, name, device_type, state, room")
      .ilike("name", `%${deviceName}%`);

    if (deviceError) {
      console.error("Error fetching device:", deviceError);
      return `Error finding device: ${deviceError.message}`;
    }

    if (!devices || devices.length === 0) {
      return `No device found matching "${deviceName}". Use list_available_actions to see available devices.`;
    }

    const device = devices[0] as Device & { room?: string | null };
    
    // Check if device is in a restricted room for non-admins
    if (!isAdmin && isRestrictedRoom(device.room)) {
      return `Sorry, you don't have permission to control "${device.name}" because it's in a restricted location (${device.room}).`;
    }

    const webhookUrl = getWebhookForAction(device, action);

    if (!webhookUrl) {
      return `Device "${device.name}" doesn't have a webhook configured for action "${action}".`;
    }

    try {
      const response = await fetch(webhookUrl, { method: "GET" });
      
      if (response.ok) {
        // Log the action
        if (userId) {
          await supabase.from("device_action_logs").insert({
            user_id: userId,
            device_id: device.id,
            action_type: action,
            performer_name: performerName,
          });
        }
        return `Successfully performed "${action}" on "${device.name}"`;
      } else {
        return `Failed to perform "${action}" on "${device.name}" (status: ${response.status})`;
      }
    } catch (err) {
      return `Error controlling "${device.name}": ${err instanceof Error ? err.message : "Network error"}`;
    }
  } catch (err) {
    console.error("Error controlling device:", err);
    return `Error controlling device: ${err instanceof Error ? err.message : "Unknown error"}`;
  }
}

async function handleListActions(supabase: ReturnType<typeof createClient>): Promise<string> {
  try {
    // Get manual automations
    const { data: automations } = await supabase
      .from("automations")
      .select("name")
      .eq("trigger_type", "manual");

    // Get devices
    const { data: devices } = await supabase
      .from("devices")
      .select("name, device_type");

    let result = "**Available Actions:**\n\n";
    
    if (automations && automations.length > 0) {
      result += "**Manual Automations:**\n";
      automations.forEach((a: { name: string }) => {
        result += `- ${a.name}\n`;
      });
      result += "\n";
    }

    if (devices && devices.length > 0) {
      result += "**Devices:**\n";
      devices.forEach((d: { name: string; device_type: string | null }) => {
        const type = d.device_type ? ` (${d.device_type})` : "";
        result += `- ${d.name}${type}\n`;
      });
    }

    return result;
  } catch (err) {
    return `Error listing actions: ${err instanceof Error ? err.message : "Unknown error"}`;
  }
}
