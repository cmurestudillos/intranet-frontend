// Lectura del vault de Obsidian desde el navegador (File System Access API: Chrome y Edge).
// El permiso sobre la carpeta elegida se recuerda en IndexedDB.
const DB = 'intranet'
const STORE = 'ajustes'
const CLAVE = 'vault'

function conStore(modo, accion) {
  return new Promise((resolve, reject) => {
    const abrir = indexedDB.open(DB, 1)
    abrir.onupgradeneeded = () => abrir.result.createObjectStore(STORE)
    abrir.onerror = () => reject(abrir.error)
    abrir.onsuccess = () => {
      const db = abrir.result
      const tx = db.transaction(STORE, modo)
      const peticion = accion(tx.objectStore(STORE))
      tx.oncomplete = () => {
        db.close()
        resolve(peticion.result)
      }
      tx.onerror = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}

const olvidarCarpeta = () => conStore('readwrite', (s) => s.delete(CLAVE))

// Mismos descartes que el backend (obsidian/sync.js), para no enviar de más
const ignorado = (nombre) => nombre.startsWith('.') || nombre === '_plantilla.md'

async function leerCarpeta(carpeta, prefijo = '') {
  const notas = []
  for await (const entrada of carpeta.values()) {
    if (ignorado(entrada.name)) continue
    const path = prefijo + entrada.name
    if (entrada.kind === 'directory') {
      notas.push(...(await leerCarpeta(entrada, `${path}/`)))
    } else if (/\.md$/i.test(entrada.name)) {
      const file = await entrada.getFile()
      // ignoreBOM conserva el BOM, igual que la lectura del backend: si no, cambiaría el hash
      const content = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await file.arrayBuffer())
      notas.push({ path, content, mtime: file.lastModified })
    }
  }
  return notas
}

// Devuelve todas las notas del vault, o null si el usuario cancela la selección.
// Debe llamarse desde un clic: el navegador lo exige para pedir permisos.
export async function leerVault() {
  if (!window.showDirectoryPicker) {
    throw new Error('Este navegador no puede leer carpetas. Usa Chrome o Edge en un ordenador.')
  }
  let carpeta = await conStore('readonly', (s) => s.get(CLAVE))
  if (!carpeta) {
    try {
      carpeta = await window.showDirectoryPicker({ id: 'vault', mode: 'read' })
    } catch (error) {
      if (error.name === 'AbortError') return null
      throw error
    }
  } else if ((await carpeta.requestPermission({ mode: 'read' })) !== 'granted') {
    throw new Error('Sin permiso para leer la carpeta del vault.')
  }

  let notas
  try {
    notas = await leerCarpeta(carpeta)
  } catch (error) {
    if (error.name !== 'NotFoundError') throw error
    // Carpeta movida o borrada, o una nota que cambió durante la lectura
    await olvidarCarpeta()
    throw new Error('No se pudo leer la carpeta del vault. Vuelve a elegirla.')
  }
  if (!notas.some((n) => n.path === 'INDEX.md')) {
    await olvidarCarpeta()
    throw new Error('Esa carpeta no es la raíz del vault: falta INDEX.md.')
  }
  await conStore('readwrite', (s) => s.put(carpeta, CLAVE))
  return notas
}
