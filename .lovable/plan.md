

# Home Automation Control Center

A responsive web app for controlling and automating your smart home devices across multiple platforms (SmartThings, Whisker LitterRobot, and extensible to others) with a modern, colorful interface.

---

## Dashboard Overview

The main dashboard provides an at-a-glance view of your entire smart home:

- Device status cards showing the current state of all connected devices across platforms
- Quick action buttons for commonly used controls (turn all lights off, set away mode, cycle LitterRobot, etc.)
- Active automation indicators showing which automations are currently running or scheduled
- Color-coded device categories with intuitive icons for easy visual scanning
- Platform badges on each device card showing which service controls it

---

## Device Management

A dedicated section to view and control all your connected devices:

- Device grid organized by room or category (Living Room, Kitchen, Security, Pet Care, etc.)
- Individual device controls tailored to device type:
  - Lights: brightness, color, on/off
  - Thermostats: temperature, mode, fan
  - Smart plugs: on/off, power monitoring
  - Security: arm/disarm, sensor status
  - LitterRobot: start cleaning, night light, panel lock, sleep mode, wait time, litter level
- Device details panel showing status history and recent activity
- Multi-platform support with unified interface

---

## Multi-Platform Integration Architecture

Support for multiple smart home platforms through a modular backend:

### SmartThings Integration
- OAuth-based authentication with SmartThings API
- Device discovery and real-time status updates
- Command execution for all supported device types

### Whisker LitterRobot Integration
- Authentication via Whisker's AWS Lambda endpoint
- Token exchange through Google Firebase Identity
- Available commands:
  - Start cleaning cycle
  - Toggle night light
  - Panel lockout control
  - Sleep mode configuration
  - Wait time adjustment
- Status monitoring: unit status, litter level, cycle counts

### Extensible Platform Design
- Each platform implemented as a separate edge function module
- Unified device interface regardless of source platform
- Easy to add new platforms (Hubitat, Hue, etc.) in the future

---

## Automation Builder

A powerful but intuitive interface for creating cross-platform automations:

- Visual automation editor with step-by-step workflow
- Trigger selection:
  - Time-based: "Every day at 7am"
  - Event-based: "When motion detected" or "When LitterRobot drawer is full"
  - Condition-based: "If temperature is below 68 degrees"
  - Manual: Button press in app
- Condition builder: Add conditions like "Only if home mode is Away"
- Action configuration: Select devices from any platform and define actions
- Save and name automations with easy enable/disable toggles

---

## Scheduling Calendar

A visual calendar to see and manage all time-based automations:

- Monthly/weekly/daily views showing scheduled automations
- Color-coded events by automation type or affected room
- Click to edit or create new scheduled automations directly from the calendar
- Recurring schedule support for daily, weekly, or custom patterns

---

## User Authentication

Secure access to protect your home controls:

- Login page with email/password authentication via Supabase Auth
- Sign-up flow for authorized family members
- Session management to stay logged in securely
- Protected routes ensuring only authenticated users can access controls

---

## Platform Connections Setup

A settings area for connecting your various smart home accounts:

- SmartThings: OAuth flow to authorize access
- Whisker: Email/password credentials stored securely
- Visual status indicators showing connection health
- Ability to disconnect and reconnect platforms

---

## Design and Experience

Modern, colorful interface optimized for both mobile and desktop:

- Responsive layout that works seamlessly on phones, tablets, and computers
- Vibrant color scheme with distinct colors for device categories:
  - Yellow/Orange for lights
  - Blue for climate/thermostats
  - Green for security
  - Purple for smart plugs
  - Teal for pet devices (LitterRobot)
- Smooth animations for state changes and interactions
- Bottom navigation on mobile for easy thumb access to main sections
- Dark mode option for nighttime use

---

## Technical Implementation

### Frontend Structure
```text
src/
  pages/
    Index.tsx          - Dashboard
    Auth.tsx           - Login/Signup
    Devices.tsx        - Device management
    Automations.tsx    - Automation builder
    Schedule.tsx       - Calendar view
    Settings.tsx       - Platform connections
  components/
    layout/
      AppLayout.tsx    - Main layout with nav
      MobileNav.tsx    - Bottom navigation
    dashboard/
      DeviceCard.tsx   - Device status cards
      QuickActions.tsx - Quick action buttons
    devices/
      DeviceGrid.tsx   - Device listing
      DeviceControls/  - Type-specific controls
    automations/
      AutomationEditor.tsx
      TriggerSelector.tsx
      ActionBuilder.tsx
    schedule/
      Calendar.tsx
```

### Backend Edge Functions
```text
supabase/functions/
  smartthings-auth/     - OAuth flow for SmartThings
  smartthings-devices/  - Fetch and control SmartThings devices
  whisker-auth/         - LitterRobot authentication
  whisker-devices/      - Fetch and control LitterRobot
  automation-engine/    - Execute automation logic
```

### Database Schema
- users: User profiles (linked to Supabase Auth)
- platform_connections: Stored tokens for each platform per user
- devices: Cached device info with platform source
- automations: User-created automation definitions
- schedules: Time-based automation schedules
- automation_logs: History of automation executions

### Security Considerations
- All platform API keys and tokens stored encrypted in Supabase
- Edge functions handle all external API calls (no secrets exposed to frontend)
- JWT-protected API endpoints
- Input validation on all user inputs

---

## Implementation Phases

### Phase 1: Foundation
- Set up Supabase with authentication
- Create responsive app layout with navigation
- Build login/signup flow
- Create dashboard with mock device data

### Phase 2: Platform Integrations
- Implement SmartThings OAuth and device fetching
- Implement Whisker/LitterRobot authentication and control
- Build unified device interface
- Create platform connection settings page

### Phase 3: Device Control
- Build device grid with filtering
- Create device-specific control components
- Implement real-time status updates
- Add device command execution

### Phase 4: Automations
- Build automation editor UI
- Implement trigger, condition, and action builders
- Create automation storage and management
- Build automation execution engine

### Phase 5: Scheduling
- Implement calendar view
- Add schedule creation and editing
- Connect schedules to automation engine
- Add recurring schedule support

