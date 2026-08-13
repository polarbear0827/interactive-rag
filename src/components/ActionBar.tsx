import type { ReactNode } from 'react'
import { ArrowIcon } from './Icons'

interface ActionBarProps {
  children: ReactNode
  actionLabel: string
  onAction: () => void
  actionDisabled?: boolean
}

export function ActionBar({ children, actionLabel, onAction, actionDisabled }: ActionBarProps) {
  return (
    <div className="action-bar">
      <div className="action-controls">{children}</div>
      <button className="primary-action" onClick={onAction} disabled={actionDisabled}>
        {actionLabel}
        <ArrowIcon width="21" height="21" />
      </button>
    </div>
  )
}

interface SegmentedProps<T extends string | number> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  help?: string
}

export function SegmentedControl<T extends string | number>({
  label,
  value,
  options,
  onChange,
  help,
}: SegmentedProps<T>) {
  return (
    <fieldset className="segmented-control">
      <legend>{label}{help && <span>{help}</span>}</legend>
      <div>
        {options.map((option) => (
          <button
            type="button"
            key={option.value}
            className={value === option.value ? 'is-selected' : ''}
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

interface StepperProps {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  help?: string
}

export function Stepper({ label, value, min, max, onChange, help }: StepperProps) {
  return (
    <div className="stepper-control">
      <div className="stepper-label"><strong>{label}</strong>{help && <span>{help}</span>}</div>
      <button onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`減少 ${label}`}>−</button>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step="1"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output>{value}</output>
      <button onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`增加 ${label}`}>＋</button>
    </div>
  )
}
