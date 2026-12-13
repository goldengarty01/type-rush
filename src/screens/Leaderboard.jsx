import { useEffect, useState } from 'react'
import { NO_SERVER, request } from '../net.js'

export default function Leaderboard({ profile, onBack }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    request('leaderboard:get').then((res) => (res.error ? setError(res.error) : setData(res)))
  }, [])

  const weekOf = data && new Date(data.weekStart).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost" onClick={onBack}>
          ← Back
        </button>
        <h2>Weekly leaderboard</h2>
        <div />
      </div>
      <p className="muted">
        {weekOf ? `Week of ${weekOf} (resets every Monday). ` : ''}Ranked by money won, then wins, then best WPM. Only races with
        2+ players count.
        {NO_SERVER && ' Results are saved on this device, so the board shows the races you took part in.'}
      </p>
      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}
      {data && !data.rows.length && <div className="card empty">No races yet this week. Be the first on the board!</div>}
      {data && data.rows.length > 0 && (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Driver</th>
                <th>Won</th>
                <th>Wins</th>
                <th>Races</th>
                <th>Best WPM</th>
                <th>Avg WPM</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r, i) => (
                <tr key={r.key} className={r.key === profile.key ? 'me' : ''}>
                  <td className={`rank rank-${i + 1}`}>{i + 1}</td>
                  <td>{r.name}</td>
                  <td className="gold">${r.earnings}</td>
                  <td>{r.wins}</td>
                  <td>{r.races}</td>
                  <td>{r.bestWpm}</td>
                  <td>{r.avgWpm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
