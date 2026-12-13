import { useState } from 'react'

export default function Login({ onLogin, error, busy }) {
  const [name, setName] = useState('')
  return (
    <div className="center-screen">
      <div className="logo">
        TYPE<span>RUSH</span>
      </div>
      <p className="tagline">Race your friends. Your keyboard is the throttle.</p>
      <form
        className="card login-card"
        onSubmit={(e) => {
          e.preventDefault()
          onLogin(name)
        }}
      >
        <label htmlFor="name">Driver name</label>
        <input
          id="name"
          className="text-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Speedy"
          maxLength={16}
          autoFocus
        />
        {error && <p className="error">{error}</p>}
        <button className="btn primary big" disabled={busy || name.trim().length < 2}>
          Enter the garage
        </button>
        <p className="muted small">Use the same name next time to keep your money and cars.</p>
      </form>
    </div>
  )
}
