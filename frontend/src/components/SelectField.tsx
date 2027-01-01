import { forwardRef, useId, type SelectHTMLAttributes } from 'react'

interface Props extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string
}

export const SelectField = forwardRef<HTMLSelectElement, Props>(function SelectField({ label, id, ...props }, ref) {
  const autoId = useId()
  const selectId = id ?? autoId
  return (
    <div className="field">
      <label htmlFor={selectId}>{label}</label>
      <select ref={ref} id={selectId} {...props} />
    </div>
  )
})
