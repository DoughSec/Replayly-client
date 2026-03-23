import { startTransition, useDeferredValue, useEffect, useRef, useState } from 'react'
import {
  BarList,
  Button,
  Card,
  CodePanel,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  Pill,
  Select,
  StatCard,
  Textarea,
} from './components/ui.jsx'
import { apiDelete, apiGet, apiPatch, apiPost, clearSession, getSession, saveSession } from './lib/api.js'
import {
  DEMO_USERS,
  DEFAULT_API_BASE,
  NAV_ITEMS,
  REQUEST_STATUS_OPTIONS,
  ROLE_LABELS,
  SEVERITY_OPTIONS,
} from './lib/constants.js'
import {
  formatDateTime,
  formatDuration,
  formatEnumLabel,
  formatNumber,
  getInitials,
  getSeverityTone,
  getStatusTone,
  normalizeJson,
  sortTags,
} from './lib/format.js'

const LOGIN_FORM = { email: DEMO_USERS[1].email, password: DEMO_USERS[1].password }
const REGISTER_FORM = { firstName: '', lastName: '', email: '', password: '', role: 'VIEWER' }
const FILTERS = { status: '', severity: '', environment: '', method: '', endpoint: '', tag: '', startDate: '', endDate: '' }
const CREATE_LOG_FORM = {
  requestName: '', method: 'GET', baseUrl: 'https://api.example.com', endpointPath: '/orders/42', fullUrl: '',
  requestHeaders: '{\n  "Authorization": "Bearer token"\n}', queryParams: '', pathParams: '', requestBody: '',
  contentType: 'application/json', responseStatus: 500, responseHeaders: '{\n  "content-type": "application/json"\n}',
  responseBody: '{\n  "message": "Checkout pipeline crashed."\n}', errorMessage: 'Timeout while awaiting upstream inventory service.',
  sourceApplication: 'checkout-service', environment: 'production', capturedAt: '', createdBy: '', status: 'OPEN', severity: 'HIGH', tagIds: [],
}
const UPDATE_LOG_FORM = { requestName: '', status: '', severity: '', reason: '' }
const TAG_FORM = { name: '', color: '#ff7a18', description: '' }

