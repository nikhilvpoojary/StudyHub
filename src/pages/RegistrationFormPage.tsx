import { ArrowLeft, Check, Eye, EyeOff, X } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import {
  isSecurePassword,
  passwordHelp,
  registerSchool,
  registerStudent,
  registerTeacher,
  findApprovedSchoolByCode,
} from '../services/registration'
import '../App.css'

type RegistrationType = 'school' | 'teacher' | 'student'

interface FormValues {
  confirmPassword: string
  email: string
  fullName: string
  password: string
  principalName: string
  schoolCode: string
  schoolName: string
}

const initialValues: FormValues = {
  confirmPassword: '',
  email: '',
  fullName: '',
  password: '',
  principalName: '',
  schoolCode: '',
  schoolName: '',
}

const content: Record<RegistrationType, { eyebrow: string; title: string; submit: string }> = {
  school: {
    eyebrow: 'Create an Account',
    submit: 'Register School',
    title: 'School Registration',
  },
  student: {
    eyebrow: 'Create an Account',
    submit: 'Register Student',
    title: 'Student Registration',
  },
  teacher: {
    eyebrow: 'Create an Account',
    submit: 'Request Teacher Access',
    title: 'Teacher Registration',
  },
}

const iconNames: Record<RegistrationType, string> = {
  school: 'account_balance',
  teacher: 'person_add',
  student: 'school',
}

const isRegistrationType = (value: string | undefined): value is RegistrationType =>
  value === 'school' || value === 'teacher' || value === 'student'

const strengthLabels = ['', 'Weak', 'Fair', 'Good', 'Strong'] as const

const getPasswordStrength = (password: string): number => {
  if (!password) return 0
  const hasLength = password.length >= 8
  const hasLetter = /[a-zA-Z]/.test(password)
  const hasNumber = /\d/.test(password)
  const hasSpecial = /[^A-Za-z0-9]/.test(password)
  let score = 1
  if (hasLength && hasLetter && hasNumber) score += 1
  if (hasSpecial) score += 1
  if (password.length >= 12 && hasLetter && hasNumber) score += 1
  return Math.min(score, 4)
}

const friendlyError = (error: unknown) => {
  if (error instanceof Error) {
    if (error.message.includes('auth/email-already-in-use')) {
      return 'This email is already registered.'
    }

    if (error.message.includes('auth/weak-password')) {
      return passwordHelp
    }

    return error.message
  }

  return 'Unable to submit registration.'
}

