import { ErrorState } from '../../components/common/StateViews'
import { useDashboardStats } from '../../hooks/useDashboardStats'

export function AnalyticsPage() {
  const stats = useDashboardStats()
  const firstError =
    stats.totalSchools.error ??
    stats.pendingSchools.error ??
    stats.approvedSchools.error ??
    stats.students.error ??
    stats.teachers.error

  return (
    <div className="flex-1 flex flex-col animate-fade-in">
      {/* Page Header */}
      <section className="mb-xl">
        <span className="font-label-md text-label-md text-primary font-bold uppercase tracking-[0.2em]">Realtime Analytics</span>
        <h2 className="font-display-lg text-2xl sm:text-3xl md:text-[40px] leading-tight font-extrabold text-on-background mt-2">Website Analytics</h2>
        <p className="font-body-lg text-body-lg text-on-surface-variant mt-2 max-w-2xl opacity-80">
          Real-time analytics and platform performance metrics.
        </p>
      </section>

      {firstError ? <ErrorState message={firstError} /> : null}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-md mb-xl">
        {/* Total Schools */}
        <div className="glass-card p-md sm:p-lg rounded-3xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] transition-transform hover:scale-[1.03] duration-300">
          <div className="flex flex-col gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>corporate_fare</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant">Total Schools</p>
              <p className="text-3xl font-extrabold text-on-surface">{stats.totalSchools.loading ? '...' : stats.totalSchools.count}</p>
            </div>
          </div>
        </div>

        {/* Pending Schools */}
        <div className="glass-card p-md sm:p-lg rounded-3xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] transition-transform hover:scale-[1.03] duration-300">
          <div className="flex flex-col gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>schedule</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant">Pending Schools</p>
              <p className="text-3xl font-extrabold text-on-surface">{stats.pendingSchools.loading ? '...' : stats.pendingSchools.count}</p>
            </div>
          </div>
        </div>

        {/* Approved Schools */}
        <div className="glass-card p-md sm:p-lg rounded-3xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] transition-transform hover:scale-[1.03] duration-300">
          <div className="flex flex-col gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>verified</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant">Approved Schools</p>
              <p className="text-3xl font-extrabold text-on-surface">{stats.approvedSchools.loading ? '...' : stats.approvedSchools.count}</p>
            </div>
          </div>
        </div>

        {/* Students */}
        <div className="glass-card p-md sm:p-lg rounded-3xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] transition-transform hover:scale-[1.03] duration-300">
          <div className="flex flex-col gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant">Students</p>
              <p className="text-3xl font-extrabold text-on-surface">{stats.students.loading ? '...' : stats.students.count}</p>
            </div>
          </div>
        </div>

        {/* Teachers */}
        <div className="glass-card p-md sm:p-lg rounded-3xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] transition-transform hover:scale-[1.03] duration-300">
          <div className="flex flex-col gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg">
              <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>groups</span>
            </div>
            <div>
              <p className="font-label-md text-label-md text-on-surface-variant">Teachers</p>
              <p className="text-3xl font-extrabold text-on-surface">{stats.teachers.loading ? '...' : stats.teachers.count}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Chart Area Bento Grid Layout */}
      <div className="glass-card rounded-[32px] min-h-[300px] md:min-h-[400px] flex flex-col items-center justify-center border-dashed border-2 border-outline-variant p-md sm:p-lg md:p-xl shadow-xl mb-xl">
        <div className="relative w-24 h-24 mb-6">
          <div className="absolute inset-0 bg-gradient-to-br from-primary to-secondary opacity-10 rounded-full animate-pulse"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="material-symbols-outlined text-primary text-[48px]">bar_chart</span>
          </div>
        </div>
        <h4 className="font-headline-md text-headline-md text-on-surface mb-2 font-bold">Charts area</h4>
        <p className="font-body-lg text-body-lg text-on-surface-variant text-center max-w-md">
          Structured for future chart integration with realtime data. Interactive visualizations will appear here.
        </p>
        {/* Atmospheric Decor */}
        <div className="mt-8 flex gap-2">
          <div className="w-2 h-2 rounded-full bg-primary/20"></div>
          <div className="w-2 h-2 rounded-full bg-primary/40"></div>
          <div className="w-2 h-2 rounded-full bg-primary/20"></div>
        </div>
      </div>

      {/* Secondary Section: Quick Insights (Bento Style) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
        <div className="lg:col-span-2 glass-card p-md sm:p-lg rounded-[32px] shadow-sm">
          <div className="flex justify-between items-center mb-lg">
            <h4 className="font-headline-md text-headline-md font-bold">Recent Activity</h4>
            <button className="text-primary font-bold font-label-md bg-transparent border-none cursor-pointer">View All</button>
          </div>
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-md p-md rounded-2xl hover:bg-surface-container-low transition-colors group">
              <div className="flex items-center gap-md w-full sm:w-auto">
                <div className="w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center text-primary flex-shrink-0">
                  <span className="material-symbols-outlined">add_business</span>
                </div>
                <div className="flex-1">
                  <p className="font-body-md text-body-md font-semibold">New School Registered</p>
                  <p className="font-label-md text-label-md text-on-surface-variant">Academic registrations processing successfully</p>
                </div>
              </div>
              <span className="font-label-md text-label-md text-on-surface-variant sm:ml-auto sm:self-center self-start text-xs text-outline">Just now</span>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-md p-md rounded-2xl hover:bg-surface-container-low transition-colors group">
              <div className="flex items-center gap-md w-full sm:w-auto">
                <div className="w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center text-primary flex-shrink-0">
                  <span className="material-symbols-outlined">person_add</span>
                </div>
                <div className="flex-1">
                  <p className="font-body-md text-body-md font-semibold">Teacher Verification</p>
                  <p className="font-label-md text-label-md text-on-surface-variant">New instructors validated via school administrator portal</p>
                </div>
              </div>
              <span className="font-label-md text-label-md text-on-surface-variant sm:ml-auto sm:self-center self-start text-xs text-outline">15 mins ago</span>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-primary to-secondary p-md sm:p-lg rounded-[32px] text-white flex flex-col justify-between overflow-hidden relative shadow-2xl min-h-[220px]">
          <div className="relative z-10">
            <h4 className="font-headline-md text-headline-md font-bold mb-2">System Health</h4>
            <p className="font-label-md text-label-md opacity-80 mb-6">All systems operational</p>
            <div className="flex items-center gap-2 mb-4">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
              </span>
              <span className="font-body-md text-body-md font-bold">99.9% Uptime</span>
            </div>
          </div>
          <div className="relative z-10 flex justify-between items-end">
            <div>
              <p className="font-label-md text-label-md opacity-80">Last Sync</p>
              <p className="font-body-md text-body-md font-bold">Just now</p>
            </div>
            <span className="material-symbols-outlined text-[64px] opacity-20">hub</span>
          </div>
          {/* Background decor */}
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-black/10 rounded-full blur-3xl"></div>
        </div>
      </section>
    </div>
  )
}