function App() {
  const [session, setSession] = useState(() => getSession())
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  const [authMode, setAuthMode] = useState('login')
  const [loginForm, setLoginForm] = useState(LOGIN_FORM)
  const [registerForm, setRegisterForm] = useState(REGISTER_FORM)
  const [authError, setAuthError] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [currentUser, setCurrentUser] = useState(session.user)
  const [dashboard, setDashboard] = useState(null)
  const [statusSummary, setStatusSummary] = useState([])
  const [severitySummary, setSeveritySummary] = useState([])
  const [endpointSummary, setEndpointSummary] = useState([])
  const [logs, setLogs] = useState([])
  const [filters, setFilters] = useState(FILTERS)
  const [selectedLogId, setSelectedLogId] = useState(null)
  const [selectedLog, setSelectedLog] = useState(null)
  const [allTags, setAllTags] = useState([])
  const [createForm, setCreateForm] = useState(CREATE_LOG_FORM)
  const [updateForm, setUpdateForm] = useState(UPDATE_LOG_FORM)
  const [newNote, setNewNote] = useState('')
  const [replayName, setReplayName] = useState('')
  const [tagForm, setTagForm] = useState(TAG_FORM)
  const [globalMessage, setGlobalMessage] = useState('')
  const [globalError, setGlobalError] = useState('')
  const [loading, setLoading] = useState({ bootstrap: false, logs: false, detail: false, create: false, note: false, replay: false, tags: false, auth: false })
  const messageTimerRef = useRef(null)
  const deferredEndpoint = useDeferredValue(filters.endpoint)
  const canEdit = currentUser && ['ADMIN', 'DEVELOPER'].includes(currentUser.role)
  const isAdmin = currentUser?.role === 'ADMIN'

  useEffect(() => {
    const handleHashChange = () => startTransition(() => setRoute(parseHash(window.location.hash)))
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    if (!session.token) return
    setLoading((current) => ({ ...current, bootstrap: true }))
    Promise.all([fetchCurrentUser(session.token), fetchTags(session.token), fetchDashboard(session.token), fetchLogs(session.token, FILTERS)])
      .then(([user, tags, dashboardPayload, logsPayload]) => {
        setCurrentUser(user)
        setAllTags(sortTags(tags))
        setDashboard(dashboardPayload.overview)
        setStatusSummary(dashboardPayload.statusSummary)
        setSeveritySummary(dashboardPayload.severitySummary)
        setEndpointSummary(dashboardPayload.endpointSummary)
        setLogs(logsPayload)
      })
      .catch((error) => handleApiError(error, true))
      .finally(() => setLoading((current) => ({ ...current, bootstrap: false })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.token])

  useEffect(() => {
    if (!session.token) return
    setSelectedLogId(route.page === 'log-detail' ? route.logId : null)
  }, [route, session.token])

  useEffect(() => {
    if (!session.token || !selectedLogId) {
      setSelectedLog(null)
      setUpdateForm(UPDATE_LOG_FORM)
      setNewNote('')
      setReplayName('')
      return
    }
    setLoading((current) => ({ ...current, detail: true }))
    fetchLogDetail(session.token, selectedLogId)
      .then((detail) => {
        setSelectedLog(detail)
        setUpdateForm({ requestName: detail.requestName ?? '', status: detail.status ?? '', severity: detail.severity ?? '', reason: '' })
      })
      .catch((error) => handleApiError(error, error.status === 401))
      .finally(() => setLoading((current) => ({ ...current, detail: false })))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLogId, session.token])

  useEffect(() => {
    if (messageTimerRef.current) window.clearTimeout(messageTimerRef.current)
    if (!globalMessage) return
    messageTimerRef.current = window.setTimeout(() => setGlobalMessage(''), 2600)
    return () => window.clearTimeout(messageTimerRef.current)
  }, [globalMessage])

  useEffect(() => {
    if (!session.token) return
    refreshLogs(deferredEndpoint === filters.endpoint ? filters : { ...filters, endpoint: deferredEndpoint })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deferredEndpoint, filters.status, filters.severity, filters.environment, filters.method, filters.tag, filters.startDate, filters.endDate, session.token])

  const navigate = (nextHash) => {
    if (window.location.hash === nextHash) return setRoute(parseHash(nextHash))
    window.location.hash = nextHash
  }

  const refreshDashboardState = async (token = session.token) => {
    const dashboardPayload = await fetchDashboard(token)
    setDashboard(dashboardPayload.overview)
    setStatusSummary(dashboardPayload.statusSummary)
    setSeveritySummary(dashboardPayload.severitySummary)
    setEndpointSummary(dashboardPayload.endpointSummary)
  }

  const refreshTagsState = async (token = session.token) => setAllTags(sortTags(await fetchTags(token)))

  const refreshLogs = async (nextFilters = filters, token = session.token) => {
    setLoading((current) => ({ ...current, logs: true }))
    try {
      setLogs(await fetchLogs(token, nextFilters))
    } catch (error) {
      handleApiError(error, error.status === 401)
    } finally {
      setLoading((current) => ({ ...current, logs: false }))
    }
  }

  const logout = () => {
    clearSession()
    setSession({ token: '', user: null })
    setCurrentUser(null)
    setDashboard(null)
    setStatusSummary([])
    setSeveritySummary([])
    setEndpointSummary([])
    setLogs([])
    setSelectedLog(null)
    setSelectedLogId(null)
    navigate('#/auth')
  }

  const handleApiError = (error, shouldLogout = false) => {
    if (shouldLogout) logout()
    setGlobalError(error.message || 'Something went sideways while talking to the API.')
    window.setTimeout(() => setGlobalError(''), 4200)
  }

  const handleLogin = async (event) => {
    event.preventDefault()
    setAuthBusy(true)
    setAuthError('')
    setLoading((current) => ({ ...current, auth: true }))
    try {
      const authResponse = await apiPost('/api/auth/login', loginForm)
      const user = await fetchCurrentUser(authResponse.accessToken)
      const nextSession = { token: authResponse.accessToken, user }
      saveSession(nextSession)
      setSession(nextSession)
      setCurrentUser(user)
      setGlobalMessage('Mission access granted.')
      navigate('#/dashboard')
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthBusy(false)
      setLoading((current) => ({ ...current, auth: false }))
    }
  }

  const handleRegister = async (event) => {
    event.preventDefault()
    setAuthBusy(true)
    setAuthError('')
    setLoading((current) => ({ ...current, auth: true }))
    try {
      const authResponse = await apiPost('/api/auth/register', registerForm)
      const user = await fetchCurrentUser(authResponse.accessToken)
      const nextSession = { token: authResponse.accessToken, user }
      saveSession(nextSession)
      setSession(nextSession)
      setCurrentUser(user)
      setGlobalMessage('Account created and signed in.')
      navigate('#/dashboard')
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthBusy(false)
      setLoading((current) => ({ ...current, auth: false }))
    }
  }

  const handleCreateLog = async (event) => {
    event.preventDefault()
    setLoading((current) => ({ ...current, create: true }))
    try {
      const detail = await apiPost('/api/request-logs', {
        ...createForm,
        responseStatus: Number(createForm.responseStatus) || null,
        capturedAt: createForm.capturedAt || null,
        tagIds: createForm.tagIds.map(Number),
      }, session.token)
      setCreateForm(CREATE_LOG_FORM)
      await Promise.all([refreshDashboardState(), refreshLogs(), refreshTagsState()])
      setGlobalMessage('Failure capsule captured.')
      navigate(`#/logs/${detail.id}`)
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, create: false }))
    }
  }

  const handleUpdateLog = async (event) => {
    event.preventDefault()
    if (!selectedLog) return
    setLoading((current) => ({ ...current, detail: true }))
    try {
      const detail = await apiPatch(`/api/request-logs/${selectedLog.id}`, {
        requestName: updateForm.requestName,
        status: updateForm.status || null,
        severity: updateForm.severity || null,
        changedBy: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : '',
        reason: updateForm.reason,
        tagIds: selectedLog.tags.map((tag) => tag.id),
      }, session.token)
      setSelectedLog(detail)
      await Promise.all([refreshDashboardState(), refreshLogs()])
      setGlobalMessage('Issue profile updated.')
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, detail: false }))
    }
  }

  const handleDeleteLog = async () => {
    if (!selectedLog) return
    setLoading((current) => ({ ...current, detail: true }))
    try {
      await apiDelete(`/api/request-logs/${selectedLog.id}`, session.token)
      await Promise.all([refreshDashboardState(), refreshLogs()])
      setGlobalMessage('Request log deleted.')
      navigate('#/logs')
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, detail: false }))
    }
  }

  const handleToggleTag = async (tagId) => {
    if (!selectedLog) return
    const exists = selectedLog.tags.some((tag) => tag.id === tagId)
    setLoading((current) => ({ ...current, detail: true }))
    try {
      const detail = exists
        ? await apiDelete(`/api/request-logs/${selectedLog.id}/tags/${tagId}`, session.token)
        : await apiPost(`/api/request-logs/${selectedLog.id}/tags/${tagId}`, {}, session.token)
      setSelectedLog(detail)
      await refreshLogs()
      setGlobalMessage(exists ? 'Tag detached.' : 'Tag attached.')
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, detail: false }))
    }
  }

  const handleAddNote = async (event) => {
    event.preventDefault()
    if (!selectedLog || !newNote.trim()) return
    setLoading((current) => ({ ...current, note: true }))
    try {
      await apiPost(`/api/request-logs/${selectedLog.id}/notes`, {
        noteText: newNote.trim(),
        createdBy: currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : '',
      }, session.token)
      setSelectedLog(await fetchLogDetail(session.token, selectedLog.id))
      setNewNote('')
      setGlobalMessage('Note added to the case file.')
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, note: false }))
    }
  }

  const handleDeleteNote = async (noteId) => {
    if (!selectedLog) return
    setLoading((current) => ({ ...current, note: true }))
    try {
      await apiDelete(`/api/notes/${noteId}`, session.token)
      setSelectedLog(await fetchLogDetail(session.token, selectedLog.id))
      setGlobalMessage('Note removed.')
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, note: false }))
    }
  }

  const handleReplay = async (event) => {
    event.preventDefault()
    if (!selectedLog) return
    setLoading((current) => ({ ...current, replay: true }))
    try {
      await apiPost(`/api/request-logs/${selectedLog.id}/replay`, {
        replayedBy: replayName.trim() || `${currentUser.firstName} ${currentUser.lastName}`,
      }, session.token)
      setSelectedLog(await fetchLogDetail(session.token, selectedLog.id))
      await Promise.all([refreshDashboardState(), refreshLogs()])
      setReplayName('')
      setGlobalMessage('Replay launched.')
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, replay: false }))
    }
  }

  const handleCreateTag = async (event) => {
    event.preventDefault()
    setLoading((current) => ({ ...current, tags: true }))
    try {
      await apiPost('/api/tags', tagForm, session.token)
      setTagForm(TAG_FORM)
      await refreshTagsState()
      setGlobalMessage('Tag minted.')
    } catch (error) {
      handleApiError(error)
    } finally {
      setLoading((current) => ({ ...current, tags: false }))
    }
  }

  const tagOptions = sortTags(allTags)
  const selectedTagIds = selectedLog ? selectedLog.tags.map((tag) => tag.id) : []

  if (!session.token || route.page === 'auth') {
    return <AuthScreen authMode={authMode} setAuthMode={setAuthMode} loginForm={loginForm} setLoginForm={setLoginForm} registerForm={registerForm} setRegisterForm={setRegisterForm} authError={authError} authBusy={authBusy} onLogin={handleLogin} onRegister={handleRegister} />
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="brand-lockup"><div className="brand-mark">R</div><div><p>Replayly</p><span>Error replay command deck</span></div></div>
        <nav className="nav-column">
          {NAV_ITEMS.map((item) => {
            const disabled = item.requiresEdit && !canEdit
            const active = item.page === 'logs' ? route.page === 'logs' || route.page === 'log-detail' : item.page === route.page
            return <button key={item.page} className={`nav-chip ${active ? 'is-active' : ''}`} type="button" disabled={disabled} onClick={() => navigate(item.hash)}><strong>{item.label}</strong><span>{item.caption}</span></button>
          })}
        </nav>
        <section className="surface sidebar-foot"><p className="eyebrow">API link</p><strong>{DEFAULT_API_BASE}</strong><small>Vite proxies `/api` requests to the Spring service on port `8080`.</small></section>
      </aside>
      <main className="app-main">
        <header className="topbar">
          <div><p className="eyebrow">Operations deck</p><h2>{resolveTitle(route)}</h2></div>
          <div className="topbar-actions"><div className="user-pill"><span>{getInitials(currentUser?.firstName, currentUser?.lastName)}</span><div><strong>{currentUser?.firstName} {currentUser?.lastName}</strong><small>{ROLE_LABELS[currentUser?.role] || currentUser?.role}</small></div></div><Button variant="ghost" onClick={logout}>Sign out</Button></div>
        </header>
        {globalMessage ? <p className="success-banner">{globalMessage}</p> : null}
        {globalError ? <p className="error-banner">{globalError}</p> : null}
        {loading.bootstrap ? <LoadingBlock label="Booting the control room..." /> : <AppPages route={route} dashboard={dashboard} statusSummary={statusSummary} severitySummary={severitySummary} endpointSummary={endpointSummary} logs={logs} filters={filters} setFilters={setFilters} logsLoading={loading.logs} onRefreshLogs={() => refreshLogs()} onNavigate={navigate} allTags={tagOptions} selectedLog={selectedLog} selectedTagIds={selectedTagIds} detailLoading={loading.detail} canEdit={canEdit} isAdmin={isAdmin} currentUser={currentUser} updateForm={updateForm} setUpdateForm={setUpdateForm} newNote={newNote} setNewNote={setNewNote} replayName={replayName} setReplayName={setReplayName} onUpdateLog={handleUpdateLog} onDeleteLog={handleDeleteLog} onToggleTag={handleToggleTag} onAddNote={handleAddNote} onDeleteNote={handleDeleteNote} onReplay={handleReplay} noteBusy={loading.note} replayBusy={loading.replay} createForm={createForm} setCreateForm={setCreateForm} createBusy={loading.create} onCreateLog={handleCreateLog} tagForm={tagForm} setTagForm={setTagForm} tagsBusy={loading.tags} onCreateTag={handleCreateTag} />}
      </main>
    </div>
  )
}

