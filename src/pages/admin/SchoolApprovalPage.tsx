import toast from 'react-hot-toast'
import { ErrorState, SkeletonGrid } from '../../components/common/StateViews'
import { useSchools } from '../../hooks/useSchools'
import { approveSchool, rejectSchool } from '../../services/registration'
import type { School } from '../../types/school'

const formatDate = (school: School) =>
  school.registrationDate?.toDate().toLocaleDateString('en-IN', {
    dateStyle: 'medium',
  }) ?? 'Not available'

export function SchoolApprovalPage() {
  const { error, loading, schools } = useSchools('pending')

  const handleApprove = async (school: School) => {
    const schoolCode = await approveSchool(school.id, school.schoolName)
    toast.success(`School approved. Code: ${schoolCode}`)
  }

  const handleReject = async (school: School) => {
    await rejectSchool(school.id)
    toast.success('School rejected')
  }

  return (
    <div className="flex-1 flex flex-col animate-fade-in">
      {/* Page Header */}
      <section className="mb-xl">
        <span className="font-label-md text-label-md text-primary font-bold uppercase tracking-[0.2em]">Realtime Queue</span>
        <h2 className="font-display-lg text-2xl sm:text-3xl md:text-[40px] leading-tight font-extrabold text-on-background mt-2">School Approval Requests</h2>
        <p className="font-body-lg text-body-lg text-on-surface-variant mt-2 max-w-2xl opacity-80">
          Review and manage pending school registrations. Verification of academic credentials and administrative contacts is required before granting access to the main LMS.
        </p>
      </section>

      {loading ? <SkeletonGrid items={3} /> : null}
      {error ? <ErrorState message={error} /> : null}

      {!loading && !error && schools.length === 0 ? (
        <section className="flex-1 flex items-center justify-center my-xl">
          <div className="w-full max-w-4xl glass-card rounded-[32px] p-xl flex flex-col items-center justify-center text-center shadow-[0_20px_50px_-12px_rgba(79,70,229,0.12)] border border-white/40">
            {/* Animated Empty State Container */}
            <div className="relative w-72 h-72 mb-lg flex items-center justify-center">
              {/* Background Decorative Glow */}
              <div className="absolute inset-0 bg-gradient-to-br from-primary to-secondary opacity-10 blur-3xl rounded-full scale-125 animate-pulse"></div>
              {/* Custom Animation Asset (Simulating empty box/queue) */}
              <div className="relative z-10 w-full h-full flex items-center justify-center">
                <div className="w-48 h-48 bg-surface-container-highest rounded-[40px] flex items-center justify-center rotate-3 border-2 border-white/60 shadow-inner">
                  <span className="material-symbols-outlined text-8xl text-primary/30" style={{ fontVariationSettings: "'wght' 200" }}>inbox</span>
                </div>
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-white/40 backdrop-blur-sm rounded-[40px] flex items-center justify-center -rotate-6 border-2 border-white/60 shadow-lg">
                  <span className="material-symbols-outlined text-8xl brand-gradient-text" style={{ fontVariationSettings: "'FILL' 1" }}>how_to_reg</span>
                </div>
              </div>
              {/* Orbiting Particles */}
              <div className="absolute inset-0 animate-[spin_10s_linear_infinite]">
                <div className="absolute top-0 left-1/2 w-3 h-3 bg-secondary rounded-full blur-sm"></div>
                <div className="absolute bottom-0 left-1/2 w-4 h-4 bg-primary rounded-full blur-sm"></div>
              </div>
            </div>
            <h3 className="font-headline-lg text-headline-lg text-on-surface font-extrabold">No school registration requests yet.</h3>
            <p className="font-body-lg text-body-lg text-on-surface-variant mt-3 max-w-md">
              Your queue is currently clear. You'll receive a notification as soon as a new educational institution submits their application for review.
            </p>
          </div>
        </section>
      ) : null}

      {!loading && !error && schools.length > 0 ? (
        <section className="space-y-md">
          {schools.map((school) => (
            <div key={school.id} className="glass-card rounded-2xl p-md sm:p-lg flex flex-col md:flex-row items-start md:items-center justify-between group hover:border-primary/40 transition-all duration-300 gap-md">
              {/* School Name & Email */}
              <div className="flex items-center gap-lg w-full md:w-1/3">
                <div className="w-14 h-14 rounded-xl bg-surface-container-highest flex items-center justify-center text-primary group-hover:scale-110 transition-transform overflow-hidden">
                  {school.logoUrl ? (
                    <img alt={`${school.schoolName} logo`} src={school.logoUrl} className="w-full h-full object-cover" />
                  ) : (
                    <span className="material-symbols-outlined" style={{ fontVariationSettings: "'opsz' 32" }}>corporate_fare</span>
                  )}
                </div>
                <div>
                  <h4 className="font-headline-md text-[20px] text-on-surface font-bold">{school.schoolName}</h4>
                  <p className="font-body-md text-body-md text-on-surface-variant truncate">{school.email || 'No email'}</p>
                </div>
              </div>

              {/* Principal & Info */}
              <div className="flex items-center gap-gutter w-full md:w-1/3 justify-start md:justify-center mt-md md:mt-0">
                <div className="text-left">
                  <p className="font-label-md text-[12px] text-on-surface-variant mb-1">Principal / Registrar</p>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-body-md text-body-md font-medium">{school.principalName || 'Not provided'}</span>
                    <span className="text-[12px] text-on-surface-variant">Registered: {formatDate(school)}</span>
                  </div>
                </div>
              </div>

              {/* Actions (Approve/Reject) */}
              <div className="flex items-center justify-start md:justify-end w-full md:w-1/3 gap-lg mt-md md:mt-0">
                <div className="flex gap-md w-full justify-start md:justify-end">
                  <button
                    type="button"
                    onClick={() => handleApprove(school)}
                    className="bg-gradient-to-br from-primary to-secondary text-white font-bold py-2.5 px-5 rounded-xl shadow-md hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-1 border-none text-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm">check</span>
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(school)}
                    className="border border-error/35 bg-white text-error hover:bg-error/5 font-bold py-2.5 px-5 rounded-xl hover:shadow-sm transition-all flex items-center gap-1 text-sm cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm">close</span>
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {/* Secondary Info Grid */}
      <section className="mt-xl grid grid-cols-1 md:grid-cols-3 gap-lg">
        <div className="glass-card p-md sm:p-lg rounded-3xl flex flex-col gap-sm">
          <div className="w-12 h-12 rounded-2xl bg-primary-container/10 flex items-center justify-center text-primary mb-2">
            <span className="material-symbols-outlined">timer</span>
          </div>
          <h4 className="font-headline-md text-headline-md text-on-surface leading-tight font-bold">Average TAT</h4>
          <p className="font-body-md text-body-md text-on-surface-variant">Avg. approval time: 4.2 hours this week.</p>
        </div>
        <div className="glass-card p-md sm:p-lg rounded-3xl flex flex-col gap-sm">
          <div className="w-12 h-12 rounded-2xl bg-secondary-container/10 flex items-center justify-center text-secondary mb-2">
            <span className="material-symbols-outlined">verified</span>
          </div>
          <h4 className="font-headline-md text-headline-md text-on-surface leading-tight font-bold">12 New Schools</h4>
          <p className="font-body-md text-body-md text-on-surface-variant">Processed and onboarded in the last 7 days.</p>
        </div>
        <div className="glass-card p-md sm:p-lg rounded-3xl flex flex-col gap-sm">
          <div className="w-12 h-12 rounded-2xl bg-surface-container-high flex items-center justify-center text-tertiary mb-2">
            <span className="material-symbols-outlined">description</span>
          </div>
          <h4 className="font-headline-md text-headline-md text-on-surface leading-tight font-bold">Policy Updated</h4>
          <p className="font-body-md text-body-md text-on-surface-variant">The verification protocol was updated yesterday.</p>
        </div>
      </section>
    </div>
  )
}
