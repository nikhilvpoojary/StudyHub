import { zodResolver } from '@hookform/resolvers/zod'
import { signInWithEmailAndPassword, fetchSignInMethodsForEmail, sendPasswordResetEmail } from 'firebase/auth'
import { ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { auth } from '../../firebase/firebase'
import { useAuth } from '../../hooks/useAuth'
import { signInWithGoogle } from '../../services/googleAuth'
import { useTheme } from '../../contexts/ThemeContext'
import '../../App.css'

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function AdminLoginPage() {
  const { accessDenied, loading, role, user, userProfile } = useAuth()
  const { theme } = useTheme()
  const isDark = theme === 'dark'
  const navigate = useNavigate()
  
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  
  const [isResetModalOpen, setIsResetModalOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [sendingReset, setSendingReset] = useState(false)

  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!resetEmail.trim() || !/^\S+@\S+\.\S+$/.test(resetEmail)) {
      toast.error('Invalid email address.')
      return
    }

    setSendingReset(true)
    try {
      await sendPasswordResetEmail(auth, resetEmail.trim())
      toast.success('Password reset email sent successfully.')
      setIsResetModalOpen(false)
      setResetEmail('')
    } catch (error: any) {
      console.error('Password reset error:', error)
      if (error?.code === 'auth/user-not-found') {
        toast.error('No account found with this email.')
      } else if (error?.code === 'auth/invalid-email') {
        toast.error('Invalid email address.')
      } else if (error?.code === 'auth/network-request-failed') {
        toast.error('Network error.')
      } else {
        toast.error('No account found with this email.')
      }
    } finally {
      setSendingReset(false)
    }
  }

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

  useEffect(() => {
    if (!isDark) return
    
    const canvas = document.getElementById('shader-canvas-ANIMATION_2') as HTMLCanvasElement
    if (!canvas) return

    function syncSize() {
      if (!canvas) return
      const w = canvas.clientWidth  || 1280
      const h = canvas.clientHeight || 720
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width  = w
        canvas.height = h
      }
    }
    
    let resizeObserver: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(syncSize)
      resizeObserver.observe(canvas)
    }
    syncSize()

    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
    if (!gl) return

    const vs = `attribute vec2 a_position;
varying vec2 v_texCoord;
void main() {
  v_texCoord = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}`

    const fs = `precision highp float;
varying vec2 v_texCoord;
uniform float u_time;
uniform vec2 u_resolution;

void main() {
    vec2 uv = v_texCoord;
    float noise = sin(uv.x * 3.0 + u_time * 0.5) * cos(uv.y * 2.0 + u_time * 0.3);
    noise += sin(uv.y * 5.0 - u_time * 0.4) * cos(uv.x * 4.0 + u_time * 0.2);
    
    vec3 color1 = vec3(0.05, 0.02, 0.12);
    vec3 color2 = vec3(0.35, 0.15, 0.75);
    vec3 color3 = vec3(0.15, 0.05, 0.45);
    
    vec3 finalColor = mix(color1, color2, 0.5 + 0.5 * sin(u_time * 0.2 + noise));
    finalColor = mix(finalColor, color3, 0.3 * cos(u_time * 0.15 + uv.x));
    
    gl_FragColor = vec4(finalColor, 1.0);
}`

    function cs(type: number, src: string) {
      const s = gl!.createShader(type)
      if (!s) return null
      gl!.shaderSource(s, src)
      gl!.compileShader(s)
      return s
    }

    const prog = gl.createProgram()
    if (!prog) return
    const vertexShader = cs(gl.VERTEX_SHADER, vs)
    const fragmentShader = cs(gl.FRAGMENT_SHADER, fs)
    if (!vertexShader || !fragmentShader) return
    
    gl.attachShader(prog, vertexShader)
    gl.attachShader(prog, fragmentShader)
    gl.linkProgram(prog)
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW)
    const pos = gl.getAttribLocation(prog, 'a_position')
    gl.enableVertexAttribArray(pos)
    gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
    const uTime = gl.getUniformLocation(prog, 'u_time')
    const uRes = gl.getUniformLocation(prog, 'u_resolution')

    let animationFrameId: number
    function render(t: number) {
      if (typeof ResizeObserver === 'undefined') syncSize()
      if (!gl || !canvas) return
      gl.viewport(0, 0, canvas.width, canvas.height)
      if (uTime) gl.uniform1f(uTime, t * 0.001)
      if (uRes) gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      animationFrameId = requestAnimationFrame(render)
    }
    animationFrameId = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(animationFrameId)
      resizeObserver?.disconnect()
    }
  }, [isDark])

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitting(true)

    try {
      let methods: string[] = []
      try {
        methods = await fetchSignInMethodsForEmail(auth, values.email)
      } catch (err) {
        console.warn('fetchSignInMethodsForEmail failed or restricted:', err)
      }

      if (methods.length > 0) {
        if (methods.includes('google.com') && !methods.includes('password')) {
          toast.error('This account was created using Google. Please continue with Google.')
          setSubmitting(false)
          return
        }
      }

      await signInWithEmailAndPassword(auth, values.email, values.password)
      toast.success('Signed in successfully!')
    } catch (error: any) {
      console.error('Email/password sign-in error:', error)
      if (
        error?.code === 'auth/wrong-password' ||
        error?.code === 'auth/invalid-credential' ||
        error?.code === 'auth/invalid-password'
      ) {
        toast.error('Incorrect password.')
      } else if (error?.code === 'auth/user-not-found') {
        toast.error('No account found. Please register first.')
      } else {
        toast.error('Unable to sign in.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true)

    try {
      const { user: googleAuthUser, error: googleAuthError } = await signInWithGoogle()

      if (googleAuthError) {
        toast.error(googleAuthError)
      } else if (googleAuthUser) {
        toast.success('Signed in successfully!')
      }
    } catch {
      toast.error('Unable to sign in with Google.')
    } finally {
      setGoogleLoading(false)
    }
  }

  if (!loading && user && !userProfile) {
    return <Navigate replace to="/complete-profile" />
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

  const isAnyAuthInProgress = submitting || googleLoading

  return (
    <div className={`font-body-md min-h-screen flex flex-col items-center justify-between relative overflow-hidden transition-colors duration-300 ${isDark ? 'bg-[#0b1326] text-on-surface' : 'bg-[#eef2f8] text-slate-800'}`}>
      <style>{`
        .login-glass-card {
            background: ${isDark ? 'rgba(30, 27, 75, 0.4)' : 'rgba(255, 255, 255, 0.75)'};
            backdrop-filter: blur(20px);
            -webkit-backdrop-filter: blur(20px);
            border: 1px solid ${isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(30, 41, 59, 0.1)'};
        }
        .login-input-inset {
            background: ${isDark ? 'rgba(15, 23, 42, 0.6)' : 'rgba(255, 255, 255, 0.9)'};
            border: 1px solid ${isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(30, 41, 59, 0.15)'};
            transition: all 0.2s ease;
        }
        .login-input-inset:focus-within {
            border-color: #8083ff;
            box-shadow: 0 0 0 2px rgba(128, 131, 255, 0.2);
        }
        .login-btn-gradient {
            background: linear-gradient(135deg, #6f00be 0%, #494bd6 100%);
            transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
        }
        .login-btn-gradient:active {
            transform: scale(0.96);
        }
        .login-btn-gradient:hover {
            box-shadow: 0 8px 24px -6px rgba(111, 0, 190, 0.5);
        }
        /* Enforce transparent inputs, correcting white rectangular blocks */
        .login-input-inset input {
            background-color: transparent !important;
            border: none !important;
            outline: none !important;
            box-shadow: none !important;
        }
        html.dark .login-input-inset input {
            color: #dae2fd !important;
        }
        html:not(.dark) .login-input-inset input {
            color: #1e293b !important;
        }
        /* Prevent background changes on browser autofill */
        .login-input-inset input:-webkit-autofill,
        .login-input-inset input:-webkit-autofill:hover,
        .login-input-inset input:-webkit-autofill:focus,
        .login-input-inset input:-webkit-autofill:active {
            -webkit-background-clip: text !important;
            transition: background-color 5000s ease-in-out 0s;
            box-shadow: inset 0 0 20px 20px transparent !important;
        }
        html.dark .login-input-inset input:-webkit-autofill {
            -webkit-text-fill-color: #dae2fd !important;
        }
        html:not(.dark) .login-input-inset input:-webkit-autofill {
            -webkit-text-fill-color: #1e293b !important;
        }
      `}</style>

      {/* WebGL Animated Background (Dark Mode only) */}
      {isDark && (
        <div className="fixed inset-0 w-full h-full z-0 opacity-80 pointer-events-none">
          <canvas id="shader-canvas-ANIMATION_2" className="block w-full h-full"></canvas>
        </div>
      )}

      {/* Top App Bar */}
      <header className="relative w-full z-50 flex justify-between items-center px-6 pt-6 bg-transparent">
        <Link to="/" className={`flex items-center gap-2 transition-colors group ${isDark ? 'text-primary hover:text-white' : 'text-[#0052ff] hover:text-primary-hover'}`}>
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          <span className={`font-headline-md text-lg font-bold ${isDark ? 'text-on-surface' : 'text-slate-800'}`}>StudyHub</span>
        </Link>
      </header>

      {/* Main Content Canvas */}
      <main className="relative z-10 flex-1 flex items-center justify-center w-full px-6 py-12">
        <div className="login-glass-card w-full max-w-[440px] rounded-2xl p-8 shadow-2xl flex flex-col gap-6">
          
          {/* Branding & Greeting */}
          <div className="flex flex-col items-center text-center gap-2">
            <div className="w-16 h-16 rounded-xl bg-primary-container flex items-center justify-center mb-2 shadow-lg">
              <span className="material-symbols-outlined text-4xl text-on-primary-container" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className={`font-label-md text-label-md tracking-widest uppercase ${isDark ? 'text-primary' : 'text-[#0052ff]'}`}>StudyHub Login</span>
              <h1 className={`font-headline-lg text-2xl sm:text-3xl font-bold ${isDark ? 'text-on-surface' : 'text-slate-800'}`}>Welcome back.</h1>
            </div>
          </div>

          {/* Form */}
          <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)}>
            {/* Email Field */}
            <div className="flex flex-col gap-2">
              <label htmlFor="email" className={`font-label-md text-xs px-1 font-semibold ${isDark ? 'text-on-surface-variant' : 'text-slate-600'}`}>Email Address</label>
              <div className="login-input-inset flex items-center rounded-xl px-4 h-14">
                <input
                  id="email"
                  type="email"
                  placeholder="name@example.com"
                  className="bg-transparent border-none focus:ring-0 w-full font-body-md placeholder:text-outline-variant outline-none"
                  {...register('email')}
                />
                <span className="material-symbols-outlined text-outline-variant">alternate_email</span>
              </div>
              {errors.email ? <small className="text-error text-xs ml-sm mt-1">{errors.email.message}</small> : null}
            </div>

            {/* Password Field */}
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center px-1">
                <label htmlFor="password" className={`font-label-md text-xs font-semibold ${isDark ? 'text-on-surface-variant' : 'text-slate-600'}`}>Password</label>
                <span className={`font-label-sm text-xs opacity-60 ${isDark ? 'text-on-surface-variant' : 'text-slate-500'}`}>Secure Access</span>
              </div>
              <div className="login-input-inset flex items-center rounded-xl px-4 h-14 relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  className="bg-transparent border-none focus:ring-0 w-full font-body-md placeholder:text-outline-variant outline-none pr-8"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((current) => !current)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-outline-variant hover:text-on-surface transition-colors bg-transparent border-none cursor-pointer flex items-center"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {errors.password ? <small className="text-error text-xs ml-sm mt-1">{errors.password.message}</small> : null}
              <div className="flex justify-end mt-xs">
                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(true)}
                  className={`text-xs hover:underline bg-transparent border-none cursor-pointer font-semibold ${isDark ? 'text-primary' : 'text-[#0052ff]'}`}
                >
                  Forgot Password?
                </button>
              </div>
            </div>

            {/* Sign In Action */}
            <button
              type="submit"
              disabled={isAnyAuthInProgress}
              className="login-btn-gradient w-full h-14 rounded-xl flex items-center justify-center gap-2 text-white font-bold text-sm shadow-lg border-none cursor-pointer"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in'}</span>
              <span className="material-symbols-outlined">arrow_forward</span>
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center">
            <div className={`flex-grow border-t ${isDark ? 'border-outline-variant/30' : 'border-slate-200'}`}></div>
            <span className={`flex-shrink mx-4 font-label-sm text-xs font-bold ${isDark ? 'text-on-surface-variant' : 'text-slate-500'}`}>OR</span>
            <div className={`flex-grow border-t ${isDark ? 'border-outline-variant/30' : 'border-slate-200'}`}></div>
          </div>

          {/* Google Sign-In Button */}
          <button
            type="button"
            disabled={isAnyAuthInProgress}
            onClick={handleGoogleSignIn}
            className={`w-full h-14 rounded-xl border flex items-center justify-center gap-3 transition-colors cursor-pointer font-semibold ${isDark ? 'border-outline-variant/30 bg-white/5 hover:bg-white/10 text-on-surface' : 'border-slate-300 bg-white hover:bg-slate-50 text-slate-700 shadow-sm'}`}
          >
            {googleLoading ? (
              <>
                <span className="animate-spin material-symbols-outlined text-[20px]">sync</span>
                <span>Signing in…</span>
              </>
            ) : (
              <>
                <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                  <path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.002 24.002 0 0 0 0 21.56l7.98-6.19z"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                </svg>
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Footer Links */}
          <div className="flex flex-col items-center gap-4 pt-2">
            <p className={`font-body-md text-sm ${isDark ? 'text-on-surface-variant' : 'text-slate-600'}`}>
              Don't have an account?{' '}
              <Link to="/register" className={`font-semibold hover:underline ${isDark ? 'text-primary' : 'text-[#0052ff]'}`}>
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </main>

      {/* Global Footer Shell */}
      <footer className="relative w-full flex flex-col items-center gap-2 pb-6 px-6 z-50 bg-transparent">
        <div className="flex items-center gap-4">
          <span className={`font-label-sm text-xs opacity-80 cursor-default ${isDark ? 'text-on-surface-variant' : 'text-slate-500'}`}>Terms of Service</span>
          <span className={`w-1 h-1 rounded-full ${isDark ? 'bg-outline-variant' : 'bg-slate-300'}`}></span>
          <span className={`font-label-sm text-xs opacity-80 cursor-default ${isDark ? 'text-on-surface-variant' : 'text-slate-500'}`}>Privacy Policy</span>
        </div>
        <p className={`font-label-sm text-xs ${isDark ? 'text-on-surface-variant opacity-60' : 'text-slate-400'}`}>© 2026 StudyHub. Secure Access Guaranteed.</p>
      </footer>

      {/* Forgot Password Modal */}
      {isResetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-md bg-black/60 backdrop-blur-sm">
          <div className="login-glass-card rounded-2xl p-md sm:p-lg max-w-[420px] w-full flex flex-col gap-md relative">
            <button
              type="button"
              onClick={() => setIsResetModalOpen(false)}
              className="absolute top-sm right-sm w-8 h-8 rounded-full flex items-center justify-center bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-all border-none cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
            <div className="text-center">
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-xs">
                <span className="material-symbols-outlined text-[20px]">lock_reset</span>
              </div>
              <h2 className={`font-headline-md text-headline-md font-bold text-xl ${isDark ? 'text-on-surface' : 'text-slate-800'}`}>Reset Password</h2>
              <p className={`font-body-sm text-body-sm mt-2 text-xs ${isDark ? 'text-on-surface-variant' : 'text-slate-500'}`}>
                Enter your registered email address below, and we'll send you a link to reset your password.
              </p>
            </div>
            <form onSubmit={handleSendResetEmail} className="flex flex-col gap-sm">
              <div className="flex flex-col gap-xs">
                <label htmlFor="reset-email" className={`text-xs font-semibold ml-sm ${isDark ? 'text-on-surface' : 'text-slate-700'}`}>Email Address</label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="w-full h-[48px] px-md bg-surface-container-low border-none rounded-xl text-sm text-on-surface placeholder:text-outline-variant focus:ring-2 focus:ring-primary/20 transition-all outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={sendingReset}
                className="h-[48px] w-full bg-primary hover:bg-primary-hover text-white font-bold text-sm rounded-xl transition-all flex items-center justify-center gap-xs border-none cursor-pointer disabled:opacity-50"
              >
                {sendingReset ? 'Sending Link...' : 'Send Reset Link'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