function AuthScreen({ authMode, setAuthMode, loginForm, setLoginForm, registerForm, setRegisterForm, authError, authBusy, onLogin, onRegister }) {
  const selectDemoUser = (demoUser) => {
    setAuthMode('login')
    setLoginForm({ email: demoUser.email, password: demoUser.password })
  }

  return (
    <div className="auth-screen">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />
      <section className="auth-hero">
        <p className="eyebrow">Replayly Control Room</p>
        <h1>Turn backend failure archives into a cinematic debugging desk.</h1>
        <p className="hero-copy">This client is built around your existing Spring API. Log in with the seeded demo accounts or register a new user and you can immediately explore dashboards, request capsules, replays, notes, and tags.</p>
        <div className="demo-credentials">{DEMO_USERS.map((demoUser) => <button key={demoUser.email} className="demo-card" type="button" onClick={() => selectDemoUser(demoUser)}><span>{ROLE_LABELS[demoUser.role]}</span><strong>{demoUser.email}</strong><small>{demoUser.password}</small></button>)}</div>
      </section>
      <section className="surface auth-panel">
        <div className="auth-tabs"><button type="button" className={authMode === 'login' ? 'is-active' : ''} onClick={() => setAuthMode('login')}>Sign In</button><button type="button" className={authMode === 'register' ? 'is-active' : ''} onClick={() => setAuthMode('register')}>Register</button></div>
        {authMode === 'login' ? (
          <form className="stack-form" onSubmit={onLogin}>
            <Field label="Email"><Input type="email" value={loginForm.email} onChange={(event) => setLoginForm((current) => ({ ...current, email: event.target.value }))} /></Field>
            <Field label="Password"><Input type="password" value={loginForm.password} onChange={(event) => setLoginForm((current) => ({ ...current, password: event.target.value }))} /></Field>
            {authError ? <p className="error-banner">{authError}</p> : null}
            <Button type="submit" busy={authBusy}>Enter control room</Button>
          </form>
        ) : (
          <form className="stack-form" onSubmit={onRegister}>
            <div className="grid two-up"><Field label="First name"><Input value={registerForm.firstName} onChange={(event) => setRegisterForm((current) => ({ ...current, firstName: event.target.value }))} /></Field><Field label="Last name"><Input value={registerForm.lastName} onChange={(event) => setRegisterForm((current) => ({ ...current, lastName: event.target.value }))} /></Field></div>
            <Field label="Email"><Input type="email" value={registerForm.email} onChange={(event) => setRegisterForm((current) => ({ ...current, email: event.target.value }))} /></Field>
            <Field label="Password"><Input type="password" value={registerForm.password} onChange={(event) => setRegisterForm((current) => ({ ...current, password: event.target.value }))} /></Field>
            <Field label="Role"><Select value={registerForm.role} onChange={(event) => setRegisterForm((current) => ({ ...current, role: event.target.value }))} options={Object.keys(ROLE_LABELS).map((value) => ({ value, label: ROLE_LABELS[value] }))} /></Field>
            {authError ? <p className="error-banner">{authError}</p> : null}
            <Button type="submit" busy={authBusy}>Build my access</Button>
          </form>
        )}
      </section>
    </div>
  )
}

