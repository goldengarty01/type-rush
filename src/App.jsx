import { useCallback, useEffect, useState } from 'react'
import './App.css'
import { request, socket, syncClock } from './net.js'
import Garage from './screens/Garage.jsx'
import Home from './screens/Home.jsx'
import Leaderboard from './screens/Leaderboard.jsx'
import Lobby from './screens/Lobby.jsx'
import Login from './screens/Login.jsx'
import Practice from './screens/Practice.jsx'
import Race from './screens/Race.jsx'

const NAME_KEY = 'typerush:name'

export default function App() {
  const [connected, setConnected] = useState(socket.connected)
  const [profile, setProfile] = useState(null)
  const [room, setRoom] = useState(null)
  const [view, setView] = useState('home')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [practicing, setPracticing] = useState(false)
  const onRacing = useCallback((on) => setPracticing(on), [])

  useEffect(() => {
    const onConnect = async () => {
      setConnected(true)
      const saved = localStorage.getItem(NAME_KEY)
      if (saved) {
        const res = await request('profile:login', { name: saved })
        if (res.profile) setProfile(res.profile)
      }
    }
    const onDisconnect = () => {
      setConnected(false)
      setRoom((r) => {
        if (r) setError('Connection lost, so you left the room.')
        return null
      })
    }
    const onRoom = (state) => {
      syncClock(state.serverNow)
      setRoom(state)
    }
    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('room:state', onRoom)
    socket.on('profile', setProfile)
    const onClosed = (msg) => {
      setRoom(null)
      setError(msg)
    }
    socket.on('room:closed', onClosed)
    if (socket.connected) onConnect()
    return () => {
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('room:state', onRoom)
      socket.off('profile', setProfile)
      socket.off('room:closed', onClosed)
    }
  }, [])

  async function login(name) {
    setBusy(true)
    setError('')
    const res = await request('profile:login', { name })
    setBusy(false)
    if (res.error) return setError(res.error)
    localStorage.setItem(NAME_KEY, res.profile.name)
    setProfile(res.profile)
  }

  function logout() {
    socket.emit('room:leave')
    localStorage.removeItem(NAME_KEY)
    setRoom(null)
    setProfile(null)
  }

  async function enterRoom(event, data) {
    setBusy(true)
    setError('')
    const res = await request(event, data)
    setBusy(false)
    if (res.error) setError(res.error)
  }

  function leaveRoom() {
    socket.emit('room:leave')
    setRoom(null)
    setView('home')
  }

  let screen
  if (!profile) screen = <Login onLogin={login} error={error} busy={busy || !connected} />
  else if (room?.status === 'lobby') screen = <Lobby room={room} profile={profile} onProfile={setProfile} onLeave={leaveRoom} />
  else if (room) screen = <Race room={room} onLeave={leaveRoom} />
  else if (view === 'garage') screen = <Garage profile={profile} onProfile={setProfile} onBack={() => setView('home')} />
  else if (view === 'practice-levels' || view === 'practice-custom')
    screen = (
      <Practice
        profile={profile}
        onProfile={setProfile}
        mode={view === 'practice-custom' ? 'custom' : 'levels'}
        onMode={(m) => setView(`practice-${m}`)}
        onBack={() => setView('home')}
        onRacing={onRacing}
      />
    )
  else if (view === 'leaderboard') screen = <Leaderboard profile={profile} onBack={() => setView('home')} />
  else
    screen = (
      <Home
        profile={profile}
        busy={busy}
        error={error}
        onCreate={() => enterRoom('room:create')}
        onJoin={(code) => enterRoom('room:join', { code })}
        onNavigate={(v) => {
          setError('')
          setView(v)
        }}
        onLogout={logout}
      />
    )

  return (
    <>
      {profile && !room && !practicing && (
        <header className="topbar">
          <span className="logo tiny-logo">
            TYPE<span>RUSH</span>
          </span>
          <span className="money">${profile.money}</span>
        </header>
      )}
      {!connected && <div className="offline">Connecting to game server…</div>}
      {screen}
    </>
  )
}
