import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

const defaults = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function LibraryIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M3 9h18M5 9v9m4-9v9m6-9v9m4-9v9M3 18h18M2 21h20M12 3 3 7h18l-9-4Z" />
    </svg>
  )
}

export function DocumentIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M7 3.5h7l4 4V20H7z" />
      <path d="M14 3.5V8h4M10 12h5M10 15h5" />
    </svg>
  )
}

export function EyeIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M2.5 12s3.4-5 9.5-5 9.5 5 9.5 5-3.4 5-9.5 5-9.5-5-9.5-5Z" />
      <circle cx="12" cy="12" r="2.3" />
    </svg>
  )
}

export function ArrowIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M5 12h14M14 7l5 5-5 5" />
    </svg>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  )
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="m5 12 4 4L19 6" />
    </svg>
  )
}

export function LeafIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M20 4C11 4 5 8 5 14c0 3 2 5 5 5 6 0 10-6 10-15Z" />
      <path d="M4 21c2-6 6-9 12-12" />
    </svg>
  )
}

export function BriefcaseIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M4 7h16v12H4zM9 7V4h6v3M4 12h16M10 12v2h4v-2" />
    </svg>
  )
}

export function IslandIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M4 19c4-2 12-2 16 0M8 17c0-5 2-8 4-11M12 6c-3-2-5-1-6 1 2 1 4 1 6-1ZM12 6c2-3 5-2 6 0-2 2-4 2-6 0Z" />
    </svg>
  )
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <path d="M12 3v12m-4-4 4 4 4-4M4 20h16" />
    </svg>
  )
}

export function InfoIcon(props: IconProps) {
  return (
    <svg {...defaults} {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 10v6M12 7h.01" />
    </svg>
  )
}
