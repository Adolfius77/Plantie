// Funciones base para hablar con la API del ESP32.
// Solo este archivo usa fetch directamente.

async function leerMensajeError(respuesta: Response): Promise<string> {
  try {
    const cuerpo = await respuesta.json()
    if (cuerpo && typeof cuerpo.error === 'string') return cuerpo.error
  } catch {
    // La respuesta no era JSON
  }
  return `Error ${respuesta.status}`
}

export async function pedirJson<T>(ruta: string): Promise<T> {
  const respuesta = await fetch(ruta, { cache: 'no-store' })
  if (!respuesta.ok) throw new Error(await leerMensajeError(respuesta))
  return respuesta.json() as Promise<T>
}

export interface RespuestaEnvio {
  ok: boolean
  mensaje: string
}

export async function enviarJson(ruta: string, cuerpo?: unknown): Promise<RespuestaEnvio> {
  try {
    const respuesta = await fetch(ruta, {
      method: 'POST',
      headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    })
    if (!respuesta.ok) return { ok: false, mensaje: await leerMensajeError(respuesta) }
    const datos = await respuesta.json().catch(() => ({}))
    return { ok: true, mensaje: typeof datos.mensaje === 'string' ? datos.mensaje : 'Listo' }
  } catch {
    return { ok: false, mensaje: 'No hay conexión con la maceta' }
  }
}
