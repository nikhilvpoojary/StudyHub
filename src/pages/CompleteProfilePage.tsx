import { useState, useEffect } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore'
import { updateProfile } from 'firebase/auth'
import toast from 'react-hot-toast'
import { db, auth } from '../firebase/firebase'
import { useAuth } from '../hooks/useAuth'
import {
  findApprovedSchoolByCode,
  normalizeCode,
  normalizeEmail,
} from '../services/registration'
import { addBootstrapDocumentsToBatch } from '../services/firestoreSetup'
import { ShieldAlert, BookOpen, GraduationCap, School as SchoolIcon } from 'lucide-react'
import '../App.css'

type SelectedRole = 'school' | 'teacher' | 'student'

export function CompleteProfilePage() {
  const { loading: authLoading, user, userProfile } = useAuth()
  const navigate = useNavigate()
  
  const [role, setRole] = useState<SelectedRole>('student')
  const [fullName, setFullName] = useState('')
  const [schoolName, setSchoolName] = useState('')
  const [schoolCode, setSchoolCode] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Pre-fill name from firebase auth if available
  useEffect(() => {
    if (user?.displayName) {
      setFullName(user.displayName)
    }
  }, [user])

  // If loading, show spinner
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="spinner" aria-label="Loading profile status..." />
      </div>
    )
  }

  // If not logged in, redirect to login
  if (!user) {
    return <Navigate to="/login" replace />
  }

  // If profile exists and is already configured
  if (userProfile) {
    if (userProfile.status === 'pending' || userProfile.status === 'rejected') {
      return <Navigate to={`/approval-waiting/${user.uid}`} replace />
    }
    // For active users, route to dashboard
    const dashboardPath = {
      websiteAdmin: '/admin/dashboard',
      school: '/school/dashboard',
      teacher: '/teacher/dashboard',
      student: '/student/dashboard',
    }[userProfile.role]

    return <Navigate to={dashboardPath || '/login'} replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validation
    if (role === 'school') {
      if (!fullName.trim() || !schoolName.trim()) {
        toast.error('All fields are required.')
        return
      }
    } else {
      if (!fullName.trim() || !schoolCode.trim()) {
        toast.error('All fields are required.')
        return
      }
    }

    setSubmitting(true)

    try {
      const email = user.email || ''
      const userId = user.uid

      // Check school code if teacher/student
      let school: { id: string; schoolName: string } | null = null
      if (role !== 'school') {
        school = await findApprovedSchoolByCode(schoolCode)
        if (!school) {
          toast.error('Enter a valid approved school code.')
          setSubmitting(false)
          return
        }
      }

      const batch = writeBatch(db)
      const userRef = doc(db, 'users', userId)

      // Update displayName
      await updateProfile(user, { displayName: fullName.trim() })

      if (role === 'school') {
        const schoolRef = doc(db, 'schools', userId)
        const schoolRegistrationRef = doc(db, 'schoolRegistrations', userId)
        const registrationPayload = {
          createdAt: serverTimestamp(),
          email: normalizeEmail(email),
          principalName: fullName.trim(),
          registrationDate: serverTimestamp(),
          schoolId: userId,
          schoolName: schoolName.trim(),
          status: 'pending',
          updatedAt: serverTimestamp(),
        }

        batch.set(schoolRef, registrationPayload)
        batch.set(schoolRegistrationRef, registrationPayload)
        batch.set(userRef, {
          email: normalizeEmail(email),
          fullName: fullName.trim(),
          role: 'school',
          schoolId: userId,
          status: 'pending',
        })
        addBootstrapDocumentsToBatch(batch, userId)
      } else if (role === 'teacher') {
        const requestPayload = {
          email: normalizeEmail(email),
          fullName: fullName.trim(),
          requestedDate: serverTimestamp(),
          schoolCode: normalizeCode(schoolCode),
          schoolId: school!.id,
          schoolName: school!.schoolName,
          status: 'pending',
          subjects: [],
          teacherId: userId,
        }
        batch.set(doc(db, 'teacherRequests', userId), requestPayload)
        batch.set(userRef, {
          email: normalizeEmail(email),
          fullName: fullName.trim(),
          role: 'teacher',
          schoolCode: normalizeCode(schoolCode),
          schoolId: school!.id,
          status: 'pending',
        })
      } else {
        // Student
        const studentPayload = {
          email: normalizeEmail(email),
          fullName: fullName.trim(),
          requestedDate: serverTimestamp(),
          schoolCode: normalizeCode(schoolCode),
          schoolId: school!.id,
          schoolName: school!.schoolName,
          status: 'pending',
          studentId: userId,
        }
        batch.set(doc(db, 'studentRequests', userId), studentPayload)
        batch.set(userRef, {
          email: normalizeEmail(email),
          fullName: fullName.trim(),
          role: 'student',
          schoolCode: normalizeCode(schoolCode),
          schoolId: school!.id,
          status: 'pending',
        })
      }

      await batch.commit()
      toast.success('Profile created successfully! Verification pending.')
      navigate(`/approval-waiting/${userId}`, { replace: true })
    } catch (error: any) {
      console.error('Error completing profile:', error)
      toast.error(error.message || 'Failed to complete profile.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-md md:p-xl relative overflow-hidden bg-surface text-on-surface font-body-md">
      {/* Background Atmospheric Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-[120px] pointer-events-none -z-10"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-secondary/5 rounded-full blur-[100px] pointer-events-none -z-10"></div>

      <main className="w-full max-w-[520px] z-10">
        <div className="glass-card rounded-2xl p-md sm:p-lg md:p-xl flex flex-col items-center">
          
          <div className="text-center mb-md w-full">
            <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-sm">
              <BookOpen className="w-6 h-6" />
            </div>
            <h1 className="font-headline-lg text-headline-lg text-on-background font-bold text-2xl">Complete Your Profile</h1>
            <p className="font-body-md text-body-md text-on-surface-variant mt-xs text-sm">
              Please enter your details to set up your account for {user.email}.
            </p>
          </div>

          <form className="w-full space-y-md" onSubmit={handleSubmit}>
            {/* Role Selection */}
            <div className="space-y-xs flex flex-col">
              <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm">Select Your Role *</label>
              <div className="grid grid-cols-3 gap-xs">
                <button
                  type="button"
                  onClick={() => setRole('student')}
                  className={`flex flex-col items-center justify-center p-sm rounded-xl border transition-all cursor-pointer bg-transparent ${role === 'student' ? 'border-primary text-primary bg-primary/5 font-bold' : 'border-outline-variant/30 text-on-surface-variant hover:border-outline-variant/60'}`}
                >
                  <GraduationCap className="w-5 h-5 mb-xs" />
                  <span className="text-xs">Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('teacher')}
                  className={`flex flex-col items-center justify-center p-sm rounded-xl border transition-all cursor-pointer bg-transparent ${role === 'teacher' ? 'border-primary text-primary bg-primary/5 font-bold' : 'border-outline-variant/30 text-on-surface-variant hover:border-outline-variant/60'}`}
                >
                  <BookOpen className="w-5 h-5 mb-xs" />
                  <span className="text-xs">Teacher</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRole('school')}
                  className={`flex flex-col items-center justify-center p-sm rounded-xl border transition-all cursor-pointer bg-transparent ${role === 'school' ? 'border-primary text-primary bg-primary/5 font-bold' : 'border-outline-variant/30 text-on-surface-variant hover:border-outline-variant/60'}`}
                >
                  <SchoolIcon className="w-5 h-5 mb-xs" />
                  <span className="text-xs">School Admin</span>
                </button>
              </div>
            </div>

            {/* Dynamic Fields */}
            {role === 'school' ? (
              <>
                <div className="space-y-xs flex flex-col">
                  <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="principal_name">Principal Name *</label>
                  <input
                    id="principal_name"
                    placeholder="Principal name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                  />
                </div>

                <div className="space-y-xs flex flex-col">
                  <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="school_name">School Name *</label>
                  <input
                    id="school_name"
                    placeholder="School name"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-xs flex flex-col">
                  <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="full_name">Full Name *</label>
                  <input
                    id="full_name"
                    placeholder="Full name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                  />
                </div>

                <div className="space-y-xs flex flex-col">
                  <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="school_code">School Code *</label>
                  <input
                    id="school_code"
                    autoCapitalize="characters"
                    placeholder="ROYAL-4821"
                    value={schoolCode}
                    onChange={(e) => setSchoolCode(e.target.value)}
                    className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all uppercase border-none"
                  />
                </div>
              </>
            )}

            {/* Submit */}
            <div className="pt-md">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-4 bg-gradient-to-br from-primary to-secondary text-white font-bold text-label-md rounded-2xl shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all duration-150 flex items-center justify-center gap-sm border-none cursor-pointer"
              >
                {submitting ? (
                  <>
                    <span className="animate-spin material-symbols-outlined text-[20px]">sync</span>
                    <span>Processing...</span>
                  </>
                ) : (
                  <span>Submit Profile</span>
                )}
              </button>
            </div>
          </form>

          {/* Escape / Logout Option */}
          <div className="mt-md text-center">
            <button
              onClick={async () => {
                const { signOut } = await import('firebase/auth')
                await signOut(auth)
                navigate('/login')
              }}
              className="text-xs text-on-surface-variant hover:text-primary transition-colors bg-transparent border-none cursor-pointer font-semibold underline"
            >
              Sign out and log in with another account
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
