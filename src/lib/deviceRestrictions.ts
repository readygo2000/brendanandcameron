/**
 * Utility functions for device access restrictions
 */

// Rooms that are restricted to admin-only access
const RESTRICTED_ROOMS = [
  "Master Bedroom",
  "Master Bathroom",
];

/**
 * Check if a room is restricted (admin-only)
 */
export function isRestrictedRoom(room: string | null | undefined): boolean {
  if (!room) return false;
  return RESTRICTED_ROOMS.some(
    restricted => room.toLowerCase() === restricted.toLowerCase()
  );
}

/**
 * Check if a device in a specific room can be controlled by the current user
 */
export function canControlDevice(room: string | null | undefined, isAdmin: boolean): boolean {
  if (isAdmin) return true;
  return !isRestrictedRoom(room);
}
