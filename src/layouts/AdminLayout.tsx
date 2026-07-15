import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { signOut } from 'firebase/auth'
import toast from 'react-hot-toast'
import { auth } from '../firebase/firebase'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../contexts/ThemeContext'
import '../App.css'

export function AdminLayout() {
  const { userProfile } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  
  const currentDateTime = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date())

  const handleLogout = async () => {
    setIsMobileMenuOpen(false)
    await signOut(auth)
    toast.success('Signed out')
  }

  const getLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? "flex items-center gap-3 px-4 py-3 bg-secondary-container text-on-secondary-container rounded-xl font-bold shadow-lg transition-transform active:scale-95 border-none"
      : "flex items-center gap-3 px-4 py-3 text-tertiary-fixed-dim hover:bg-tertiary-container/20 hover:text-white hover:scale-[1.02] transition-all duration-200 rounded-xl"

  return (
    <div className={`min-h-screen bg-background text-on-background font-body-md`}>
      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/60 z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* SideNavBar */}
      <aside className={`w-[280px] h-screen fixed left-0 top-0 bg-inverse-surface shadow-xl z-50 flex flex-col py-lg px-md transition-all duration-300 ${
        isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      }`}>
        {/* Brand Header */}
        <div className="flex items-center justify-between mb-xl px-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-bold text-headline-md">SH</div>
            <div>
              <h1 className="font-headline-md text-headline-md font-bold text-on-primary-container leading-tight">StudyHub</h1>
              <p className="font-label-md text-label-md text-tertiary-fixed-dim opacity-70">Admin Portal</p>
            </div>
          </div>
          <button
            aria-label="Close menu"
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="p-2 rounded-full hover:bg-white/10 text-tertiary-fixed-dim hover:text-white transition-colors bg-transparent border-none cursor-pointer md:hidden flex items-center justify-center"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-2 overflow-y-auto">
          <NavLink to="/admin/dashboard" className={getLinkClass} onClick={() => setIsMobileMenuOpen(false)}>
            <span className="material-symbols-outlined">dashboard</span>
            <span className="font-label-md text-label-md">Dashboard</span>
          </NavLink>
          <NavLink to="/admin/approval-requests" className={getLinkClass} onClick={() => setIsMobileMenuOpen(false)}>
            <span className="material-symbols-outlined">how_to_reg</span>
            <span className="font-label-md text-label-md">Registrations</span>
          </NavLink>
          <NavLink to="/admin/approved-schools" className={getLinkClass} onClick={() => setIsMobileMenuOpen(false)}>
            <span className="material-symbols-outlined">domain</span>
            <span className="font-label-md text-label-md">School Directory</span>
          </NavLink>
          <NavLink to="/admin/analytics" className={getLinkClass} onClick={() => setIsMobileMenuOpen(false)}>
            <span className="material-symbols-outlined">analytics</span>
            <span className="font-label-md text-label-md">Analytics</span>
          </NavLink>
        </nav>

        {/* Footer Navigation */}
        <div className="mt-auto border-t border-white/10 pt-lg space-y-2">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3 bg-transparent text-error hover:bg-error/10 rounded-xl font-bold transition-all border-none text-left cursor-pointer"
          >
            <span className="material-symbols-outlined">logout</span>
            <span className="font-label-md text-label-md">Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <main className="md:ml-[280px] min-h-screen relative flex flex-col">
        {/* TopAppBar */}
        <header className="h-20 w-full md:w-[calc(100%-280px)] fixed top-0 right-0 z-40 bg-white/70 backdrop-blur-md dark:bg-surface/70 flex justify-between items-center px-lg border-b border-outline-variant/20 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              aria-label="Toggle menu"
              type="button"
              onClick={() => setIsMobileMenuOpen((current) => !current)}
              className="p-2 rounded-full hover:bg-surface-container-low transition-colors bg-transparent border-none cursor-pointer flex items-center justify-center text-on-surface-variant md:hidden"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-widest text-outline hidden sm:inline-block">{currentDateTime}</span>
              <div className="flex items-center gap-2">
                <span className="font-headline-md text-headline-md font-extrabold text-primary text-lg sm:text-xl">Website Admin</span>
                <span className="px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed text-[10px] font-bold">PRO</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              aria-label="Toggle theme"
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-full hover:bg-surface-container-low transition-colors bg-transparent border-none cursor-pointer flex items-center justify-center text-on-surface-variant"
            >
              <span className="material-symbols-outlined" style={{ transform: theme === 'dark' ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.3s ease' }}>{theme === 'dark' ? 'light_mode' : 'dark_mode'}</span>
            </button>
            <div className="w-10 h-10 rounded-full bg-inverse-surface flex items-center justify-center text-white font-bold cursor-pointer hover:scale-105 transition-transform">
              {(userProfile?.fullName || userProfile?.email || 'A').charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Child Routes Outlet */}
        <div className="flex-1 mt-20 p-md md:p-lg lg:p-xl">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
