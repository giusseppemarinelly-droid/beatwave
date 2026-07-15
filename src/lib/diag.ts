// Diagnóstico del reproductor.
// En el iPhone (PWA instalada) no hay consola ni DevTools, así que el
// reproductor va anotando aquí qué pasó en el último intento de reproducir y
// Ajustes lo muestra. Sirve sobre todo para depurar el audio offline en iOS.

export const diag = {
  /** ¿Se logró iniciar audio dentro de un gesto del usuario? iOS lo exige. */
  unlock: 'pendiente',
  /** Resultado de la última llamada a play(). */
  play: '—',
  /** De dónde salió el audio de la última canción. */
  source: '—',
  /** Último error del elemento <audio>. */
  error: '—',
  /** Veces que se disparó el reintento automático. */
  rescues: 0,
}
