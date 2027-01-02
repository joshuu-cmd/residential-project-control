import { useEffect, useState, type FormEvent } from 'react'
import Toast from '../components/Toast'
import { supabase } from '../config/supabase'
import { fetchProjectData, formatDate, getStockOnHand } from '../lib/projectData'
import type { ProjectData } from '../lib/projectData'

type Props = {
  onClose: () => void
}

type PendingConfirmation = {
  title: string
  message: string
  confirmLabel: string
  action: () => Promise<void>
}

type PrintSelection = {
  movements: boolean
  dailyLogs: boolean
  updates: boolean
  attendance: boolean
}

type PrintPeriod = 'day' | 'week' | 'month'

type Movement = ProjectData['movements'][number]

const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

function getPrintDateRange(date: string, period: PrintPeriod): { start: string; end: string } {
  const selectedDate = new Date(`${date}T00:00:00Z`)
  const start = new Date(selectedDate)
  const end = new Date(selectedDate)

  if (period === 'week') {
    const daysFromMonday = (selectedDate.getUTCDay() + 6) % 7
    start.setUTCDate(selectedDate.getUTCDate() - daysFromMonday)
    end.setUTCDate(start.getUTCDate() + 6)
  } else if (period === 'month') {
    start.setUTCDate(1)
    end.setUTCMonth(selectedDate.getUTCMonth() + 1, 0)
  }

  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  }
}

function movementLabel(movement: Movement): string {
  if (movement.movement_type === 'received') return 'Received'
  if (movement.movement_type === 'used') return 'Used'
  return 'Stock count adjustment'
}

function movementQuantityChange(movement: Movement): string {
  if (movement.movement_type === 'used') return `-${movement.quantity.toLocaleString()}`
  if (movement.quantity > 0) return `+${movement.quantity.toLocaleString()}`
  return movement.quantity.toLocaleString()
}

