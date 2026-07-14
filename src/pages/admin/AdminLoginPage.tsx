import { zodResolver } from '@hookform/resolvers/zod'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { Link, Navigate } from 'react-router-dom'
import { z } from 'zod'
import { auth } from '../../firebase/firebase'
import { useAuth } from '../../hooks/useAuth'
import '../../App.css'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function AdminLoginPage() {
  const { accessDenied, loading, role, user, userProfile } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<LoginFormValues>({
    defaultValues: { email: '', password: '' },
    resolver: zodResolver(loginSchema),
  })

  useEffect(() => {
    if (accessDenied) {
      toast.error('Access Denied')
    }
  }, [accessDenied])

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitting(true)

    try {
      await signInWithEmailAndPassword(auth, values.email, values.password)
      toast.success('Checking account access...')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to sign in'
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  if (!loading && role && userProfile?.status === 'pending') {
    if ((role === 'school' || role === 'teacher' || role === 'student') && user) {
      return <Navigate replace to={`/approval-waiting/${user.uid}`} />
    }

    return <Navigate replace to="/login" />
  }

  if (!loading && role && userProfile?.status === 'active') {
    const dashboardPath = {
      websiteAdmin: '/admin/dashboard',
      school: '/school/dashboard',
      teacher: '/teacher/dashboard',
      student: '/student/dashboard',
    }[role]

    return <Navigate replace to={dashboardPath} />
  }

  return (
    <div className="bg-surface text-on-surface font-body-md min-h-screen flex items-center justify-center p-md relative overflow-hidden">
      {/* Background Atmospheric Effect */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none -z-10">
        <div className="absolute -top-1/4 -right-1/4 w-[600px] h-[600px] bg-primary/10 rounded-full blur-[120px]"></div>
        <div className="absolute -bottom-1/4 -left-1/4 w-[600px] h-[600px] bg-secondary/10 rounded-full blur-[120px]"></div>
      </div>

      {/* Login Container */}
      <div className="w-full max-w-[480px]">
        <main className="glass-card rounded-[24px] p-md sm:p-lg md:p-xl flex flex-col gap-md sm:gap-lg animate-in fade-in zoom-in duration-500">
          {/* Header Section */}
          <div className="flex flex-col gap-md">
            <div className="flex items-center justify-between">
              {/* Back Button */}
              <Link
                to="/"
                className="w-10 h-10 rounded-full flex items-center justify-center bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors"
                aria-label="Back to landing page"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
            </div>

            <div className="mt-md flex items-start gap-md">
              <div className="w-12 h-12 bg-inverse-surface rounded-xl flex items-center justify-center shadow-lg shrink-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-white shadow-lg">
                  <span className="material-symbols-outlined text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
                </div>
              </div>
              <div>
                <p className="font-label-md text-primary tracking-widest uppercase mb-xs text-xs font-bold">STUDYHUB LOGIN</p>
                <h1 className="font-headline-lg text-headline-lg text-on-surface font-bold text-2xl sm:text-3xl">Welcome back.</h1>
              </div>
            </div>
          </div>

          {/* Form Section */}
          <form className="flex flex-col gap-lg" onSubmit={handleSubmit(onSubmit)}>
            {/* Email Field */}
            <div className="flex flex-col gap-xs">
              <label htmlFor="email" className="font-label-md text-on-surface-variant ml-sm text-sm font-semibold">Email Address</label>
              <div className="relative group">
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                  className="w-full h-[56px] px-lg bg-surface-container-low border-none rounded-xl font-body-md text-on-surface placeholder:text-outline-variant transition-all focus:bg-surface-container focus:ring-2 focus:ring-primary/20"
                  {...register('email')}
                />
                <div className="absolute right-md top-1/2 -translate-y-1/2 text-outline-variant group-focus-within:text-primary flex items-center pointer-events-none">
                  <span className="material-symbols-outlined">alternate_email</span>
                </div>
              </div>
              {errors.email ? <small className="text-error text-xs ml-sm mt-1">{errors.email.message}</small> : null}
            </div>

            {/* Password Field */}
            <div className="flex flex-col gap-xs">
              <div className="flex justify-between items-center ml-sm">
                <label htmlFor="password" className="font-label-md text-on-surface-variant text-sm font-semibold">Password</label>
                <span className="text-xs text-on-surface-variant opacity-75">Secure Access</span>
              </div>
              <div className="relative group">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="w-full h-[56px] px-lg bg-surface-container-low border-none rounded-xl font-body-md text-on-surface placeholder:text-outline-variant transition-all focus:bg-surface-container focus:ring-2 focus:ring-primary/20"
                  {...register('password')}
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
              {errors.password ? <small className="text-error text-xs ml-sm mt-1">{errors.password.message}</small> : null}
            </div>

            {/* CTA Button */}
            <button
              type="submit"
              disabled={submitting}
              className="h-[56px] w-full bg-gradient-to-br from-primary to-secondary text-white font-label-md text-label-md rounded-xl shadow-[0_10px_20px_-5px_rgba(79,70,229,0.3)] hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-sm group border-none cursor-pointer font-bold"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
              <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </button>
          </form>

          {/* Footer Links */}
          <div className="flex flex-col items-center gap-md pt-md border-t border-outline-variant/20">
            <p className="font-body-md text-on-surface-variant text-sm">
              Don't have an account?{' '}
              <Link to="/register" className="text-primary font-bold hover:underline">
                Create an account
              </Link>
            </p>
            
            <div className="flex gap-lg">
              <span className="text-outline text-label-md text-xs cursor-default">Terms of Service</span>
              <span className="text-outline text-label-md text-xs cursor-default">Privacy Policy</span>
            </div>
          </div>
        </main>

        {/* Aesthetic Footer Image/Badge */}
        <div className="mt-lg flex justify-center items-center gap-lg opacity-40">
          <div className="flex items-center gap-sm">
            <span className="material-symbols-outlined text-outline">verified_user</span>
            <span className="text-xs text-outline uppercase tracking-tighter font-semibold">Secure Authentication</span>
          </div>
          <div className="flex items-center gap-sm">
            <span className="material-symbols-outlined text-outline">hub</span>
            <span className="text-xs text-outline uppercase tracking-tighter font-semibold">StudyHub</span>
          </div>
        </div>
      </div>
    </div>
  )
}
