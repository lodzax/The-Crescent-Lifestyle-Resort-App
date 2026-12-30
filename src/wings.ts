// The operational wings a roster shift is booked against. The value is what is stored on the shift.
export const ROSTER_WINGS: { value: string; label: string }[] = [
  { value: 'Reception', label: 'Reception (Check-Ins)' },
  { value: 'Kitchen & Restaurant', label: 'Kitchen & Restaurant (Dining Room)' },
  { value: 'Events & Weddings', label: 'Events & Weddings Team' },
  { value: 'Cafe Bar', label: 'Cafe Bar (Brewing)' },
  { value: 'The Crescent Butchery', label: 'The Crescent Butchery Retail' },
  { value: 'Entrance Gate', label: 'Entrance Gate (Ticketing)' },
  { value: 'Conferences', label: 'Conferences (Halls & Events)' },
];

// Names a wing had before it was renamed. Shifts saved earlier are updated when the server starts.
export const FORMER_WING_NAMES: Record<string, string> = { 'Cafe & Lounge': 'Cafe Bar' };
export const currentWingName = (name: string) => FORMER_WING_NAMES[name] || name;

// What the inventory calls a department on screen (the stored value stays the same)
export const departmentLabel = (department: string) => department === 'Cafe' ? 'Cafe Bar' : department;