export function RegistrationFormPage() {
  const { type } = useParams()
  const navigate = useNavigate()
  const [values, setValues] = useState(initialValues)
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)


  if (!isRegistrationType(type)) {
    return <Navigate replace to="/register" />
  }

  const updateValue =
    (field: keyof FormValues) => (event: ChangeEvent<HTMLInputElement>) => {
      setValues((current) => ({ ...current, [field]: event.target.value }))
    }

  const validate = () => {
    const required =
      type === 'school'
        ? [values.principalName, values.schoolName, values.email]
        : [values.fullName, values.email, values.schoolCode]

    if (required.some((value) => !value.trim()) || !values.password || !values.confirmPassword) {
      return 'All fields are required.'
    }

    if (!/^\S+@\S+\.\S+$/.test(values.email)) {
      return 'Enter a valid email address.'
    }

    if (values.password !== values.confirmPassword) {
      return 'Password and Confirm Password must match.'
    }

    if (!isSecurePassword(values.password)) {
      return passwordHelp
    }

    return null
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validationError = validate()

    if (validationError) {
      toast.error(validationError)
      return
    }

    setSubmitting(true)

    try {
      if (type === 'school') {
        const schoolId = await registerSchool({
          email: values.email,
          password: values.password,
          principalName: values.principalName,
          schoolName: values.schoolName,
        })
        toast.success('Registration submitted for admin approval.')
        navigate(`/approval-waiting/${schoolId}`, { replace: true })
        return
      }

      // Teacher / Student: Validate school code first
      const school = await findApprovedSchoolByCode(values.schoolCode)
      if (!school) {
        toast.error('Enter a valid approved school code.')
        setSubmitting(false)
        return
      }

      if (type === 'teacher') {
        const teacherId = await registerTeacher({
          email: values.email,
          fullName: values.fullName,
          password: values.password,
          schoolCode: values.schoolCode,
        })
        toast.success('Teacher request submitted for school approval.')
        navigate(`/approval-waiting/${teacherId}`, { replace: true })
        return
      }

      const studentId = await registerStudent({
        email: values.email,
        fullName: values.fullName,
        password: values.password,
        schoolCode: values.schoolCode,
      })
      toast.success('Student request submitted for approval.')
      navigate(`/approval-waiting/${studentId}`, { replace: true })
    } catch (error) {
      toast.error(friendlyError(error))
    } finally {
      setSubmitting(false)
    }
  }

  const page = content[type]

  const strength = getPasswordStrength(values.password)
  const passwordsMatch =
    values.confirmPassword.length > 0 && values.confirmPassword === values.password

  const iconName = iconNames[type]

  return (
    <div className="min-h-screen flex items-center justify-center p-md md:p-xl relative overflow-hidden bg-surface text-on-surface font-body-md">
      {/* Background Atmospheric Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-[120px] pointer-events-none -z-10"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-secondary/5 rounded-full blur-[100px] pointer-events-none -z-10"></div>

      <main className="w-full max-w-[520px] z-10">
        {/* Registration Card */}
        <div className="glass-card rounded-2xl p-md sm:p-lg md:p-xl flex flex-col items-center">
          {/* Header Row */}
          <div className="w-full flex items-center mb-md">
            {/* Back Button */}
            <Link
              to="/register"
              className="w-10 h-10 rounded-full flex items-center justify-center bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors"
              aria-label="Back to register options"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </div>

          {/* Brand Identity Section */}
          <div className="flex flex-col items-center mb-md sm:mb-lg text-center">
            <div className="w-16 h-16 bg-gradient-to-br from-primary to-secondary rounded-2xl flex items-center justify-center shadow-lg mb-md">
              <span className="material-symbols-outlined text-white text-[32px]" style={{ fontVariationSettings: "'FILL' 1" }}>{iconName}</span>
            </div>
            <p className="font-label-md text-label-md text-primary tracking-widest uppercase mb-xs text-xs font-bold">{page.eyebrow}</p>
            <h1 className="font-headline-lg text-headline-lg text-on-background font-bold text-2xl sm:text-3xl">{page.title}</h1>
            <p className="font-body-md text-body-md text-on-surface-variant mt-xs text-sm">Join StudyHub's learning ecosystem today.</p>
          </div>

          {/* Form */}
          <form className="w-full space-y-md" onSubmit={onSubmit}>
            {type === 'school' ? (
              <>
                {/* Principal Name Field */}
                <div className="space-y-xs flex flex-col">
                  <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="principal_name">Principal Name *</label>
                  <div className="relative">
                    <input
                      id="principal_name"
                      placeholder="Principal name"
                      value={values.principalName}
                      onChange={updateValue('principalName')}
                      className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                    />
                  </div>
                </div>

                {/* School Name Field */}
                <div className="space-y-xs flex flex-col">
                  <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="school_name">School Name *</label>
                  <div className="relative">
                    <input
                      id="school_name"
                      placeholder="School name"
                      value={values.schoolName}
                      onChange={updateValue('schoolName')}
                      className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Full Name Field */}
                <div className="space-y-xs flex flex-col">
                  <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="full_name">Full Name *</label>
                  <div className="relative">
                    <input
                      id="full_name"
                      autoComplete="name"
                      placeholder="Full name"
                      value={values.fullName}
                      onChange={updateValue('fullName')}
                      className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Email Field */}
            <div className="space-y-xs flex flex-col">
              <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="email">Email *</label>
              <div className="relative">
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={values.email}
                  onChange={updateValue('email')}
                  className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                />
              </div>
            </div>

            {/* School Code Field */}
            {type !== 'school' ? (
              <div className="space-y-xs flex flex-col">
                <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="school_code">School Code *</label>
                <div className="relative">
                  <input
                    id="school_code"
                    autoCapitalize="characters"
                    placeholder="ROYAL-4821"
                    value={values.schoolCode}
                    onChange={updateValue('schoolCode')}
                    className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all uppercase border-none"
                  />
                  <div className="absolute right-md top-1/2 -translate-y-1/2 text-outline cursor-help" title="Your unique institution identifier">
                    <span className="material-symbols-outlined text-[18px]">info</span>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Password Field */}
            <div className="space-y-xs flex flex-col">
              <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="password">Password *</label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={values.password}
                  onChange={updateValue('password')}
                  className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-md top-1/2 -translate-y-1/2 text-outline-variant hover:text-on-surface transition-colors bg-transparent border-none cursor-pointer flex items-center"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            </div>

            {/* Password Strength Meter */}
            <div className="password-meter mt-xs">
              <div className="password-strength animate-none" data-level={strength}>
                <div className="password-strength-bars" aria-hidden="true">
                  {Array.from({ length: 4 }, (_, index) => (
                    <span key={index} className={index < strength ? 'filled' : ''} />
                  ))}
                </div>
                {strength > 0 ? (
                  <span className="password-strength-label text-xs font-semibold">{strengthLabels[strength]} password</span>
                ) : null}
              </div>
            </div>

            {/* Confirm Password Field */}
            <div className="space-y-xs flex flex-col">
              <label className="font-label-md text-label-md text-on-surface ml-sm font-semibold text-sm" htmlFor="confirm_password">Confirm Password *</label>
              <div className="relative">
                <input
                  id="confirm_password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={values.confirmPassword}
                  onChange={updateValue('confirmPassword')}
                  className="w-full px-md py-3 bg-surface-container-low border-transparent rounded-2xl font-body-md text-body-md text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all border-none"
                />
              </div>
            </div>

            {/* Password Match Status */}
            <div className="password-meter mt-xs">
              {values.confirmPassword ? (
                <p className={`password-match flex items-center gap-xs text-xs font-semibold ${passwordsMatch ? 'text-green-600' : 'text-error'}`}>
                  {passwordsMatch ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                  {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                </p>
              ) : null}
            </div>

            {/* CTA Section */}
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
                  <span>{page.submit}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  )
}