function AppPages(props) {
  const { route } = props
  if (route.page === 'dashboard') return <DashboardPage {...props} />
  if (route.page === 'logs') return <LogsPage {...props} />
  if (route.page === 'log-detail') return <LogDetailPage {...props} />
  if (route.page === 'create') return <CreateLogPage {...props} />
  if (route.page === 'tags') return <TagsPage {...props} />
  return null
}

function DashboardPage({ dashboard, statusSummary, severitySummary, endpointSummary, onNavigate }) {
  return (
    <div className="page-grid">
      <PageHeader eyebrow="Overview" title="Signal-rich telemetry for your broken requests" description="The dashboard reads directly from the backend summaries so the numbers here stay aligned with the request archive." action={<Button onClick={() => onNavigate('#/create')}>Capture new failure</Button>} />
      <section className="stats-grid"><StatCard label="Captured failures" value={formatNumber(dashboard?.totalCapturedFailures ?? 0)} tone="warm" /><StatCard label="Open issues" value={formatNumber(dashboard?.openIssues ?? 0)} tone="danger" /><StatCard label="Resolved issues" value={formatNumber(dashboard?.resolvedIssues ?? 0)} tone="success" /></section>
      <div className="content-grid three-columns">
        <Card title="Most common statuses" subtitle="Top response codes across captured failures"><BarList items={(dashboard?.mostCommonStatusCodes ?? []).map((item) => ({ label: item.label, value: item.total }))} emptyLabel="No failures captured yet." /></Card>
        <Card title="Status pressure map" subtitle="Current issue lifecycle distribution"><BarList items={statusSummary.map((item) => ({ label: formatEnumLabel(item.label), value: item.total, tone: getStatusTone(item.label) }))} emptyLabel="No status data yet." /></Card>
        <Card title="Severity pulse" subtitle="Risk split across the archive"><BarList items={severitySummary.map((item) => ({ label: formatEnumLabel(item.label), value: item.total, tone: getSeverityTone(item.label) }))} emptyLabel="No severity data yet." /></Card>
      </div>
      <div className="content-grid two-columns">
        <Card title="Most replayed failures" subtitle="Where engineers are spending validation effort">
          {dashboard?.mostReplayedFailures?.length ? <div className="stack-list">{dashboard.mostReplayedFailures.map((item) => <button key={item.apiRequestLogId} className="list-row" type="button" onClick={() => onNavigate(`#/logs/${item.apiRequestLogId}`)}><div><strong>{item.requestName}</strong><span>Request log #{item.apiRequestLogId}</span></div><Pill tone="accent">{item.replayCount} replays</Pill></button>)}</div> : <EmptyState title="No replay history yet" description="Once a stored request is replayed, its comparison trail will surface here." />}
        </Card>
        <Card title="Hot endpoints" subtitle="The endpoints showing up most in captured failures"><BarList items={endpointSummary.map((item) => ({ label: item.label || 'Unknown endpoint', value: item.total }))} emptyLabel="No endpoint trends yet." /></Card>
      </div>
    </div>
  )
}

function LogsPage({ logs, filters, setFilters, logsLoading, allTags, onRefreshLogs, onNavigate }) {
  return (
    <div className="page-grid">
      <PageHeader eyebrow="Archive" title="Search the failure capsules" description="Filter by status, severity, method, environment, endpoint, tag, or date range to narrow the request log timeline." action={<Button variant="ghost" onClick={onRefreshLogs}>Refresh list</Button>} />
      <Card title="Filters" subtitle="These map directly onto the backend query parameters">
        <div className="grid filter-grid">
          <Field label="Status"><Select value={filters.status} onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))} options={[{ value: '', label: 'Any status' }, ...REQUEST_STATUS_OPTIONS]} /></Field>
          <Field label="Severity"><Select value={filters.severity} onChange={(event) => setFilters((current) => ({ ...current, severity: event.target.value }))} options={[{ value: '', label: 'Any severity' }, ...SEVERITY_OPTIONS]} /></Field>
          <Field label="Environment"><Input value={filters.environment} onChange={(event) => setFilters((current) => ({ ...current, environment: event.target.value }))} placeholder="production" /></Field>
          <Field label="Method"><Input value={filters.method} onChange={(event) => setFilters((current) => ({ ...current, method: event.target.value }))} placeholder="POST" /></Field>
          <Field label="Endpoint contains"><Input value={filters.endpoint} onChange={(event) => setFilters((current) => ({ ...current, endpoint: event.target.value }))} placeholder="/orders" /></Field>
          <Field label="Tag"><Select value={filters.tag} onChange={(event) => setFilters((current) => ({ ...current, tag: event.target.value }))} options={[{ value: '', label: 'Any tag' }, ...allTags.map((tag) => ({ value: tag.name, label: tag.name }))]} /></Field>
          <Field label="Start date"><Input type="date" value={filters.startDate} onChange={(event) => setFilters((current) => ({ ...current, startDate: event.target.value }))} /></Field>
          <Field label="End date"><Input type="date" value={filters.endDate} onChange={(event) => setFilters((current) => ({ ...current, endDate: event.target.value }))} /></Field>
        </div>
      </Card>
      <Card title="Request logs" subtitle={`${logs.length} entries loaded`}>
        {logsLoading ? <LoadingBlock label="Reading the archive..." /> : logs.length ? <div className="stack-list">{logs.map((log) => <button key={log.id} className="list-row is-log" type="button" onClick={() => onNavigate(`#/logs/${log.id}`)}><div className="list-row-main"><div className="row-title"><Pill tone="neutral">{log.method}</Pill><strong>{log.requestName}</strong></div><span>{log.endpointPath || 'No endpoint path recorded'}</span></div><div className="log-meta"><Pill tone={getStatusTone(log.status)}>{formatEnumLabel(log.status)}</Pill><Pill tone={getSeverityTone(log.severity)}>{formatEnumLabel(log.severity)}</Pill><Pill tone="neutral">HTTP {log.responseStatus ?? 'n/a'}</Pill><span>{log.environment}</span><small>{formatDateTime(log.capturedAt)}</small></div></button>)}</div> : <EmptyState title="No request logs matched" description="Try relaxing a filter or capture the first failure capsule from the create screen." />}
      </Card>
    </div>
  )
}

