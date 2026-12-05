import { Link } from 'react-router-dom'
import { usePrefs } from '../lib/prefs.jsx'

// Variants: primary (blue fill), secondary (glass), ghost, danger. Sentence case.
const VARIANTS = {
  primary: 'bg-action text-on-action hover:bg-action-hover border border-transparent',
  secondary: 'glass text-ink-900 hover:bg-hover',
  ghost: 'text-ink-600 hover:bg-hover hover:text-ink-900 border border-transparent',
  danger: 'text-on-action border border-transparent',
}
const SIZES = {
  sm: 'h-8 px-3 text-sm gap-1.5 rounded-control',
  md: 'h-10 px-4 text-base gap-2 rounded-control',
  lg: 'h-11 px-5 text-card gap-2 rounded-control',
}

export function Button({
  as, to, href, variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight,
  className = '', children, style, ...rest
}) {
  const { t } = usePrefs()
  if (typeof children === 'string') children = t(children)
  const cls = [
    'inline-flex items-center justify-center font-medium transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap',
    SIZES[size], VARIANTS[variant], className,
  ].join(' ')
  const st = variant === 'danger' ? { background: 'var(--sev-severe)', ...style } : style
  const inner = (
    <>
      {Icon && <Icon size={size === 'sm' ? 15 : 17} aria-hidden />}
      {children}
      {IconRight && <IconRight size={size === 'sm' ? 15 : 17} aria-hidden />}
    </>
  )
  if (to) return <Link to={to} className={cls} style={st} {...rest}>{inner}</Link>
  if (href) return <a href={href} className={cls} style={st} {...rest}>{inner}</a>
  const Tag = as || 'button'
  return <Tag className={cls} style={st} {...rest}>{inner}</Tag>
}
