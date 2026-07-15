// Bloqueo de scroll a nivel de documento (técnica estándar tipo
// iNoBounce / body-scroll-lock).
//
// El problema: en la PWA instalada de iOS, el "rebote" elástico nativo de
// WebKit puede mover el documento entero (a veces hasta lateralmente unos
// pocos px) aunque `html`/`body` tengan `overflow: hidden`. Ese rebote ocurre
// por debajo de la capa CSS, así que `overflow`/`overscroll-behavior` solo no
// alcanza para evitarlo de forma confiable en todas las versiones de iOS.
// Por eso el arrastre sobre una zona no-scrollable (el backdrop de una hoja,
// un hueco de la página) terminaba moviendo/rebotando toda la vista.
//
// La única forma confiable de evitarlo es interceptar el gesto táctil ANTES
// de que WebKit decida hacer scroll nativo: si el toque no empieza dentro de
// un contenedor explícitamente scrollable (`.page` o `.sheet`), o si empieza
// en uno mismo pero el arrastre lo empujaría más allá de su límite (arriba
// del todo / abajo del todo), se cancela el gesto con preventDefault().
const SCROLLABLE_SELECTOR = '.page, .sheet'

let lastY = 0

function onTouchStart(e: TouchEvent): void {
  if (e.touches.length !== 1) return
  lastY = e.touches[0].clientY
}

function onTouchMove(e: TouchEvent): void {
  if (e.touches.length !== 1) return
  const target = e.target as Element | null
  const scrollable = target?.closest<HTMLElement>(SCROLLABLE_SELECTOR)

  if (!scrollable) {
    e.preventDefault()
    return
  }

  const deltaY = e.touches[0].clientY - lastY
  const atTop = scrollable.scrollTop <= 0
  const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1

  // Arrastrar hacia abajo (deltaY > 0) estando ya arriba del todo, o hacia
  // arriba (deltaY < 0) estando abajo del todo, es lo que dispara el rebote.
  if ((atTop && deltaY > 0) || (atBottom && deltaY < 0)) {
    e.preventDefault()
  }
}

/** Llamar una sola vez al arrancar la app. */
export function installScrollLock(): void {
  document.addEventListener('touchstart', onTouchStart, { passive: true })
  document.addEventListener('touchmove', onTouchMove, { passive: false })
}
