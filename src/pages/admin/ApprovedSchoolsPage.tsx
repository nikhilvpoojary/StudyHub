import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { ErrorState, SkeletonGrid } from '../../components/common/StateViews'
import { useSchools } from '../../hooks/useSchools'
import type { School } from '../../types/school'

const formatUpdatedAt = (school: School) =>
  school.updatedAt?.toDate().toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }) ?? 'Not available'

export function ApprovedSchoolsPage() {
  const { error, loading, schools } = useSchools('approved')
  const [search, setSearch] = useState('')

  const filteredSchools = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()

    if (!normalizedSearch) {
      return schools
    }

    return schools.filter((school) =>
      `${school.schoolName} ${school.email} ${school.principalName}`
        .toLowerCase()
        .includes(normalizedSearch),
    )
  }, [schools, search])

  const copyCode = async (schoolCode: string | undefined) => {
    if (!schoolCode) {
      return
    }

    await navigator.clipboard.writeText(schoolCode)
    toast.success('School Code Copied')
  }

  return (
    <div className="flex-1 flex flex-col animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xl">
        <div>
          <p className="font-label-md text-label-md text-primary font-bold uppercase tracking-[0.2em]">Live Directory</p>
          <h2 className="font-display-lg text-2xl sm:text-3xl md:text-[40px] leading-tight font-extrabold text-on-background mt-2">Approved Schools</h2>
          <p className="font-body-lg text-body-lg text-on-surface-variant mt-2 max-w-2xl opacity-80">
            Directory of all educational institutions currently approved on the LMS platform.
          </p>
        </div>
        <div className="relative w-full md:w-96">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant">search</span>
          <input
            placeholder="Search schools..."
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full h-12 pl-12 pr-4 rounded-xl bg-surface-container-low border-none focus:ring-2 focus:ring-primary transition-all font-body-md text-body-md shadow-sm"
          />
        </div>
      </div>

      {loading ? <SkeletonGrid items={3} /> : null}
      {error ? <ErrorState message={error} /> : null}

      {!loading && !error && filteredSchools.length === 0 ? (
        <div className="flex-1 flex items-center justify-center my-xl">
          <div className="w-full max-w-lg glass-card rounded-2xl p-xl flex flex-col items-center justify-center text-center shadow-lg border border-white/40">
            <span className="material-symbols-outlined text-6xl text-primary/30 mb-4">search_off</span>
            <h3 className="font-headline-md text-on-surface font-extrabold">No approved schools found.</h3>
            <p className="font-body-md text-on-surface-variant mt-2 max-w-xs">
              Try adjusting your search keywords to locate the school.
            </p>
          </div>
        </div>
      ) : null}

      {!loading && !error && filteredSchools.length > 0 ? (
        <div className="space-y-md">
          {filteredSchools.map((school) => (
            <div key={school.id} className="glass-card rounded-2xl p-md sm:p-lg flex flex-col md:flex-row items-start md:items-center justify-between group hover:border-primary/40 transition-all duration-300 gap-md">
              {/* Left block (icon + school info) */}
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

              {/* Middle block (administrator / code) */}
              <div className="flex items-center gap-gutter w-full md:w-1/3 justify-start md:justify-center mt-md md:mt-0">
                <div className="text-left">
                  <p className="font-label-md text-[12px] text-on-surface-variant mb-1">Administrator</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-body-md text-body-md font-medium">{school.principalName || 'No principal'}</span>
                    <button
                      className="px-3 py-1 bg-surface-container-low text-on-surface hover:bg-surface-container-high active:scale-95 rounded-lg flex items-center gap-1.5 border border-outline-variant/30 transition-transform cursor-pointer"
                      disabled={!school.schoolCode}
                      type="button"
                      onClick={() => copyCode(school.schoolCode)}
                    >
                      <span className="material-symbols-outlined text-[16px]">badge</span>
                      <span className="font-label-md text-label-md">{school.schoolCode ?? 'No code'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Right block (status / date) */}
              <div className="flex items-center justify-start md:justify-end w-full md:w-1/3 gap-lg mt-md md:mt-0">
                <div className="text-left md:text-right">
                  <span className="inline-block px-4 py-1.5 bg-emerald-100 text-emerald-700 rounded-full font-bold text-label-md border border-emerald-200">Approved</span>
                  <p className="text-[12px] text-on-surface-variant mt-1.5">{formatUpdatedAt(school)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Bento Stats Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-lg mt-xl">
        <div className="glass-card rounded-2xl p-md sm:p-lg relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform"></div>
          <span className="material-symbols-outlined text-primary mb-2" style={{ fontVariationSettings: "'FILL' 1" }}>done_all</span>
          <h5 className="text-[36px] font-bold text-on-surface leading-none">{schools.length}</h5>
          <p className="font-label-md text-label-md text-on-surface-variant">Total Schools Approved</p>
        </div>
        <div className="glass-card rounded-2xl p-md sm:p-lg relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-secondary/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform"></div>
          <span className="material-symbols-outlined text-secondary mb-2" style={{ fontVariationSettings: "'FILL' 1" }}>pending_actions</span>
          <h5 className="text-[36px] font-bold text-on-surface leading-none">0</h5>
          <p className="font-label-md text-label-md text-on-surface-variant">Pending Applications</p>
        </div>
        <div className="glass-card rounded-2xl p-md sm:p-lg relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-tertiary/5 rounded-full -mr-16 -mt-16 group-hover:scale-110 transition-transform"></div>
          <span className="material-symbols-outlined text-tertiary mb-2" style={{ fontVariationSettings: "'FILL' 1" }}>trending_up</span>
          <h5 className="text-[36px] font-bold text-on-surface leading-none">+12%</h5>
          <p className="font-label-md text-label-md text-on-surface-variant">Registration Growth (MoM)</p>
        </div>
      </div>
    </div>
  )
}
