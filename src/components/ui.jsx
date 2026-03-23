import '../App.css'

export function Surface({ children, className = '' }) {
  return <section className={`surface ${className}`.trim()}>{children}</section>
}

export function Card({ title, subtitle, children, action }) {
  return (
    <Surface className="card">
      <div className="card-header">
        <div>
          <h4>{title}</h4>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </Surface>
  )
}

export function StatCard({ label, value, tone = 'neutral' }) {
  return (
    <Surface className={`stat-card tone-${tone}`}>
      <span>{label}</span>
      <div className="stat-card-value">{value}</div>
    </Surface>
  )
}

export function PageHeader({ eyebrow, title, description, action }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h3>{title}</h3>
        {description ? <p>{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function Button({ children, variant = 'primary', busy = false, ...props }) {
  const variantClass = variant === 'ghost' ? 'is-ghost' : variant === 'danger' ? 'is-danger' : ''
  return (
    <button className={`button ${variantClass}`.trim()} disabled={busy || props.disabled} {...props}>
      {busy ? 'Working...' : children}
    </button>
  )
}

export function Field({ label, children }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
    </div>
  )
}

export function Input(props) {
  return <input className="input" {...props} />
}

export function Textarea(props) {
  return <textarea className="textarea" {...props} />
}

export function Select({ options, ...props }) {
  return (
    <select className="select" {...props}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

export function Pill({ children, tone = 'neutral' }) {
  return <span className={`pill pill-${tone}`}>{children}</span>
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="empty-state">
      <h5>{title}</h5>
      <p>{description}</p>
      {action}
    </div>
  )
}

export function BarList({ items, emptyLabel }) {
  if (!items.length) {
    return <EmptyState title={emptyLabel} description="The backend hasn’t produced data for this slice yet." />
  }

  const maxValue = Math.max(...items.map((item) => item.value), 1)

  return (
    <div className="bar-list">
      {items.map((item) => (
        <div key={item.label} className="bar-item">
          <header>
            <strong>{item.label}</strong>
            <span>{item.value}</span>
          </header>
          <div className="bar-track">
            <div
              className={`bar-fill ${item.tone ? `tone-${item.tone}` : ''}`.trim()}
              style={{ width: `${Math.max((item.value / maxValue) * 100, 6)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}

export function CodePanel({ title, code, compact = false }) {
  return (
    <Surface className={`code-panel ${compact ? 'compact' : ''}`.trim()}>
      <div className="card-header">
        <div>
          <h4>{title}</h4>
        </div>
      </div>
      <pre>{code || 'No value recorded.'}</pre>
    </Surface>
  )
}

export function LoadingBlock({ label }) {
  return (
    <div className="loading-block">
      <strong>{label}</strong>
      <div className="loading-shimmer" />
      <div className="loading-shimmer" />
      <div className="loading-shimmer" />
    </div>
  )
}
