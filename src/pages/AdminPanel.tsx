import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../config/supabase'
import { fetchProjectData, formatDate, getStockOnHand } from '../lib/projectData'
import type { ProjectData } from '../lib/projectData'

type Props = {
  onClose: () => void
}

const today = new Date().toISOString().slice(0, 10)

function AdminPanel({ onClose }: Props) {
  const [session, setSession] = useState<Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']>(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [data, setData] = useState<ProjectData | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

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
    const openingStock = Number(form.get('opening_stock'))
    setSaving(true)
    setError('')
    setSuccess('')

    const { data: material, error: materialError } = await supabase
      .from('materials')
      .insert({
        name: String(form.get('name')).trim(),
        unit: String(form.get('unit')).trim(),
        reorder_level: Number(form.get('reorder_level')),
      })
      .select('id')
      .single()

    if (materialError) {
      setError(materialError.message)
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

  async function handleDeleteDailyLog(id: string) {
    if (!window.confirm('Delete this daily work log? This cannot be undone.')) return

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

  async function handleDeleteProjectUpdate(id: string) {
    if (!window.confirm('Remove this update from the public page? This cannot be undone.')) return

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

  async function handleSignOut() {
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) setError(signOutError.message)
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
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary" type="submit">Sign in</button>
          </form>
        ) : (
          <>
            <div className="admin-toolbar">
              <span>Signed in as {session.user.email}</span>
              <button className="button button-outline" onClick={handleSignOut}>Sign out</button>
            </div>
            {error && <div className="notice notice-error" role="alert">{error}</div>}
            {success && <div className="notice notice-success" role="status">{success}</div>}
            {loading && <p className="loading-message">Refreshing saved records...</p>}

            <div className="admin-grid">
              <form className="form-card" onSubmit={handleAddMaterial}>
                <h3>Add material</h3>
                <label>Material name<input name="name" required /></label>
                <div className="form-row">
                  <label>Unit<input name="unit" placeholder="bags, m³, pieces" required /></label>
                  <label>Low-stock alert at<input name="reorder_level" type="number" min="0" step="any" defaultValue="0" required /></label>
                </div>
                <label>Opening stock<input name="opening_stock" type="number" min="0" step="any" defaultValue="0" required /></label>
                <button className="button button-primary" disabled={saving}>Add material</button>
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
                    <thead><tr><th>Material</th><th>Remaining</th><th>Alert level</th></tr></thead>
                    <tbody>{data.materials.map((material) => (
                      <tr key={material.id}>
                        <td>{material.name}</td>
                        <td>{getStockOnHand(material.id, data.movements).toLocaleString()} {material.unit}</td>
                        <td>{material.reorder_level.toLocaleString()} {material.unit}</td>
                      </tr>
                    ))}</tbody>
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
          </>
        )}
      </section>
    </div>
  )
}

export default AdminPanel