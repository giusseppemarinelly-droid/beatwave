import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Hoja inferior reutilizable (ajustes, cola, letra, agregar a playlist…).
 *  Se renderiza en <body> vía portal para no quedar atrapada por el
 *  contenedor de posicionamiento que crean ancestros con backdrop-filter. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}) {
  if (!open) return null
  return createPortal(
    <>
      <div className="sheet-backdrop" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="sheet-handle" />
        {title && <h3>{title}</h3>}
        {children}
      </div>
    </>,
    document.body,
  )
}
