import { useEffect } from 'react'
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
  // Congelar el scroll de la página de fondo mientras la hoja está abierta.
  // Sin esto, arrastrar sobre el backdrop (o el hueco por encima de la hoja)
  // sigue moviendo `.page` detrás — como el backdrop es semitransparente, ese
  // movimiento se ve como texto de la página "atravesando" la hoja.
  useEffect(() => {
    if (!open) return
    const page = document.querySelector<HTMLElement>('.page')
    if (!page) return
    const prevOverflow = page.style.overflow
    const prevTouchAction = page.style.touchAction
    page.style.overflow = 'hidden'
    page.style.touchAction = 'none'
    return () => {
      page.style.overflow = prevOverflow
      page.style.touchAction = prevTouchAction
    }
  }, [open])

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
