import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppLayout } from '@/components/layout/AppLayout'
import { ProtectedRoute, PublicOnlyRoute } from '@/components/layout/ProtectedRoute'
import { AuthProvider } from '@/lib/auth'
import { Dashboard } from '@/pages/Dashboard'
import { History } from '@/pages/History'
import { Login } from '@/pages/Login'
import { SessionDetail } from '@/pages/SessionDetail'
import { SessionNew } from '@/pages/SessionNew'
import { SongDetail } from '@/pages/SongDetail'
import { Signup } from '@/pages/Signup'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="/sessions/new" element={<SessionNew />} />
              <Route path="/sessions/:id" element={<SessionDetail />} />
              <Route path="/history" element={<History />} />
              {/* :songTitle は URL エンコードされた曲名。デコードは SongDetail 側で行う */}
              <Route path="/songs/:songTitle" element={<SongDetail />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
