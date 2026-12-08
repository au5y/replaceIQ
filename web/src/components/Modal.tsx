import { useEffect, useRef, type ReactNode } from 'react'
import { CloseIcon } from './Icons'

interface Props {
  title: ReactNode
  label: string
  onClose: () => void
  children: ReactNode
  /** 'center' = dialog, 'right' = side drawer */
  variant?: 'center' | 'right'
  /** Pinned below the scrolling body (e.g. quiz Back/Next). */
  footer?: ReactNode
}

/** Accessible dialog: Escape and backdrop close, focus moves in and returns on close. */
export default function Modal({ title, label, onClose, children, footer, variant = 'center' }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // Runs once per open: parents pass a new onClose each render, which must not refocus.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
      if (e.key === 'Tab' && panelRef.current) {
        // Keep Tab inside the dialog.
        const f = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select, [tabindex]:not([tabindex="-1"])')
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault() }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [])

  const right = variant === 'right'
  return (
    // Below 640px the center dialog becomes a full-height bottom sheet.
    <div className={`animate-in fixed inset-0 z-50 flex bg-scrim ${right ? 'justify-end' : 'items-end justify-center sm:items-center sm:p-4'}`}
      onClick={onClose}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        className={right
          ? 'slide-in flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-2xl'
          : 'sheet-up flex h-[calc(100dvh-0.75rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-surface shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-xl'}>
        {!right && <div aria-hidden className="flex justify-center pt-2 sm:hidden"><span className="h-1.5 w-10 rounded-full bg-line" /></div>}
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">{title}</div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close"
            className="flex size-11 shrink-0 sm:size-9 items-center justify-center rounded-lg border border-line text-muted hover:bg-surface-2 hover:text-ink">
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && <div className="border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">{footer}</div>}
      </div>
    </div>
  )
}
