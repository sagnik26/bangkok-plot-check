import { useEffect, useState } from 'react'

type Props = {
  value: number | null
  min: number
  max: number
  step: number
  unit: string
  label: string
  onChange: (v: number) => void
  /** With this, the field can be empty. It runs when the user clears the field. */
  onClear?: () => void
  placeholder?: string
}

const show = (v: number | null) => (v === null ? '' : String(v))

/** Keeps the typed text. Sends only values in the permitted range. */
export function NumberField({ value, min, max, step, unit, label, onChange, onClear, placeholder }: Props) {
  const [text, setText] = useState(show(value))
  useEffect(() => setText(show(value)), [value])
  const usable = (t: string) => {
    const v = Number(t)
    // A whole-number field takes whole numbers only.
    return t.trim() !== '' && v >= min && v <= max && (step !== 1 || !onClear || Number.isInteger(v))
  }
  const valid = text.trim() === '' ? Boolean(onClear) : usable(text)
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-input">
        <input
          type="number" inputMode="decimal" min={min} max={max} step={step} value={text} placeholder={placeholder} aria-invalid={!valid}
          onChange={(e) => {
            setText(e.target.value)
            if (usable(e.target.value)) onChange(Number(e.target.value))
            // A number field also gives empty text for text that is not a number: that is not a clear.
            else if (e.target.value === '' && !e.target.validity.badInput) onClear?.()
          }}
          onBlur={() => setText(show(value))}
        />
        {unit}
      </span>
      {!valid && <em>Enter {min.toLocaleString('en-US')} to {max.toLocaleString('en-US')}.</em>}
    </label>
  )
}