function AdminPanel({ onClose }: Props) {
  const [session, setSession] = useState<Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [movementDate, setMovementDate] = useState(today)
  const [printDate, setPrintDate] = useState(today)
  const [printPeriod, setPrintPeriod] = useState<PrintPeriod>('day')
  const [printMaterialId, setPrintMaterialId] = useState('all')
  const [printSelection, setPrintSelection] = useState<PrintSelection>({
    movements: true,
    dailyLogs: true,
    updates: true,
    attendance: true,
  })
  const [data, setData] = useState<ProjectData | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null)
  const printDateRange = getPrintDateRange(printDate, printPeriod)
  const printDateLabel = printDateRange.start === printDateRange.end
    ? formatDate(printDateRange.start)
    : `${formatDate(printDateRange.start)} - ${formatDate(printDateRange.end)}`
  const movementsForSelectedDate = data?.movements.filter(
    (movement) => movement.movement_date === movementDate,
  ) ?? []
  const movementsThroughPrintDate = data?.movements.filter(
    (movement) => movement.movement_date <= printDateRange.end,
  ) ?? []
  const stockForPrint = data?.materials
    .filter((material) => printMaterialId === 'all' || material.id === printMaterialId)
    .map((material) => ({
      material,
      remaining: getStockOnHand(material.id, movementsThroughPrintDate),
    })) ?? []
  const movementsForPrint = data?.movements.filter((movement) =>
    printSelection.movements &&
    movement.movement_date >= printDateRange.start &&
    movement.movement_date <= printDateRange.end &&
    (printMaterialId === 'all' || movement.material_id === printMaterialId),
  ) ?? []
  const dailyLogsForPrint = data?.dailyLogs.filter(
    (log) => printSelection.dailyLogs && log.work_date >= printDateRange.start && log.work_date <= printDateRange.end,
  ) ?? []
  const updatesForPrint = data?.updates.filter(
    (update) => printSelection.updates && update.created_at.slice(0, 10) >= printDateRange.start && update.created_at.slice(0, 10) <= printDateRange.end,
  ) ?? []
  const attendanceForPrint = data?.labour.filter(
    (entry) => printSelection.attendance && entry.attendance_date >= printDateRange.start && entry.attendance_date <= printDateRange.end,
  ) ?? []

  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousRootOverflow
    }
  }, [])

  useEffect(() => {
    let active = true
    supabase.auth.getSession().then(({ data: authData, error: authError }) => {
      if (!active) return
      if (authError) setError(authError.message)
      setSession(authData.session)
      setAuthLoading(false)
    })
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
      setError('')
    })

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  async function refreshData() {
    setLoading(true)
    setError('')
    try {
      setData(await fetchProjectData())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load project data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!session) return

    let active = true
    fetchProjectData()
      .then((projectData) => {
        if (active) setData(projectData)
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load project data.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [session])

  async function handleSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    })
    if (signInError) setError(signInError.message)
  }

  async function handleAddMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const name = String(form.get('name')).trim()
    const openingStock = Number(form.get('opening_stock'))
    if (!name) {
      setError('Enter a material name.')
      setSuccess('')
      return
    }

    const normalizedName = name.toLowerCase()
    if (data?.materials.some((material) => material.name.trim().toLowerCase() === normalizedName)) {
      setError(`A material named "${name}" already exists.`)
      setSuccess('')
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')

    const { data: material, error: materialError } = await supabase
      .from('materials')
      .insert({
        name,
        unit: String(form.get('unit')).trim(),
        reorder_level: Number(form.get('reorder_level')),
      })
      .select('id')
      .single()

    if (materialError) {
      setError(
        materialError.code === '23505'
          ? `A material named "${name}" already exists.`
          : materialError.message,
      )
    } else {
      let movementError: string | null = null
      if (openingStock > 0) {
        const { error: stockError } = await supabase.from('stock_movements').insert({
          material_id: material.id,
          movement_type: 'received',
          quantity: openingStock,
          movement_date: today,
          notes: 'Opening stock',
        })
        if (stockError) movementError = stockError.message
      }
      formElement.reset()
      if (movementError) {
        setError(`Material was added, but its opening stock was not recorded: ${movementError}`)
      } else {
        setSuccess('Material and opening stock saved.')
      }
      await refreshData()
    }
    setSaving(false)
  }

  async function handleStockMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const materialId = String(form.get('material_id'))
    const movementType = String(form.get('movement_type')) as 'received' | 'used'
    const quantity = Number(form.get('quantity'))
    const material = data?.materials.find((item) => item.id === materialId)
    const available = data ? getStockOnHand(materialId, data.movements) : 0

    if (!material) {
      setError('Choose a material before recording stock.')
      return
    }
    if (movementType === 'used' && quantity > available) {
      setError(`Only ${available} ${material.unit} of ${material.name} are currently available.`)
      return
    }

    setSaving(true)
    setError('')
    setSuccess('')
    const { error: saveError } = await supabase.from('stock_movements').insert({
      material_id: materialId,
      movement_type: movementType,
      quantity,
      movement_date: String(form.get('movement_date')),
      notes: String(form.get('notes')).trim() || null,
    })
    if (saveError) {
      setError(saveError.message)
    } else {
      formElement.reset()
      setSuccess(movementType === 'used' ? 'Stock usage recorded.' : 'Stock received recorded.')
      await refreshData()
    }
    setSaving(false)
  }

  async function handleStockCount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const materialId = String(form.get('material_id'))
    const countedQuantity = Number(form.get('counted_quantity'))
    const material = data?.materials.find((item) => item.id === materialId)

    if (!material || !data) {
      setError('Choose a material before recording a stock count.')
      return
    }
    if (!Number.isFinite(countedQuantity) || countedQuantity < 0) {
      setError('Enter a valid physical stock count of zero or more.')
      return
    }

    const currentQuantity = getStockOnHand(materialId, data.movements)
    const adjustment = countedQuantity - currentQuantity
    setSaving(true)
    setError('')
    setSuccess('')
    const { error: saveError } = await supabase.from('stock_movements').insert({
      material_id: materialId,
      movement_type: 'adjustment',
      quantity: adjustment,
      counted_quantity: countedQuantity,
      movement_date: String(form.get('count_date')),
      notes: String(form.get('count_notes')).trim(),
    })
    if (saveError) {
      setError(saveError.message)
    } else {
      formElement.reset()
      setSuccess(
        adjustment === 0
          ? `Count verified: ${countedQuantity} ${material.unit}.`
          : `Stock count saved; balance adjusted by ${adjustment > 0 ? '+' : ''}${adjustment} ${material.unit}.`,
      )
      await refreshData()
    }
    setSaving(false)
  }

  async function handleDailyLog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setSaving(true)
    setError('')
    setSuccess('')
    const { error: saveError } = await supabase.from('daily_logs').insert({
      work_date: String(form.get('work_date')),
      work_completed: String(form.get('work_completed')).trim(),
      challenges: String(form.get('challenges')).trim() || null,
    })
    if (saveError) {
      setError(saveError.message)
    } else {
      formElement.reset()
      setSuccess('Daily work log saved.')
      await refreshData()
    }
    setSaving(false)
  }

  async function handleLabour(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setSaving(true)
    setError('')
    setSuccess('')
    const { error: saveError } = await supabase.from('labour_attendance').insert({
      attendance_date: String(form.get('attendance_date')),
      trade: String(form.get('trade')).trim(),
      worker_count: Number(form.get('worker_count')),
      hours: Number(form.get('hours')),
      notes: String(form.get('notes')).trim() || null,
    })
    if (saveError) {
      setError(saveError.message)
    } else {
      formElement.reset()
      setSuccess('Labour attendance saved.')
      await refreshData()
    }
    setSaving(false)
  }

  async function handleProjectUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    setSaving(true)
    setError('')
    setSuccess('')
    const { error: saveError } = await supabase.from('project_updates').insert({
      title: String(form.get('title')).trim(),
      content: String(form.get('content')).trim(),
    })
    if (saveError) {
      setError(saveError.message)
    } else {
      formElement.reset()
      setSuccess('Public project update published.')
      await refreshData()
    }
    setSaving(false)
  }

  async function deleteDailyLog(id: string) {
    setSaving(true)
    setError('')
    setSuccess('')
    const { error: deleteError } = await supabase.from('daily_logs').delete().eq('id', id)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      setSuccess('Daily work log deleted.')
      await refreshData()
    }
    setSaving(false)
  }

  function handleDeleteDailyLog(id: string) {
    setConfirmation({
      title: 'Delete daily work log?',
      message: 'This will permanently delete the log from the admin and public pages.',
      confirmLabel: 'Delete log',
      action: () => deleteDailyLog(id),
    })
  }

  async function deleteProjectUpdate(id: string) {
    setSaving(true)
    setError('')
    setSuccess('')
    const { error: deleteError } = await supabase.from('project_updates').delete().eq('id', id)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      setSuccess('Public update deleted.')
      await refreshData()
    }
    setSaving(false)
  }

  function handleDeleteProjectUpdate(id: string) {
    setConfirmation({
      title: 'Delete published update?',
      message: 'This will permanently remove the update from the public page.',
      confirmLabel: 'Delete update',
      action: () => deleteProjectUpdate(id),
    })
  }

  async function deleteMaterial(id: string) {
    setSaving(true)
    setError('')
    setSuccess('')
    const { error: deleteError } = await supabase.from('materials').delete().eq('id', id)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      setSuccess('Material and its stock movement history deleted.')
      await refreshData()
    }
    setSaving(false)
  }

  function handleDeleteMaterial(material: ProjectData['materials'][number]) {
    setConfirmation({
      title: 'Permanently delete material?',
      message: `This will delete ${material.name} and permanently erase all its stock movements and stock-count history. This cannot be undone.`,
      confirmLabel: 'Delete material',
      action: () => deleteMaterial(material.id),
    })
  }

  async function resetMaterialStock(materialId: string) {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const latestData = await fetchProjectData()
      setData(latestData)
      const material = latestData.materials.find((item) => item.id === materialId)
      if (!material) throw new Error('That material no longer exists.')

      const currentQuantity = getStockOnHand(materialId, latestData.movements)
      const { error: saveError } = await supabase.from('stock_movements').insert({
        material_id: materialId,
        movement_type: 'adjustment',
        quantity: -currentQuantity,
        counted_quantity: 0,
        movement_date: today,
        notes: 'Admin reset stock to zero',
      })
      if (saveError) throw new Error(saveError.message)

      setSuccess(`${material.name} stock reset to zero. Movement history was preserved.`)
      await refreshData()
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Unable to reset stock.')
    } finally {
      setSaving(false)
    }
  }

  function handleResetMaterial(material: ProjectData['materials'][number]) {
    const currentQuantity = data ? getStockOnHand(material.id, data.movements) : 0
    setConfirmation({
      title: 'Reset material stock to zero?',
      message: `This will change ${material.name} from ${currentQuantity.toLocaleString()} ${material.unit} to zero. A stock adjustment will be added; earlier movement history will remain.`,
      confirmLabel: 'Reset stock',
      action: () => resetMaterialStock(material.id),
    })
  }

  async function confirmPendingAction() {
    if (!confirmation) return
    const { action } = confirmation
    setConfirmation(null)
    await action()
  }

  async function handleSignOut() {
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
  }

  function handlePrint() {
    if (!Object.values(printSelection).some(Boolean)) {
      setError('Select at least one activity type to print.')
      return
    }
    window.print()
  }

  return (
    <div className="admin-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="admin-panel" role="dialog" aria-modal="true" aria-labelledby="admin-title">
        <div className="admin-topbar">
          <div>
            <p className="eyebrow">SITE MANAGEMENT</p>
            <h2 id="admin-title">Admin workspace</h2>
          </div>
          <button className="button button-outline" onClick={onClose}>Close</button>
        </div>

        {authLoading ? <p className="loading-message">Checking admin access...</p> : !session ? (
          <form className="form-card sign-in-card" onSubmit={handleSignIn}>
            <h3>Sign in to manage the project</h3>
            <p>Use an admin account created in your Supabase project.</p>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            <button className="button button-primary" type="submit">Sign in</button>
          </form>
        ) : (
          <>
            <div className="admin-toolbar">
              <span>Signed in as {session.user.email}</span>
              <button className="button button-outline" onClick={handleSignOut}>Sign out</button>
            </div>
            {loading && <p className="loading-message">Refreshing saved records...</p>}

            <section className="admin-records print-controls">
              <div className="print-controls-header">
                <div>
                  <h3>Print site activities</h3>
                  <p>Select a day, week, or month and the activity types to include.</p>
                </div>
                <button className="button button-primary" type="button" disabled={!data || loading} onClick={handlePrint}>
                  Print selected activities
                </button>
              </div>
              <div className="print-options">
                <div className="print-period-control" role="group" aria-label="Activity period">
                  {(['day', 'week', 'month'] as const).map((period) => (
                    <button
                      className={`print-period-button${printPeriod === period ? ' is-active' : ''}`}
                      key={period}
                      type="button"
                      aria-pressed={printPeriod === period}
                      onClick={() => setPrintPeriod(period)}
                    >
                      {period[0].toUpperCase() + period.slice(1)}
                    </button>
                  ))}
                </div>
                <label className="print-date-control">
                  {printPeriod === 'day' ? 'Activity date' : 'Date in period'}
                  <input
                    type="date"
                    value={printDate}
                    onChange={(event) => setPrintDate(event.target.value || today)}
                  />
                </label>
                <label className="print-date-control">
                  Material
                  <select
                    value={printMaterialId}
                    onChange={(event) => setPrintMaterialId(event.target.value)}
                    disabled={!printSelection.movements}
                  >
                    <option value="all">All materials</option>
                    {data?.materials.map((material) => (
                      <option key={material.id} value={material.id}>{material.name}</option>
                    ))}
                  </select>
                </label>
                <div className="print-activity-options">
                  <label>
                    <input
                      type="checkbox"
                      checked={Object.values(printSelection).every(Boolean)}
                      onChange={(event) => {
                        const checked = event.target.checked
                        setPrintSelection({
                          movements: checked,
                          dailyLogs: checked,
                          updates: checked,
                          attendance: checked,
                        })
                      }}
                    />
                    All activities
                  </label>
                  <label>
                    <input type="checkbox" checked={printSelection.movements} onChange={(event) => setPrintSelection((selection) => ({ ...selection, movements: event.target.checked }))} />
                    Stock movements
                  </label>
                  <label>
                    <input type="checkbox" checked={printSelection.dailyLogs} onChange={(event) => setPrintSelection((selection) => ({ ...selection, dailyLogs: event.target.checked }))} />
                    Daily logs
                  </label>
                  <label>
                    <input type="checkbox" checked={printSelection.updates} onChange={(event) => setPrintSelection((selection) => ({ ...selection, updates: event.target.checked }))} />
                    Published updates
                  </label>
                  <label>
                    <input type="checkbox" checked={printSelection.attendance} onChange={(event) => setPrintSelection((selection) => ({ ...selection, attendance: event.target.checked }))} />
                    Labour attendance
                  </label>
                </div>
              </div>
            </section>

            <section className="print-sheet">
              <header className="print-report-header">
                <p>Residential Project Control</p>
                <h1>{printPeriod === 'day' ? 'Daily' : printPeriod === 'week' ? 'Weekly' : 'Monthly'} site activity report</h1>
                <p>Activity period: {printDateLabel}</p>
              </header>

              {printSelection.movements && (
                <section>
                  <h2>Stock movements{printMaterialId === 'all' ? '' : ` — ${data?.materials.find((material) => material.id === printMaterialId)?.name ?? ''}`}</h2>
                  <section className="print-stock-summary">
                    <h3>Remaining stock at end of period</h3>
                    {stockForPrint.length ? (
                      <table>
                        <thead><tr><th>Material</th><th>Remaining</th><th>Reorder level</th></tr></thead>
                        <tbody>{stockForPrint.map(({ material, remaining }) => (
                          <tr key={material.id}>
                            <td>{material.name}</td>
                            <td>
                              <span className={remaining <= material.reorder_level ? 'stock-quantity-alert' : undefined}>
                                {remaining.toLocaleString()} {material.unit}
                              </span>
                            </td>
                            <td>{material.reorder_level.toLocaleString()} {material.unit}</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    ) : <p>No material stock is available for this report.</p>}
                  </section>
                  {movementsForPrint.length ? (
                    <table>
                      <thead><tr><th>Date</th><th>Material</th><th>Movement</th><th>Quantity change</th><th>Counted stock</th><th>Notes</th></tr></thead>
                      <tbody>{movementsForPrint.map((movement) => {
                        const material = data?.materials.find((item) => item.id === movement.material_id)
                        return (
                          <tr key={movement.id}>
                            <td>{formatDate(movement.movement_date)}</td>
                            <td>{material?.name ?? 'Unknown material'}</td>
                            <td>{movementLabel(movement)}</td>
                            <td>{movementQuantityChange(movement)} {material?.unit ?? ''}</td>
                            <td>{typeof movement.counted_quantity !== 'number' ? '—' : `${movement.counted_quantity.toLocaleString()} ${material?.unit ?? ''}`}</td>
                            <td>{movement.notes || '—'}</td>
                          </tr>
                        )
                      })}</tbody>
                    </table>
                  ) : <p>No stock movements recorded for this selection.</p>}
                </section>
              )}

              {printSelection.dailyLogs && (
                <section>
                  <h2>Daily work logs</h2>
                  {dailyLogsForPrint.length ? (
                    <table>
                      <thead><tr><th>Date</th><th>Work completed</th><th>Challenges / notes</th></tr></thead>
                      <tbody>{dailyLogsForPrint.map((log) => (
                        <tr key={log.id}><td>{formatDate(log.work_date)}</td><td>{log.work_completed}</td><td>{log.challenges || '—'}</td></tr>
                      ))}</tbody>
                    </table>
                  ) : <p>No daily logs recorded for this period.</p>}
                </section>
              )}

              {printSelection.updates && (
                <section>
                  <h2>Published updates</h2>
                  {updatesForPrint.length ? (
                    <table>
                      <thead><tr><th>Date</th><th>Update</th><th>Information</th></tr></thead>
                      <tbody>{updatesForPrint.map((update) => (
                        <tr key={update.id}><td>{formatDate(update.created_at.slice(0, 10))}</td><td>{update.title}</td><td>{update.content}</td></tr>
                      ))}</tbody>
                    </table>
                  ) : <p>No published updates recorded for this period.</p>}
                </section>
              )}

              {printSelection.attendance && (
                <section>
                  <h2>Labour attendance</h2>
                  {attendanceForPrint.length ? (
                    <table>
                      <thead><tr><th>Date</th><th>Trade / crew</th><th>Workers</th><th>Hours per worker</th><th>Notes</th></tr></thead>
                      <tbody>{attendanceForPrint.map((entry) => (
                        <tr key={entry.id}>
                          <td>{formatDate(entry.attendance_date)}</td>
                          <td>{entry.trade}</td>
                          <td>{entry.worker_count}</td>
                          <td>{entry.hours}</td>
                          <td>{entry.notes || '—'}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  ) : <p>No attendance recorded for this period.</p>}
                </section>
              )}
            </section>

            <div className="admin-grid">
              <form className="form-card" onSubmit={handleAddMaterial}>
                <h3>Add material</h3>
                <label>Material name<input name="name" required /></label>
                <div className="form-row">
                  <label>Unit<input name="unit" placeholder="bags, m³, pieces" required /></label>
                  <label>Low-stock alert at<input name="reorder_level" type="number" min="0" step="any" defaultValue="0" required /></label>
                </div>
                <label>Opening stock<input name="opening_stock" type="number" min="0" step="any" defaultValue="0" required /></label>
                <button className="button button-primary" disabled={saving || loading || !data}>Add material</button>
              </form>

              <form className="form-card" onSubmit={handleStockMovement}>
                <h3>Record stock movement</h3>
                <label>Material
                  <select name="material_id" required defaultValue="">
                    <option value="" disabled>Select material</option>
                    {data?.materials.map((material) => (
                      <option key={material.id} value={material.id}>{material.name} ({material.unit})</option>
                    ))}
                  </select>
                </label>
                <div className="form-row">
                  <label>Movement
                    <select name="movement_type" defaultValue="used">
                      <option value="used">Used on site</option>
                      <option value="received">Stock received</option>
                    </select>
                  </label>
                  <label>Quantity<input name="quantity" type="number" min="0.01" step="any" required /></label>
                </div>
                <label>Date<input name="movement_date" type="date" defaultValue={today} required /></label>
                <label>Notes<input name="notes" /></label>
                <button className="button button-primary" disabled={saving || !data?.materials.length}>Save movement</button>
              </form>

              <form className="form-card" onSubmit={handleStockCount}>
                <h3>Reconcile physical stock</h3>
                <p>Enter the amount counted on site. The difference is recorded as an adjustment; earlier movements stay in the history.</p>
                <label>Material
                  <select name="material_id" required defaultValue="">
                    <option value="" disabled>Select material</option>
                    {data?.materials.map((material) => (
                      <option key={material.id} value={material.id}>
                        {material.name} — {getStockOnHand(material.id, data.movements).toLocaleString()} {material.unit} on record
                      </option>
                    ))}
                  </select>
                </label>
                <label>Physical quantity counted<input name="counted_quantity" type="number" min="0" step="any" required /></label>
                <label>Count date<input name="count_date" type="date" defaultValue={today} required /></label>
                <label>Reason / notes<input name="count_notes" required /></label>
                <button className="button button-primary" disabled={saving || !data?.materials.length}>Save stock count</button>
              </form>

              <form className="form-card" onSubmit={handleDailyLog}>
                <h3>Daily work log</h3>
                <label>Date<input name="work_date" type="date" defaultValue={today} required /></label>
                <label>Work completed<textarea name="work_completed" rows={3} required /></label>
                <label>Challenges or notes<textarea name="challenges" rows={2} /></label>
                <button className="button button-primary" disabled={saving}>Save daily log</button>
              </form>

              <form className="form-card" onSubmit={handleLabour}>
                <h3>Labour attendance</h3>
                <label>Date<input name="attendance_date" type="date" defaultValue={today} required /></label>
                <label>Trade or crew<input name="trade" placeholder="Masonry, plumbing..." required /></label>
                <div className="form-row">
                  <label>Workers<input name="worker_count" type="number" min="1" step="1" required /></label>
                  <label>Hours per worker<input name="hours" type="number" min="0" step="0.5" defaultValue="8" required /></label>
                </div>
                <label>Notes<input name="notes" /></label>
                <button className="button button-primary" disabled={saving}>Save attendance</button>
              </form>

              <form className="form-card form-card-wide" onSubmit={handleProjectUpdate}>
                <h3>Publish public information</h3>
                <label>Headline<input name="title" required /></label>
                <label>Information<textarea name="content" rows={3} required /></label>
                <button className="button button-primary" disabled={saving}>Publish update</button>
              </form>
            </div>

            <section className="admin-records">
              <h3>Current stock</h3>
              {data?.materials.length ? (
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Material</th><th>Remaining</th><th>Alert level</th><th>Actions</th></tr></thead>
                    <tbody>{data.materials.map((material) => {
                      const remaining = getStockOnHand(material.id, data.movements)
                      const low = remaining <= material.reorder_level
                      return (
                        <tr key={material.id}>
                          <td>{material.name}</td>
                          <td>
                            <span className={low ? 'stock-quantity-alert' : undefined}>
                              {remaining.toLocaleString()} {material.unit}
                            </span>
                          </td>
                          <td>{material.reorder_level.toLocaleString()} {material.unit}</td>
                          <td>
                            <div className="stock-row-actions">
                              <button
                                className="button button-danger"
                                type="button"
                                disabled={saving}
                                aria-label={`Reset ${material.name} stock to zero`}
                                onClick={() => handleResetMaterial(material)}
                              >
                                Reset
                              </button>
                              <button
                                className="button button-danger"
                                type="button"
                                disabled={saving}
                                aria-label={`Delete ${material.name} and its stock movement history`}
                                onClick={() => handleDeleteMaterial(material)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}</tbody>
                  </table>
                </div>
              ) : <p className="empty-state">Add a material to start tracking stock.</p>}
            </section>

            <section className="admin-records">
              <h3>Daily logs</h3>
              {data?.dailyLogs.length ? (
                <div className="record-list">
                  {data.dailyLogs.map((log) => (
                    <article className="record-card" key={log.id}>
                      <div className="record-card-header">
                        <time>{formatDate(log.work_date)}</time>
                        <button
                          className="button button-danger"
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDeleteDailyLog(log.id)}
                        >
                          Delete
                        </button>
                      </div>
                      <p>{log.work_completed}</p>
                      {log.challenges && <small>{log.challenges}</small>}
                    </article>
                  ))}
                </div>
              ) : <p className="empty-state">No daily work logs have been added.</p>}
            </section>

            <section className="admin-records">
              <h3>Published updates</h3>
              {data?.updates.length ? (
                <div className="record-list">
                  {data.updates.map((update) => (
                    <article className="record-card" key={update.id}>
                      <div className="record-card-header">
                        <time>{formatDate(update.created_at.slice(0, 10))}</time>
                        <button
                          className="button button-danger"
                          type="button"
                          disabled={saving}
                          onClick={() => void handleDeleteProjectUpdate(update.id)}
                        >
                          Delete
                        </button>
                      </div>
                      <h3>{update.title}</h3>
                      <p>{update.content}</p>
                    </article>
                  ))}
                </div>
              ) : <p className="empty-state">No public updates have been published.</p>}
            </section>

            <section className="admin-records">
              <div className="movement-history-header">
                <h3>Stock movement history</h3>
                <label className="movement-date-filter">
                  View date
                  <input
                    type="date"
                    value={movementDate}
                    onChange={(event) => setMovementDate(event.target.value || today)}
                  />
                </label>
              </div>
              {movementsForSelectedDate.length ? (
                <div className="table-wrap movement-history-table-wrap">
                  <table>
                    <thead>
                      <tr><th>Date</th><th>Material</th><th>Movement</th><th>Quantity change</th><th>Counted stock</th><th>Notes</th></tr>
                    </thead>
                    <tbody>
                      {movementsForSelectedDate.map((movement) => {
                        const material = data?.materials.find((item) => item.id === movement.material_id)
                        return (
                          <tr key={movement.id}>
                            <td>{formatDate(movement.movement_date)}</td>
                            <td>{material?.name ?? 'Unknown material'}</td>
                            <td>{movementLabel(movement)}</td>
                            <td>{movementQuantityChange(movement)} {material?.unit ?? ''}</td>
                            <td>{typeof movement.counted_quantity !== 'number' ? '—' : `${movement.counted_quantity.toLocaleString()} ${material?.unit ?? ''}`}</td>
                            <td>{movement.notes || '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p className="empty-state">No stock movements recorded for {formatDate(movementDate)}.</p>}
            </section>
          </>
        )}
      </section>
      {(error || success) && (
        <div className="toast-stack">
          {error && <Toast key={`error:${error}`} type="error" message={error} />}
          {success && <Toast key={`success:${success}`} type="success" message={success} />}
        </div>
      )}
      {confirmation && (
        <div className="confirm-backdrop">
          <section
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-message"
          >
            <p className="eyebrow">PLEASE CONFIRM</p>
            <h2 id="confirm-title">{confirmation.title}</h2>
            <p id="confirm-message">{confirmation.message}</p>
            <div className="confirm-actions">
              <button
                className="button button-outline"
                type="button"
                onClick={() => setConfirmation(null)}
              >
                Cancel
              </button>
              <button
                className="button button-danger-confirm"
                type="button"
                disabled={saving}
                onClick={() => void confirmPendingAction()}
              >
                {confirmation.confirmLabel}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

export default AdminPanel