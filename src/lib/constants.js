export const DEFAULT_API_BASE = 'https://replayly-server-production.up.railway.app/api'

export const NAV_ITEMS = [
  { page: 'dashboard', label: 'Dashboard', caption: 'Pulse and telemetry', hash: '#/dashboard' },
  { page: 'logs', label: 'Request Logs', caption: 'Search archived failures', hash: '#/logs' },
  { page: 'create', label: 'Capture', caption: 'Create a new failure capsule', hash: '#/create', requiresEdit: true },
  { page: 'tags', label: 'Tags', caption: 'Shared classifications', hash: '#/tags' },
]

export const REQUEST_STATUS_OPTIONS = [
  { value: 'OPEN', label: 'Open' },
  { value: 'INVESTIGATING', label: 'Investigating' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
]

export const SEVERITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
]

export const ROLE_LABELS = {
  ADMIN: 'Admin',
  DEVELOPER: 'Developer',
  VIEWER: 'Viewer',
}

export const DEMO_USERS = [
  { role: 'ADMIN', email: 'admin@replayly.local', password: 'admin123!' },
  { role: 'DEVELOPER', email: 'developer@replayly.local', password: 'developer123!' },
  { role: 'VIEWER', email: 'viewer@replayly.local', password: 'viewer123!' },
]
