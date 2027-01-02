import { useEffect, useState } from 'react'
import Toast from '../components/Toast'
import {
  fetchProjectData,
  formatDate,
  formatMovementQuantityChange,
  formatMovementType,
  getStockOnHand,
} from '../lib/projectData'
import type { ProjectData } from '../lib/projectData'

const now = new Date()
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

function PublicDashboard() {
  const [data, setData] = useState<ProjectData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [movementDate, setMovementDate] = useState(today)
  const [attendanceDate, setAttendanceDate] = useState(today)

  useEffect(() => {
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
  }, [])

  const workersToday = data?.labour
    .filter((entry) => entry.attendance_date === today)
    .reduce((total, entry) => total + entry.worker_count, 0) ?? 0
  const movementsForSelectedDate = data?.movements.filter(
    (movement) => movement.movement_date === movementDate,
  ) ?? []
  const attendanceForSelectedDate = data?.labour.filter(
    (entry) => entry.attendance_date === attendanceDate,
  ) ?? []

  return (
    <div className="dashboard">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">SITE MANAGEMENT</p>
          <h1>Project progress, in the open.</h1>
          <p className="hero-description">
            Follow daily work, workforce attendance, and material stock on site.
          </p>
        </div>
        <div className="hero-mark" aria-hidden="true">
          <img src="/project-logo.png" alt="" />
        </div>
      </section>

      {error && (
        <div className="toast-stack">
          <Toast
            key={error}
            type="error"
            message={`Project data is not available. ${error} Check that the Supabase setup in supabase/schema.sql has been applied.`}
          />
        </div>
      )}

      {loading ? (
        <p className="loading-message">Loading the latest project records...</p>
      ) : data ? (
        <>
          <section className="metric-grid" aria-label="Project overview">
            <article className="metric-card">
              <span className="metric-label">Stock items</span>
              <strong>{data.materials.length}</strong>
              <span>materials tracked</span>
            </article>
            <article className="metric-card">
              <span className="metric-label">Workforce today</span>
              <strong>{workersToday}</strong>
              <span>workers recorded</span>
            </article>
            <article className="metric-card">
              <span className="metric-label">Work updates</span>
              <strong>{data.dailyLogs.length}</strong>
              <span>daily site records</span>
            </article>
          </section>

          <section className="content-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">INVENTORY</p>
                <h2>Materials on site</h2>
              </div>
              <span className="section-note">Remaining quantities</span>
            </div>
            {data.materials.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Material</th><th>Available</th><th>Stock level</th></tr>
                  </thead>
                  <tbody>
                    {data.materials.map((material) => {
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
                          <td>
                            <span className={`status-pill ${low ? 'status-low' : 'status-ok'}`}>
                              {low ? 'Low stock' : 'In stock'}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : <p className="empty-state">No materials have been added yet.</p>}
          </section>

          <section className="content-section">
            <div className="movement-history-header">
              <div>
                <p className="eyebrow">INVENTORY</p>
                <h2>Stock movement history</h2>
              </div>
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
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Date</th><th>Material</th><th>Movement</th><th>Quantity change</th><th>Counted stock</th><th>Notes</th></tr>
                  </thead>
                  <tbody>
                    {movementsForSelectedDate.map((movement) => {
                      const material = data.materials.find((item) => item.id === movement.material_id)
                      return (
                        <tr key={movement.id}>
                          <td>{formatDate(movement.movement_date)}</td>
                          <td>{material?.name ?? 'Unknown material'}</td>
                          <td>{formatMovementType(movement)}</td>
                          <td>{formatMovementQuantityChange(movement)} {material?.unit ?? ''}</td>
                          <td>
                            {typeof movement.counted_quantity !== 'number'
                              ? '—'
                              : `${movement.counted_quantity.toLocaleString()} ${material?.unit ?? ''}`}
                          </td>
                          <td>{movement.notes || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : <p className="empty-state">No stock movements recorded for {formatDate(movementDate)}.</p>}
          </section>

          <div className="two-column">
            <section className="content-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">SITE DIARY</p>
                  <h2>Recent work</h2>
                </div>
              </div>
              {data.dailyLogs.length ? (
                <div className="record-list">
                  {data.dailyLogs.slice(0, 5).map((log) => (
                    <article className="record-card" key={log.id}>
                      <time>{formatDate(log.work_date)}</time>
                      <p>{log.work_completed}</p>
                      {log.challenges && <small>{log.challenges}</small>}
                    </article>
                  ))}
                </div>
              ) : <p className="empty-state">Daily work updates will appear here.</p>}
            </section>

            <section className="content-section">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">PROJECT NEWS</p>
                  <h2>Updates</h2>
                </div>
              </div>
              {data.updates.length ? (
                <div className="record-list">
                  {data.updates.slice(0, 5).map((update) => (
                    <article className="record-card" key={update.id}>
                      <time>{formatDate(update.created_at.slice(0, 10))}</time>
                      <h3>{update.title}</h3>
                      <p>{update.content}</p>
                    </article>
                  ))}
                </div>
              ) : <p className="empty-state">There are no additional updates yet.</p>}
            </section>
          </div>

          <section className="content-section">
            <div className="movement-history-header">
              <div>
                <p className="eyebrow">PEOPLE ON SITE</p>
                <h2>Labour attendance</h2>
              </div>
              <label className="movement-date-filter">
                View date
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(event) => setAttendanceDate(event.target.value || today)}
                />
              </label>
            </div>
            {attendanceForSelectedDate.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Date</th><th>Trade</th><th>Workers</th><th>Hours</th></tr>
                  </thead>
                  <tbody>
                    {attendanceForSelectedDate.map((entry) => (
                      <tr key={entry.id}>
                        <td>{formatDate(entry.attendance_date)}</td>
                        <td>{entry.trade}</td>
                        <td>{entry.worker_count}</td>
                        <td>{entry.hours}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="empty-state">No labour attendance recorded for {formatDate(attendanceDate)}.</p>}
          </section>
        </>
      ) : null}
    </div>
  )
}

export default PublicDashboard