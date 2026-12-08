import { useEffect, useState } from 'react'

type Props = { value: number; min: number; max: number; step: number; unit: string; label: string; onChange: (v: number) => void }

/** Keeps the typed text. Sends only values in the permitted range. */
export function NumberField({ value, min, max, step, unit, label, onChange }: Props) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const number = Number(text)
  const valid = text.trim() !== '' && number >= min && number <= max
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-input">
        <input
          type="number" inputMode="decimal" min={min} max={max} step={step} value={text} aria-invalid={!valid}
          onChange={(e) => {
            setText(e.target.value)
            const v = Number(e.target.value)
            if (e.target.value.trim() !== '' && v >= min && v <= max) onChange(v)
          }}
          onBlur={() => setText(String(value))}
        />
        {unit}
      </span>
      {!valid && <em>Enter {min} to {max}.</em>}
    </label>
  )
}
