import { signOut } from 'firebase/auth'
import {
  doc,
  onSnapshot,
  where,
  type QueryConstraint,
} from 'firebase/firestore'
import {
  LogOut,
  FlaskRound,
  Calculator,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { EmptyState, ErrorState, SkeletonGrid } from '../components/common/StateViews'
import type { UserRole } from '../contexts/authContextValue'
import { auth, db } from '../firebase/firebase'
import {
  usePendingStudentRequests,
  useStudentProfile,
  useTeacherClasses,
  useTeacherClassMemberships,
  useSchoolStudents,
  type ClassMembership,
} from '../hooks/useClassroomData'
import { useAuth } from '../hooks/useAuth'
import { useTheme } from '../contexts/ThemeContext'
import '../App.css'
import {
  useStudentClassMemberships,
  useStudentQuizAttempts,
  useTeacherQuizAttempts,
  type QuizAttemptRecord,
} from '../hooks/useLearningData'
import { useRealtimeCount } from '../hooks/useRealtimeCount'
import { useTeacherRequests } from '../hooks/useTeacherRequests'
import {
  approveStudentRequest,
  createTeacherClass,
  joinClass,
  rejectStudentRequest,
} from '../services/classroom'
import {
  getCourseById,
  getCoursesForClass,
  getQuestionsForTest,
  getTestById,
  prepareQuestions,
  submitQuizAttempt,
  getAllQuestionsForTest,
  type CourseSubject,
  type PreparedQuestion,
  type QuizQuestion,
  type CourseTest,
} from '../services/learning'
import {
  approveTeacherRequest,
  rejectTeacherRequest,
} from '../services/registration'
import type { School as SchoolRecord } from '../types/school'

const dashboardTitles: Record<Exclude<UserRole, 'websiteAdmin'>, string> = {
  school: 'School Dashboard',
  teacher: 'Teacher Dashboard',
  student: 'Student Dashboard',
}

interface RoleDashboardPageProps {
  role: Exclude<UserRole, 'websiteAdmin'>
}

const formatTimestamp = (timestamp?: { toDate?: () => Date } | null) =>
  timestamp?.toDate?.().toLocaleDateString('en-IN', { dateStyle: 'medium' }) ??
  'Not available'

interface JoinedStudentRow {
  className: string
  email: string
  fullName: string
  joinedAt: ClassMembership['joinedAt']
  lastActivityAt: ClassMembership['lastActivityAt']
  membershipId: string
  studentId: string
  quizAttempts: number
  averageScore: string
  latestScore: string
  completion: string
}

const classOptions = ['Class 8', 'Class 9', 'Class 10']
const testDurationSeconds = 5 * 60

interface QuizSession {
  course: CourseSubject
  questions: QuizQuestion[]
  startedAt: Date
  testId: string
}

interface QuizResult {
  correct: number
  percentage: number
  score: number
  wrong: number
  durationSeconds: number
  attemptNumber?: number
}

const average = (values: number[]) =>
  values.length ? Math.round(values.reduce((total, value) => total + value, 0) / values.length) : 0

const formatDuration = (seconds: number) => {
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60

  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`
}

const getCompletionPercentage = (attempts: QuizAttemptRecord[], courses: CourseSubject[]) => {
  const totalTests = courses.reduce((total, course) => total + course.tests.length, 0)

  if (!totalTests) {
    return 0
  }

  const completedTests = new Set(attempts.map((attempt) => `${attempt.courseId}_${attempt.testId}`)).size

  return Math.round((completedTests / totalTests) * 100)
}

const getSubjectAverages = (attempts: QuizAttemptRecord[]) => {
  const grouped = attempts.reduce<Record<string, number[]>>((subjects, attempt) => {
    subjects[attempt.subject] = [...(subjects[attempt.subject] ?? []), attempt.percentage]
    return subjects
  }, {})

  return Object.entries(grouped).map(([subject, percentages]) => ({
    average: average(percentages),
    subject,
  }))
}

const getStudentPerformanceRows = (attempts: QuizAttemptRecord[]) => {
  const grouped = attempts.reduce<Record<string, QuizAttemptRecord[]>>((students, attempt) => {
    students[attempt.studentId] = [...(students[attempt.studentId] ?? []), attempt]
    return students
  }, {})

  return Object.entries(grouped).map(([studentId, records]) => ({
    average: average(records.map((record) => record.percentage)),
    attempts: records.length,
    studentId,
    studentName: records[0]?.studentName ?? 'Student',
  }))
}

function TeacherDashboard() {
  const { user, userProfile } = useAuth()
  const [activeTab, setActiveTab] = useState<'dashboard' | 'classes' | 'approvals' | 'students' | 'analytics'>('dashboard')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const getSidebarBtnClass = (isActive: boolean) =>
    isActive
      ? "w-full flex items-center gap-3 px-4 py-3 bg-secondary-container text-on-secondary-container rounded-xl font-bold shadow-lg transition-transform active:scale-95 border-none cursor-pointer text-left"
      : "w-full flex items-center gap-3 px-4 py-3 text-tertiary-fixed-dim hover:bg-tertiary-container/20 hover:text-white hover:scale-[1.02] transition-all duration-200 rounded-xl cursor-pointer text-left bg-transparent border-none"
  const [selectedClass, setSelectedClass] = useState(classOptions[0])
  const [createdClassId, setCreatedClassId] = useState('')
  const [schoolName, setSchoolName] = useState('School')
  const [creatingClass, setCreatingClass] = useState(false)
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'
  const teacherId = user?.uid
  const schoolId = userProfile?.schoolId
  const schoolStudents = useSchoolStudents(schoolId)
  const classes = useTeacherClasses(teacherId, schoolId)
  const pendingStudents = usePendingStudentRequests(schoolId)
  const memberships = useTeacherClassMemberships(teacherId, schoolId)
  const teacherAttempts = useTeacherQuizAttempts(teacherId, schoolId)
  const quizAttempts = useRealtimeCount(
    'quizAttempts',
    useMemo<QueryConstraint[]>(
      () => (schoolId && teacherId ? [where('schoolId', '==', schoolId), where('teacherId', '==', teacherId)] : []),
      [schoolId, teacherId],
    ),
  )
  const attendance = useRealtimeCount(
    'attendance',
    useMemo<QueryConstraint[]>(
      () => (schoolId && teacherId ? [where('schoolId', '==', schoolId), where('teacherId', '==', teacherId)] : []),
      [schoolId, teacherId],
    ),
  )

  useEffect(() => {
    if (!userProfile?.schoolCode) {
      return undefined
    }

    const unsubscribe = onSnapshot(doc(db, 'schoolCodes', userProfile.schoolCode), (snapshot) => {
      const data = snapshot.data()
      setSchoolName(String(data?.schoolName ?? 'School'))
    })

    return unsubscribe
  }, [userProfile?.schoolCode])

  const studentRows: JoinedStudentRow[] = memberships.records.map((membership) => {
    const studentAttempts = teacherAttempts.records.filter(
      (attempt) => attempt.studentId === membership.studentId,
    )
    const sortedAttempts = [...studentAttempts].sort((a, b) => {
      const timeA = a.submittedAt?.toDate?.().getTime() ?? 0
      const timeB = b.submittedAt?.toDate?.().getTime() ?? 0
      return timeB - timeA
    })
    const quizAttemptsCount = studentAttempts.length
    const averageScoreVal = studentAttempts.length
      ? Math.round(studentAttempts.reduce((sum, a) => sum + a.percentage, 0) / studentAttempts.length)
      : 0
    const latestScoreVal = sortedAttempts[0] ? `${sortedAttempts[0].percentage}%` : 'N/A'
    const studentCourses = getCoursesForClass(membership.className)
    const totalTests = studentCourses.reduce((sum, c) => sum + c.tests.length, 0)
    const uniqueCompleted = new Set(
      studentAttempts.map((attempt) => `${attempt.courseId}_${attempt.testId}`),
    ).size
    const completion = totalTests ? Math.min(100, Math.round((uniqueCompleted / totalTests) * 100)) : 0

    const studentProfile = schoolStudents.records.find((s) => s.studentId === membership.studentId)
    const email = studentProfile?.email || membership.studentEmail || 'Not available'
    const fullName = studentProfile?.fullName || membership.studentName || 'Student'

    return {
      className: membership.className,
      email,
      fullName,
      joinedAt: membership.joinedAt,
      lastActivityAt: membership.lastActivityAt,
      membershipId: membership.id,
      studentId: membership.studentId,
      quizAttempts: quizAttemptsCount,
      averageScore: `${averageScoreVal}%`,
      latestScore: latestScoreVal,
      completion: `${completion}%`,
    }
  })
  const studentPerformanceRows = getStudentPerformanceRows(teacherAttempts.records)
  const subjectAverages = getSubjectAverages(teacherAttempts.records)
  const weakStudents = studentPerformanceRows.filter((student) => student.average < 50)
  const strongStudents = studentPerformanceRows.filter((student) => student.average >= 80)
  const completionPercentage = classes.records.length
    ? Math.round(
        (new Set(teacherAttempts.records.map((attempt) => `${attempt.studentId}_${attempt.courseId}_${attempt.testId}`)).size /
          (classes.records.length * 6)) *
          100,
      )
    : 0

  const handleLogout = async () => {
    await signOut(auth)
    toast.success('Signed out')
  }

  const handleCreateClass = async () => {
    if (!teacherId || !schoolId || !userProfile) {
      toast.error('Teacher profile is not ready.')
      return
    }

    setCreatingClass(true)

    try {
      const classId = await createTeacherClass({
        className: selectedClass,
        schoolId,
        schoolName,
        teacherId,
        teacherName: userProfile.fullName,
      })
      setCreatedClassId(classId)
      toast.success('Class created')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to create class.')
    } finally {
      setCreatingClass(false)
    }
  }

  const copyClassId = async (classId: string) => {
    await navigator.clipboard.writeText(classId)
    toast.success('Class ID copied')
  }

  const approveStudent = async (studentId: string) => {
    try {
      await approveStudentRequest(studentId)
      toast.success('Student approved')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to approve student.')
    }
  }

  const rejectStudent = async (studentId: string) => {
    try {
      await rejectStudentRequest(studentId)
      toast.success('Student rejected')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to reject student.')
    }
  }

  const firstError =
    classes.error ??
    pendingStudents.error ??
    memberships.error ??
    teacherAttempts.error ??
    quizAttempts.error ??
    attendance.error

  return (
    <div className={`min-h-screen bg-background text-on-surface flex ${isDark ? 'dark' : ''}`}>
      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <aside className={`w-[280px] h-screen fixed left-0 top-0 bg-inverse-surface shadow-xl z-50 flex flex-col py-lg px-md transition-all duration-300 text-slate-300 ${
        isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      }`}>
        <div className="flex items-center justify-between mb-xl px-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-bold text-headline-md">
              SH
            </div>
            <div>
              <h1 className="font-headline-md text-headline-md font-bold text-white leading-tight">StudyHub</h1>
              <p className="font-label-md text-label-md text-tertiary-fixed-dim opacity-70">Teacher Portal</p>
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
        <nav className="flex-1 space-y-2">
          <button
            type="button"
            onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }}
            className={getSidebarBtnClass(activeTab === 'dashboard')}
          >
            <span className="material-symbols-outlined">dashboard</span>
            <span className="font-label-md text-label-md">Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('classes'); setIsMobileMenuOpen(false); }}
            className={getSidebarBtnClass(activeTab === 'classes')}
          >
            <span className="material-symbols-outlined">school</span>
            <span className="font-label-md text-label-md">Manage Classes</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('approvals'); setIsMobileMenuOpen(false); }}
            className={getSidebarBtnClass(activeTab === 'approvals')}
          >
            <span className="material-symbols-outlined">person_add</span>
            <span className="font-label-md text-label-md">Student Requests</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('students'); setIsMobileMenuOpen(false); }}
            className={getSidebarBtnClass(activeTab === 'students')}
          >
            <span className="material-symbols-outlined">group</span>
            <span className="font-label-md text-label-md">Joined Students</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('analytics'); setIsMobileMenuOpen(false); }}
            className={getSidebarBtnClass(activeTab === 'analytics')}
          >
            <span className="material-symbols-outlined">analytics</span>
            <span className="font-label-md text-label-md">Performance</span>
          </button>
        </nav>
        <div className="mt-auto border-t border-white/10 pt-lg">
          <button
            type="button"
            onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
            className="w-full flex items-center gap-3 px-4 py-3 bg-transparent text-error hover:bg-error/10 rounded-xl font-bold transition-all border-none text-left cursor-pointer"
          >
            <span className="material-symbols-outlined">logout</span>
            <span className="font-label-md text-label-md">Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 ml-0 md:ml-[280px] min-h-screen bg-background flex flex-col transition-all duration-300">
        <header className="flex justify-between items-center h-16 px-md sm:px-lg sticky top-0 bg-surface/70 backdrop-blur-md border-b border-outline-variant/20 z-40">
          <div className="flex items-center gap-md">
            <button
              aria-label="Toggle menu"
              type="button"
              onClick={() => setIsMobileMenuOpen((current) => !current)}
              className="p-2 rounded-full hover:bg-surface-container-low transition-colors bg-transparent border-none cursor-pointer flex items-center justify-center text-on-surface-variant md:hidden"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div>
              <span className="text-[12px] text-on-surface-variant font-semibold hidden sm:inline-block">Welcome back,</span>
              <h2 className="font-headline-md text-on-surface font-extrabold text-[16px] sm:text-[18px] leading-tight">{userProfile?.fullName ?? 'Teacher'}</h2>
            </div>
          </div>
          <div className="flex items-center gap-md sm:gap-xl flex-1 justify-end">
            <div className="relative w-full max-w-[140px] sm:max-w-xs sm:w-64 search-box">
              <input
                className="bg-surface-container-low border border-outline-variant/20 rounded-xl pl-4 pr-8 py-md w-full focus:ring-2 focus:ring-primary/50 transition-all font-body-md text-body-md text-on-surface shadow-sm h-10 text-xs sm:text-sm"
                placeholder="Search..."
                type="text"
              />
              <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[16px] sm:text-[18px]">search</span>
            </div>
            <div className="topbar-actions flex items-center gap-1 sm:gap-2">
              <button className="w-8 h-8 sm:w-10 sm:h-10 rounded-full hover:bg-surface-container transition-colors flex items-center justify-center relative border-none bg-transparent cursor-pointer">
                <span className="material-symbols-outlined text-[20px] sm:text-[24px]">notifications</span>
                <span className="absolute top-1 sm:top-2 right-1 sm:right-2 w-2 h-2 bg-error rounded-full"></span>
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-full hover:bg-surface-container transition-colors flex items-center justify-center border-none bg-transparent cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] sm:text-[24px]" style={{ transform: isDark ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.3s ease' }}>{isDark ? 'light_mode' : 'dark_mode'}</span>
              </button>
              <div className="avatar w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs sm:text-sm border border-primary/20 cursor-pointer hover:scale-105 transition-transform" aria-label="Teacher avatar">
                {(userProfile?.fullName || 'T').charAt(0).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="p-md sm:p-lg md:p-xl min-h-[calc(100vh-64px)] flex flex-col">
          {firstError ? <ErrorState message={firstError} /> : null}

          {activeTab === 'dashboard' && (
            <>
              <div className="mb-xl flex flex-col sm:flex-row justify-between items-start sm:items-end gap-md">
                <div>
                  <p className="text-primary font-bold text-label-md tracking-widest uppercase mb-xs text-xs">Realtime Overview</p>
                  <h1 className="font-display-lg text-display-lg text-on-surface font-extrabold text-xl sm:text-2xl md:text-3xl">Dashboard</h1>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Current School</p>
                  <p className="font-bold text-primary mt-1">{schoolName}</p>
                </div>
              </div>

              {/* Bento Grid Stats */}
              <section className="stats-grid mb-xl">
                <div className="glass-card rounded-[24px] p-lg flex items-center gap-lg shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] hover:scale-[1.02] transition-transform">
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg shadow-primary/20">
                    <span className="material-symbols-outlined text-[28px]">school</span>
                  </div>
                  <div>
                    <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Total Classes</p>
                    <p className="font-headline-lg text-3xl font-extrabold text-on-surface mt-1">{classes.records.length}</p>
                  </div>
                </div>

                <div className="glass-card rounded-[24px] p-lg flex items-center gap-lg shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] hover:scale-[1.02] transition-transform">
                  <div className="w-14 h-14 rounded-2xl bg-secondary/10 flex items-center justify-center text-secondary shadow-lg">
                    <span className="material-symbols-outlined text-[28px]">group</span>
                  </div>
                  <div>
                    <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Students Joined</p>
                    <p className="font-headline-lg text-3xl font-extrabold text-on-surface mt-1">{memberships.records.length}</p>
                  </div>
                </div>

                <div className="glass-card rounded-[24px] p-lg flex items-center gap-lg shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] hover:scale-[1.02] transition-transform">
                  <div className="w-14 h-14 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-600 shadow-lg">
                    <span className="material-symbols-outlined text-[28px]">person_add</span>
                  </div>
                  <div>
                    <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Pending Approvals</p>
                    <p className="font-headline-lg text-3xl font-extrabold text-on-surface mt-1">{pendingStudents.records.length}</p>
                  </div>
                </div>

                <div className="glass-card rounded-[24px] p-lg flex items-center gap-lg shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] hover:scale-[1.02] transition-transform">
                  <div className="w-14 h-14 rounded-2xl bg-surface-tint/10 flex items-center justify-center text-surface-tint shadow-lg">
                    <span className="material-symbols-outlined text-[28px]">quiz</span>
                  </div>
                  <div>
                    <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Quiz Attempts</p>
                    <p className="font-headline-lg text-3xl font-extrabold text-on-surface mt-1">{quizAttempts.count}</p>
                  </div>
                </div>
              </section>

              {/* Secondary Stat Row */}
              <section className="stats-grid mb-xl">
                <div className="glass-card rounded-2xl p-lg shadow-sm border-l-4 border-primary">
                  <div className="flex justify-between items-start mb-md">
                    <p className="text-on-surface-variant text-label-md font-bold uppercase tracking-wider text-xs">Average Marks</p>
                    <span className="material-symbols-outlined text-primary">trending_up</span>
                  </div>
                  <div className="flex items-baseline gap-xs">
                    <span className="font-headline-lg text-2xl font-extrabold text-on-surface">
                      {teacherAttempts.records.length ? `${Math.round(teacherAttempts.records.reduce((sum, a) => sum + a.percentage, 0) / teacherAttempts.records.length)}%` : '0%'}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-container-high rounded-full mt-md overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-br from-primary to-secondary transition-all"
                      style={{ width: `${teacherAttempts.records.length ? Math.round(teacherAttempts.records.reduce((sum, a) => sum + a.percentage, 0) / teacherAttempts.records.length) : 0}%` }}
                    ></div>
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-lg shadow-sm border-l-4 border-secondary">
                  <div className="flex justify-between items-start mb-md">
                    <p className="text-on-surface-variant text-label-md font-bold uppercase tracking-wider text-xs">Attendance</p>
                    <span className="material-symbols-outlined text-secondary">check_circle</span>
                  </div>
                  <div className="flex items-baseline gap-xs">
                    <span className="font-headline-lg text-2xl font-extrabold text-on-surface">{attendance.count}</span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-container-high rounded-full mt-md overflow-hidden">
                    <div className="h-full bg-secondary transition-all" style={{ width: `${attendance.count ? 100 : 0}%` }}></div>
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-lg shadow-sm border-l-4 border-tertiary">
                  <div className="flex justify-between items-start mb-md">
                    <p className="text-on-surface-variant text-label-md font-bold uppercase tracking-wider text-xs">Active Students</p>
                    <span className="material-symbols-outlined text-tertiary">visibility</span>
                  </div>
                  <div className="flex items-baseline gap-xs">
                    <span className="font-headline-lg text-2xl font-extrabold text-on-surface">
                      {new Set(memberships.records.map((membership) => membership.studentId)).size}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-container-high rounded-full mt-md overflow-hidden">
                    <div className="h-full bg-tertiary transition-all" style={{ width: '100%' }}></div>
                  </div>
                </div>

                <div className="glass-card rounded-2xl p-lg shadow-sm border-l-4 border-surface-tint">
                  <div className="flex justify-between items-start mb-md">
                    <p className="text-on-surface-variant text-label-md font-bold uppercase tracking-wider text-xs">Completion</p>
                    <span className="material-symbols-outlined text-surface-tint">bolt</span>
                  </div>
                  <div className="flex items-baseline gap-xs">
                    <span className="font-headline-lg text-2xl font-extrabold text-on-surface">{completionPercentage}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-surface-container-high rounded-full mt-md overflow-hidden">
                    <div className="h-full bg-surface-tint transition-all" style={{ width: `${completionPercentage}%` }}></div>
                  </div>
                </div>
              </section>

              {/* Profile details */}
              <div className="glass-card rounded-[24px] overflow-hidden shadow-lg border-white/40 mb-xl">
                <div className="px-xl py-lg border-b border-outline-variant/20 flex justify-between items-center bg-surface-container-low/30">
                  <div>
                    <p className="text-primary font-bold text-label-md tracking-widest uppercase mb-xs text-xs">Profile Details</p>
                    <h3 className="font-headline-md text-headline-md font-extrabold text-on-surface">Teacher Information</h3>
                  </div>
                </div>
                <div className="p-xl grid grid-cols-1 md:grid-cols-3 gap-xl">
                  <div className="space-y-sm">
                    <p className="text-on-surface-variant text-label-md font-bold uppercase tracking-wider text-xs">School</p>
                    <div className="flex items-center gap-md">
                      <span className="material-symbols-outlined text-primary text-[20px]">location_city</span>
                      <p className="font-body-lg text-body-lg text-on-surface font-semibold">{schoolName}</p>
                    </div>
                  </div>
                  <div className="space-y-sm">
                    <p className="text-on-surface-variant text-label-md font-bold uppercase tracking-wider text-xs">Email</p>
                    <div className="flex items-center gap-md">
                      <span className="material-symbols-outlined text-primary text-[20px]">mail</span>
                      <p className="font-body-lg text-body-lg text-on-surface font-semibold">{userProfile?.email}</p>
                    </div>
                  </div>
                  <div className="space-y-sm">
                    <p className="text-on-surface-variant text-label-md font-bold uppercase tracking-wider text-xs">Status</p>
                    <div className="flex items-center gap-md">
                      <span className="px-md py-xs bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-full font-bold text-label-md flex items-center gap-xs text-xs">
                        <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></span>
                        Active
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Decorative Element */}
              <div className="mt-xl h-64 rounded-[24px] relative overflow-hidden glass-card flex items-center justify-center p-xl">
                <div className="absolute inset-0 bg-gradient-to-br from-primary to-secondary opacity-5 rounded-full blur-[60px] animate-pulse"></div>
                <div className="relative z-10 text-center max-w-lg flex flex-col items-center">
                  <h4 className="font-headline-md text-headline-md font-extrabold text-on-surface mb-md">Unlock your full teaching potential</h4>
                  <p className="text-on-surface-variant text-body-md mb-xl max-w-md">StudyHub provides advanced tools to track student growth and streamline your classroom management.</p>
                  <div className="flex justify-center gap-lg">
                    <button
                      type="button"
                      onClick={() => setActiveTab('classes')}
                      className="px-xl py-md bg-gradient-to-br from-primary to-secondary text-white rounded-xl font-bold shadow-lg shadow-primary/20 hover:scale-105 transition-transform border-none cursor-pointer"
                    >
                      Create New Class
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('analytics')}
                      className="px-xl py-md bg-surface-container text-on-surface rounded-xl font-bold hover:bg-surface-container-high transition-all border-none cursor-pointer"
                    >
                      View Reports
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'classes' && (
            <>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-md mb-xl">
                <div>
                  <p className="font-label-md text-primary tracking-widest uppercase mb-xs text-xs font-bold">Class Administration</p>
                  <h2 className="font-headline-lg text-on-surface font-extrabold text-xl sm:text-2xl">Manage Classes</h2>
                </div>
                <div className="flex items-center gap-md w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-initial">
                    <select
                      value={selectedClass}
                      onChange={(event) => setSelectedClass(event.target.value)}
                      className="appearance-none bg-surface-container-low border border-outline-variant/20 rounded-xl pl-4 pr-10 py-2 font-label-md text-on-surface-variant focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer h-12 min-w-[140px]"
                    >
                      {classOptions.map((className) => (
                        <option key={className} value={className}>
                          {className}
                        </option>
                      ))}
                    </select>
                    <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-on-surface-variant">expand_more</span>
                  </div>
                  <button
                    disabled={creatingClass}
                    onClick={handleCreateClass}
                    className="bg-gradient-to-br from-primary to-secondary text-white font-bold px-xl py-md rounded-xl flex items-center gap-sm hover:scale-[1.02] active:scale-[0.98] transition-all shadow-lg shadow-primary/20 border-none cursor-pointer h-12"
                  >
                    <span className="material-symbols-outlined text-[20px]">add</span>
                    {creatingClass ? 'Creating...' : 'Create Class'}
                  </button>
                </div>
              </div>

              {createdClassId ? (
                <div className="mb-lg p-md bg-primary-container/20 border border-primary/20 rounded-2xl flex items-center justify-between">
                  <p className="font-label-md text-on-surface font-semibold text-sm">
                    New Class Created! Class ID: <span className="font-mono text-primary font-bold">{createdClassId}</span>
                  </p>
                  <button
                    onClick={() => copyClassId(createdClassId)}
                    className="px-4 py-2 bg-primary text-white rounded-xl font-bold flex items-center gap-sm border-none cursor-pointer hover:bg-primary-hover transition-colors text-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]">content_copy</span>
                    Copy Code
                  </button>
                </div>
              ) : null}

              {classes.loading ? <SkeletonGrid items={2} /> : null}

              {!classes.loading && classes.records.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-xl text-center glass-card rounded-[24px] min-h-[300px]">
                  <span className="material-symbols-outlined text-5xl text-primary/30 mb-2">school</span>
                  <h4 className="font-headline-md text-on-surface font-extrabold">No classes created yet</h4>
                  <p className="font-body-md text-on-surface-variant text-sm mt-1">Select a grade above and click "Create Class" to get started.</p>
                </div>
              ) : null}

              {classes.records.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
                  {classes.records.map((classRecord) => {
                    const studentCount = memberships.records.filter(m => m.className === classRecord.className).length
                    return (
                      <div className="glass-card rounded-[24px] p-lg overflow-hidden relative group flex flex-col justify-between min-h-[220px]" key={classRecord.classId}>
                        <div className="absolute -right-10 -top-10 w-32 h-32 bg-primary/5 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors"></div>
                        <div>
                          <div className="flex justify-between items-start mb-md">
                            <div className="w-12 h-12 rounded-2xl bg-primary-container/10 flex items-center justify-center text-primary">
                              <span className="material-symbols-outlined text-[24px]">school</span>
                            </div>
                            <span className="bg-emerald-500/10 text-emerald-600 px-3 py-1 rounded-full text-xs font-extrabold uppercase">Active</span>
                          </div>
                          <h3 className="font-headline-md text-on-surface font-extrabold text-[18px] group-hover:text-primary transition-colors">{classRecord.className}</h3>
                          <p className="font-body-md text-on-surface-variant text-sm mt-1">ID: {classRecord.classId}</p>
                        </div>
                        <div className="mt-lg pt-md border-t border-outline-variant/10 flex items-center justify-between">
                          <span className="text-sm font-semibold text-on-surface-variant flex items-center gap-xs">
                            <span className="material-symbols-outlined text-[16px]">group</span>
                            {studentCount} {studentCount === 1 ? 'student' : 'students'}
                          </span>
                          <button
                            onClick={() => copyClassId(classRecord.classId)}
                            className="px-3 py-1.5 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-xl flex items-center gap-1 border border-outline-variant/20 transition-transform cursor-pointer font-bold text-xs"
                          >
                            <span className="material-symbols-outlined text-[14px]">content_copy</span>
                            Copy ID
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : null}
            </>
          )}

          {activeTab === 'approvals' && (
            <>
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-md mb-xl">
                <div>
                  <nav className="flex items-center gap-xs text-on-surface-variant mb-xs">
                    <span className="font-label-md text-xs font-semibold">Teacher Dashboard</span>
                    <span className="material-symbols-outlined text-[14px]">chevron_right</span>
                    <span className="font-label-md text-xs font-semibold text-primary">Requests Queue</span>
                  </nav>
                  <h3 className="font-headline-lg text-on-surface font-extrabold text-xl sm:text-2xl">Approval Workflow</h3>
                </div>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="flex items-center gap-sm px-xl py-md font-bold text-primary border border-primary/20 rounded-xl hover:bg-primary/5 transition-all bg-transparent cursor-pointer text-sm w-full sm:w-auto justify-center"
                >
                  <span className="material-symbols-outlined">sync</span>
                  Check for Updates
                </button>
              </div>

              {pendingStudents.loading ? <SkeletonGrid items={2} /> : null}

              {!pendingStudents.loading && pendingStudents.records.length === 0 ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
                  <div className="lg:col-span-3 glass-card rounded-[24px] p-md sm:p-xl flex flex-col items-center justify-center min-h-[400px] text-center">
                    <div className="relative mb-lg">
                      <div className="w-32 h-32 bg-primary/5 rounded-full blur-2xl absolute inset-0 -z-10 animate-pulse"></div>
                      <div className="w-24 h-24 bg-surface-container rounded-3xl flex items-center justify-center shadow-sm">
                        <span className="material-symbols-outlined text-4xl text-primary/40">inbox_customize</span>
                      </div>
                      <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-white dark:bg-surface-container-highest rounded-full flex items-center justify-center shadow-md">
                        <span className="material-symbols-outlined text-green-500 text-[18px]">check_circle</span>
                      </div>
                    </div>
                    <h4 className="font-headline-md text-on-surface font-extrabold text-[20px] mb-xs">Inbox Zero</h4>
                    <p className="text-on-surface-variant font-body-lg text-sm max-w-sm mb-lg">
                      You're all caught up! No pending student requests are waiting for your approval at this moment.
                    </p>
                    <div className="flex gap-md w-full justify-center">
                      <button
                        onClick={() => setActiveTab('analytics')}
                        className="px-xl py-md bg-gradient-to-br from-primary to-secondary text-white font-bold rounded-xl shadow-lg shadow-primary/20 hover:scale-[1.02] transition-all border-none cursor-pointer text-sm w-full sm:w-auto"
                      >
                        Explore Class Analytics
                      </button>
                    </div>
                  </div>

                  <div className="glass-card rounded-[24px] p-md sm:p-lg flex flex-col justify-between min-h-[140px]">
                    <div className="flex items-center justify-between">
                      <span className="p-sm bg-blue-100 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 rounded-xl">
                        <span className="material-symbols-outlined">history</span>
                      </span>
                      <span className="text-xs font-semibold text-on-surface-variant">Last 7 Days</span>
                    </div>
                    <div>
                      <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider text-xs">Processed Requests</p>
                      <p className="font-display-lg text-2xl font-extrabold text-on-surface mt-1">{memberships.records.length}</p>
                    </div>
                  </div>

                  <div className="glass-card rounded-[24px] p-md sm:p-lg flex flex-col justify-between min-h-[140px]">
                    <div className="flex items-center justify-between">
                      <span className="p-sm bg-purple-100 dark:bg-purple-500/10 text-purple-700 dark:text-purple-400 rounded-xl">
                        <span className="material-symbols-outlined">timer</span>
                      </span>
                      <span className="text-xs font-semibold text-on-surface-variant">Response Time</span>
                    </div>
                    <div>
                      <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider text-xs">Average Approval</p>
                      <p className="font-display-lg text-2xl font-extrabold text-on-surface mt-1">4.2h</p>
                    </div>
                  </div>

                  <div className="glass-card rounded-[24px] p-md sm:p-lg flex flex-col justify-between min-h-[140px]">
                    <div className="flex items-center justify-between">
                      <span className="p-sm bg-orange-100 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 rounded-xl">
                        <span className="material-symbols-outlined">group</span>
                      </span>
                      <span className="text-xs font-semibold text-on-surface-variant">Class Capacity</span>
                    </div>
                    <div className="w-full">
                      <p className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider text-xs">Total Students</p>
                      <p className="font-display-lg text-2xl font-extrabold text-on-surface mt-1 mb-2">{memberships.records.length}</p>
                      <div className="h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-br from-primary to-secondary rounded-full" style={{ width: `${Math.min(100, (memberships.records.length / 200) * 100)}%` }}></div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}

              {!pendingStudents.loading && pendingStudents.records.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg">
                  {pendingStudents.records.map((request) => (
                    <div className="glass-card rounded-[24px] p-md sm:p-lg flex flex-col justify-between min-h-[220px]" key={request.id}>
                      <div>
                        <div className="flex justify-between items-start mb-md">
                          <div className="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary font-bold text-lg">
                            {request.fullName.charAt(0).toUpperCase()}
                          </div>
                          <span className="bg-amber-500/10 text-amber-600 px-3 py-1 rounded-full text-xs font-extrabold uppercase">Pending</span>
                        </div>
                        <h4 className="font-headline-md text-on-surface font-extrabold text-[16px]">{request.fullName}</h4>
                        <p className="text-on-surface-variant text-xs mt-1">{request.email}</p>
                        <p className="text-on-surface-variant text-xs mt-2 font-semibold">Requested: {formatTimestamp(request.requestedDate)}</p>
                      </div>
                      <div className="mt-lg pt-md border-t border-outline-variant/10 grid grid-cols-2 gap-md">
                        <button
                          type="button"
                          onClick={() => approveStudent(request.id)}
                          className="py-2.5 bg-gradient-to-br from-primary to-secondary text-white font-bold rounded-xl flex items-center justify-center gap-xs border-none cursor-pointer text-xs hover:scale-[1.02] transition-transform shadow-md shadow-primary/10"
                        >
                          <span className="material-symbols-outlined text-[16px]">check</span>
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectStudent(request.id)}
                          className="py-2.5 bg-error/10 hover:bg-error/20 text-error font-bold rounded-xl flex items-center justify-center gap-xs border-none cursor-pointer text-xs hover:scale-[1.02] transition-transform"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          )}

          {activeTab === 'students' && (
            <>
              <div className="mb-xl">
                <span className="text-primary font-bold uppercase tracking-widest text-[12px] mb-xs block">Directory</span>
                <h2 className="font-headline-lg text-on-surface font-extrabold text-xl sm:text-2xl">Joined Students</h2>
                <p className="text-on-surface-variant font-body-md text-sm mt-1">Detailed directory of active learners currently enrolled in your curriculum.</p>
              </div>

              {/* Bento stats row */}
              <div className="grid grid-cols-12 gap-lg mb-xl">
                <div className="col-span-12 lg:col-span-8 glass-card rounded-[24px] p-md sm:p-lg flex flex-col sm:flex-row justify-between items-start sm:items-center gap-lg">
                  <div className="flex flex-wrap items-center gap-xl">
                    <div className="flex flex-col">
                      <span className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Total Students</span>
                      <span className="font-display-lg text-4xl font-extrabold text-primary mt-1">{studentRows.length}</span>
                    </div>
                    <div className="hidden sm:block h-12 w-[1px] bg-outline-variant/20"></div>
                    <div className="flex flex-col">
                      <span className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Avg. Progress</span>
                      <span className="font-display-lg text-4xl font-extrabold text-secondary mt-1">
                        {studentRows.length ? `${Math.round(studentRows.reduce((sum, r) => sum + parseInt(r.averageScore), 0) / studentRows.length)}%` : '0%'}
                      </span>
                    </div>
                    <div className="hidden sm:block h-12 w-[1px] bg-outline-variant/20"></div>
                    <div className="flex flex-col">
                      <span className="text-on-surface-variant text-[12px] font-bold uppercase tracking-wider">Completion</span>
                      <span className="font-display-lg text-4xl font-extrabold text-tertiary mt-1">{completionPercentage}%</span>
                    </div>
                  </div>
                  <div className="flex items-end gap-1.5 h-16 self-start sm:self-auto">
                    <div className="w-2.5 bg-primary/20 h-6 rounded-full"></div>
                    <div className="w-2.5 bg-primary/40 h-10 rounded-full"></div>
                    <div className="w-2.5 bg-primary/60 h-14 rounded-full"></div>
                    <div className="w-2.5 bg-primary h-12 rounded-full"></div>
                    <div className="w-2.5 bg-primary/30 h-8 rounded-full"></div>
                  </div>
                </div>

                <div className="col-span-12 lg:col-span-4 glass-card rounded-[24px] p-md sm:p-lg bg-primary-container text-on-primary-container relative overflow-hidden flex flex-col justify-center min-h-[120px]">
                  <div className="relative z-10">
                    <h4 className="font-headline-md text-on-primary-container font-extrabold text-lg">Growth Report</h4>
                    <p className="font-body-md text-sm opacity-80 mt-1">Your student base grew by 12% this month.</p>
                  </div>
                  <span className="material-symbols-outlined absolute -right-6 -bottom-6 text-[100px] opacity-10">trending_up</span>
                </div>
              </div>

              {memberships.loading ? <SkeletonGrid items={2} /> : null}

              {!memberships.loading && studentRows.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-xl text-center glass-card rounded-[24px] min-h-[300px]">
                  <span className="material-symbols-outlined text-5xl text-primary/30 mb-2">group</span>
                  <h4 className="font-headline-md text-on-surface font-extrabold">No students joined yet</h4>
                  <p className="font-body-md text-on-surface-variant text-sm mt-1">Once students enter your class codes, they will show up here.</p>
                </div>
              ) : null}

              {studentRows.length > 0 ? (
                <div className="glass-card rounded-[24px] overflow-hidden border border-outline-variant/10">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-container-low/50">
                          <th className="px-lg py-lg font-label-md text-on-surface-variant text-[12px] uppercase font-bold tracking-wider">Student Name</th>
                          <th className="px-lg py-lg font-label-md text-on-surface-variant text-[12px] uppercase font-bold tracking-wider">Class</th>
                          <th className="px-lg py-lg font-label-md text-on-surface-variant text-[12px] uppercase font-bold tracking-wider font-bold">Joined Date</th>
                          <th className="px-lg py-lg font-label-md text-on-surface-variant text-[12px] uppercase font-bold tracking-wider">Test Attempts</th>
                          <th className="px-lg py-lg font-label-md text-on-surface-variant text-[12px] uppercase font-bold tracking-wider">Avg. Score</th>
                          <th className="px-lg py-lg font-label-md text-on-surface-variant text-[12px] uppercase font-bold tracking-wider">Completion</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/10">
                        {studentRows.map((student) => {
                          const avgVal = parseInt(student.averageScore) || 0
                          const completionVal = parseInt(student.completion) || 0
                          return (
                            <tr className="hover:bg-surface-container-lowest transition-colors group" key={student.membershipId}>
                              <td className="px-lg py-lg">
                                <div className="flex items-center gap-md">
                                  <div className="w-10 h-10 rounded-full bg-primary-fixed flex items-center justify-center text-primary font-bold">
                                    {student.fullName.charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <p className="font-label-md text-on-surface font-extrabold text-sm">{student.fullName}</p>
                                    <p className="text-xs text-on-surface-variant">{student.email}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-lg py-lg text-sm text-on-surface font-semibold">{student.className}</td>
                              <td className="px-lg py-lg text-sm text-on-surface">{formatTimestamp(student.joinedAt)}</td>
                              <td className="px-lg py-lg">
                                <span className="px-3 py-1 bg-surface-container text-primary rounded-full text-xs font-bold">{student.quizAttempts} attempts</span>
                              </td>
                              <td className="px-lg py-lg">
                                <div className="flex items-center gap-sm">
                                  <div className="w-16 h-2 bg-surface-container rounded-full overflow-hidden">
                                    <div className={`h-full ${avgVal < 50 ? 'bg-error' : 'bg-primary'}`} style={{ width: `${avgVal}%` }}></div>
                                  </div>
                                  <span className={`text-xs font-bold ${avgVal < 50 ? 'text-error' : 'text-primary'}`}>{student.averageScore}</span>
                                </div>
                              </td>
                              <td className="px-lg py-lg">
                                <div className="flex items-center gap-sm">
                                  <div className="w-16 h-2 bg-surface-container rounded-full overflow-hidden">
                                    <div className="h-full bg-gradient-to-r from-primary to-secondary" style={{ width: `${completionVal}%` }}></div>
                                  </div>
                                  <span className="text-xs font-bold text-on-surface">{student.completion}</span>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </>
          )}

          {activeTab === 'analytics' && (
            <>
              <div className="flex justify-between items-center mb-xl">
                <div>
                  <p className="font-label-md text-primary tracking-widest uppercase mb-xs text-xs font-bold">Learning Analytics</p>
                  <h2 className="font-headline-lg text-on-surface font-extrabold text-xl sm:text-2xl">Student Performance</h2>
                </div>
                <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-xs font-extrabold">{teacherAttempts.records.length} Attempts</span>
              </div>

              {teacherAttempts.loading ? <SkeletonGrid items={2} /> : null}

              {!teacherAttempts.loading && teacherAttempts.records.length === 0 ? (
                <div className="flex flex-col items-center justify-center p-xl text-center glass-card rounded-[24px] min-h-[300px]">
                  <span className="material-symbols-outlined text-5xl text-primary/30 mb-2">analytics</span>
                  <h4 className="font-headline-md text-on-surface font-extrabold">No test attempts submitted yet</h4>
                  <p className="font-body-md text-on-surface-variant text-sm mt-1">Once students complete quizzes, performance data will populate here.</p>
                </div>
              ) : null}

              {teacherAttempts.records.length > 0 ? (
                <div className="grid grid-cols-12 gap-lg">
                  <div className="col-span-12 lg:col-span-8 glass-card rounded-[24px] p-lg flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-lg">
                        <h3 className="font-headline-md text-on-surface font-extrabold text-lg">Recent Test Attempts</h3>
                        <span className="px-3 py-1 bg-secondary/10 text-secondary rounded-full text-xs font-bold">Last 7 Days</span>
                      </div>
                      <div className="space-y-md">
                        {teacherAttempts.records.slice(0, 5).map((attempt) => (
                          <div className="flex items-center justify-between p-md bg-surface-container-low/40 rounded-2xl border border-outline-variant/10 hover:bg-surface-container-low/80 transition-colors" key={attempt.id}>
                            <div className="flex items-center gap-md">
                              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold">
                                {attempt.studentName.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <h4 className="font-label-md text-on-surface font-bold text-sm">{attempt.studentName}</h4>
                                <p className="text-xs text-on-surface-variant font-semibold">{attempt.subject} · {attempt.testTitle}</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <span className="text-lg font-extrabold text-primary">{attempt.percentage}%</span>
                              <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider">{attempt.percentage >= 80 ? 'Top Tier' : attempt.percentage >= 50 ? 'Average' : 'Critical'}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-12 lg:col-span-4 glass-card rounded-[24px] p-lg flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-sm mb-lg">
                        <span className="material-symbols-outlined text-primary">book</span>
                        <h3 className="text-on-surface font-extrabold text-lg">Subject Performance</h3>
                      </div>
                      <div className="space-y-lg">
                        {subjectAverages.map((subject) => (
                          <div key={subject.subject}>
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-sm font-bold text-on-surface">{subject.subject}</span>
                              <span className={`text-xs font-bold ${subject.average < 50 ? 'text-error' : 'text-primary'}`}>{subject.average}% Avg</span>
                            </div>
                            <div className="h-2 w-full bg-surface-container rounded-full overflow-hidden">
                              <div className={`h-full ${subject.average < 50 ? 'bg-error' : 'bg-primary'}`} style={{ width: `${subject.average}%` }}></div>
                            </div>
                            {subject.average < 50 && (
                              <p className="text-[10px] text-error mt-1 flex items-center gap-0.5">
                                <span className="material-symbols-outlined text-[12px]">warning</span> Critical Attention Required
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-12 lg:col-span-6 glass-card rounded-[24px] p-lg flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-sm mb-lg">
                        <div className="w-10 h-10 rounded-full bg-error/10 flex items-center justify-center text-error">
                          <span className="material-symbols-outlined">trending_down</span>
                        </div>
                        <h3 className="text-on-surface font-extrabold text-lg">Weak Students</h3>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                        {(weakStudents.length ? weakStudents : studentPerformanceRows.slice(-2)).map((student) => (
                          <div className="p-md rounded-2xl bg-surface-container-low/40 border border-outline-variant/10 flex flex-col items-center text-center" key={student.studentId}>
                            <div className="w-12 h-12 rounded-full bg-error/10 flex items-center justify-center text-error font-extrabold text-sm mb-2 border border-error/20">
                              {student.studentName.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-sm font-extrabold text-on-surface">{student.studentName}</span>
                            <span className="text-xs text-error font-bold mt-1">{student.average}% Proficiency</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="col-span-12 lg:col-span-6 glass-card rounded-[24px] p-lg flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-sm mb-lg">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                          <span className="material-symbols-outlined">star</span>
                        </div>
                        <h3 className="text-on-surface font-extrabold text-lg">Strong Students</h3>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                        {(strongStudents.length ? strongStudents : studentPerformanceRows.slice(0, 2)).map((student) => (
                          <div className="p-md rounded-2xl bg-surface-container-low/40 border border-outline-variant/10 flex flex-col items-center text-center" key={student.studentId}>
                            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary font-extrabold text-sm mb-2 border border-primary/20">
                              {student.studentName.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-sm font-extrabold text-on-surface">{student.studentName}</span>
                            <span className="text-xs text-primary font-bold mt-1">{student.average}% Proficiency</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function StudentDashboard() {
  const { user, userProfile } = useAuth()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const studentProfile = useStudentProfile(user?.uid)
  const memberships = useStudentClassMemberships(user?.uid, userProfile?.schoolId)
  const attempts = useStudentQuizAttempts(user?.uid, userProfile?.schoolId)
  const [classId, setClassId] = useState('')
  const [joining, setJoining] = useState(false)
  const [showJoinForm, setShowJoinForm] = useState(false)
  const joinedClass = memberships.records[0] ?? null
  const courses = useMemo(() => getCoursesForClass(joinedClass?.className), [joinedClass?.className])
  const [selectedCourseId, setSelectedCourseId] = useState('')
  const selectedCourse = useMemo(
    () => getCourseById(joinedClass?.className, selectedCourseId) ?? courses[0] ?? null,
    [courses, joinedClass?.className, selectedCourseId],
  )
  const [quizSession, setQuizSession] = useState<QuizSession | null>(null)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [visitedQuestionIds, setVisitedQuestionIds] = useState<Set<string>>(new Set())
  const [remainingSeconds, setRemainingSeconds] = useState(testDurationSeconds)
  const [submittingQuiz, setSubmittingQuiz] = useState(false)
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null)

  const [teacherProfile, setTeacherProfile] = useState<{ fullName: string } | null>(null)

  useEffect(() => {
    const teacherId = joinedClass?.teacherId
    if (!teacherId) {
      setTeacherProfile(null)
      return
    }

    const unsubscribe = onSnapshot(
      doc(db, 'teachers', teacherId),
      (snapshot) => {
        if (snapshot.exists()) {
          setTeacherProfile(snapshot.data() as { fullName: string })
        }
      },
      (error) => {
        console.error('Error loading teacher profile:', error)
      },
    )

    return unsubscribe
  }, [joinedClass?.teacherId])

  // Sub-navigation state
  const [activeTab, setActiveTab] = useState<'dashboard' | 'courses' | 'analytics' | 'profile'>('dashboard')
  const [selectedCategory, setSelectedCategory] = useState<'prastuti' | 'anubhav' | 'geomagic' | null>(null)
  const [selectedClass, setSelectedClass] = useState<string | null>(null)
  const [reviewQuestions, setReviewQuestions] = useState<QuizQuestion[] | null>(null)
  const [reviewMode, setReviewMode] = useState(false)
  const [activeSubjectTab, setActiveSubjectTab] = useState<'videos' | 'materials' | 'tests'>('videos')
  const [lastQuizCourse, setLastQuizCourse] = useState<CourseSubject | null>(null)
  const [lastQuizTestId, setLastQuizTestId] = useState<string>('')

  const preparedQuestions = useMemo<PreparedQuestion[]>(
    () => (quizSession ? prepareQuestions(quizSession.questions) : []),
    [quizSession],
  )
  const currentQuestion = preparedQuestions[currentQuestionIndex]
  const averageScore = average(attempts.records.map((attempt) => attempt.percentage))
  const highestScore = attempts.records.length
    ? Math.max(...attempts.records.map((attempt) => attempt.percentage))
    : 0
  const lowestScore = attempts.records.length
    ? Math.min(...attempts.records.map((attempt) => attempt.percentage))
    : 0
  const subjectAverages = getSubjectAverages(attempts.records)
  const completionPercentage = getCompletionPercentage(attempts.records, courses)

  const handleLogout = async () => {
    await signOut(auth)
    toast.success('Signed out')
  }

  const handleJoinClass = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!user?.uid || !userProfile?.schoolId) {
      toast.error('Student profile is not ready.')
      return
    }

    if (!classId.trim()) {
      toast.error('Enter a Class ID.')
      return
    }

    setJoining(true)

    try {
      await joinClass({
        classId,
        schoolId: userProfile.schoolId,
        studentId: user.uid,
        studentEmail: studentProfile.record?.email || userProfile.email || user.email || '',
        studentName: studentProfile.record?.fullName || userProfile.fullName || user.displayName || 'Student',
      })
      setClassId('')
      setShowJoinForm(false)
      toast.success('Class joined')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to join class.')
    } finally {
      setJoining(false)
    }
  }



  const finishQuiz = useCallback(async () => {
    if (!quizSession || !joinedClass || !user?.uid || !userProfile?.schoolId) {
      return
    }

    const test = getTestById(quizSession.course, quizSession.testId)

    if (!test) {
      return
    }

    setSubmittingQuiz(true)

    try {
      const durationSeconds = Math.min(
        testDurationSeconds,
        Math.max(0, Math.round((Date.now() - quizSession.startedAt.getTime()) / 1000)),
      )
      const attemptCount = attempts.records.filter(
        (record) => record.courseId === quizSession.course.id && record.testId === test.id,
      ).length
      const attemptNumber = attemptCount + 1

      const result = await submitQuizAttempt({
        answers,
        classId: joinedClass.classId,
        className: joinedClass.className,
        courseId: quizSession.course.id,
        durationSeconds,
        questions: quizSession.questions,
        schoolId: userProfile.schoolId,
        startedAt: quizSession.startedAt,
        studentId: user.uid,
        studentName: studentProfile.record?.fullName ?? userProfile.fullName,
        subject: quizSession.course.name,
        teacherId: joinedClass.teacherId,
        testId: test.id,
        testTitle: test.title,
        attemptNumber,
      })
      setQuizResult({ ...result, durationSeconds })
      setReviewQuestions(quizSession.questions)
      setQuizSession(null)
      toast.success('Test submitted')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to submit test.')
    } finally {
      setSubmittingQuiz(false)
    }
  }, [answers, attempts.records, joinedClass, quizSession, studentProfile.record, user, userProfile])

  useEffect(() => {
    if (!quizSession || submittingQuiz) {
      return undefined
    }

    const timerId = window.setInterval(() => {
      const elapsedSeconds = Math.round((Date.now() - quizSession.startedAt.getTime()) / 1000)
      const nextRemainingSeconds = Math.max(0, testDurationSeconds - elapsedSeconds)
      setRemainingSeconds(nextRemainingSeconds)

      if (nextRemainingSeconds === 0) {
        window.clearInterval(timerId)
        void finishQuiz()
      }
    }, 1000)

    return () => window.clearInterval(timerId)
  }, [finishQuiz, quizSession, submittingQuiz])

  useEffect(() => {
    if (!currentQuestion) {
      return
    }

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisitedQuestionIds((current) => {
      const next = new Set(current)
      next.add(currentQuestion.id)
      return next
    })
  }, [currentQuestion])

  const startQuiz = (course: CourseSubject, testId: string) => {
    const test = getTestById(course, testId)

    if (!test) {
      return
    }

    setLastQuizCourse(course)
    setLastQuizTestId(testId)

    setQuizSession({
      course,
      questions: getQuestionsForTest(course, test),
      startedAt: new Date(),
      testId,
    })
    setAnswers({})
    setCurrentQuestionIndex(0)
    setVisitedQuestionIds(new Set())
    setRemainingSeconds(testDurationSeconds)
    setQuizResult(null)
    setReviewQuestions(null)
    setReviewMode(false)
  }

  const handleReviewAttempt = (attempt: QuizAttemptRecord, test: CourseTest) => {
    if (!selectedCourse) return
    const allQuestions = getAllQuestionsForTest(selectedCourse, test)
    const answersMap: Record<string, string> = {}
    attempt.answers.forEach((ans: any) => {
      answersMap[ans.questionId] = ans.selectedAnswer
    })
    const attemptedQuestionIds = new Set(attempt.answers.map((ans: any) => ans.questionId))
    const attemptedQuestions = allQuestions.filter((q) => attemptedQuestionIds.has(q.id))

    setAnswers(answersMap)
    setReviewQuestions(attemptedQuestions)
    setReviewMode(true)
    setQuizResult({
      correct: attempt.correct,
      percentage: attempt.percentage,
      score: attempt.score,
      wrong: attempt.wrong,
      durationSeconds: attempt.duration,
      attemptNumber: attempt.attemptNumber,
    })
    setCurrentQuestionIndex(0)
  }

  const firstError = studentProfile.error ?? memberships.error ?? attempts.error

  // Render Quiz Session (CBT Mode)
  if (quizSession && currentQuestion) {
    const test = getTestById(quizSession.course, quizSession.testId)
    const totalQuestions = preparedQuestions.length
    const pct = totalQuestions ? Math.round(((currentQuestionIndex + 1) / totalQuestions) * 100) : 0

    return (
      <div className="flex h-screen overflow-hidden bg-background text-on-surface">
        {/* Sidebar Navigation */}
        <aside className="hidden md:flex fixed left-0 top-0 h-full w-[280px] bg-inverse-surface dark:bg-surface-container-lowest flex-col py-xl px-md shadow-md z-50">
          <div className="mb-xl flex items-center gap-sm px-4">
            <div className="w-10 h-10 brand-gradient-bg rounded-lg flex items-center justify-center">
              <span className="material-symbols-outlined text-white">auto_stories</span>
            </div>
            <h1 className="font-display-lg text-display-lg text-primary-fixed-dim tracking-tight text-[20px] sm:text-[24px] md:text-[28px] font-bold">StudyHub</h1>
          </div>
          <div className="flex-1 px-4 text-primary-fixed-dim opacity-80 text-sm space-y-4">
            <p className="font-bold text-[16px] border-b border-outline-variant/10 pb-2">Focused Test Mode</p>
            <p className="text-xs">Sidebar navigation is disabled during active quiz to ensure maximum focus.</p>
          </div>
          <div className="mt-auto border-t border-outline-variant/10 pt-md px-4">
            <p className="text-xs text-surface-variant opacity-50">StudyHub</p>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 ml-0 md:ml-[280px] flex flex-col relative overflow-y-auto">
          {/* Top Navigation Bar */}
          <header className="fixed top-0 right-0 w-full md:w-[calc(100%-280px)] h-16 bg-surface/70 backdrop-blur-md z-40 border-b border-outline-variant/20 flex justify-between items-center px-4 md:px-gutter shadow-sm">
            <div className="flex items-center gap-md">
              <div className="flex flex-col">
                <span className="font-label-md text-primary font-bold text-sm">{quizSession.course.name}</span>
                <span className="text-xs text-on-surface-variant">{test?.title ?? 'Practice Test'}</span>
              </div>
            </div>
            <div className="flex items-center gap-xl">
              <div className="flex items-center gap-sm bg-surface-container-high px-md py-xs rounded-full border border-outline-variant/20">
                <span className="material-symbols-outlined text-primary scale-75" style={{ fontVariationSettings: "'FILL' 1" }}>timer</span>
                <span className="font-bold text-primary tabular-nums" id="timer">{formatDuration(remainingSeconds)}</span>
              </div>
            </div>
          </header>

          {/* Quiz Content Canvas */}
          <div className="flex-1 pt-24 pb-32 px-gutter max-w-5xl mx-auto w-full">
            {/* Question Header */}
            <div className="mb-xl flex flex-col md:flex-row md:items-end justify-between gap-md">
              <div>
                <span className="inline-block px-md py-xs bg-primary-fixed-dim text-on-primary-fixed font-bold rounded-full text-xs mb-sm uppercase tracking-wider">
                  Question {currentQuestionIndex + 1} of {totalQuestions}
                </span>
                <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[18px] sm:text-[20px] md:text-[24px] mt-2">
                  {currentQuestion.prompt}
                </h2>
              </div>
            </div>

            {/* Progress Track */}
            <div className="w-full h-1 bg-surface-container rounded-full mb-xl overflow-hidden">
              <div className="h-full brand-gradient-bg transition-all duration-700" style={{ width: `${pct}%` }}></div>
            </div>

            {/* Multi-Choice Options */}
            <div className="grid grid-cols-1 gap-md">
              {currentQuestion.options.map((option, index) => {
                const charCode = String.fromCharCode(65 + index); // A, B, C, D
                const isSelected = answers[currentQuestion.id] === option;
                
                return (
                  <button
                    key={option}
                    onClick={() => setAnswers((current) => ({ ...current, [currentQuestion.id]: option }))}
                    className={`option-card glass-card group flex items-center p-lg rounded-xl text-left border-2 transition-all duration-300 ${
                      isSelected ? 'border-primary bg-primary/5 shadow-md shadow-primary/5' : 'border-transparent hover:border-primary/40 hover:scale-[1.01]'
                    }`}
                  >
                    <div className={`w-12 h-12 rounded-lg flex items-center justify-center font-bold mr-lg transition-colors ${
                      isSelected ? 'bg-primary text-white' : 'bg-surface-container text-primary group-hover:bg-primary group-hover:text-white'
                    }`}>
                      {charCode}
                    </div>
                    <div className="flex-1">
                      <p className="font-body-md text-on-surface">{option}</p>
                    </div>
                    <div>
                      {isSelected ? (
                        <span className="material-symbols-outlined text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                      ) : (
                        <span className="material-symbols-outlined text-outline opacity-0 group-hover:opacity-100 transition-opacity">radio_button_unchecked</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Bottom Nav Question Index Circles */}
            <div className="mt-xl flex flex-wrap gap-2 justify-center">
              {preparedQuestions.map((q, idx) => {
                const isAns = Boolean(answers[q.id])
                const isVis = visitedQuestionIds.has(q.id)
                const isCurr = idx === currentQuestionIndex

                let btnClass = 'bg-outline-variant/20 text-outline'
                if (isAns) {
                  btnClass = 'bg-primary/20 text-primary border border-primary'
                } else if (isVis) {
                  btnClass = 'bg-error/10 text-error border border-error'
                }
                
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentQuestionIndex(idx)}
                    className={`w-10 h-10 rounded-full font-bold flex items-center justify-center text-sm transition-all ${btnClass} ${
                      isCurr ? 'ring-2 ring-primary ring-offset-2 scale-110' : 'hover:scale-105'
                    }`}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>

            {/* Controls */}
            <div className="mt-xl flex justify-between items-center">
              <button
                disabled={currentQuestionIndex === 0}
                onClick={() => setCurrentQuestionIndex((index) => Math.max(0, index - 1))}
                className="flex items-center gap-sm px-lg py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all disabled:opacity-40 disabled:hover:bg-white disabled:pointer-events-none"
              >
                <span className="material-symbols-outlined">arrow_back</span> Previous
              </button>
              <button
                disabled={currentQuestionIndex === totalQuestions - 1}
                onClick={() => setCurrentQuestionIndex((index) => Math.min(totalQuestions - 1, index + 1))}
                className="flex items-center gap-sm px-lg py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all disabled:opacity-40 disabled:hover:bg-white disabled:pointer-events-none"
              >
                Next <span className="material-symbols-outlined">arrow_forward</span>
              </button>
              <button
                disabled={submittingQuiz}
                onClick={() => void finishQuiz()}
                className="brand-gradient-bg text-white px-lg py-sm rounded-xl font-label-md hover:scale-[1.02] active:scale-95 transition-all shadow-md"
              >
                {submittingQuiz ? 'Submitting...' : 'Submit Test'}
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // Render Dedicated Result Page
  if (quizResult) {
    if (reviewMode && reviewQuestions) {
      const activeReviewQuestion = reviewQuestions[currentQuestionIndex]
      const totalQuestions = reviewQuestions.length

      return (
        <div className="flex min-h-screen bg-background text-on-surface">
          {/* Mobile Drawer Overlay */}
          {isMobileMenuOpen && (
            <div
              className="fixed inset-0 bg-black/60 z-40 md:hidden"
              onClick={() => setIsMobileMenuOpen(false)}
            />
          )}

          {/* Sidebar */}
          <aside className={`fixed left-0 top-0 h-full w-[280px] bg-inverse-surface dark:bg-surface-container-lowest shadow-md flex flex-col py-xl px-md z-50 transition-all duration-300 ${
            isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
          }`}>
            <div className="mb-xl flex items-center justify-between px-4">
              <div className="flex items-center gap-sm">
                <div className="w-10 h-10 brand-gradient-bg rounded-lg flex items-center justify-center">
                  <span className="material-symbols-outlined text-white">auto_stories</span>
                </div>
                <h1 className="font-display-lg text-display-lg text-primary-fixed-dim tracking-tight text-[20px] sm:text-[24px] md:text-[28px] font-bold">StudyHub</h1>
              </div>
              <button
                aria-label="Close menu"
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition-colors bg-transparent border-none cursor-pointer md:hidden flex items-center justify-center"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <nav className="flex-1 space-y-sm px-4">
              <p className="font-bold text-white/80 pb-2">Reviewing Answers</p>
              <button
                onClick={() => {
                  setReviewMode(false)
                  setCurrentQuestionIndex(0)
                  setIsMobileMenuOpen(false)
                }}
                className="w-full flex items-center gap-md py-sm px-4 rounded-xl text-surface-variant hover:text-white hover:bg-primary-container/20 font-bold transition-all bg-transparent border-none text-left cursor-pointer"
              >
                <span className="material-symbols-outlined">arrow_back</span>
                Back to Results
              </button>
            </nav>
          </aside>

          {/* Main Content Area */}
          <main className="flex-1 ml-0 md:ml-[280px] flex flex-col relative overflow-y-auto transition-all duration-300">
            <header className="fixed top-0 right-0 w-full md:w-[calc(100%-280px)] h-16 bg-surface/70 backdrop-blur-md z-40 border-b border-outline-variant/20 flex justify-between items-center px-md sm:px-gutter shadow-sm">
              <div className="flex items-center gap-md">
                <button
                  aria-label="Toggle menu"
                  type="button"
                  onClick={() => setIsMobileMenuOpen((current) => !current)}
                  className="p-2 rounded-full hover:bg-surface-container-low transition-colors bg-transparent border-none cursor-pointer flex items-center justify-center text-on-surface-variant md:hidden"
                >
                  <span className="material-symbols-outlined">menu</span>
                </button>
                <span className="font-label-md text-primary font-bold">Review Mode</span>
              </div>
            </header>

            <div className="flex-1 pt-24 pb-32 px-gutter max-w-5xl mx-auto w-full">
              <div className="mb-xl">
                <span className="inline-block px-md py-xs bg-primary-fixed-dim text-on-primary-fixed font-bold rounded-full text-xs mb-sm uppercase tracking-wider">
                  Question {currentQuestionIndex + 1} of {totalQuestions}
                </span>
                <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[18px] sm:text-[20px] md:text-[24px] mt-2">
                  {activeReviewQuestion.prompt}
                </h2>
              </div>

              {/* Question Circles Nav */}
              <div className="mb-xl flex flex-wrap gap-2 justify-center">
                {reviewQuestions.map((q, idx) => {
                  const userAns = answers[q.id] ?? ''
                  const isCorrect = userAns === q.answer
                  const isCurr = idx === currentQuestionIndex

                  const btnClass = isCorrect ? 'bg-primary/25 text-primary border border-primary' : 'bg-error/20 text-error border border-error'
                  
                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentQuestionIndex(idx)}
                      className={`w-10 h-10 rounded-full font-bold flex items-center justify-center text-sm transition-all ${btnClass} ${
                        isCurr ? 'ring-2 ring-primary ring-offset-2 scale-110' : 'hover:scale-105'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  )
                })}
              </div>

              {/* Options Grid */}
              <div className="grid grid-cols-1 gap-md">
                {activeReviewQuestion.options.map((option, index) => {
                  const charCode = String.fromCharCode(65 + index)
                  const userAns = answers[activeReviewQuestion.id] ?? ''
                  const correctAns = activeReviewQuestion.answer
                  const isUserSelection = option === userAns
                  const isCorrectSelection = option === correctAns

                  let borderClass = 'border-transparent'
                  let bgClass = ''
                  let icon = 'radio_button_unchecked'

                  if (isCorrectSelection) {
                    borderClass = 'border-primary'
                    bgClass = 'bg-primary/5 shadow-md shadow-primary/5'
                    icon = 'check_circle'
                  } else if (isUserSelection && userAns !== correctAns) {
                    borderClass = 'border-error'
                    bgClass = 'bg-error/5'
                    icon = 'cancel'
                  }

                  return (
                    <button
                      key={option}
                      disabled
                      className={`option-card glass-card flex items-center p-lg rounded-xl text-left border-2 transition-all duration-300 cursor-not-allowed ${borderClass} ${bgClass}`}
                    >
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center font-bold mr-lg text-white ${
                        isCorrectSelection ? 'bg-primary' : (isUserSelection ? 'bg-error' : 'bg-surface-container text-primary')
                      }`}>
                        {charCode}
                      </div>
                      <div className="flex-1">
                        <p className="font-body-md text-on-surface">{option}</p>
                      </div>
                      <div>
                        <span className={`material-symbols-outlined ${isCorrectSelection ? 'text-primary' : (isUserSelection ? 'text-error' : 'text-outline')}`} style={{ fontVariationSettings: icon !== 'radio_button_unchecked' ? "'FILL' 1" : '' }}>
                          {icon}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Controls */}
              <div className="mt-xl flex justify-between items-center">
                <button
                  disabled={currentQuestionIndex === 0}
                  onClick={() => setCurrentQuestionIndex((index) => Math.max(0, index - 1))}
                  className="flex items-center gap-sm px-lg py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all disabled:opacity-40 disabled:hover:bg-white disabled:pointer-events-none"
                >
                  <span className="material-symbols-outlined">arrow_back</span> Previous
                </button>
                <button
                  disabled={currentQuestionIndex === totalQuestions - 1}
                  onClick={() => setCurrentQuestionIndex((index) => Math.min(totalQuestions - 1, index + 1))}
                  className="flex items-center gap-sm px-lg py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all disabled:opacity-40 disabled:hover:bg-white disabled:pointer-events-none"
                >
                  Next <span className="material-symbols-outlined">arrow_forward</span>
                </button>
                <button
                  onClick={() => {
                    setReviewMode(false)
                    setCurrentQuestionIndex(0)
                  }}
                  className="brand-gradient-bg text-white px-lg py-sm rounded-xl font-label-md hover:scale-[1.02] active:scale-95 transition-all shadow-md"
                >
                  Back to Results
                </button>
              </div>
            </div>
          </main>
        </div>
      )
    }

    return (
      <div className="flex min-h-screen bg-background text-on-surface">
        {/* Mobile Drawer Overlay */}
        {isMobileMenuOpen && (
          <div
            className="fixed inset-0 bg-black/60 z-40 md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}

        {/* Sidebar */}
        <aside className={`fixed left-0 top-0 h-full w-[280px] bg-inverse-surface dark:bg-surface-container-lowest shadow-md flex flex-col py-xl px-md z-50 transition-all duration-300 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}>
          <div className="mb-xl flex items-center justify-between px-4">
            <div className="flex items-center gap-sm">
              <div className="w-10 h-10 brand-gradient-bg rounded-lg flex items-center justify-center">
                <span className="material-symbols-outlined text-white">auto_stories</span>
              </div>
              <h1 className="font-display-lg text-display-lg text-primary-fixed-dim tracking-tight text-[20px] sm:text-[24px] md:text-[28px] font-bold">StudyHub</h1>
            </div>
            <button
              aria-label="Close menu"
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="p-2 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition-colors bg-transparent border-none cursor-pointer md:hidden flex items-center justify-center"
            >
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
          <nav className="flex-1 space-y-sm px-4">
            <button
              onClick={() => {
                setQuizResult(null)
                setReviewQuestions(null)
                setReviewMode(false)
                setIsMobileMenuOpen(false)
              }}
              className="w-full flex items-center gap-md py-sm px-4 rounded-xl text-surface-variant hover:text-white hover:bg-primary-container/20 font-bold transition-all bg-transparent border-none text-left cursor-pointer"
            >
              <span className="material-symbols-outlined">arrow_back</span>
              Back to Course
            </button>
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 ml-0 md:ml-[280px] flex flex-col relative overflow-y-auto transition-all duration-300">
          <header className="fixed top-0 right-0 w-full md:w-[calc(100%-280px)] h-16 bg-surface/70 backdrop-blur-md z-40 border-b border-outline-variant/20 flex justify-between items-center px-md sm:px-gutter shadow-sm">
            <div className="flex items-center gap-md">
              <button
                aria-label="Toggle menu"
                type="button"
                onClick={() => setIsMobileMenuOpen((current) => !current)}
                className="p-2 rounded-full hover:bg-surface-container-low transition-colors bg-transparent border-none cursor-pointer flex items-center justify-center text-on-surface-variant md:hidden"
              >
                <span className="material-symbols-outlined">menu</span>
              </button>
              <span className="font-label-md text-primary font-bold">Quiz Results</span>
            </div>
          </header>

          <div className="flex-1 pt-24 pb-32 px-gutter max-w-4xl mx-auto w-full text-center">
            <div className="glass-card p-xl rounded-2xl flex flex-col items-center justify-center max-w-2xl mx-auto mb-xl">
              <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center text-primary mb-md">
                <span className="material-symbols-outlined text-[48px]" style={{ fontVariationSettings: "'FILL' 1" }}>trophy</span>
              </div>
              <h3 className="font-headline-lg text-headline-lg text-on-surface mb-xs font-bold text-[20px] sm:text-[24px] md:text-[28px]">Performance Summary</h3>
              <div className="text-display-lg font-bold text-[56px] brand-gradient-text my-md">{quizResult.percentage}%</div>
              <p className="text-on-surface-variant max-w-md">
                You scored {quizResult.score} out of {quizResult.score + quizResult.wrong} questions correctly.
              </p>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-lg max-w-2xl mx-auto mb-xl">
              <div className="glass-card p-lg rounded-2xl">
                <span className="material-symbols-outlined text-primary mb-2 text-2xl">check_circle</span>
                <p className="text-xs text-on-surface-variant font-bold">CORRECT</p>
                <h4 className="text-[20px] font-bold text-on-surface mt-1">{quizResult.correct}</h4>
              </div>
              <div className="glass-card p-lg rounded-2xl">
                <span className="material-symbols-outlined text-error mb-2 text-2xl">cancel</span>
                <p className="text-xs text-on-surface-variant font-bold">WRONG</p>
                <h4 className="text-[20px] font-bold text-on-surface mt-1">{quizResult.wrong}</h4>
              </div>
              <div className="glass-card p-lg rounded-2xl">
                <span className="material-symbols-outlined text-secondary mb-2 text-2xl">schedule</span>
                <p className="text-xs text-on-surface-variant font-bold">TIME TAKEN</p>
                <h4 className="text-[20px] font-bold text-on-surface mt-1">{formatDuration(quizResult.durationSeconds)}</h4>
              </div>
              <div className="glass-card p-lg rounded-2xl">
                <span className="material-symbols-outlined text-primary-fixed-dim mb-2 text-2xl">pin</span>
                <p className="text-xs text-on-surface-variant font-bold">ATTEMPT</p>
                <h4 className="text-[20px] font-bold text-on-surface mt-1">#{quizResult.attemptNumber ?? 1}</h4>
              </div>
            </div>

            {/* Controls */}
            <div className="flex gap-4 justify-center">
              <button
                onClick={() => {
                  setReviewMode(true)
                  setCurrentQuestionIndex(0)
                }}
                className="brand-gradient-bg text-white px-lg py-sm rounded-xl font-label-md hover:scale-[1.02] active:scale-95 transition-all shadow-md animate-none"
              >
                Review Answers
              </button>
              <button
                onClick={() => {
                  if (lastQuizCourse && lastQuizTestId) {
                    startQuiz(lastQuizCourse, lastQuizTestId)
                  }
                }}
                className="flex items-center gap-sm px-lg py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all"
              >
                Retest
              </button>
              <button
                onClick={() => {
                  setQuizResult(null)
                  setReviewQuestions(null)
                  setReviewMode(false)
                }}
                className="flex items-center gap-sm px-lg py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-on-surface-variant hover:bg-surface-container-low transition-all"
              >
                Back to Course
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background text-on-surface flex">
      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside className={`fixed left-0 top-0 h-full w-[280px] bg-inverse-surface shadow-xl flex flex-col py-lg px-md z-50 transition-all duration-300 ${
        isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      }`}>
        <div className="mb-xl flex items-center justify-between px-4">
          <div className="flex items-center gap-sm">
            <div className="w-10 h-10 brand-gradient-bg rounded-lg flex items-center justify-center">
              <span className="material-symbols-outlined text-white">auto_stories</span>
            </div>
            <h1 className="font-display-lg text-display-lg text-primary-fixed-dim tracking-tight text-[20px] sm:text-[24px] md:text-[28px] font-bold">StudyHub</h1>
          </div>
          <button
            aria-label="Close menu"
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="p-2 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition-colors bg-transparent border-none cursor-pointer md:hidden flex items-center justify-center"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <nav className="flex-1 space-y-sm px-2">
          <button
            className={`flex w-full items-center gap-md py-sm px-4 rounded-xl font-bold transition-all duration-200 ease-in-out hover:scale-[1.02] bg-transparent border-none text-left cursor-pointer ${
              activeTab === 'dashboard'
                ? 'text-primary-fixed-dim border-l-4 border-primary-fixed-dim pl-4'
                : 'text-surface-variant opacity-70 pl-4 hover:opacity-100 hover:bg-primary-container/20 hover:text-white'
            }`}
            onClick={() => {
              setActiveTab('dashboard')
              setQuizResult(null)
              setReviewQuestions(null)
              setIsMobileMenuOpen(false)
            }}
          >
            <span className="material-symbols-outlined">dashboard</span>
            <span className="font-body-md text-body-md">Dashboard</span>
          </button>
          <button
            className={`flex w-full items-center gap-md py-sm px-4 rounded-xl font-bold transition-all duration-200 ease-in-out hover:scale-[1.02] bg-transparent border-none text-left cursor-pointer ${
              activeTab === 'courses'
                ? 'text-primary-fixed-dim border-l-4 border-primary-fixed-dim pl-4'
                : 'text-surface-variant opacity-70 pl-4 hover:opacity-100 hover:bg-primary-container/20 hover:text-white'
            }`}
            onClick={() => {
              setActiveTab('courses')
              setQuizResult(null)
              setReviewQuestions(null)
              setIsMobileMenuOpen(false)
            }}
          >
            <span className="material-symbols-outlined">auto_stories</span>
            <span className="font-body-md text-body-md">My Courses</span>
          </button>
          <button
            className={`flex w-full items-center gap-md py-sm px-4 rounded-xl font-bold transition-all duration-200 ease-in-out hover:scale-[1.02] bg-transparent border-none text-left cursor-pointer ${
              activeTab === 'analytics'
                ? 'text-primary-fixed-dim border-l-4 border-primary-fixed-dim pl-4'
                : 'text-surface-variant opacity-70 pl-4 hover:opacity-100 hover:bg-primary-container/20 hover:text-white'
            }`}
            onClick={() => {
              setActiveTab('analytics')
              setQuizResult(null)
              setReviewQuestions(null)
              setIsMobileMenuOpen(false)
            }}
          >
            <span className="material-symbols-outlined">analytics</span>
            <span className="font-body-md text-body-md">Analytics</span>
          </button>
          <button
            className={`flex w-full items-center gap-md py-sm px-4 rounded-xl font-bold transition-all duration-200 ease-in-out hover:scale-[1.02] bg-transparent border-none text-left cursor-pointer ${
              activeTab === 'profile'
                ? 'text-primary-fixed-dim border-l-4 border-primary-fixed-dim pl-4'
                : 'text-surface-variant opacity-70 pl-4 hover:opacity-100 hover:bg-primary-container/20 hover:text-white'
            }`}
            onClick={() => {
              setActiveTab('profile')
              setQuizResult(null)
              setReviewQuestions(null)
              setIsMobileMenuOpen(false)
            }}
          >
            <span className="material-symbols-outlined">person</span>
            <span className="font-body-md text-body-md">Profile</span>
          </button>
        </nav>
        <div className="mt-auto border-t border-outline-variant/10 pt-md px-2">
          <button
            className="flex w-full items-center gap-md py-sm px-4 rounded-xl text-surface-variant opacity-70 pl-4 hover:opacity-100 hover:bg-error/10 hover:text-error transition-all duration-200 ease-in-out hover:scale-[1.02] bg-transparent border-none text-left cursor-pointer"
            onClick={() => { handleLogout(); setIsMobileMenuOpen(false); }}
          >
            <span className="material-symbols-outlined">logout</span>
            <span className="font-body-md text-body-md">Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 ml-0 md:ml-[280px] min-h-screen relative flex flex-col transition-all duration-300">
        {/* Top bar */}
        <header className="fixed top-0 right-0 w-full md:w-[calc(100%-280px)] h-16 bg-surface/70 dark:bg-surface-dim/70 backdrop-blur-md z-40 border-b border-outline-variant/20 flex justify-between items-center px-md sm:px-gutter shadow-sm">
          <div className="flex items-center gap-md flex-1">
            <button
              aria-label="Toggle menu"
              type="button"
              onClick={() => setIsMobileMenuOpen((current) => !current)}
              className="p-2 rounded-full hover:bg-surface-container-low transition-colors bg-transparent border-none cursor-pointer flex items-center justify-center text-on-surface-variant md:hidden"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="flex items-center bg-surface-container-low px-sm sm:px-md py-xs rounded-full w-full max-w-[140px] sm:max-w-xs md:max-w-md border border-outline-variant/30 search-box">
              <span className="material-symbols-outlined text-on-surface-variant text-md mr-sm">search</span>
              <input
                className="bg-transparent border-none focus:ring-0 text-xs sm:text-body-md w-full placeholder:text-outline focus:outline-none"
                placeholder="Search..."
                type="text"
              />
            </div>
          </div>
          <div className="flex items-center gap-lg">
            <button className="relative p-sm text-on-surface-variant hover:text-primary transition-colors duration-200 active:scale-95 bg-transparent border-none">
              <span className="material-symbols-outlined">notifications</span>
              <span className="absolute top-1 right-1 w-2 h-2 bg-error rounded-full"></span>
            </button>
            <button className="p-sm text-on-surface-variant hover:text-primary transition-colors duration-200 active:scale-95 bg-transparent border-none">
              <span className="material-symbols-outlined">settings</span>
            </button>
            <div className="flex items-center gap-sm">
              <div className="text-right hidden lg:block">
                <p className="font-label-md text-label-md text-on-surface">{studentProfile.record?.fullName ?? userProfile?.fullName ?? 'Student'}</p>
                <p className="text-xs text-on-surface-variant">Premium Student</p>
              </div>
              <div className="w-10 h-10 rounded-full border-2 border-primary/20 bg-primary-fixed flex items-center justify-center text-primary font-bold">
                {(studentProfile.record?.fullName ?? userProfile?.fullName ?? 'S').charAt(0).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        {/* Content Canvas */}
        <div className="flex-1 pt-24 pb-xl px-gutter max-w-7xl mx-auto w-full">
          {firstError ? <ErrorState message={firstError} /> : null}

          {/* 1. Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <>
              <section className="mb-xl">
                <div className="relative overflow-hidden rounded-2xl p-xl brand-gradient-bg text-white shadow-xl flex flex-col justify-center gap-md">
                  <div className="absolute -right-20 -top-20 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
                  <div className="relative z-10 space-y-sm">
                    <h2 className="font-headline-lg text-headline-lg text-white font-bold text-[20px] sm:text-[24px] md:text-[32px]">Welcome back, {studentProfile.record?.fullName ?? userProfile?.fullName ?? 'Student'}! 👋</h2>
                    <p className="text-on-primary-container font-body-lg text-body-lg max-w-md">
                      You've completed {completionPercentage}% of your curriculum. You're doing better than 84% of your peers this month.
                    </p>
                    <button onClick={() => setActiveTab('courses')} className="mt-md bg-white text-primary px-lg py-sm rounded-full font-label-md text-label-md shadow-lg hover:scale-105 transition-transform border-none">
                      Resume Learning
                    </button>
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-lg mb-xl">
                <div onClick={() => setActiveTab('courses')} className="glass-card p-xl rounded-2xl flex flex-col justify-between h-44 hover:translate-y-[-4px] transition-transform cursor-pointer group">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center group-hover:bg-primary transition-colors">
                      <span className="material-symbols-outlined text-primary group-hover:text-white">trending_up</span>
                    </div>
                    <span className="text-xs font-bold text-primary px-sm py-1 bg-primary-fixed rounded-full">Overall</span>
                  </div>
                  <div>
                    <p className="font-label-md text-label-md text-on-surface-variant">Course Progress</p>
                    <div className="flex items-baseline gap-xs">
                      <h3 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px]">{completionPercentage}%</h3>
                    </div>
                    <div className="w-full h-1.5 bg-outline-variant/30 rounded-full mt-sm overflow-hidden">
                      <div className="h-full brand-gradient-bg" style={{ width: `${completionPercentage}%` }}></div>
                    </div>
                  </div>
                </div>

                <div onClick={() => setActiveTab('analytics')} className="glass-card p-xl rounded-2xl flex flex-col justify-between h-44 hover:translate-y-[-4px] transition-transform cursor-pointer group">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 rounded-xl bg-secondary/10 flex items-center justify-center group-hover:bg-secondary transition-colors">
                      <span className="material-symbols-outlined text-secondary group-hover:text-white">assignment_turned_in</span>
                    </div>
                    <span className="text-xs font-bold text-secondary px-sm py-1 bg-secondary-fixed rounded-full">Total</span>
                  </div>
                  <div>
                    <p className="font-label-md text-label-md text-on-surface-variant">Tests Completed</p>
                    <div className="flex items-baseline gap-xs">
                      <h3 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px]">{new Set(attempts.records.map((a) => `${a.courseId}_${a.testId}`)).size}</h3>
                      <p className="text-xs text-outline">attempts</p>
                    </div>
                  </div>
                </div>

                <div onClick={() => setActiveTab('analytics')} className="glass-card p-xl rounded-2xl flex flex-col justify-between h-44 hover:translate-y-[-4px] transition-transform cursor-pointer group">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 rounded-xl bg-tertiary/10 flex items-center justify-center group-hover:bg-tertiary transition-colors">
                      <span className="material-symbols-outlined text-tertiary group-hover:text-white">grade</span>
                    </div>
                    <span className="text-xs font-bold text-primary px-sm py-1 bg-primary-fixed rounded-full">Average</span>
                  </div>
                  <div>
                    <p className="font-label-md text-label-md text-on-surface-variant">Average Score</p>
                    <div className="flex items-baseline gap-xs">
                      <h3 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px]">{averageScore}%</h3>
                    </div>
                  </div>
                </div>

                <div className="glass-card p-xl rounded-2xl flex flex-col justify-between h-44 border-dashed border-2 border-outline-variant bg-transparent backdrop-blur-0 shadow-none">
                  <div className="flex justify-center items-center h-full flex-col opacity-40">
                    <span className="material-symbols-outlined text-4xl mb-sm">lock</span>
                    <p className="font-label-md text-label-md text-on-surface">Attendance Tracking</p>
                    <p className="text-xs text-on-surface-variant">Coming in Semester 2</p>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
                <div className="lg:col-span-2 space-y-lg">
                  <div className="flex justify-between items-end px-sm">
                    <h4 className="font-headline-md text-headline-md text-on-surface">Your Learning Path</h4>
                    <button onClick={() => setActiveTab('courses')} className="text-primary font-label-md text-label-md hover:underline bg-transparent border-none">
                      View All
                    </button>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
                    {courses.slice(0, 2).map((course) => {
                      const isScience = course.name.toLowerCase().includes('science')
                      const coverImg = isScience
                        ? "https://lh3.googleusercontent.com/aida-public/AB6AXuCEFmMNIg3pEhPzf9-LGjDWBt3UanzFY9E64HyLCSD9aTKfz-6fCEmIEL4O79wa4x0dPyUKavDL8BTLt_thsh3bNQsdOfsNavo6nIYMft9vJMYLvND10yjjjUoMmONnr9tpzkncRchW9tJf2JPOyRp_jrdcZxfYj35YJpYMz1XgXXNnSe_6j0BImyUAGV2ax7okSGkrFMdwFIxLEy6G3I8AFw5ShS6C7G-__oWcBcigtv9D0xoLt2HHsj3D8VDq83Yjmunx_fnt0Wfx"
                        : "https://lh3.googleusercontent.com/aida-public/AB6AXuD5nrMNoIhQOl1W_Zm19p6Vt0bT4xH8NcvDpYCoqrwXUybJ5W68qVbD-Ff6WdoF4FTLCGGqagrxTVhcpfEzD62ESxzG9E3MZ0RO7fFYAvpXqQNd6mzWd43REFBAmSZouNWsNLDItY-T7voWKOvcapGAEAltEsXoEfzGlG6weT0nTcVN0Lq1xickC6X3zekbW2RL0wabGjGK7-x9A8zMl1y6cRgSKiZDMMQZHqVes1V1FKlC-nxMu2ovfbbwF5D5lNG1_eCvabP9aocm"
                      
                      const courseAttempts = attempts.records.filter((a) => a.courseId === course.id)
                      const uniqueCompletedTests = new Set(courseAttempts.map((a) => a.testId)).size
                      const totalTests = course.tests.length
                      const pct = totalTests ? Math.round((uniqueCompletedTests / totalTests) * 100) : 0

                      return (
                        <div key={course.id} onClick={() => { setActiveTab('courses'); setSelectedCategory('prastuti'); setSelectedClass(joinedClass?.className); setSelectedCourseId(course.id); }} className="glass-card rounded-2xl overflow-hidden group cursor-pointer hover:translate-y-[-2px] transition-transform">
                          <div className="h-32 bg-surface-container-high relative">
                            <img className="w-full h-full object-cover" src={coverImg} alt={course.name} />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent"></div>
                            <div className="absolute bottom-md left-md text-white">
                              <span className="text-[10px] uppercase font-bold tracking-widest bg-primary px-2 py-0.5 rounded">
                                {isScience ? 'Science' : 'Mathematics'}
                              </span>
                            </div>
                          </div>
                          <div className="p-lg">
                            <h5 className="font-headline-md text-[18px] text-on-surface mb-xs font-bold">{course.name}</h5>
                            <p className="text-sm text-on-surface-variant mb-md">
                              {course.chapters.length} Chapters · {course.tests.length} Assessments
                            </p>
                            <div className="flex items-center justify-between">
                              <div className="flex -space-x-2">
                                <div className="w-6 h-6 rounded-full border-2 border-white bg-primary-fixed flex items-center justify-center text-[10px] font-bold text-on-surface">
                                  +{course.chapters.length}
                                </div>
                              </div>
                              <span className="text-xs font-bold text-primary">{pct}% Complete</span>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="space-y-lg">
                  <h4 className="font-headline-md text-headline-md px-sm text-on-surface">Quick Actions</h4>
                  <div className="glass-card p-lg rounded-2xl space-y-md">
                    <button onClick={() => { setActiveTab('courses'); setSelectedCategory(null); }} className="w-full flex items-center justify-between p-md bg-primary/5 hover:bg-primary/10 rounded-xl transition-all group border-none">
                      <div className="flex items-center gap-md">
                        <div className="w-10 h-10 rounded-lg bg-primary text-white flex items-center justify-center">
                          <span className="material-symbols-outlined">explore</span>
                        </div>
                        <div className="text-left">
                          <p className="font-label-md text-label-md text-on-surface">Browse Courses</p>
                          <p className="text-xs text-on-surface-variant">Find new learning paths</p>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-outline group-hover:translate-x-1 transition-transform">chevron_right</span>
                    </button>
                    
                    <button onClick={() => setActiveTab('analytics')} className="w-full flex items-center justify-between p-md bg-secondary/5 hover:bg-secondary/10 rounded-xl transition-all group border-none">
                      <div className="flex items-center gap-md">
                        <div className="w-10 h-10 rounded-lg bg-secondary text-white flex items-center justify-center">
                          <span className="material-symbols-outlined">bar_chart_4_bars</span>
                        </div>
                        <div className="text-left">
                          <p className="font-label-md text-label-md text-on-surface">View Analytics</p>
                          <p className="text-xs text-on-surface-variant">Deep dive into performance</p>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-outline group-hover:translate-x-1 transition-transform">chevron_right</span>
                    </button>
                  </div>

                  {courses.length > 0 && courses[0].tests.length > 0 && (
                    <div className="glass-card p-lg rounded-2xl border-l-4 border-error">
                      <div className="flex items-center gap-sm mb-md text-error">
                        <span className="material-symbols-outlined text-sm">schedule</span>
                        <span className="font-label-md text-label-md uppercase tracking-wider">Upcoming Test</span>
                      </div>
                      <h6 className="font-headline-md text-[16px] text-on-surface mb-xs font-bold">{courses[0].tests[0].title}</h6>
                      <p className="text-sm text-on-surface-variant mb-md">Check course page to attempt</p>
                      <div className="flex items-center justify-between">
                        <div className="w-1/2 h-1 bg-error/10 rounded-full">
                          <div className="h-full bg-error" style={{ width: '90%' }}></div>
                        </div>
                        <span className="text-[10px] font-bold text-error">CRITICAL</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* 2. My Courses Tab */}
          {activeTab === 'courses' && (
            <>
              {/* Level 1: Categories View */}
              {!selectedCategory && (
                <>
                  <div className="mb-xl">
                    <p className="eyebrow">My Courses</p>
                    <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px] mt-2">Learning Categories</h2>
                    <p className="text-on-surface-variant mt-1">Select a category to explore topics and activities</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
                    <article className="glass-card p-xl rounded-2xl cursor-pointer hover:translate-y-[-4px] transition-transform group" onClick={() => setSelectedCategory('prastuti')}>
                      <div className="flex justify-between items-center mb-md">
                        <div className="flex gap-2">
                          <span className="text-[10px] font-bold text-primary px-3 py-1 bg-primary/10 rounded-full">2 Subjects</span>
                          <span className="text-[10px] font-bold text-secondary px-3 py-1 bg-secondary/10 rounded-full">Classes 8-10</span>
                        </div>
                        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                          <span className="material-symbols-outlined">auto_stories</span>
                        </div>
                      </div>
                      <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-sm">Prasthuthi</h3>
                      <p className="text-sm text-on-surface-variant">Comprehensive mathematics and science curriculum for classes 8-10</p>
                    </article>

                    <article className="glass-card p-xl rounded-2xl cursor-pointer hover:translate-y-[-4px] transition-transform group" onClick={() => setSelectedCategory('anubhav')}>
                      <div className="flex justify-between items-center mb-md">
                        <span className="text-[10px] font-bold text-outline px-3 py-1 bg-outline-variant/20 rounded-full">Coming Soon</span>
                        <div className="w-12 h-12 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary group-hover:bg-secondary group-hover:text-white transition-colors">
                          <span className="material-symbols-outlined">explore</span>
                        </div>
                      </div>
                      <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-sm">Anubhav</h3>
                      <p className="text-sm text-on-surface-variant">Hands-on experiential learning activities through practical exploration</p>
                    </article>

                    <article className="glass-card p-xl rounded-2xl cursor-pointer hover:translate-y-[-4px] transition-transform group" onClick={() => setSelectedCategory('geomagic')}>
                      <div className="flex justify-between items-center mb-md">
                        <span className="text-[10px] font-bold text-outline px-3 py-1 bg-outline-variant/20 rounded-full">Coming Soon</span>
                        <div className="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                          <span className="material-symbols-outlined">school</span>
                        </div>
                      </div>
                      <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-sm">Geomagic</h3>
                      <p className="text-sm text-on-surface-variant">Geometric concepts and visual mathematics through interactive activities</p>
                    </article>
                  </div>
                </>
              )}

              {/* Level 2: Class view within selected category */}
              {selectedCategory === 'prastuti' && !selectedClass && (
                <>
                  <div className="flex items-center gap-2 text-on-surface-variant mb-4">
                    <button onClick={() => setSelectedCategory(null)} className="hover:text-primary text-sm bg-transparent border-none">Categories</button>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    <span className="text-primary font-bold text-sm">Prasthuthi</span>
                  </div>

                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-md mb-xl">
                    <div>
                      <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px]">Browse Class</h2>
                      <p className="text-on-surface-variant">Choose a class to start learning</p>
                    </div>
                    <button className="flex items-center gap-sm px-md py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all w-full sm:w-auto justify-center cursor-pointer" onClick={() => setSelectedCategory(null)}>
                      Back to Categories
                    </button>
                  </div>

                  {!joinedClass && !memberships.loading ? (
                    <div className="glass-card p-xl rounded-2xl text-center max-w-md mx-auto my-md flex flex-col items-center">
                      <span className="material-symbols-outlined text-[48px] text-outline mb-sm">school</span>
                      <h3 className="font-headline-md text-[18px] text-on-surface font-bold mb-xs">Not Joined Any Class</h3>
                      <p className="text-sm text-on-surface-variant mb-md">Please go to the Profile section and join a class using your Class ID to unlock courses.</p>
                      <button className="brand-gradient-bg text-white px-lg py-sm rounded-xl font-label-md" onClick={() => setActiveTab('profile')}>
                        Go to Profile
                      </button>
                    </div>
                  ) : null}

                  {joinedClass && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
                      <article className="glass-card p-xl rounded-2xl cursor-pointer hover:translate-y-[-4px] transition-transform group" onClick={() => setSelectedClass(joinedClass.className)}>
                        <div className="flex justify-between items-center mb-md">
                          <div className="flex gap-2">
                            <span className="text-[10px] font-bold text-primary px-3 py-1 bg-primary/10 rounded-full">Joined</span>
                            <span className="text-[10px] font-bold text-secondary px-3 py-1 bg-secondary/10 rounded-full">Active</span>
                          </div>
                          <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                            <span className="material-symbols-outlined">school</span>
                          </div>
                        </div>
                        <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-sm">{joinedClass.className}</h3>
                        <p className="text-sm text-on-surface-variant">Access your mathematics and science courses, video contents, PDFs, and tests.</p>
                      </article>
                    </div>
                  )}
                </>
              )}

              {/* Coming Soon views for unimplemented categories */}
              {(selectedCategory === 'anubhav' || selectedCategory === 'geomagic') && (
                <>
                  <div className="flex items-center gap-2 text-on-surface-variant mb-4">
                    <button onClick={() => setSelectedCategory(null)} className="hover:text-primary text-sm bg-transparent border-none">Categories</button>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    <span className="text-primary font-bold text-sm">{selectedCategory === 'anubhav' ? 'Anubhav' : 'Geomagic'}</span>
                  </div>
                  <div className="glass-card p-xl rounded-2xl text-center max-w-md mx-auto my-md flex flex-col items-center">
                    <span className="material-symbols-outlined text-[48px] text-outline mb-sm">explore</span>
                    <h3 className="font-headline-md text-[18px] text-on-surface font-bold mb-xs">{selectedCategory === 'anubhav' ? 'Anubhav' : 'Geomagic'} is Coming Soon</h3>
                    <p className="text-sm text-on-surface-variant mb-md">We are actively working on this learning category. Please check back later!</p>
                    <button className="flex items-center gap-sm px-md py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all" onClick={() => setSelectedCategory(null)}>
                      Back to Categories
                    </button>
                  </div>
                </>
              )}

              {/* Level 3: Subject view for the selected class */}
              {selectedCategory === 'prastuti' && selectedClass && !selectedCourseId && (
                <>
                  <div className="flex items-center gap-2 text-on-surface-variant mb-4">
                    <button onClick={() => setSelectedCategory(null)} className="hover:text-primary text-sm bg-transparent border-none">Categories</button>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    <button onClick={() => setSelectedClass(null)} className="hover:text-primary text-sm bg-transparent border-none">Prasthuthi</button>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    <span className="text-primary font-bold text-sm">{selectedClass}</span>
                  </div>

                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-md mb-xl">
                    <div>
                      <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px]">{selectedClass}</h2>
                      <p className="text-on-surface-variant">Choose a subject to explore chapters and tests</p>
                    </div>
                    <button className="flex items-center gap-sm px-md py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all w-full sm:w-auto justify-center cursor-pointer" onClick={() => setSelectedClass(null)}>
                      Back to Class list
                    </button>
                  </div>

                  {courses.length === 0 ? (
                    <EmptyState message="Courses for this class are coming soon." />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
                      {courses.map((course) => {
                        const isScience = course.name.toLowerCase().includes('science')
                        const cardThemeClass = isScience ? 'bg-primary/5 hover:bg-primary/10' : 'bg-secondary/5 hover:bg-secondary/10'
                        const IconComponent = isScience ? FlaskRound : Calculator
                        
                        return (
                          <article key={course.id} className={`glass-card p-md sm:p-lg md:p-xl rounded-2xl cursor-pointer hover:translate-y-[-4px] transition-transform group flex items-start gap-md ${cardThemeClass}`} onClick={() => setSelectedCourseId(course.id)}>
                            <div className="w-12 h-12 rounded-xl bg-white flex items-center justify-center text-primary shadow-sm">
                              <IconComponent className="w-6 h-6" />
                            </div>
                            <div className="flex-1">
                              <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-xs flex items-center justify-between">
                                {course.name}
                                <span className="material-symbols-outlined text-outline group-hover:translate-x-1 transition-transform">arrow_forward</span>
                              </h3>
                              <p className="text-sm text-on-surface-variant">
                                {course.chapters.length} Chapters · {course.tests.length} Assessments
                              </p>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Level 4: Subject Chapters Page (Videos, Materials, Tests) */}
              {selectedCategory === 'prastuti' && selectedClass && selectedCourseId && selectedCourse && (
                <>
                  <div className="flex items-center gap-2 text-on-surface-variant mb-4">
                    <button onClick={() => setSelectedCategory(null)} className="hover:text-primary text-sm bg-transparent border-none">Categories</button>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    <button onClick={() => setSelectedClass(null)} className="hover:text-primary text-sm bg-transparent border-none">Prasthuthi</button>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    <button onClick={() => setSelectedCourseId('')} className="hover:text-primary text-sm bg-transparent border-none">{selectedClass}</button>
                    <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                    <span className="text-primary font-bold text-sm">{selectedCourse.name}</span>
                  </div>

                  <div className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xl">
                    <div className="flex items-center gap-xl">
                      <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-lg transform hover:rotate-3 transition-transform text-white font-bold">
                        <span className="material-symbols-outlined text-[48px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                          {selectedCourse.name.toLowerCase().includes('science') ? 'science' : 'calculate'}
                        </span>
                      </div>
                      <div>
                        <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold">{selectedCourse.name}</h2>
                        <p className="text-on-surface-variant font-body-md">Comprehensive course for {selectedClass}</p>
                      </div>
                    </div>
                    <button className="flex items-center gap-sm px-md py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all duration-200 active:scale-95 shadow-sm" onClick={() => setSelectedCourseId('')}>
                      <span className="material-symbols-outlined">arrow_back</span>
                      Back to Subjects
                    </button>
                  </div>

                  {/* Navigation Tabs */}
                  <div className="flex overflow-x-auto whitespace-nowrap border-b border-outline-variant/20 mb-xl no-scrollbar">
                    <button
                      onClick={() => setActiveSubjectTab('videos')}
                      className={`px-gutter py-md font-headline-md transition-all flex-shrink-0 ${
                        activeSubjectTab === 'videos' ? 'text-primary border-b-2 border-primary relative font-bold' : 'text-on-surface-variant hover:text-primary transition-colors transition-transform duration-200 active:scale-95'
                      } bg-transparent border-none cursor-pointer`}
                    >
                      Videos
                    </button>
                    <button
                      onClick={() => setActiveSubjectTab('materials')}
                      className={`px-gutter py-md font-headline-md transition-all flex-shrink-0 ${
                        activeSubjectTab === 'materials' ? 'text-primary border-b-2 border-primary relative font-bold' : 'text-on-surface-variant hover:text-primary transition-colors transition-transform duration-200 active:scale-95'
                      } bg-transparent border-none cursor-pointer`}
                    >
                      Study Material
                    </button>
                    <button
                      onClick={() => setActiveSubjectTab('tests')}
                      className={`px-gutter py-md font-headline-md transition-all flex-shrink-0 ${
                        activeSubjectTab === 'tests' ? 'text-primary border-b-2 border-primary relative font-bold' : 'text-on-surface-variant hover:text-primary transition-colors transition-transform duration-200 active:scale-95'
                      } bg-transparent border-none cursor-pointer`}
                    >
                      Tests
                    </button>
                  </div>

                  {/* Video Grid */}
                  {activeSubjectTab === 'videos' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-xl">
                      {selectedCourse.chapters.map((chapter) => {
                        const defaultImg = "https://lh3.googleusercontent.com/aida-public/AB6AXuCEFmMNIg3pEhPzf9-LGjDWBt3UanzFY9E64HyLCSD9aTKfz-6fCEmIEL4O79wa4x0dPyUKavDL8BTLt_thsh3bNQsdOfsNavo6nIYMft9vJMYLvND10yjjjUoMmONnr9tpzkncRchW9tJf2JPOyRp_jrdcZxfYj35YJpYMz1XgXXNnSe_6j0BImyUAGV2ax7okSGkrFMdwFIxLEy6G3I8AFw5ShS6C7G-__oWcBcigtv9D0xoLt2HHsj3D8VDq83Yjmunx_fnt0Wfx"
                        
                        return (
                          <article key={chapter.id} className="glass-card rounded-2xl overflow-hidden flex flex-col transition-all duration-300 hover:scale-[1.02] hover:shadow-xl group">
                            <div className="relative aspect-video">
                              <img className="w-full h-full object-cover" src={defaultImg} alt={chapter.videoTitle} />
                              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300 play-overlay">
                                <div className="w-16 h-16 rounded-full bg-white flex items-center justify-center text-primary shadow-xl">
                                  <span className="material-symbols-outlined text-[32px]" style={{ fontVariationSettings: "'FILL' 1" }}>play_arrow</span>
                                </div>
                              </div>
                              <span className="absolute bottom-3 right-3 px-2 py-1 bg-black/70 backdrop-blur-md text-white text-xs rounded-lg font-medium">10:00</span>
                            </div>
                            <div className="p-lg flex flex-col flex-1">
                              <div className="flex items-center gap-xs text-primary font-label-md mb-xs font-bold text-xs uppercase">
                                <span className="material-symbols-outlined text-[14px]">history_edu</span>
                                {chapter.title.split(':')[0]}
                              </div>
                              <h4 className="font-headline-md text-on-surface mb-md font-bold text-[18px]">{chapter.videoTitle}</h4>
                              <p className="text-on-surface-variant text-sm line-clamp-2 mb-lg">
                                Access video lectures for detailed cognitive insights on {chapter.title}.
                              </p>
                              <div className="mt-auto pt-md border-t border-outline-variant/20 flex items-center">
                                <a className="px-lg py-sm bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-label-md hover:scale-[1.02] active:scale-95 transition-all shadow-md flex items-center gap-2" href={chapter.videoUrl} rel="noreferrer" target="_blank">
                                  <span className="material-symbols-outlined text-sm">play_circle</span> Play Video
                                </a>
                              </div>
                            </div>
                          </article>
                        )
                      })}
                    </div>
                  )}

                  {/* Materials Grid */}
                  {activeSubjectTab === 'materials' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-xl">
                      {selectedCourse.chapters.map((chapter) => (
                        <article key={chapter.id} className="glass-card rounded-2xl p-lg flex flex-col hover:translate-y-[-2px] transition-transform group">
                          <div className="w-12 h-12 rounded-xl bg-secondary/10 flex items-center justify-center text-secondary mb-md">
                            <span className="material-symbols-outlined text-2xl">description</span>
                          </div>
                          <div className="flex-1 mb-md">
                            <span className="text-xs text-on-surface-variant font-bold uppercase">{chapter.title.split(':')[0]}</span>
                            <h4 className="font-headline-md text-[18px] font-bold text-on-surface mt-1">{chapter.pdfTitle}</h4>
                          </div>
                          <div className="pt-md border-t border-outline-variant/10">
                            <a className="w-full flex items-center justify-center gap-sm px-lg py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all" href={chapter.pdfUrl} rel="noreferrer" target="_blank">
                              <span className="material-symbols-outlined text-sm">download</span> View PDF
                            </a>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}

                  {/* Tests Grid */}
                  {activeSubjectTab === 'tests' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-xl">
                      {selectedCourse.tests.map((test) => {
                        const testAttempts = attempts.records.filter(
                          (a) => a.courseId === selectedCourse.id && a.testId === test.id
                        )
                        const isCompleted = testAttempts.length > 0
                        const testIndex = selectedCourse.tests.findIndex((t) => t.id === test.id)
                        const isLocked =
                          testIndex > 0 &&
                          attempts.records.filter(
                            (a) =>
                              a.courseId === selectedCourse.id &&
                              a.testId === selectedCourse.tests[testIndex - 1].id
                          ).length === 0

                        if (isLocked) {
                          return (
                            <div
                              key={test.id}
                              className="glass-card rounded-xl overflow-hidden flex flex-col shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] opacity-60 grayscale cursor-not-allowed"
                            >
                              <div className="bg-outline-variant h-32 p-md flex flex-col justify-between relative">
                                <div className="flex justify-between items-start">
                                  <span className="bg-black/10 text-on-surface-variant px-3 py-1 rounded-full text-xs font-bold">
                                    LOCKED
                                  </span>
                                  <span
                                    className="material-symbols-outlined text-on-surface-variant text-3xl opacity-50"
                                    style={{ fontVariationSettings: "'FILL' 1" }}
                                  >
                                    lock
                                  </span>
                                </div>
                                <h3 className="text-on-surface font-headline-md text-headline-md leading-tight">
                                  {test.title}
                                </h3>
                              </div>
                              <div className="p-lg flex-1 flex flex-col">
                                <div className="mb-md">
                                  <div className="bg-surface-container-high rounded-lg p-3 text-sm text-on-surface-variant italic">
                                    Complete "{selectedCourse.tests[testIndex - 1].title}" to unlock this module.
                                  </div>
                                </div>
                                <div className="mt-auto pt-md border-t border-outline-variant/10 flex items-center justify-between">
                                  <div className="flex flex-col">
                                    <span className="text-xs text-on-surface-variant">Availability</span>
                                    <span className="font-bold text-on-surface">Locked</span>
                                  </div>
                                  <button
                                    className="bg-outline-variant text-on-surface-variant/50 px-6 py-2.5 rounded-lg font-bold text-sm cursor-not-allowed border-none"
                                    disabled
                                  >
                                    Start Test
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        }

                        if (isCompleted) {
                          const sortedAttempts = [...testAttempts].sort((a, b) => {
                            const timeA = a.submittedAt?.toDate?.().getTime() ?? 0
                            const timeB = b.submittedAt?.toDate?.().getTime() ?? 0
                            return timeB - timeA
                          })
                          const latestAttempt = sortedAttempts[0]

                          return (
                            <div
                              key={test.id}
                              className="glass-card rounded-xl overflow-hidden flex flex-col shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] transition-all duration-300 hover:scale-[1.01] hover:shadow-xl group"
                            >
                              <div className="bg-secondary/20 h-32 p-md flex flex-col justify-between relative">
                                <div className="flex justify-between items-start">
                                  <span className="bg-secondary/20 backdrop-blur-sm text-secondary px-3 py-1 rounded-full text-xs font-bold">
                                    COMPLETED
                                  </span>
                                  <span
                                    className="material-symbols-outlined text-secondary text-3xl opacity-80"
                                    style={{ fontVariationSettings: "'FILL' 1" }}
                                  >
                                    task_alt
                                  </span>
                                </div>
                                <h3 className="text-on-surface font-headline-md text-headline-md leading-tight">
                                  {test.title}
                                </h3>
                              </div>
                              <div className="p-lg flex-1 flex flex-col">
                                <div className="mb-md">
                                  <span className="font-label-md text-label-md text-secondary uppercase block mb-2">
                                    Result Summary
                                  </span>
                                  <div className="flex items-end gap-2 mb-4">
                                    <span className="text-4xl font-extrabold text-on-surface">
                                      {latestAttempt.percentage}%
                                    </span>
                                    <span className="text-on-surface-variant pb-1">Mastery level</span>
                                  </div>
                                  <ul className="space-y-2">
                                    <li className="flex items-center gap-2 text-on-surface-variant text-sm">
                                      <span className="material-symbols-outlined text-sm text-secondary">
                                        verified
                                      </span>
                                      {latestAttempt.percentage >= 80
                                        ? 'Mastery level achieved'
                                        : latestAttempt.percentage >= 50
                                        ? 'Passing score achieved'
                                        : 'Needs improvement'}
                                    </li>
                                  </ul>
                                </div>
                                <div className="mt-auto pt-md border-t border-outline-variant/10 flex items-center justify-between">
                                  <div className="flex flex-col">
                                    <span className="text-xs text-on-surface-variant">Last Attempt</span>
                                    <span className="font-bold text-on-surface">
                                      {formatTimestamp(latestAttempt.submittedAt)}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() => handleReviewAttempt(latestAttempt, test)}
                                    className="border border-secondary text-secondary hover:bg-secondary/5 px-6 py-2.5 rounded-lg font-bold text-sm transition-all active:scale-95 bg-transparent"
                                  >
                                    Review Answers
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        }

                        return (
                          <div
                            key={test.id}
                            className="glass-card rounded-xl overflow-hidden flex flex-col shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] transition-all duration-300 hover:scale-[1.01] hover:shadow-xl group"
                          >
                            <div className="test-header-gradient h-32 p-md flex flex-col justify-between relative text-white">
                              <div className="flex justify-between items-start">
                                <span className="bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold">
                                  5 MINS
                                </span>
                                <span
                                  className="material-symbols-outlined text-white text-3xl opacity-80"
                                  style={{ fontVariationSettings: "'FILL' 1" }}
                                >
                                  trophy
                                </span>
                              </div>
                              <h3 className="font-headline-md text-headline-md leading-tight">{test.title}</h3>
                            </div>
                            <div className="p-lg flex-1 flex flex-col">
                              <div className="mb-md">
                                <span className="font-label-md text-label-md text-error uppercase block mb-2">
                                  Chapters Covered
                                </span>
                                <ul className="space-y-2">
                                  <li className="flex items-center gap-2 text-on-surface-variant text-sm">
                                    <span className="material-symbols-outlined text-sm text-primary">
                                      check_circle
                                    </span>
                                    {test.chapterRange}
                                  </li>
                                </ul>
                              </div>
                              <div className="mt-auto pt-md border-t border-outline-variant/10 flex items-center justify-between">
                                <div className="flex flex-col">
                                  <span className="text-xs text-on-surface-variant">Attempts Completed</span>
                                  <span className="font-bold text-on-surface">
                                    {testAttempts.length} attempts
                                  </span>
                                </div>
                                <button
                                  onClick={() => startQuiz(selectedCourse, test.id)}
                                  className="brand-gradient-bg text-white px-6 py-2.5 rounded-lg font-bold text-sm shadow-md transition-all active:scale-95 border-none"
                                >
                                  Start Test
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {/* 3. Analytics Tab */}
          {activeTab === 'analytics' && (
            <>
              <div className="mb-xl">
                <p className="eyebrow">Learning Analytics</p>
                <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px] mt-2">Your Performance</h2>
                <p className="text-on-surface-variant mt-1">Review test marks and subject-wise averages</p>
              </div>

              <section className="grid grid-cols-2 lg:grid-cols-4 gap-lg mb-xl">
                <div className="glass-card p-xl rounded-2xl">
                  <span className="material-symbols-outlined text-primary mb-2 text-2xl">grade</span>
                  <p className="text-xs text-on-surface-variant font-bold">AVERAGE SCORE</p>
                  <h3 className="font-headline-lg text-[24px] font-bold text-on-surface mt-1">{averageScore}%</h3>
                </div>
                <div className="glass-card p-xl rounded-2xl">
                  <span className="material-symbols-outlined text-secondary mb-2 text-2xl">verified</span>
                  <p className="text-xs text-on-surface-variant font-bold">HIGHEST SCORE</p>
                  <h3 className="font-headline-lg text-[24px] font-bold text-on-surface mt-1">{highestScore}%</h3>
                </div>
                <div className="glass-card p-xl rounded-2xl">
                  <span className="material-symbols-outlined text-error mb-2 text-2xl">arrow_downward</span>
                  <p className="text-xs text-on-surface-variant font-bold">LOWEST SCORE</p>
                  <h3 className="font-headline-lg text-[24px] font-bold text-on-surface mt-1">{lowestScore}%</h3>
                </div>
                <div className="glass-card p-xl rounded-2xl">
                  <span className="material-symbols-outlined text-primary-fixed-dim mb-2 text-2xl">trending_up</span>
                  <p className="text-xs text-on-surface-variant font-bold">CURRICULUM DONE</p>
                  <h3 className="font-headline-lg text-[24px] font-bold text-on-surface mt-1">{completionPercentage}%</h3>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
                <article className="glass-card p-xl rounded-2xl">
                  <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-md">Subject Performance</h3>
                  <div className="space-y-sm">
                    {subjectAverages.length ? subjectAverages.map((subject) => (
                      <div key={subject.subject} className="flex justify-between items-center py-2 border-b border-outline-variant/10">
                        <strong className="text-on-surface">{subject.subject}</strong>
                        <span className="px-3 py-1 bg-primary/10 text-primary font-bold rounded-full text-sm">{subject.average}% average</span>
                      </div>
                    )) : <p className="text-on-surface-variant">No subject attempts yet.</p>}
                  </div>
                </article>

                <article className="glass-card p-xl rounded-2xl">
                  <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-md">Recent Quiz Attempts</h3>
                  <div className="space-y-sm">
                    {attempts.records.length ? attempts.records.slice(0, 5).map((attempt) => (
                      <div key={attempt.id} className="flex justify-between items-center py-2 border-b border-outline-variant/10 text-sm">
                        <div>
                          <strong className="text-on-surface block">{attempt.subject} · {attempt.testTitle}</strong>
                          <span className="text-xs text-on-surface-variant">Attempt #{attempt.attemptNumber}</span>
                        </div>
                        <span className="font-bold text-primary">{attempt.percentage}%</span>
                      </div>
                    )) : <p className="text-on-surface-variant">No attempts submitted yet.</p>}
                  </div>
                </article>
              </div>
            </>
          )}

          {/* 4. Profile Tab */}
          {activeTab === 'profile' && (
            <>
              <div className="mb-xl">
                <p className="eyebrow">Student Settings</p>
                <h2 className="font-headline-lg text-headline-lg text-on-surface font-bold text-[22px] sm:text-[26px] md:text-[32px] mt-2">Student Profile</h2>
                <p className="text-on-surface-variant mt-1">Manage class membership and account information</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg">
                <div className="lg:col-span-2 space-y-lg">
                  <article className="glass-card p-xl rounded-2xl">
                    <div className="flex justify-between items-center mb-md border-b border-outline-variant/10 pb-sm">
                      <h3 className="font-headline-md text-headline-md text-on-surface font-bold">Personal Details</h3>
                      {!joinedClass && (
                        <button className="flex items-center gap-sm px-md py-sm bg-white border border-outline-variant/30 rounded-xl font-label-md text-primary hover:bg-primary-fixed transition-all" onClick={() => setShowJoinForm((current) => !current)}>
                          <span className="material-symbols-outlined text-sm">add</span> Join Class
                        </button>
                      )}
                    </div>
                    <dl className="grid grid-cols-1 md:grid-cols-2 gap-y-lg gap-x-xl text-sm">
                      <div className="space-y-sm">
                        <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                          <span className="material-symbols-outlined text-primary text-[18px]">person</span>
                          Full Name
                        </dt>
                        <dd className="text-on-surface font-semibold text-body-md pl-[22px]">{studentProfile.record?.fullName ?? userProfile?.fullName ?? 'Student'}</dd>
                      </div>
                      <div className="space-y-sm">
                        <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                          <span className="material-symbols-outlined text-primary text-[18px]">mail</span>
                          Email Address
                        </dt>
                        <dd className="text-on-surface font-semibold text-body-md pl-[22px]">{studentProfile.record?.email ?? userProfile?.email}</dd>
                      </div>
                      <div className="space-y-sm">
                        <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                          <span className="material-symbols-outlined text-primary text-[18px]">location_city</span>
                          School Name
                        </dt>
                        <dd className="text-on-surface font-semibold text-body-md pl-[22px]">{studentProfile.record?.schoolName ?? 'School'}</dd>
                      </div>
                      <div className="space-y-sm">
                        <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                          <span className="material-symbols-outlined text-primary text-[18px]">verified_user</span>
                          Account Status
                        </dt>
                        <dd className="pl-[22px]">
                          <span className="status-badge approved text-xs inline-flex items-center gap-xs">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                            {studentProfile.record?.status ?? 'active'}
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </article>

                  {showJoinForm && !joinedClass && (
                    <article className="glass-card p-xl rounded-2xl">
                      <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-md">Join Classroom</h3>
                      <form className="login-form join-class-form" onSubmit={handleJoinClass}>
                        <label className="text-sm font-bold text-on-surface">
                          Class ID (Provided by Teacher)
                          <input
                            autoCapitalize="characters"
                            placeholder="CLS-..."
                            value={classId}
                            onChange={(event) => setClassId(event.target.value)}
                            className="w-full bg-surface-container-low border border-outline-variant/30 rounded-xl px-4 py-2 mt-2 focus:ring-2 focus:ring-primary focus:bg-white transition-all text-body-md"
                          />
                        </label>
                        <button className="brand-gradient-bg text-white px-lg py-sm rounded-xl font-bold text-sm shadow-md transition-all active:scale-95 border-none mt-2" disabled={joining} type="submit">
                          {joining ? 'Joining...' : 'Submit'}
                        </button>
                      </form>
                    </article>
                  )}
                </div>

                <div className="space-y-lg">
                  <article className="glass-card p-xl rounded-2xl">
                    <h3 className="font-headline-md text-headline-md text-on-surface font-bold mb-md">Classroom Status</h3>
                    {joinedClass ? (
                      <dl className="space-y-lg text-sm">
                        <div className="space-y-sm">
                          <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                            <span className="material-symbols-outlined text-primary text-[18px]">tag</span>
                            Class ID
                          </dt>
                          <dd className="text-on-surface font-semibold text-body-md pl-[22px]">{joinedClass.classId}</dd>
                        </div>
                        <div className="space-y-sm">
                          <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                            <span className="material-symbols-outlined text-primary text-[18px]">grid_view</span>
                            Section
                          </dt>
                          <dd className="text-on-surface font-semibold text-body-md pl-[22px]">{joinedClass.className}</dd>
                        </div>
                        <div className="space-y-sm">
                          <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                            <span className="material-symbols-outlined text-primary text-[18px]">person</span>
                            Teacher
                          </dt>
                          <dd className="text-on-surface font-semibold text-body-md pl-[22px]">{teacherProfile?.fullName || joinedClass.teacherName || '—'}</dd>
                        </div>
                        <div className="space-y-sm">
                          <dt className="font-bold text-on-surface-variant uppercase text-xs flex items-center gap-xs">
                            <span className="material-symbols-outlined text-primary text-[18px]">verified_user</span>
                            Status
                          </dt>
                          <dd className="pl-[22px]">
                            <span className="status-badge approved text-xs inline-flex items-center gap-xs">
                              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
                              joined
                            </span>
                          </dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="text-on-surface-variant text-sm">
                        You have not joined any classroom yet. Use a Class ID to request access.
                      </p>
                    )}
                  </article>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

function SimpleDashboard({ role }: RoleDashboardPageProps) {
  const { userProfile } = useAuth()

  const handleLogout = async () => {
    await signOut(auth)
    toast.success('Signed out')
  }

  return (
    <main className="role-dashboard">
      <section className="login-panel">
        <div className="page-heading">
          <p className="eyebrow">StudyHub</p>
          <h1>{dashboardTitles[role]}</h1>
        </div>
        <p>Welcome, {userProfile?.fullName ?? userProfile?.email ?? 'user'}.</p>
        <button className="primary-button icon-button" type="button" onClick={handleLogout}>
          <LogOut aria-hidden="true" />
          Logout
        </button>
      </section>
    </main>
  )
}

export function RoleDashboardPage({ role }: RoleDashboardPageProps) {
  const { userProfile } = useAuth()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [school, setSchool] = useState<SchoolRecord | null>(null)
  const [schoolError, setSchoolError] = useState<string | null>(null)
  const [teacherSearch, setTeacherSearch] = useState('')
  const [teacherFilter, setTeacherFilter] = useState<'all' | 'active'>('all')
  const [teacherPage, setTeacherPage] = useState(1)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'approvals' | 'teachers'>('dashboard')
  const getSidebarBtnClass = (isActive: boolean) =>
    isActive
      ? "w-full flex items-center gap-3 px-4 py-3 bg-secondary-container text-on-secondary-container rounded-xl font-bold shadow-lg transition-transform active:scale-95 border-none cursor-pointer text-left"
      : "w-full flex items-center gap-3 px-4 py-3 text-tertiary-fixed-dim hover:bg-tertiary-container/20 hover:text-white hover:scale-[1.02] transition-all duration-200 rounded-xl cursor-pointer text-left bg-transparent border-none"
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'
  const schoolId = userProfile?.schoolId

  const schoolConstraints = useMemo<QueryConstraint[]>(
    () => (schoolId ? [where('schoolId', '==', schoolId)] : []),
    [schoolId],
  )
  const teacherConstraints = useMemo<QueryConstraint[]>(
    () => (schoolId ? [where('schoolId', '==', schoolId)] : []),
    [schoolId],
  )
  const activeTeacherRequests = useTeacherRequests(schoolId, 'approved')
  const pendingTeacherRequests = useTeacherRequests(schoolId, 'pending')
  const classes = useRealtimeCount('classes', schoolConstraints)
  const courses = useRealtimeCount('courses', schoolConstraints)
  const students = useRealtimeCount('students', schoolConstraints)
  const teachers = useRealtimeCount('teachers', teacherConstraints)

  useEffect(() => {
    if (!schoolId || role !== 'school') {
      return undefined
    }

    const unsubscribe = onSnapshot(
      doc(db, 'schools', schoolId),
      (snapshot) => {
        const data = snapshot.data()

        if (!snapshot.exists() || !data) {
          setSchool(null)
          return
        }

        setSchool({
          email: String(data.email ?? ''),
          id: snapshot.id,
          logoUrl: typeof data.logoUrl === 'string' ? data.logoUrl : undefined,
          principalName: String(data.principalName ?? ''),
          schoolCode:
            typeof data.schoolCode === 'string' ? data.schoolCode : undefined,
          schoolId: typeof data.schoolId === 'string' ? data.schoolId : snapshot.id,
          schoolName: String(data.schoolName ?? 'School'),
          status: data.status === 'approved' ? 'approved' : 'pending',
          createdAt: data.createdAt,
          registrationDate: data.registrationDate,
          updatedAt: data.updatedAt,
        })
        setSchoolError(null)
      },
      (error) => {
        setSchoolError(error.message)
      },
    )

    return unsubscribe
  }, [role, schoolId])

  if (role === 'teacher') {
    return <TeacherDashboard />
  }

  if (role === 'student') {
    return <StudentDashboard />
  }

  if (role !== 'school') {
    return <SimpleDashboard role={role} />
  }

  const copySchoolCode = async () => {
    if (!school?.schoolCode) {
      return
    }

    await navigator.clipboard.writeText(school.schoolCode)
    toast.success('School Code Copied')
  }

  const approveTeacher = async (requestId: string) => {
    await approveTeacherRequest(requestId)
    toast.success('Teacher approved')
  }

  const rejectTeacher = async (requestId: string) => {
    await rejectTeacherRequest(requestId)
    toast.success('Teacher rejected')
  }

  const filteredTeachers = activeTeacherRequests.requests.filter((teacher) => {
    const normalizedSearch = teacherSearch.trim().toLowerCase()
    const matchesSearch = normalizedSearch
      ? `${teacher.fullName} ${teacher.email} ${teacher.subjects.join(' ')}`
          .toLowerCase()
          .includes(normalizedSearch)
      : true
    const matchesFilter = teacherFilter === 'all' || teacher.status === 'approved'

    return matchesSearch && matchesFilter
  })
  const pageSize = 5
  const pageCount = Math.max(1, Math.ceil(filteredTeachers.length / pageSize))
  const currentPage = Math.min(teacherPage, pageCount)
  const pagedTeachers = filteredTeachers.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  )
  const firstError =
    schoolError ??
    activeTeacherRequests.error ??
    pendingTeacherRequests.error ??
    classes.error ??
    courses.error ??
    students.error ??
    teachers.error

  return (
    <div className={`min-h-screen bg-background text-on-surface flex ${isDark ? 'dark' : ''}`}>
      {/* Mobile Drawer Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* SideNavBar */}
      <aside className={`w-[280px] h-screen fixed left-0 top-0 bg-inverse-surface shadow-xl z-50 flex flex-col py-lg px-md transition-all duration-300 text-slate-300 ${
        isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      }`}>
        <div className="flex items-center justify-between mb-xl px-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white font-bold text-headline-md">
              SH
            </div>
            <div>
              <h1 className="font-headline-md text-headline-md font-bold text-white leading-tight">StudyHub</h1>
              <p className="font-label-md text-label-md text-tertiary-fixed-dim opacity-70">School Portal</p>
            </div>
          </div>
          <button
            aria-label="Close menu"
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="p-2 rounded-full hover:bg-white/10 text-slate-300 hover:text-white transition-colors bg-transparent border-none cursor-pointer md:hidden flex items-center justify-center"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <nav className="flex-1 space-y-2">
          <button
            type="button"
            onClick={() => { setActiveTab('dashboard'); setIsMobileMenuOpen(false); }}
            className={getSidebarBtnClass(activeTab === 'dashboard')}
          >
            <span className="material-symbols-outlined">dashboard</span>
            <span className="font-label-md text-label-md">Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('approvals'); setIsMobileMenuOpen(false); }}
            className={getSidebarBtnClass(activeTab === 'approvals')}
          >
            <span className="material-symbols-outlined">person_add</span>
            <span className="font-label-md text-label-md">Teacher Requests</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('teachers')
              setTeacherPage(1)
              setIsMobileMenuOpen(false)
            }}
            className={getSidebarBtnClass(activeTab === 'teachers')}
          >
            <span className="material-symbols-outlined">group</span>
            <span className="font-label-md text-label-md">Manage Teachers</span>
          </button>
        </nav>
        <div className="mt-auto border-t border-white/10 pt-lg">
          <button
            type="button"
            onClick={() => { signOut(auth); setIsMobileMenuOpen(false); }}
            className="w-full flex items-center gap-3 px-4 py-3 bg-transparent text-error hover:bg-error/10 rounded-xl font-bold transition-all border-none text-left cursor-pointer"
          >
            <span className="material-symbols-outlined">logout</span>
            <span className="font-label-md text-label-md">Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 ml-0 md:ml-[280px] min-h-screen bg-background flex flex-col transition-all duration-300">
        {/* Sticky Header */}
        <header className="flex justify-between items-center h-16 px-md sm:px-lg sticky top-0 bg-surface/70 backdrop-blur-md border-b border-outline-variant/20 z-40">
          <div className="flex items-center gap-md flex-1">
            <button
              aria-label="Toggle menu"
              type="button"
              onClick={() => setIsMobileMenuOpen((current) => !current)}
              className="p-2 rounded-full hover:bg-surface-container-low transition-colors bg-transparent border-none cursor-pointer flex items-center justify-center text-on-surface-variant md:hidden"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
          </div>
          <div className="flex items-center gap-md sm:gap-lg">
            <button
              aria-label="Toggle theme"
              type="button"
              className="p-2 hover:bg-surface-container-high rounded-full transition-colors text-on-surface-variant cursor-pointer border-none bg-transparent flex items-center justify-center"
              onClick={toggleTheme}
            >
              <span className="material-symbols-outlined text-[20px]" style={{ transform: isDark ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.3s ease' }}>{isDark ? 'light_mode' : 'dark_mode'}</span>
            </button>
            <div className="flex items-center gap-sm sm:gap-md border-l border-outline-variant/20 pl-sm sm:pl-lg">
              <div className="text-right hidden sm:block">
                <p className="font-label-md text-label-md text-on-surface leading-tight font-bold">{school?.schoolName ?? 'School Admin'}</p>
                <p className="text-[10px] text-on-surface-variant mt-0.5">Principal: {school?.principalName ?? userProfile?.fullName}</p>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 border-primary/20 flex items-center justify-center bg-primary/10 text-primary font-bold text-xs sm:text-sm shadow-sm">
                {(school?.schoolName || 'S').charAt(0).toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        <main className="p-md sm:p-lg md:p-xl min-h-[calc(100vh-64px)] flex flex-col">
          {firstError ? <ErrorState message={firstError} /> : null}

          {activeTab === 'dashboard' && (
            <>
              {/* Dashboard Header */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xl">
                <div>
                  <span className="font-label-md text-label-md text-primary font-bold uppercase tracking-[0.2em]">Realtime Overview</span>
                  <h2 className="font-display-lg text-2xl sm:text-3xl md:text-[40px] leading-tight font-extrabold text-on-background mt-2">
                    {school?.schoolName ?? 'School'} Dashboard
                  </h2>
                  <p className="font-body-lg text-body-lg text-on-surface-variant mt-2 max-w-2xl opacity-80">
                    Welcome back, Principal {school?.principalName ?? userProfile?.fullName ?? 'Admin'}. Here's your real-time academic overview.
                  </p>
                </div>
                <div className="flex gap-md">
                  <button className="flex items-center gap-sm px-lg py-md border border-primary text-primary rounded-xl font-bold hover:bg-primary/5 transition-all cursor-pointer bg-transparent">
                    <span className="material-symbols-outlined text-sm">download</span>
                    Export CSV
                  </button>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-lg mb-xl">
                {/* Total Teachers */}
                <div className="glass-card p-lg rounded-[24px] transition-transform hover:scale-[1.02] duration-300 group cursor-default flex flex-col justify-between min-h-[140px]">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-all duration-300">
                      <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>groups</span>
                    </div>
                    <span className="text-[12px] text-emerald-600 font-label-md bg-emerald-500/10 px-2 py-0.5 rounded-full font-bold">+0% this week</span>
                  </div>
                  <div>
                    <h3 className="font-label-md text-on-surface-variant uppercase tracking-wider text-xs font-bold">Total Teachers</h3>
                    <p className="text-3xl font-extrabold text-on-surface mt-1">
                      {teachers.loading ? '...' : teachers.count}
                    </p>
                  </div>
                </div>

                {/* Total Students */}
                <div className="glass-card p-lg rounded-[24px] transition-transform hover:scale-[1.02] duration-300 group cursor-default flex flex-col justify-between min-h-[140px]">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 bg-secondary/10 rounded-2xl flex items-center justify-center text-secondary group-hover:bg-secondary group-hover:text-on-secondary transition-all duration-300">
                      <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
                    </div>
                    <span className="text-[12px] text-emerald-600 font-label-md bg-emerald-500/10 px-2 py-0.5 rounded-full font-bold">+0% this week</span>
                  </div>
                  <div>
                    <h3 className="font-label-md text-on-surface-variant uppercase tracking-wider text-xs font-bold">Total Students</h3>
                    <p className="text-3xl font-extrabold text-on-surface mt-1">
                      {students.loading ? '...' : students.count}
                    </p>
                  </div>
                </div>

                {/* Classes */}
                <div className="glass-card p-lg rounded-[24px] transition-transform hover:scale-[1.02] duration-300 group cursor-default flex flex-col justify-between min-h-[140px]">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-all duration-300">
                      <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>meeting_room</span>
                    </div>
                    <span className="text-[12px] text-emerald-600 font-label-md bg-emerald-500/10 px-2 py-0.5 rounded-full font-bold">+0% this week</span>
                  </div>
                  <div>
                    <h3 className="font-label-md text-on-surface-variant uppercase tracking-wider text-xs font-bold">Classes</h3>
                    <p className="text-3xl font-extrabold text-on-surface mt-1">
                      {classes.loading ? '...' : classes.count}
                    </p>
                  </div>
                </div>

                {/* Courses */}
                <div className="glass-card p-lg rounded-[24px] transition-transform hover:scale-[1.02] duration-300 group cursor-default flex flex-col justify-between min-h-[140px]">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 bg-surface-container-highest rounded-2xl flex items-center justify-center text-on-surface-variant group-hover:bg-on-surface-variant group-hover:text-surface transition-all duration-300">
                      <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>library_books</span>
                    </div>
                    <span className="text-[12px] text-amber-600 font-label-md bg-amber-500/10 px-2 py-0.5 rounded-full font-bold">Pending Setup</span>
                  </div>
                  <div>
                    <h3 className="font-label-md text-on-surface-variant uppercase tracking-wider text-xs font-bold">Courses</h3>
                    <p className="text-3xl font-extrabold text-on-surface mt-1">
                      {courses.loading ? '...' : courses.count}
                    </p>
                  </div>
                </div>
              </div>

              {/* Bottom Layout Details */}
              <div className="w-full">
                {/* School Information Section */}
                <div className="glass-card p-lg rounded-[24px] relative overflow-hidden">
                  <div className="absolute -top-12 -right-12 w-48 h-48 bg-primary/5 rounded-full blur-3xl"></div>
                  <div className="relative z-10 flex flex-col lg:flex-row justify-between items-stretch gap-lg">
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-sm mb-lg">
                          <span className="material-symbols-outlined text-primary">info</span>
                          <h3 className="font-headline-md text-headline-md text-on-surface font-bold">School Information</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-md">
                          <div className="flex flex-col gap-xs p-md bg-surface-container-low rounded-2xl border border-outline-variant/10">
                            <p className="text-[12px] text-on-surface-variant font-bold uppercase tracking-wider">Principal</p>
                            <div className="flex items-center gap-md">
                              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                                <span className="material-symbols-outlined text-primary text-[18px]">person</span>
                              </div>
                              <p className="font-body-md text-body-md text-on-surface font-semibold">
                                {school?.principalName ?? userProfile?.fullName ?? 'Admin'}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col gap-xs p-md bg-surface-container-low rounded-2xl border border-outline-variant/10">
                            <p className="text-[12px] text-on-surface-variant font-bold uppercase tracking-wider">School Code</p>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-md">
                                <div className="w-8 h-8 rounded-full bg-secondary/10 flex items-center justify-center">
                                  <span className="material-symbols-outlined text-secondary text-[18px]">pin</span>
                                </div>
                                <p className="font-body-md text-body-md text-on-surface font-semibold">
                                  {school?.schoolCode ?? 'Pending'}
                                </p>
                              </div>
                              {school?.schoolCode && (
                                <button
                                  type="button"
                                  onClick={copySchoolCode}
                                  className="px-2.5 py-1 bg-surface-container-low text-on-surface hover:bg-surface-container-high active:scale-95 rounded-lg flex items-center gap-1 border border-outline-variant/30 transition-transform cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[14px]">content_copy</span>
                                  <span className="font-label-md text-xs font-bold">Copy</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col gap-xs p-md bg-surface-container-low rounded-2xl border border-outline-variant/10">
                            <p className="text-[12px] text-on-surface-variant font-bold uppercase tracking-wider">Created Date</p>
                            <div className="flex items-center gap-md">
                              <div className="w-8 h-8 rounded-full bg-tertiary-fixed-dim/20 flex items-center justify-center">
                                <span className="material-symbols-outlined text-on-tertiary-fixed-variant text-[18px]">calendar_today</span>
                              </div>
                              <p className="font-body-md text-body-md text-on-surface font-semibold">
                                {formatTimestamp(school?.createdAt)}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-lg bg-gradient-to-br from-primary to-secondary rounded-2xl text-white shadow-lg shadow-primary/20 w-full lg:w-80 flex flex-col justify-center">
                      <h4 className="font-label-md text-label-md mb-sm font-bold text-xs uppercase tracking-wider">Setup Progress</h4>
                      <div className="h-2 w-full bg-white/20 rounded-full overflow-hidden mb-md">
                        <div className="h-full bg-white rounded-full" style={{ width: '25%' }}></div>
                      </div>
                      <p className="text-sm opacity-90">Your portal is 25% configured. Add courses to increase efficiency.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Actions Row */}
              <div className="mt-xl grid grid-cols-1 md:grid-cols-3 gap-lg">
                <button
                  type="button"
                  onClick={() => setActiveTab('approvals')}
                  className="flex items-center gap-md p-lg glass-card rounded-[20px] group hover:bg-primary transition-all border-none bg-transparent cursor-pointer text-left w-full"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-white group-hover:text-primary transition-colors">
                    <span className="material-symbols-outlined">add_circle</span>
                  </div>
                  <div>
                    <p className="font-label-md text-label-md text-on-surface font-bold group-hover:text-white transition-colors">Add New Teacher</p>
                    <p className="text-xs text-on-surface-variant group-hover:text-white/80 transition-colors">Manage staffing roster</p>
                  </div>
                </button>
                <button
                  type="button"
                  className="flex items-center gap-md p-lg glass-card rounded-[20px] group hover:bg-secondary transition-all border-none bg-transparent cursor-pointer text-left w-full"
                >
                  <div className="w-12 h-12 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center group-hover:bg-white group-hover:text-secondary transition-colors">
                    <span className="material-symbols-outlined">person_add_alt</span>
                  </div>
                  <div>
                    <p className="font-label-md text-label-md text-on-surface font-bold group-hover:text-white transition-colors">Register Student</p>
                    <p className="text-xs text-on-surface-variant group-hover:text-white/80 transition-colors">Enrol new learners</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('teachers')}
                  className="flex items-center gap-md p-lg glass-card rounded-[20px] group hover:bg-inverse-surface transition-all border-none bg-transparent cursor-pointer text-left w-full"
                >
                  <div className="w-12 h-12 rounded-xl bg-inverse-surface/10 text-inverse-surface flex items-center justify-center group-hover:bg-white group-hover:text-inverse-surface transition-colors">
                    <span className="material-symbols-outlined">analytics</span>
                  </div>
                  <div>
                    <p className="font-label-md text-label-md text-on-surface font-bold group-hover:text-white transition-colors">Generate Reports</p>
                    <p className="text-xs text-on-surface-variant group-hover:text-white/80 transition-colors">Academic data insights</p>
                  </div>
                </button>
              </div>
            </>
          )}

          {activeTab === 'approvals' && (
            <>
              {/* Page Header */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xl">
                <div>
                  <span className="font-label-md text-label-md text-primary font-bold uppercase tracking-[0.2em]">Approval Queue</span>
                  <h2 className="font-display-lg text-2xl sm:text-3xl md:text-[40px] leading-tight font-extrabold text-on-background mt-2">Teacher Approval Requests</h2>
                  <p className="font-body-lg text-body-lg text-on-surface-variant mt-2 max-w-2xl opacity-80">
                    Review and manage onboarding applications for new teaching staff.
                  </p>
                </div>
                <div className="flex gap-md">
                  <button className="flex items-center gap-sm px-lg py-md border border-outline-variant/30 rounded-xl font-bold text-on-surface hover:bg-white transition-all hover:shadow-sm bg-transparent cursor-pointer">
                    <span className="material-symbols-outlined text-md">filter_list</span>
                    Filter
                  </button>
                </div>
              </div>

              {pendingTeacherRequests.loading ? <SkeletonGrid items={2} /> : null}

              {!pendingTeacherRequests.loading && pendingTeacherRequests.requests.length === 0 ? (
                <section className="flex-1 flex items-center justify-center py-xl">
                  <div className="w-full max-w-4xl glass-card rounded-[32px] p-xl flex flex-col items-center text-center shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)]">
                    <div className="relative w-64 h-64 mb-xl flex items-center justify-center">
                      {/* Atmospheric Background Blob */}
                      <div className="absolute inset-0 bg-primary/10 rounded-full blur-[60px] animate-pulse"></div>
                      {/* SVG Illustration */}
                      <div className="relative z-10 w-full h-full flex items-center justify-center">
                        <div className="w-48 h-48 bg-surface-container-highest rounded-[40px] flex items-center justify-center rotate-3 border-2 border-white/60 shadow-inner">
                          <span className="material-symbols-outlined text-8xl text-primary/30" style={{ fontVariationSettings: "'wght' 200" }}>inbox</span>
                        </div>
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-white/40 backdrop-blur-sm rounded-[40px] flex items-center justify-center -rotate-6 border-2 border-white/60 shadow-lg">
                          <span className="material-symbols-outlined text-8xl text-primary" style={{ fontVariationSettings: "'FILL' 1" }}>how_to_reg</span>
                        </div>
                      </div>
                    </div>
                    <h3 className="font-headline-md text-headline-md text-on-surface mb-sm font-bold">No pending teacher requests</h3>
                    <p className="font-body-md text-body-md text-on-surface-variant max-w-md mb-xl leading-relaxed">
                      Great work! You've successfully processed all teacher applications. New requests from prospective educators will appear here for your review.
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-lg w-full mt-lg">
                      <div className="p-lg rounded-2xl bg-surface-container-low/50 border border-outline-variant/10 text-left">
                        <span className="material-symbols-outlined text-primary mb-sm">history</span>
                        <h4 className="font-label-md text-label-md text-on-surface font-bold">Recent Approvals</h4>
                        <p className="text-xs text-on-surface-variant">Academic registrations processing successfully.</p>
                      </div>
                      <div className="p-lg rounded-2xl bg-surface-container-low/50 border border-outline-variant/10 text-left">
                        <span className="material-symbols-outlined text-primary mb-sm">analytics</span>
                        <h4 className="font-label-md text-label-md text-on-surface font-bold">Staffing Goal</h4>
                        <p className="text-xs text-on-surface-variant">Faculty credentials auto-validated.</p>
                      </div>
                      <div className="p-lg rounded-2xl bg-surface-container-low/50 border border-outline-variant/10 text-left">
                        <span className="material-symbols-outlined text-primary mb-sm">sync</span>
                        <h4 className="font-label-md text-label-md text-on-surface font-bold">Auto-Sync</h4>
                        <p className="text-xs text-on-surface-variant">Database active and synchronized.</p>
                      </div>
                    </div>
                  </div>
                </section>
              ) : null}

              {!pendingTeacherRequests.loading && pendingTeacherRequests.requests.length > 0 ? (
                <div className="space-y-md">
                  {pendingTeacherRequests.requests.map((request) => (
                    <div key={request.id} className="glass-card rounded-2xl p-md sm:p-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-md group hover:border-primary/40 transition-all duration-300">
                      {/* Left block (icon + teacher info) */}
                      <div className="flex items-center gap-md w-full md:w-1/3">
                        <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center text-primary group-hover:scale-110 transition-transform overflow-hidden font-bold text-lg flex-shrink-0">
                          {request.fullName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h4 className="font-headline-md text-md text-on-surface font-bold">{request.fullName}</h4>
                          <p className="font-body-md text-xs text-on-surface-variant">{request.email}</p>
                        </div>
                      </div>

                      {/* Middle block (subjects / date) */}
                      <div className="flex items-center gap-md w-full md:w-1/3 justify-start md:justify-center mt-sm md:mt-0">
                        <div className="text-left">
                          <p className="text-[10px] text-on-surface-variant font-bold uppercase tracking-wider mb-1">Subjects & Requested Date</p>
                          <div className="flex flex-col gap-0.5">
                            <span className="font-body-md text-sm text-on-surface font-semibold">
                              {request.subjects && request.subjects.length > 0
                                ? request.subjects.join(', ')
                                : 'No subjects listed'}
                            </span>
                            <span className="text-xs text-on-surface-variant">Requested: {formatTimestamp(request.requestedDate)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right block (actions) */}
                      <div className="flex items-center justify-start md:justify-end w-full md:w-1/3 gap-md mt-sm md:mt-0">
                        <div className="flex gap-md w-full justify-start md:justify-end">
                          <button
                            type="button"
                            onClick={() => approveTeacher(request.id)}
                            className="bg-gradient-to-br from-primary to-secondary text-white font-bold py-2 px-4 rounded-xl shadow-md hover:scale-[1.03] active:scale-95 transition-all flex items-center gap-1 border-none text-xs cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-xs">check</span>
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectTeacher(request.id)}
                            className="border border-error/35 bg-white text-error hover:bg-error/5 font-bold py-2 px-4 rounded-xl hover:shadow-sm transition-all flex items-center gap-1 text-xs cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-xs">close</span>
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          )}

          {activeTab === 'teachers' && (
            <>
              {/* Page Header */}
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xl">
                <div>
                  <span className="font-label-md text-label-md text-primary font-bold uppercase tracking-[0.2em]">Directory</span>
                  <h2 className="font-display-lg text-2xl sm:text-3xl md:text-[40px] leading-tight font-extrabold text-on-background mt-2">Manage Teachers</h2>
                  <p className="font-body-lg text-body-lg text-on-surface-variant mt-2 max-w-2xl opacity-80">
                    Directory of {school?.schoolName || 'GHS Kallya'} academic staff and instructors.
                  </p>
                </div>
                <div className="flex gap-md">
                  <button className="px-lg py-md border border-primary text-primary rounded-xl font-bold flex items-center gap-sm hover:bg-primary/5 transition-all bg-transparent cursor-pointer">
                    <span className="material-symbols-outlined text-sm">download</span>
                    Export List
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('approvals')}
                    className="px-lg py-md bg-gradient-to-br from-primary to-secondary text-white rounded-xl font-bold flex items-center gap-sm transition-all border-none cursor-pointer shadow-md"
                  >
                    <span className="material-symbols-outlined text-sm">person_add</span>
                    Add New Teacher
                  </button>
                </div>
              </div>

              {/* Dashboard Stats Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-lg mb-xl">
                <div className="glass-card p-lg rounded-xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)]">
                  <p className="text-on-surface-variant font-label-md text-label-md mb-sm font-bold text-xs uppercase tracking-wider">Total Teachers</p>
                  <h3 className="text-3xl font-extrabold text-primary">{filteredTeachers.length}</h3>
                  <div className="mt-md flex items-center text-emerald-600 font-label-md text-[12px] font-bold">
                    <span className="material-symbols-outlined text-[16px] mr-1">trending_up</span>
                    +0% from last term
                  </div>
                </div>

                <div className="glass-card p-lg rounded-xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)]">
                  <p className="text-on-surface-variant font-label-md text-label-md mb-sm font-bold text-xs uppercase tracking-wider">Active Staff</p>
                  <h3 className="text-3xl font-extrabold text-secondary">{activeTeacherRequests.requests.length}</h3>
                  <div className="mt-md flex items-center text-on-surface-variant font-label-md text-[12px] font-bold">
                    <span className="material-symbols-outlined text-[16px] mr-1">check_circle</span>
                    95% attendance rate
                  </div>
                </div>

                <div className="glass-card p-lg rounded-xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)]">
                  <p className="text-on-surface-variant font-label-md text-label-md mb-sm font-bold text-xs uppercase tracking-wider">Pending Approval</p>
                  <h3 className="text-3xl font-extrabold text-on-surface">{pendingTeacherRequests.requests.length}</h3>
                  <div className="mt-md flex items-center text-amber-600 font-label-md text-[12px] font-bold">
                    <span className="material-symbols-outlined text-[16px] mr-1">priority_high</span>
                    Needs review
                  </div>
                </div>

                <div className="glass-card p-lg rounded-xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)]">
                  <p className="text-on-surface-variant font-label-md text-label-md mb-sm font-bold text-xs uppercase tracking-wider">Avg. Experience</p>
                  <h3 className="text-3xl font-extrabold text-on-surface">8.4 Yrs</h3>
                  <div className="mt-md flex items-center text-primary font-label-md text-[12px] font-bold">
                    <span className="material-symbols-outlined text-[16px] mr-1">star</span>
                    Senior Faculty Level
                  </div>
                </div>
              </div>

              {/* Directory Section */}
              <div className="glass-card rounded-2xl shadow-[0_10px_30px_-5px_rgba(79,70,229,0.08)] overflow-hidden">
                {/* Filters Bar */}
                <div className="p-lg flex flex-col sm:flex-row items-center justify-between gap-md border-b border-outline-variant/20 bg-surface-container-low/30">
                  <div className="flex flex-wrap items-center gap-md w-full sm:w-auto">
                    <div className="flex bg-surface-container rounded-xl p-1 border border-outline-variant/10">
                      <button
                        type="button"
                        onClick={() => {
                          setTeacherFilter('all')
                          setTeacherPage(1)
                        }}
                        className={`px-4 py-2 font-bold rounded-lg text-label-md border-none cursor-pointer ${
                          teacherFilter === 'all'
                            ? 'bg-white text-primary shadow-sm'
                            : 'text-on-surface-variant bg-transparent hover:text-primary transition-colors'
                        }`}
                      >
                        All teachers
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTeacherFilter('active')
                          setTeacherPage(1)
                        }}
                        className={`px-4 py-2 font-bold rounded-lg text-label-md border-none cursor-pointer ${
                          teacherFilter === 'active'
                            ? 'bg-white text-primary shadow-sm'
                            : 'text-on-surface-variant bg-transparent hover:text-primary transition-colors'
                        }`}
                      >
                        Active Only
                      </button>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[18px]">search</span>
                      <input
                        placeholder="Search teachers..."
                        type="search"
                        value={teacherSearch}
                        onChange={(event) => {
                          setTeacherSearch(event.target.value)
                          setTeacherPage(1)
                        }}
                        className="w-full h-10 pl-10 pr-4 rounded-xl bg-surface-container-lowest border border-outline-variant/20 focus:ring-2 focus:ring-primary transition-all font-body-md text-body-md shadow-sm"
                      />
                    </div>
                  </div>
                  
                  <p className="text-label-md text-on-surface-variant text-sm font-semibold">
                    Showing {filteredTeachers.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} - {Math.min(currentPage * pageSize, filteredTeachers.length)} of {filteredTeachers.length} results
                  </p>
                </div>

                {activeTeacherRequests.loading ? <SkeletonGrid items={2} /> : null}

                {!activeTeacherRequests.loading && pagedTeachers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-xl text-center">
                    <span className="material-symbols-outlined text-5xl text-primary/30 mb-2">search_off</span>
                    <h4 className="font-headline-md text-on-surface font-extrabold">No teachers found</h4>
                    <p className="font-body-md text-on-surface-variant text-sm mt-1">Try adjusting your filters or search keywords.</p>
                  </div>
                ) : null}

                {pagedTeachers.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-container-low/50">
                          <th className="p-lg font-label-md text-label-md text-on-surface-variant border-b border-outline-variant/10 font-bold uppercase text-xs">Teacher Details</th>
                          <th className="p-lg font-label-md text-label-md text-on-surface-variant border-b border-outline-variant/10 font-bold uppercase text-xs">Subjects Assigned</th>
                          <th className="p-lg font-label-md text-label-md text-on-surface-variant border-b border-outline-variant/10 font-bold uppercase text-xs">Status</th>
                          <th className="p-lg font-label-md text-label-md text-on-surface-variant border-b border-outline-variant/10 font-bold uppercase text-xs">Date Joined</th>
                          <th className="p-lg font-label-md text-label-md text-on-surface-variant border-b border-outline-variant/10 font-bold uppercase text-xs text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant/10">
                        {pagedTeachers.map((teacher) => (
                          <tr className="hover:bg-surface-container-lowest transition-colors group" key={teacher.id}>
                            <td className="p-lg">
                              <div className="flex items-center gap-md">
                                <div className="w-12 h-12 rounded-xl bg-primary-fixed flex items-center justify-center text-primary font-bold text-headline-md shadow-sm">
                                  {teacher.fullName.charAt(0).toUpperCase()}
                                </div>
                                <div>
                                  <p className="font-label-md text-on-surface group-hover:text-primary transition-colors font-bold">{teacher.fullName}</p>
                                  <p className="text-label-md font-normal text-on-surface-variant text-sm">{teacher.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="p-lg">
                              {teacher.subjects && teacher.subjects.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {teacher.subjects.map((sub, idx) => (
                                    <span key={idx} className="px-2.5 py-0.5 bg-surface-container text-on-surface-variant rounded-full text-xs font-semibold">
                                      {sub}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="px-2.5 py-0.5 bg-surface-container text-on-surface-variant/60 rounded-full text-xs font-semibold italic">No subjects</span>
                              )}
                            </td>
                            <td className="p-lg">
                              <div className="flex items-center gap-sm">
                                <span className="relative flex h-2.5 w-2.5">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                                </span>
                                <span className="text-label-md text-on-surface font-semibold text-sm">Active</span>
                              </div>
                            </td>
                            <td className="p-lg">
                              <p className="font-body-md text-body-md text-on-surface text-sm">{formatTimestamp(teacher.joinedDate)}</p>
                            </td>
                            <td className="p-lg text-right">
                              <div className="flex items-center justify-end gap-md">
                                <button className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-primary/5 transition-all bg-transparent border-none cursor-pointer" title="View Profile">
                                  <span className="material-symbols-outlined text-[20px]">visibility</span>
                                </button>
                                <button className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-secondary hover:bg-secondary/5 transition-all bg-transparent border-none cursor-pointer" title="Edit Teacher">
                                  <span className="material-symbols-outlined text-[20px]">edit</span>
                                </button>
                                <button className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-error/5 transition-all bg-transparent border-none cursor-pointer" title="Delete Teacher">
                                  <span className="material-symbols-outlined text-[20px]">delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {/* Pagination */}
                {pageCount > 1 && (
                  <div className="p-lg border-t border-outline-variant/20 flex items-center justify-between bg-surface-container-low/30">
                    <button
                      disabled={currentPage === 1}
                      type="button"
                      onClick={() => setTeacherPage((page) => Math.max(1, page - 1))}
                      className="px-4 py-2 border border-outline-variant/30 text-on-surface hover:bg-white transition-all disabled:opacity-50 disabled:pointer-events-none rounded-xl font-bold cursor-pointer bg-transparent text-sm"
                    >
                      Previous
                    </button>
                    <span className="text-sm font-semibold text-on-surface-variant">
                      Page {currentPage} of {pageCount}
                    </span>
                    <button
                      disabled={currentPage === pageCount}
                      type="button"
                      onClick={() => setTeacherPage((page) => Math.min(pageCount, page + 1))}
                      className="px-4 py-2 border border-outline-variant/30 text-on-surface hover:bg-white transition-all disabled:opacity-50 disabled:pointer-events-none rounded-xl font-bold cursor-pointer bg-transparent text-sm"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  )
}
