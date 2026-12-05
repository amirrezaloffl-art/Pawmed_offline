// Custom marks drawn to match lucide's 24px / 2px-stroke style.

function Svg({ size = 24, strokeWidth = 2, className = '', children, ...rest }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round"
      className={className} aria-hidden {...rest}>
      {children}
    </svg>
  )
}

/** Paw — used for the Patients section. */
export function PawIcon(props) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="4.5" r="1.6" />
      <circle cx="6" cy="8" r="1.7" />
      <circle cx="16" cy="8" r="1.7" />
      <circle cx="19" cy="13" r="1.6" />
      <path d="M8 15.5c0-2.2 1.8-4 4-4s4 1.8 4 4c0 1.7-1 2.5-1 4s-1.3 2.5-3 2.5-3-1-3-2.5-1-2.3-1-4z" />
    </Svg>
  )
}

/** Tooth — used for the Dental department. */
export function ToothIcon(props) {
  return (
    <Svg {...props}>
      <path d="M7 3C5 3 3.5 4.6 3.5 7c0 2.5 1 4 1.7 6.5.6 2.4.8 7.5 2.8 7.5 1.6 0 1.8-4.5 4-4.5s2.4 4.5 4 4.5c2 0 2.2-5.1 2.8-7.5.7-2.5 1.7-4 1.7-6.5 0-2.4-1.5-4-3.5-4-1.9 0-3 1-5 1S8.9 3 7 3z" />
    </Svg>
  )
}

/** The product mark: a paw on an action-blue rounded square. */
export function BrandMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="18" fill="var(--action)" />
      <g fill="#fff">
        <circle cx="26" cy="20" r="4.2" />
        <circle cx="38" cy="20" r="4.2" />
        <circle cx="17.5" cy="30" r="4" />
        <circle cx="46.5" cy="30" r="4" />
        <path d="M32 30c-6 0-10.5 4.6-10.5 10.2 0 4.6 3.4 7.3 10.5 7.3s10.5-2.7 10.5-7.3C42.5 34.6 38 30 32 30z" />
      </g>
    </svg>
  )
}
