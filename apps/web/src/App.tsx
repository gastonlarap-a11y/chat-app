import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AppLayout } from './app/AppLayout'
import { HomeLayout } from './app/HomeLayout'
import { ServerLayout } from './app/ServerLayout'
import { loadMe } from './features/auth/atoms'
import { LoginPage } from './features/auth/LoginPage'
import { RequireAuth } from './features/auth/RequireAuth'
import { ChatView } from './features/chat/ChatView'

export function App() {
  useEffect(() => {
    void loadMe()
  }, [])

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomeLayout />}>
            <Route
              index
              element={
                <section className="empty-pane" aria-label="No conversation selected">
                  <h2>Direct messages</h2>
                  <p>Pick a conversation, or click a member in any lobby to start one.</p>
                </section>
              }
            />
            <Route path="dms/:channelId" element={<ChatView kind="dm" />} />
          </Route>
          <Route path="servers/:serverId" element={<ServerLayout />}>
            <Route path="channels/:channelId" element={<ChatView kind="channel" />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
