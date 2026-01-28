

# Home Automation Control Center

A responsive web app for controlling and automating your SmartThings-connected home devices with a modern, colorful interface.

---

## Dashboard Overview

The main dashboard provides an at-a-glance view of your entire smart home:

- **Device status cards** showing the current state of all connected devices (lights on/off, thermostat temperature, security system status, LitterRobot cycle status)
- **Quick action buttons** for commonly used controls (turn all lights off, set away mode, etc.)
- **Active automation indicators** showing which automations are currently running or scheduled
- **Color-coded device categories** with intuitive icons for easy visual scanning

---

## Device Management

A dedicated section to view and control all your connected devices:

- **Device grid** organized by room or category (Living Room, Kitchen, Security, etc.)
- **Individual device controls** - adjust brightness for lights, set thermostat temperatures, toggle smart plugs
- **Device details panel** showing status history and recent activity
- **Support for SmartThings API** to fetch real device data and send commands

---

## Automation Builder

A powerful but intuitive interface for creating automations:

- **Visual automation editor** with drag-and-drop or step-by-step workflow
- **Trigger selection**: Choose from time-based (e.g., "Every day at 7am"), event-based (e.g., "When motion detected"), or manual triggers
- **Condition builder**: Add conditions like "Only if home mode is 'Away'" or "If temperature is below 68°F"
- **Action configuration**: Select devices and define what they should do
- **Save and name automations** with easy enable/disable toggles

---

## Scheduling Calendar

A visual calendar to see and manage all time-based automations:

- **Monthly/weekly/daily views** showing scheduled automations
- **Color-coded events** by automation type or affected room
- **Click to edit or create** new scheduled automations directly from the calendar
- **Recurring schedule support** for daily, weekly, or custom patterns

---

## User Authentication

Secure access to protect your home controls:

- **Login page** with email/password authentication
- **Sign-up flow** for authorized family members
- **Session management** to stay logged in securely
- **Protected routes** ensuring only authenticated users can access controls

---

## Design & Experience

Modern, colorful interface optimized for both mobile and desktop:

- **Responsive layout** that works seamlessly on phones, tablets, and computers
- **Vibrant color scheme** with distinct colors for device categories
- **Smooth animations** for state changes and interactions
- **Bottom navigation on mobile** for easy thumb access to main sections
- **Dark mode option** for nighttime use

---

## Technical Approach

- **SmartThings API integration** via secure backend edge functions (keeps your API key safe)
- **User data stored in Supabase** for automations, schedules, and preferences
- **Real-time updates** when device states change
- **Offline-friendly UI** that gracefully handles connectivity issues

