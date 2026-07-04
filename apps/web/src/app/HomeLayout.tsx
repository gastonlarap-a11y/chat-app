import { Outlet } from 'react-router'
import { UserBar } from '../features/auth/UserBar'
import { DmList } from '../features/dm/DmList'

export function HomeLayout() {
  return (
    <>
      <aside className="sidebar">
        <header className="sidebar-header">
          <h2>Direct messages</h2>
        </header>
        <DmList />
        <UserBar />
      </aside>
      <main className="main-pane">
        <Outlet />
      </main>
    </>
  )
}
