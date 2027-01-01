import { useEffect, useState } from 'react'

type Props = {
  message: string
  type: 'error' | 'success'
}

function Toast({ message, type }: Props) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setVisible(false),
      type === 'error' ? 8000 : 4500,
    )
    return () => window.clearTimeout(timeout)
  }, [type])

  if (!visible) return null

  return (
    <div className={`toast toast-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <span>{message}</span>
      <button
        className="toast-dismiss"
        type="button"
        aria-label="Dismiss notification"
        onClick={() => setVisible(false)}
      >
        x
      </button>
    </div>
  )
}

export default Toast
