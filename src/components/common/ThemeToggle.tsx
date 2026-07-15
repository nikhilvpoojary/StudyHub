import { useTheme } from '../../contexts/ThemeContext'

/**
 * A small animated sun/moon toggle button.
 * Uses Material Symbols Outlined icons with a smooth rotation transition.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      type="button"
      onClick={toggleTheme}
      className={`theme-toggle-btn ${className}`}
    >
      <span
        className="material-symbols-outlined theme-toggle-icon"
        style={{
          transform: isDark ? 'rotate(180deg)' : 'rotate(0deg)',
          transition: 'transform 0.3s ease, opacity 0.3s ease',
        }}
      >
        {isDark ? 'light_mode' : 'dark_mode'}
      </span>
    </button>
  )
}