function LogDetailPage({ selectedLog, detailLoading, allTags, selectedTagIds, canEdit, isAdmin, currentUser, updateForm, setUpdateForm, newNote, setNewNote, replayName, setReplayName, onNavigate, onUpdateLog, onDeleteLog, onToggleTag, onAddNote, onDeleteNote, onReplay, noteBusy, replayBusy }) {
  if (detailLoading && !selectedLog) return <LoadingBlock label="Opening failure capsule..." />
  if (!selectedLog) return <EmptyState title="No request log selected" description="Choose a request from the archive to inspect its request payload, response body, notes, and replay history." action={<Button onClick={() => onNavigate('#/logs')}>Return to archive</Button>} />

  return (
    <div className="page-grid">
      <PageHeader eyebrow="Case file" title={selectedLog.requestName} description={`${selectedLog.method} ${selectedLog.endpointPath || selectedLog.fullUrl || ''}`} action={<div className="action-row"><Button variant="ghost" onClick={() => onNavigate('#/logs')}>Back to archive</Button><Pill tone={getStatusTone(selectedLog.status)}>{formatEnumLabel(selectedLog.status)}</Pill><Pill tone={getSeverityTone(selectedLog.severity)}>{formatEnumLabel(selectedLog.severity)}</Pill></div>} />
      <section className="stats-grid"><StatCard label="Response" value={selectedLog.responseStatus ?? 'n/a'} tone="warm" /><StatCard label="Captured at" value={formatDateTime(selectedLog.capturedAt)} tone="neutral" /><StatCard label="Created by" value={selectedLog.createdBy || currentUser?.email || 'Unknown'} tone="neutral" /></section>
      <div className="content-grid detail-layout">
        <Card title="Request profile" subtitle="Transport details saved in the backend"><div className="detail-meta"><MetaLine label="Method" value={selectedLog.method} /><MetaLine label="Environment" value={selectedLog.environment} /><MetaLine label="Source app" value={selectedLog.sourceApplication || 'Unknown'} /><MetaLine label="Base URL" value={selectedLog.baseUrl || 'n/a'} /><MetaLine label="Full URL" value={selectedLog.fullUrl || 'n/a'} /><MetaLine label="Content type" value={selectedLog.contentType || 'n/a'} /></div><div className="tag-wrap">{selectedLog.tags.length ? selectedLog.tags.map((tag) => <TagChip key={tag.id} tag={tag} />) : <Pill tone="neutral">No tags yet</Pill>}</div></Card>
        <Card title={canEdit ? 'Issue controls' : 'Permissions'} subtitle={canEdit ? 'Update name, severity, status, and tag links' : 'Viewer mode'}>{canEdit ? <form className="stack-form" onSubmit={onUpdateLog}><Field label="Request name"><Input value={updateForm.requestName} onChange={(event) => setUpdateForm((current) => ({ ...current, requestName: event.target.value }))} /></Field><div className="grid two-up"><Field label="Status"><Select value={updateForm.status} onChange={(event) => setUpdateForm((current) => ({ ...current, status: event.target.value }))} options={REQUEST_STATUS_OPTIONS} /></Field><Field label="Severity"><Select value={updateForm.severity} onChange={(event) => setUpdateForm((current) => ({ ...current, severity: event.target.value }))} options={SEVERITY_OPTIONS} /></Field></div><Field label="Reason"><Textarea rows={3} value={updateForm.reason} onChange={(event) => setUpdateForm((current) => ({ ...current, reason: event.target.value }))} placeholder="What changed about this issue?" /></Field><div className="tag-selector">{allTags.length ? allTags.map((tag) => { const active = selectedTagIds.includes(tag.id); return <button key={tag.id} className={`tag-toggle ${active ? 'is-active' : ''}`} type="button" onClick={() => onToggleTag(tag.id)}><span style={{ background: tag.color }} />{tag.name}</button> }) : <p className="muted-copy">Create tags as an admin to classify issues here.</p>}</div><div className="action-row"><Button type="submit">Save issue controls</Button>{isAdmin ? <Button type="button" variant="danger" onClick={onDeleteLog}>Delete request log</Button> : null}</div></form> : <EmptyState title="Read-only access" description="This account can inspect logs, notes, and replay history but cannot modify the request record." />}</Card>
      </div>
      <div className="content-grid two-columns"><CodePanel title="Request headers" code={normalizeJson(selectedLog.requestHeaders)} /><CodePanel title="Query params" code={normalizeJson(selectedLog.queryParams)} /><CodePanel title="Path params" code={normalizeJson(selectedLog.pathParams)} /><CodePanel title="Request body" code={normalizeJson(selectedLog.requestBody)} /><CodePanel title="Response headers" code={normalizeJson(selectedLog.responseHeaders)} /><CodePanel title="Response body" code={normalizeJson(selectedLog.responseBody)} /></div>
      <div className="content-grid two-columns">
        <Card title="Investigation notes" subtitle={`${selectedLog.notes.length} notes`}>{canEdit ? <form className="stack-form" onSubmit={onAddNote}><Textarea rows={4} value={newNote} onChange={(event) => setNewNote(event.target.value)} placeholder="Drop context for the next engineer." /><Button type="submit" busy={noteBusy}>Add note</Button></form> : null}{selectedLog.notes.length ? <div className="stack-list">{selectedLog.notes.map((note) => <article key={note.id} className="timeline-card"><header><strong>{note.createdBy || 'Unknown author'}</strong><small>{formatDateTime(note.createdAt)}</small></header><p>{note.noteText}</p>{canEdit ? <Button variant="ghost" onClick={() => onDeleteNote(note.id)}>Remove note</Button> : null}</article>)}</div> : <EmptyState title="No notes yet" description="Use notes to capture breadcrumbs, hypotheses, and remediation updates." />}</Card>
        <Card title="Replay lab" subtitle={`${selectedLog.replays.length} attempts`}>{canEdit ? <form className="stack-form" onSubmit={onReplay}><Field label="Replay actor"><Input value={replayName} onChange={(event) => setReplayName(event.target.value)} placeholder={`${currentUser?.firstName} ${currentUser?.lastName}`} /></Field><Button type="submit" busy={replayBusy}>Replay stored request</Button></form> : null}{selectedLog.replays.length ? <div className="stack-list">{selectedLog.replays.map((replay) => <article key={replay.id} className="timeline-card"><header><div className="row-title"><strong>Replay #{replay.id}</strong><Pill tone={replay.success ? 'success' : 'danger'}>{replay.success ? 'Success' : 'Failed'}</Pill></div><small>{formatDateTime(replay.replayedAt)}</small></header><p>{replay.comparisonSummary || replay.comparison?.summary || 'Comparison summary unavailable.'}</p><div className="timeline-meta"><span>Actor: {replay.replayedBy || 'Unknown'}</span><span>Duration: {formatDuration(replay.durationMs)}</span><span>Replay status: {replay.responseStatus ?? 'n/a'}</span></div><CodePanel title="Replay response body" code={normalizeJson(replay.responseBody)} compact /><CodePanel title="Comparison notes" code={normalizeJson(replay.comparison?.diffNotes)} compact /></article>)}</div> : <EmptyState title="No replays yet" description="Launch a replay to compare the stored failure against the current downstream behavior." />}</Card>
      </div>
    </div>
  )
}

function CreateLogPage({ canEdit, createForm, setCreateForm, allTags, createBusy, onCreateLog }) {
  if (!canEdit) return <EmptyState title="Create access is limited" description="Sign in as a developer or admin to capture new request logs." />
  return (
    <div className="page-grid">
      <PageHeader eyebrow="Capture" title="Add a new failure capsule" description="This form mirrors the backend request-log create contract so you can seed realistic incidents from the client." />
      <form className="stack-form" onSubmit={onCreateLog}>
        <Card title="Identity" subtitle="High-signal fields for triage"><div className="grid two-up"><Field label="Request name"><Input value={createForm.requestName} onChange={(event) => setCreateForm((current) => ({ ...current, requestName: event.target.value }))} /></Field><Field label="Method"><Input value={createForm.method} onChange={(event) => setCreateForm((current) => ({ ...current, method: event.target.value.toUpperCase() }))} /></Field><Field label="Environment"><Input value={createForm.environment} onChange={(event) => setCreateForm((current) => ({ ...current, environment: event.target.value }))} /></Field><Field label="Source application"><Input value={createForm.sourceApplication} onChange={(event) => setCreateForm((current) => ({ ...current, sourceApplication: event.target.value }))} /></Field><Field label="Status"><Select value={createForm.status} onChange={(event) => setCreateForm((current) => ({ ...current, status: event.target.value }))} options={REQUEST_STATUS_OPTIONS} /></Field><Field label="Severity"><Select value={createForm.severity} onChange={(event) => setCreateForm((current) => ({ ...current, severity: event.target.value }))} options={SEVERITY_OPTIONS} /></Field><Field label="Response status"><Input type="number" value={createForm.responseStatus} onChange={(event) => setCreateForm((current) => ({ ...current, responseStatus: event.target.value }))} /></Field><Field label="Captured at"><Input type="datetime-local" value={createForm.capturedAt} onChange={(event) => setCreateForm((current) => ({ ...current, capturedAt: event.target.value }))} /></Field></div><Field label="Created by"><Input value={createForm.createdBy} onChange={(event) => setCreateForm((current) => ({ ...current, createdBy: event.target.value }))} /></Field></Card>
        <Card title="Transport" subtitle="URL and payload structure"><div className="grid two-up"><Field label="Base URL"><Input value={createForm.baseUrl} onChange={(event) => setCreateForm((current) => ({ ...current, baseUrl: event.target.value }))} /></Field><Field label="Endpoint path"><Input value={createForm.endpointPath} onChange={(event) => setCreateForm((current) => ({ ...current, endpointPath: event.target.value }))} /></Field><Field label="Full URL"><Input value={createForm.fullUrl} onChange={(event) => setCreateForm((current) => ({ ...current, fullUrl: event.target.value }))} /></Field><Field label="Content type"><Input value={createForm.contentType} onChange={(event) => setCreateForm((current) => ({ ...current, contentType: event.target.value }))} /></Field></div><div className="grid two-columns"><Field label="Request headers"><Textarea rows={7} value={createForm.requestHeaders} onChange={(event) => setCreateForm((current) => ({ ...current, requestHeaders: event.target.value }))} /></Field><Field label="Response headers"><Textarea rows={7} value={createForm.responseHeaders} onChange={(event) => setCreateForm((current) => ({ ...current, responseHeaders: event.target.value }))} /></Field><Field label="Query params"><Textarea rows={5} value={createForm.queryParams} onChange={(event) => setCreateForm((current) => ({ ...current, queryParams: event.target.value }))} /></Field><Field label="Path params"><Textarea rows={5} value={createForm.pathParams} onChange={(event) => setCreateForm((current) => ({ ...current, pathParams: event.target.value }))} /></Field><Field label="Request body"><Textarea rows={9} value={createForm.requestBody} onChange={(event) => setCreateForm((current) => ({ ...current, requestBody: event.target.value }))} /></Field><Field label="Response body"><Textarea rows={9} value={createForm.responseBody} onChange={(event) => setCreateForm((current) => ({ ...current, responseBody: event.target.value }))} /></Field></div><Field label="Error message"><Textarea rows={4} value={createForm.errorMessage} onChange={(event) => setCreateForm((current) => ({ ...current, errorMessage: event.target.value }))} /></Field></Card>
        <Card title="Tag links" subtitle="Pre-attach existing classifications"><div className="tag-selector">{allTags.length ? allTags.map((tag) => { const active = createForm.tagIds.includes(tag.id); return <button key={tag.id} className={`tag-toggle ${active ? 'is-active' : ''}`} type="button" onClick={() => setCreateForm((current) => ({ ...current, tagIds: active ? current.tagIds.filter((id) => id !== tag.id) : [...current.tagIds, tag.id] }))}><span style={{ background: tag.color }} />{tag.name}</button> }) : <EmptyState title="No tags available" description="Admins can create tags from the tag studio page." />}</div></Card>
        <Button type="submit" busy={createBusy}>Capture request log</Button>
      </form>
    </div>
  )
}

function TagsPage({ allTags, isAdmin, tagForm, setTagForm, tagsBusy, onCreateTag }) {
  return (
    <div className="page-grid">
      <PageHeader eyebrow="Tag studio" title="Reusable labels for issue classification" description="Tags are shared across request logs and feed the backend filtering endpoint." />
      <div className="content-grid two-columns">
        <Card title="Existing tags" subtitle={`${allTags.length} labels available`}>{allTags.length ? <div className="tag-catalog">{allTags.map((tag) => <article key={tag.id} className="tag-card"><header><span className="tag-swatch" style={{ background: tag.color }} /><strong>{tag.name}</strong></header><p>{tag.description || 'No description provided.'}</p></article>)}</div> : <EmptyState title="No tags yet" description="Create the first label to make filtering and categorization much faster." />}</Card>
        <Card title="Create tag" subtitle={isAdmin ? 'Admin-only endpoint' : 'Read-only for this account'}>{isAdmin ? <form className="stack-form" onSubmit={onCreateTag}><Field label="Name"><Input value={tagForm.name} onChange={(event) => setTagForm((current) => ({ ...current, name: event.target.value }))} /></Field><Field label="Color"><Input type="color" value={tagForm.color} onChange={(event) => setTagForm((current) => ({ ...current, color: event.target.value }))} /></Field><Field label="Description"><Textarea rows={4} value={tagForm.description} onChange={(event) => setTagForm((current) => ({ ...current, description: event.target.value }))} /></Field><Button type="submit" busy={tagsBusy}>Create tag</Button></form> : <EmptyState title="Admin access required" description="This backend only allows admins to create tags, so this page becomes a catalog for viewer and developer roles." />}</Card>
      </div>
    </div>
  )
}

function MetaLine({ label, value }) {
  return <div className="meta-line"><span>{label}</span><strong>{value}</strong></div>
}

function TagChip({ tag }) {
  return <div className="tag-chip"><span className="tag-swatch" style={{ background: tag.color }} /><div><strong>{tag.name}</strong><small>{tag.description || 'No description'}</small></div></div>
}

function parseHash(hashValue) {
  const sanitized = hashValue.replace(/^#/, '') || '/dashboard'
  const [path] = sanitized.split('?')
  const segments = path.split('/').filter(Boolean)
  if (!segments.length || segments[0] === 'dashboard') return { page: 'dashboard' }
  if (segments[0] === 'auth') return { page: 'auth' }
  if (segments[0] === 'logs' && segments[1]) return { page: 'log-detail', logId: Number(segments[1]) }
  if (segments[0] === 'logs') return { page: 'logs' }
  if (segments[0] === 'create') return { page: 'create' }
  if (segments[0] === 'tags') return { page: 'tags' }
  return { page: 'dashboard' }
}

function resolveTitle(route) {
  if (route.page === 'log-detail') return 'Request log detail'
  return NAV_ITEMS.find((item) => item.page === route.page)?.label || 'Replayly'
}

async function fetchCurrentUser(token) {
  return apiGet('/api/users/me', token)
}

async function fetchDashboard(token) {
  const [overview, statusSummary, severitySummary, endpointSummary] = await Promise.all([
    apiGet('/api/dashboard/overview', token),
    apiGet('/api/dashboard/status-summary', token),
    apiGet('/api/dashboard/severity-summary', token),
    apiGet('/api/dashboard/endpoints-summary', token),
  ])
  return { overview, statusSummary, severitySummary, endpointSummary }
}

async function fetchTags(token) {
  return apiGet('/api/tags', token)
}

async function fetchLogs(token, filters) {
  const searchParams = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value) searchParams.set(key, value)
  })
  const query = searchParams.toString()
  return apiGet(`/api/request-logs${query ? `?${query}` : ''}`, token)
}

async function fetchLogDetail(token, id) {
  return apiGet(`/api/request-logs/${id}`, token)
}

export default App
