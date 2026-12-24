export type DeviceCategory = "lights" | "climate" | "security" | "plugs" | "pet";

export type Platform = "smartthings" | "whisker";

export interface Device {
  id: string;
  name: string;
  room: string;
  category: DeviceCategory;
  platform: Platform;
  status: "online" | "offline";
  state: Record<string, unknown>;
}

export interface Automation {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  conditions?: AutomationCondition[];
  actions: AutomationAction[];
  lastRun: string | null;
}

export interface AutomationTrigger {
  type: "time" | "event" | "condition" | "manual";
  value?: string;
  deviceId?: string;
  eventType?: string;
}

export interface AutomationCondition {
  type: "device_state" | "time_range" | "mode";
  deviceId?: string;
  property?: string;
  operator: "equals" | "not_equals" | "greater" | "less";
  value: unknown;
}

export interface AutomationAction {
  deviceId: string;
  action: string;
  params?: Record<string, unknown>;
}

export interface Schedule {
  id: string;
  automationId: string;
  name: string;
  time: string;
  days: number[]; // 0-6 for Sunday-Saturday
  enabled: boolean;
}

export interface PlatformConnection {
  platform: Platform;
  connected: boolean;
  lastSync?: string;
  accountName?: string;
}
