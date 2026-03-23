export function formatDateTime(value) {
  if (!value) return 'Not recorded'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(value)
}

export function formatDuration(value) {
  if (value === null || value === undefined) return 'n/a'
  if (value < 1000) return `${value} ms`
  return `${(value / 1000).toFixed(2)} s`
}

export function formatEnumLabel(value) {
  if (!value) return 'Unknown'
  return value.toLowerCase().split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
}

export function getInitials(firstName = '', lastName = '') {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.trim() || 'R'
}

export function normalizeJson(value) {
  if (!value) return ''
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

export function getStatusTone(status) {
  if (status === 'OPEN') return 'danger'
  if (status === 'INVESTIGATING') return 'warning'
  if (status === 'RESOLVED') return 'success'
  return 'neutral'
}

export function getSeverityTone(severity) {
  if (severity === 'CRITICAL' || severity === 'HIGH') return 'danger'
  if (severity === 'MEDIUM') return 'warning'
  return 'success'
}

export function sortTags(tags) {
  return [...tags].sort((left, right) => left.name.localeCompare(right.name))
}
