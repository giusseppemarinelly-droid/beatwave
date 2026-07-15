// Mantener la PWA al día.
//
// El Service Worker se genera con `registerType: 'autoUpdate'`, así que cuando
// hay versión nueva se instala y toma el control sola. PERO el documento que ya
// está en pantalla sigue siendo el viejo: sin recargar, la app se queda SIEMPRE
// una versión atrás. En el iPhone eso se veía como "los arreglos no llegan"
// (había que cerrar y abrir la app varias veces, y ni así era fiable).
//
// Aquí registramos el SW a mano para poder:
//   1. pedir `updateViaCache: 'none'` → Safari nunca sirve un sw.js viejo de su
//      caché HTTP;
//   2. comprobar si hay versión nueva al abrir la app y al volver a primer
//      plano (iOS no siempre lo hace solo);
//   3. recargar en cuanto el SW nuevo toma el control.

/** Devuelve true si hay audio sonando (para no cortar la música al recargar). */
let isBusy: () => boolean = () => false

export function setUpdateGuard(fn: () => boolean): void {
  isBusy = fn
}

export function keepAppUpdated(): void {
  const sw = navigator.serviceWorker
  if (!sw) return

  // Si el documento aún no tiene SW, esta es la primera instalación: el SW
  // tomará el control (clientsClaim) y eso NO debe disparar una recarga.
  const hadController = !!sw.controller
  let reloading = false

  sw.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return
    // Si está sonando algo, no cortamos la música: el SW nuevo ya está activo,
    // así que la próxima vez que se abra la app cargará la versión nueva.
    if (isBusy()) return
    reloading = true
    window.location.reload()
  })

  void sw.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then((reg) => {
    void reg.update()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update()
    })
  })
}
