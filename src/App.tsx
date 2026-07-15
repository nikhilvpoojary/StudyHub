import { lazy, Suspense } from 'react'
import { Toaster } from 'react-hot-toast'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { AdminLayout } from './layouts/AdminLayout'
import { ProtectedRoute } from './routes/ProtectedRoute'

// Lazy loaded page components to optimize bundle size and FCP/LCP
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })))
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })))
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })))
const RegistrationFormPage = lazy(() => import('./pages/RegistrationFormPage').then((m) => ({ default: m.RegistrationFormPage })))
const ApprovalWaitingPage = lazy(() => import('./pages/ApprovalWaitingPage').then((m) => ({ default: m.ApprovalWaitingPage })))
const CompleteProfilePage = lazy(() => import('./pages/CompleteProfilePage').then((m) => ({ default: m.CompleteProfilePage })))
const DashboardPage = lazy(() => import('./pages/admin/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const SchoolApprovalPage = lazy(() => import('./pages/admin/SchoolApprovalPage').then((m) => ({ default: m.SchoolApprovalPage })))
const ApprovedSchoolsPage = lazy(() => import('./pages/admin/ApprovedSchoolsPage').then((m) => ({ default: m.ApprovedSchoolsPage })))
const AnalyticsPage = lazy(() => import('./pages/admin/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })))
const RoleDashboardPage = lazy(() => import('./pages/RoleDashboardPage').then((m) => ({ default: m.RoleDashboardPage })))

const ScreenLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-background animate-fade-in">
    <div className="spinner" aria-label="Loading page..." />
  </div>
)

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<ScreenLoader />}>
            <Routes>
              <Route element={<LandingPage />} path="/" />
              <Route element={<AdminLoginPage />} path="/login" />
              <Route element={<Navigate replace to="/login" />} path="/admin/login" />
              <Route element={<RegisterPage />} path="/register" />
              <Route element={<RegistrationFormPage />} path="/register/:type" />
              <Route element={<ApprovalWaitingPage />} path="/approval-waiting/:schoolId" />
              <Route element={<CompleteProfilePage />} path="/complete-profile" />
              <Route element={<ProtectedRoute allowedRoles={['websiteAdmin']} />}>
                <Route element={<AdminLayout />}>
                  <Route
                    element={<Navigate replace to="/admin/dashboard" />}
                    path="/admin"
                  />
                  <Route element={<DashboardPage />} path="/admin/dashboard" />
                  <Route
                    element={<SchoolApprovalPage />}
                    path="/admin/approval-requests"
                  />
                  <Route
                    element={<ApprovedSchoolsPage />}
                    path="/admin/approved-schools"
                  />
                  <Route element={<AnalyticsPage />} path="/admin/analytics" />
                </Route>
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['school']} />}>
                <Route
                  element={<RoleDashboardPage role="school" />}
                  path="/school/dashboard"
                />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['teacher']} />}>
                <Route
                  element={<RoleDashboardPage role="teacher" />}
                  path="/teacher/dashboard"
                />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['student']} />}>
                <Route
                  element={<RoleDashboardPage role="student" />}
                  path="/student/dashboard"
                />
              </Route>
              <Route element={<Navigate replace to="/" />} path="*" />
            </Routes>
          </Suspense>
          <Toaster position="top-right" />
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}

export default App
