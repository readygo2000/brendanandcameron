import { DeviceCategory } from "./types";

export interface MockDevice {
  id: string;
  name: string;
  room: string;
  category: DeviceCategory;
  platform: "smartthings" | "whisker";
  status: "online" | "offline";
  state: Record<string, unknown>;
}

export const mockDevices: MockDevice[] = [
  // Lights
  {
    id: "light-1",
    name: "Living Room Main",
    room: "Living Room",
    category: "lights",
    platform: "smartthings",
    status: "online",
    state: { on: true, brightness: 80, color: "#FFE4B5" },
  },
  {
    id: "light-2",
    name: "Kitchen Pendant",
    room: "Kitchen",
    category: "lights",
    platform: "smartthings",
    status: "online",
    state: { on: true, brightness: 100 },
  },
  {
    id: "light-3",
    name: "Bedroom Lamp",
    room: "Bedroom",
    category: "lights",
    platform: "smartthings",
    status: "online",
    state: { on: false, brightness: 0 },
  },
  {
    id: "light-4",
    name: "Porch Light",
    room: "Outdoor",
    category: "lights",
    platform: "smartthings",
    status: "online",
    state: { on: true, brightness: 60 },
  },

  // Climate
  {
    id: "thermo-1",
    name: "Main Thermostat",
    room: "Living Room",
    category: "climate",
    platform: "smartthings",
    status: "online",
    state: { temperature: 72, targetTemp: 72, mode: "cooling", humidity: 45 },
  },
  {
    id: "thermo-2",
    name: "Bedroom AC",
    room: "Bedroom",
    category: "climate",
    platform: "smartthings",
    status: "online",
    state: { temperature: 68, targetTemp: 68, mode: "auto" },
  },

  // Security
  {
    id: "sec-1",
    name: "Front Door Lock",
    room: "Entry",
    category: "security",
    platform: "smartthings",
    status: "online",
    state: { locked: true, battery: 85 },
  },
  {
    id: "sec-2",
    name: "Garage Door",
    room: "Garage",
    category: "security",
    platform: "smartthings",
    status: "online",
    state: { open: false },
  },
  {
    id: "sec-3",
    name: "Motion Sensor",
    room: "Living Room",
    category: "security",
    platform: "smartthings",
    status: "online",
    state: { motion: false, battery: 92 },
  },

  // Smart Plugs
  {
    id: "plug-1",
    name: "TV Entertainment",
    room: "Living Room",
    category: "plugs",
    platform: "smartthings",
    status: "online",
    state: { on: true, power: 120 },
  },
  {
    id: "plug-2",
    name: "Coffee Maker",
    room: "Kitchen",
    category: "plugs",
    platform: "smartthings",
    status: "online",
    state: { on: false, power: 0 },
  },
  {
    id: "plug-3",
    name: "Office Lamp",
    room: "Office",
    category: "plugs",
    platform: "smartthings",
    status: "offline",
    state: { on: false },
  },

  // Pet Devices
  {
    id: "litter-1",
    name: "LitterRobot 4",
    room: "Utility",
    category: "pet",
    platform: "whisker",
    status: "online",
    state: {
      unitStatus: "ready",
      litterLevel: 75,
      cycleCount: 12,
      nightLightActive: true,
      sleepModeActive: false,
      panelLockActive: false,
      drawerFull: false,
    },
  },
];

export const mockAutomations = [
  {
    id: "auto-1",
    name: "Good Morning",
    enabled: true,
    trigger: { type: "time", value: "07:00" },
    actions: [
      { deviceId: "light-1", action: "turn_on", params: { brightness: 50 } },
      { deviceId: "plug-2", action: "turn_on" },
    ],
    lastRun: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: "auto-2",
    name: "Away Mode",
    enabled: true,
    trigger: { type: "manual" },
    actions: [
      { deviceId: "light-1", action: "turn_off" },
      { deviceId: "light-2", action: "turn_off" },
      { deviceId: "sec-1", action: "lock" },
      { deviceId: "thermo-1", action: "set_temp", params: { temperature: 78 } },
    ],
    lastRun: null,
  },
  {
    id: "auto-3",
    name: "Night Routine",
    enabled: false,
    trigger: { type: "time", value: "22:00" },
    actions: [
      { deviceId: "light-4", action: "turn_on" },
      { deviceId: "sec-1", action: "lock" },
    ],
    lastRun: new Date(Date.now() - 86400000).toISOString(),
  },
];

export const rooms = [
  "All Rooms",
  "Living Room",
  "Kitchen",
  "Bedroom",
  "Office",
  "Outdoor",
  "Entry",
  "Garage",
  "Utility",
];
