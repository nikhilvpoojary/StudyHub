import { Link } from 'react-router-dom'
import { ErrorState } from '../../components/common/StateViews'
import { useDashboardStats } from '../../hooks/useDashboardStats'
import { useAuth } from '../../hooks/useAuth'

export function DashboardPage() {
  const stats = useDashboardStats()
  const { userProfile } = useAuth()

  const firstError =
    stats.pendingSchools.error ??
    stats.approvedSchools.error ??
    stats.students.error ??
    stats.teachers.error

  return (
    <div className="flex-1 flex flex-col animate-fade-in">
      {/* Header Identity */}
      <div className="mb-xl">
        <p className="font-label-md text-primary font-bold tracking-widest uppercase mb-2">Realtime Overview</p>
        <h1 className="font-display-lg text-2xl sm:text-3xl md:text-[40px] leading-tight text-on-surface font-extrabold">Dashboard</h1>
      </div>

      {firstError ? <ErrorState message={firstError} /> : null}

      {/* Stats Bento Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-lg mb-xl">
        {/* Card 1: Pending School Requests */}
        <div className="glass-card rounded-3xl p-md sm:p-lg flex items-center gap-lg transition-transform hover:scale-[1.02] cursor-default">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg">
            <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>how_to_reg</span>
          </div>
          <div>
            <p className="text-on-surface-variant font-label-md mb-1">Pending Requests</p>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
              {stats.pendingSchools.loading ? '...' : stats.pendingSchools.count}
            </h3>
          </div>
        </div>

        {/* Card 2: Approved Schools */}
        <div className="glass-card rounded-3xl p-md sm:p-lg flex items-center gap-lg transition-transform hover:scale-[1.02] cursor-default">
          <div className="w-16 h-16 rounded-2xl bg-secondary-container flex items-center justify-center text-on-secondary-container shadow-lg">
            <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>domain</span>
          </div>
          <div>
            <p className="text-on-surface-variant font-label-md mb-1">Approved Schools</p>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
              {stats.approvedSchools.loading ? '...' : stats.approvedSchools.count}
            </h3>
          </div>
        </div>

        {/* Card 3: Total Students */}
        <div className="glass-card rounded-3xl p-md sm:p-lg flex items-center gap-lg transition-transform hover:scale-[1.02] cursor-default">
          <div className="w-16 h-16 rounded-2xl bg-surface-container-low flex items-center justify-center text-primary shadow-lg border border-primary/20">
            <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
          </div>
          <div>
            <p className="text-on-surface-variant font-label-md mb-1">Total Students</p>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
              {stats.students.loading ? '...' : stats.students.count}
            </h3>
          </div>
        </div>

        {/* Card 4: Total Teachers */}
        <div className="glass-card rounded-3xl p-md sm:p-lg flex items-center gap-lg transition-transform hover:scale-[1.02] cursor-default">
          <div className="w-16 h-16 rounded-2xl bg-inverse-surface flex items-center justify-center text-primary-fixed-dim shadow-lg">
            <span className="material-symbols-outlined text-3xl" style={{ fontVariationSettings: "'FILL' 1" }}>person</span>
          </div>
          <div>
            <p className="text-on-surface-variant font-label-md mb-1">Total Teachers</p>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
              {stats.teachers.loading ? '...' : stats.teachers.count}
            </h3>
          </div>
        </div>
      </div>

      {/* Bottom Layout: Visual Engagement */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
        {/* Main Insight Area */}
        <div className="lg:col-span-2 glass-card rounded-3xl p-md sm:p-lg min-h-[384px] relative overflow-hidden flex flex-col justify-end">
          {/* Background Illustration Placeholder */}
          <div className="absolute inset-0 z-0 opacity-10 bg-[radial-gradient(circle_at_50%_50%,#4f46e5_0%,transparent_50%)]"></div>
          <div className="relative z-10">
            {stats.pendingSchools.count > 0 ? (
              <>
                <h4 className="font-headline-lg text-headline-lg text-primary mb-2 font-bold">
                  {stats.pendingSchools.count} Schools Awaiting Review
                </h4>
                <p className="text-body-lg text-on-surface-variant max-w-md mb-6">
                  New institutions have registered and are waiting for credential verification. Please review and process the approval queue.
                </p>
                <div className="flex flex-col sm:flex-row gap-md">
                  <Link to="/admin/approval-requests" className="bg-primary text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:opacity-90 transition-all border-none no-underline shadow-md justify-center">
                    <span className="material-symbols-outlined">how_to_reg</span> Review Requests
                  </Link>
                </div>
              </>
            ) : (
              <>
                <h4 className="font-headline-lg text-headline-lg text-primary mb-2 font-bold">No Active Approvals</h4>
                <p className="text-body-lg text-on-surface-variant max-w-md mb-6">
                  The registration queue is currently empty. All schools have been processed according to the latest compliance guidelines.
                </p>
                <div className="flex flex-col sm:flex-row gap-md">
                  <button className="bg-primary text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:opacity-90 transition-all border-none cursor-pointer shadow-md justify-center">
                    <span className="material-symbols-outlined">refresh</span> Check Updates
                  </button>
                  <Link to="/admin/approved-schools" className="border-2 border-primary/20 text-primary px-6 py-3 rounded-xl font-bold hover:bg-primary/5 transition-all no-underline flex items-center justify-center">
                    View Directory
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Sidebar Details */}
        <div className="glass-card rounded-3xl p-md sm:p-lg flex flex-col gap-6">
          <div className="flex justify-between items-center border-b border-outline-variant/20 pb-4">
            <h3 className="font-headline-md text-headline-md font-bold">Admin Profile</h3>
            <span className="material-symbols-outlined text-primary cursor-pointer">edit</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-md border border-outline-variant/20">
              <span className="material-symbols-outlined text-[40px]" style={{ fontVariationSettings: "'FILL' 1" }}>admin_panel_settings</span>
            </div>
            <div>
              <p className="font-bold text-headline-md text-on-surface">{userProfile?.fullName || 'Website Admin'}</p>
              <p className="text-on-surface-variant font-label-md">Role: Website Administrator</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="p-4 bg-surface-container-low rounded-2xl flex items-center gap-4">
              <span className="material-symbols-outlined text-primary">mail</span>
              <span className="text-body-md truncate">{userProfile?.email || 'admin@studyhub.com'}</span>
            </div>
            <div className="p-4 bg-surface-container-low rounded-2xl flex items-center gap-4">
              <span className="material-symbols-outlined text-primary">shield</span>
              <span className="text-body-md">System Level Access</span>
            </div>
          </div>
          <div className="mt-auto pt-4 border-t border-outline-variant/10">
            <p className="text-xs text-on-surface-variant mb-2 uppercase tracking-wider font-bold">System Status</p>
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <p className="text-body-md font-bold text-on-surface">All services operational</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
