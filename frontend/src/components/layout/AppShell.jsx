import { Outlet } from 'react-router-dom'

const AppShell = () => {
  return (
    <div className="min-h-screen bg-canvas-soft text-ink">
      <main className="min-h-screen" aria-label="Capacity Connect application">
        <Outlet />
      </main>
    </div>
  )
}

export default AppShell
