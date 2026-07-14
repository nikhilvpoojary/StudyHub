import { motion } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import '../App.css'

const registerChoices = [
  {
    description: 'Onboard your institution, register branches, and oversee approvals.',
    iconName: 'account_balance',
    title: 'Register School',
    to: '/register/school',
    hoverTextClass: 'group-hover:text-primary',
    hoverBgClass: 'group-hover:bg-primary group-hover:text-white',
    iconColorClass: 'bg-primary/10 text-primary',
    hoverArrowClass: 'group-hover:text-primary',
  },
  {
    description: 'Request educator access and build your virtual classrooms.',
    iconName: 'person',
    title: 'Register Teacher',
    to: '/register/teacher',
    hoverTextClass: 'group-hover:text-secondary',
    hoverBgClass: 'group-hover:bg-secondary group-hover:text-white',
    iconColorClass: 'bg-secondary/10 text-secondary',
    hoverArrowClass: 'group-hover:text-secondary',
  },
  {
    description: 'Join with a class code and start tracking your learning progress.',
    iconName: 'school',
    title: 'Register Student',
    to: '/register/student',
    hoverTextClass: 'group-hover:text-surface-tint',
    hoverBgClass: 'group-hover:bg-surface-tint group-hover:text-white',
    iconColorClass: 'bg-surface-tint/10 text-surface-tint',
    hoverArrowClass: 'group-hover:text-surface-tint',
  },
]

export function RegisterPage() {
  return (
    <div className="bg-surface text-on-surface font-body-md min-h-screen flex flex-col items-center justify-center overflow-x-hidden p-md relative">
      {/* Atmospheric Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/5 rounded-full blur-[120px] pointer-events-none -z-10"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-secondary/5 rounded-full blur-[100px] pointer-events-none -z-10"></div>

      <main className="w-full max-w-[540px] z-10">
        {/* Registration Container */}
        <div className="glass-card rounded-[24px] p-md sm:p-lg md:p-xl flex flex-col items-center text-center">
          {/* Header Row */}
          <div className="w-full flex items-center mb-md">
            {/* Back Button */}
            <Link
              to="/login"
              className="w-10 h-10 rounded-full flex items-center justify-center bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high transition-colors"
              aria-label="Back to login"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
          </div>

          {/* Branding */}
          <div className="mb-md sm:mb-lg">
            <div className="w-16 h-16 bg-gradient-to-br from-primary to-secondary rounded-2xl flex items-center justify-center shadow-lg mb-md mx-auto">
              <span className="material-symbols-outlined text-white text-[36px]" style={{ fontVariationSettings: "'FILL' 1" }}>school</span>
            </div>
            <p className="font-label-md text-label-md text-primary tracking-widest uppercase mb-xs text-xs font-bold">Create an Account</p>
            <h1 className="font-headline-lg text-headline-lg text-on-surface font-bold text-2xl sm:text-3xl mb-sm">Register</h1>
            <p className="font-body-md text-body-md text-on-surface-variant max-w-[360px] text-sm leading-snug">
              Choose how you'll use StudyHub. You can manage everything from your dashboard once you sign in.
            </p>
          </div>

          {/* Role Selection Grid */}
          <div className="w-full space-y-md">
            {registerChoices.map((choice) => (
              <motion.div key={choice.to} whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }}>
                <Link to={choice.to} className="role-card w-full glass-card rounded-xl p-md sm:p-lg flex items-center text-left group border border-outline-variant/20 hover:border-primary/40 hover:shadow-lg transition-all duration-300">
                  <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl ${choice.iconColorClass} flex items-center justify-center transition-colors ${choice.hoverBgClass} mr-md sm:mr-lg shrink-0`}>
                    <span className="material-symbols-outlined text-[24px] sm:text-[28px]" style={{ fontVariationSettings: "'FILL' 1" }}>{choice.iconName}</span>
                  </div>
                  <div className="flex-grow pr-sm">
                    <h3 className={`font-headline-md text-[16px] sm:text-[18px] text-on-surface font-bold transition-colors ${choice.hoverTextClass}`}>{choice.title}</h3>
                    <p className="font-body-md text-[13px] sm:text-[14px] text-on-surface-variant leading-snug mt-0.5">{choice.description}</p>
                  </div>
                  <span className={`material-symbols-outlined text-outline-variant transition-all ${choice.hoverArrowClass} group-hover:translate-x-1 shrink-0`}>chevron_right</span>
                </Link>
              </motion.div>
            ))}
          </div>

          {/* Footer Help */}
          <div className="mt-lg sm:mt-xl pt-md sm:pt-lg border-t border-outline-variant/20 w-full">
            <p className="font-body-md text-body-md text-on-surface-variant text-sm">
              Already have an account?{' '}
              <Link className="text-primary font-bold hover:underline" to="/login">
                Sign In
              </Link>
            </p>
          </div>
        </div>

        {/* System Status / Micro-info */}
        <div className="mt-lg flex justify-between items-center px-md text-on-surface-variant/60 font-label-md text-[12px] opacity-60">
          <div className="flex items-center gap-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
            <span className="font-semibold">StudyHub LMS</span>
          </div>
          <div className="flex gap-md font-semibold">
            <span className="cursor-default">Terms</span>
            <span className="cursor-default">Privacy</span>
          </div>
        </div>
      </main>
    </div>
  )
}

