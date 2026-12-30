<template>
  <div>
    <PageHeader title="Documentos" subtitle="Archivos privados: solo tú puedes verlos.">
      <button class="btn btn-secondary" :disabled="!listo" @click="crearCarpeta">
        <i class="fas fa-folder-plus"></i> Nueva carpeta
      </button>
      <button class="btn btn-primary" :disabled="!listo" @click="$refs.input.click()">
        <i class="fas fa-upload"></i> Subir archivos
      </button>
    </PageHeader>

    <input ref="input" type="file" multiple class="d-none" :accept="ACCEPT" @change="onSeleccion" />

    <!-- Zona de subida -->
    <section
      class="dropzone"
      :class="{ activa: arrastrando }"
      @dragenter.prevent="arrastrando = true"
      @dragover.prevent="arrastrando = true"
      @dragleave.prevent="arrastrando = false"
      @drop.prevent="onDrop"
    >
      <i class="fas fa-cloud-arrow-up"></i>
      <p>
        Arrastra archivos aquí o
        <button type="button" class="link-btn" :disabled="!listo" @click="$refs.input.click()">
          selecciónalos
        </button>
      </p>
      <span class="form-hint">
        Imágenes, PDF, Word, Excel, TXT, CSV, Markdown o JSON · máx. {{ limites.documentoMB }} MB
        por archivo
        <template v-if="actual">· se guardan en «{{ actual.nombre }}»</template>
      </span>
    </section>

    <!-- Cola de subida -->
    <AppPanel v-if="cola.length" title="Subidas" :count="cola.length" flush>
      <template #actions>
        <button class="btn btn-ghost btn-sm" :disabled="subiendo" @click="limpiarCola">
          Limpiar
        </button>
      </template>
      <ul class="cola">
        <li v-for="item in cola" :key="item.id">
          <i :class="icono(item.file.type)" class="tipo-icono"></i>
          <div class="cola-info">
            <span class="truncate">{{ item.file.name }}</span>
            <div v-if="item.estado === 'subiendo'" class="barra">
              <span :style="{ width: item.progreso + '%' }"></span>
            </div>
            <span v-else-if="item.error" class="form-error">{{ item.error }}</span>
          </div>
          <span class="muted tabular tam">{{ tamano(item.file.size) }}</span>
          <span class="badge-soft" :class="tonoEstado[item.estado]">{{ textoEstado(item) }}</span>
        </li>
      </ul>
    </AppPanel>

    <!-- Ruta de la carpeta abierta -->
    <nav v-if="actual" class="ruta" aria-label="Ruta de carpetas">
      <router-link :to="enlace(null)">Mis archivos</router-link>
      <template v-for="c in ruta">
        <i :key="c.id + '-sep'" class="fas fa-chevron-right" aria-hidden="true"></i>
        <span v-if="c.id === actual.id" :key="c.id" aria-current="page">{{ c.nombre }}</span>
        <router-link v-else :key="c.id" :to="enlace(c.id)">{{ c.nombre }}</router-link>
      </template>
    </nav>

    <!-- Archivos -->
    <AppPanel :title="actual ? actual.nombre : 'Mis archivos'" :count="filtrados.length" flush>
      <template #actions>
        <div class="segmented">
          <button
            v-for="f in filtros"
            :key="f.value"
            :class="{ active: filtro === f.value }"
            @click="filtro = f.value"
          >
            {{ f.text }}
          </button>
        </div>
        <div class="input-icon buscador">
          <i class="fas fa-magnifying-glass"></i>
          <input
            v-model="texto"
            type="search"
            class="form-control form-control-sm"
            placeholder="Buscar por nombre…"
            aria-label="Buscar archivos"
          />
        </div>
      </template>

      <Loading :carga="cargando" mensaje="Cargando archivos…" />
      <EmptyState
        v-if="!cargando && !listo"
        icon="fas fa-triangle-exclamation"
        title="No se pudieron cargar los archivos"
        text="Recarga la página para volver a intentarlo."
      />
      <template v-if="listo">
        <EmptyState
          v-if="!filtrados.length && !subcarpetas.length"
          icon="far fa-folder-open"
          :title="
            filtrando
              ? 'Nada coincide'
              : actual
                ? 'Carpeta vacía'
                : 'Todavía no has subido archivos'
          "
          :text="
            filtrando
              ? 'Prueba con otra búsqueda o filtro.'
              : 'Usa «Subir archivos» o arrástralos a la zona superior.'
          "
        />
        <div v-else class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Tipo</th>
                <th>Subido</th>
                <th class="col-actions"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in subcarpetas" :key="c.id">
                <td>
                  <div class="archivo">
                    <i class="fas fa-folder tipo-icono"></i>
                    <router-link :to="enlace(c.id)" class="truncate" @click.native="texto = ''">{{
                      c.nombre
                    }}</router-link>
                  </div>
                </td>
                <td class="muted">Carpeta</td>
                <td class="muted">{{ q ? ubicacion(padreDe(c)) : '' }}</td>
                <td class="col-actions">
                  <button
                    class="btn btn-ghost btn-icon"
                    title="Renombrar"
                    aria-label="Renombrar"
                    @click="renombrarCarpeta(c)"
                  >
                    <i class="fas fa-pen"></i>
                  </button>
                  <button
                    class="btn btn-ghost btn-icon danger"
                    title="Eliminar carpeta"
                    aria-label="Eliminar carpeta"
                    @click="eliminarCarpeta(c)"
                  >
                    <i class="far fa-trash-can"></i>
                  </button>
                </td>
              </tr>
              <tr v-for="doc in filtrados" :key="doc.id">
                <td>
                  <div class="archivo">
                    <img
                      v-if="esImagen(doc.tipo)"
                      :src="url(doc)"
                      alt=""
                      class="miniatura"
                      loading="lazy"
                    />
                    <i v-else :class="icono(doc.tipo)" class="tipo-icono"></i>
                    <a :href="url(doc)" target="_blank" rel="noopener noreferrer" class="truncate">
                      {{ doc.nombre }}
                    </a>
                    <span v-if="q" class="muted lugar">{{ ubicacion(carpetaDe(doc)) }}</span>
                  </div>
                </td>
                <td class="muted">{{ etiquetaTipo(doc.tipo) }}</td>
                <td class="muted fecha" :title="doc.fecha | moment('LLL')">
                  {{ doc.fecha | moment('from') }}
                </td>
                <td class="col-actions">
                  <button
                    v-if="carpetas.length"
                    class="btn btn-ghost btn-icon"
                    title="Mover a otra carpeta"
                    aria-label="Mover a otra carpeta"
                    @click="mover(doc)"
                  >
                    <i class="far fa-folder-open"></i>
                  </button>
                  <button
                    v-if="esImagen(doc.tipo)"
                    class="btn btn-ghost btn-icon"
                    title="Vista previa"
                    aria-label="Vista previa"
                    @click="previsualizar(doc)"
                  >
                    <i class="far fa-eye"></i>
                  </button>
                  <a
                    :href="descarga(doc)"
                    class="btn btn-ghost btn-icon"
                    title="Descargar"
                    aria-label="Descargar"
                  >
                    <i class="fas fa-download"></i>
                  </a>
                  <button
                    class="btn btn-ghost btn-icon danger"
                    title="Eliminar"
                    aria-label="Eliminar"
                    @click="eliminar(doc)"
                  >
                    <i class="far fa-trash-can"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </AppPanel>
  </div>
</template>

<script>
import { mapState } from 'vuex'
import Swal from 'sweetalert2'
import api from '@/api'
import { fileUrl, downloadUrl } from '@/utils/url'
import PageHeader from '@/components/ui/PageHeader.vue'
import AppPanel from '@/components/ui/AppPanel.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import Loading from '@/components/Loading.vue'
import { toast, confirmar, errorMsg, escaparHtml } from '@/utils/ui'

// Debe coincidir con la lista del backend (routes/documents.js)
const TIPOS = {
  'image/jpeg': 'Imagen JPG',
  'image/jpg': 'Imagen JPG',
  'image/png': 'Imagen PNG',
  'image/webp': 'Imagen WebP',
  'image/gif': 'Imagen GIF',
  'image/svg+xml': 'Imagen SVG',
  'application/pdf': 'PDF',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word',
  'text/plain': 'Texto',
  'text/csv': 'CSV',
  'text/markdown': 'Markdown',
  'application/json': 'JSON',
}
// Algunos navegadores no informan el MIME de .md/.csv: se deduce por extensión
const POR_EXTENSION = {
  md: 'text/markdown',
  markdown: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  txt: 'text/plain',
}

let siguienteId = 0

export default {
  name: 'Drive',
  components: { PageHeader, AppPanel, EmptyState, Loading },
  data() {
    return {
      ACCEPT: Object.keys(TIPOS).join(',') + ',.md,.csv,.json,.txt,.docx,.xlsx',
      cargando: true,
      // Listado cargado: antes no se conoce la carpeta abierta y no se puede subir nada
      listo: false,
      arrastrando: false,
      subiendo: false,
      cola: [],
      texto: '',
      filtro: '',
      filtros: [
        { value: '', text: 'Todos' },
        { value: 'imagenes', text: 'Imágenes' },
        { value: 'documentos', text: 'Documentos' },
      ],
      tonoEstado: {
        pendiente: '',
        subiendo: 'tone-accent',
        ok: 'tone-success',
        error: 'tone-danger',
      },
    }
  },
  computed: {
    ...mapState(['documentos', 'carpetas', 'limites']),
    q() {
      return this.texto.trim().toLowerCase()
    },
    filtrando() {
      return !!(this.q || this.filtro)
    },
    porId() {
      return Object.fromEntries(this.carpetas.map((c) => [c.id, c]))
    },
    // Carpeta abierta (?carpeta=id); null = raíz
    actual() {
      return this.porId[this.$route.query.carpeta] || null
    },
    ruta() {
      return this.actual ? this.rutaDe(this.actual.id) : []
    },
    // Al buscar se recorren todas las carpetas; si no, solo la abierta
    subcarpetas() {
      if (this.filtro) return []
      const abierta = this.actual ? this.actual.id : null
      return this.carpetas
        .filter((c) =>
          this.q ? c.nombre.toLowerCase().includes(this.q) : this.padreDe(c) === abierta
        )
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
    },
    filtrados() {
      const abierta = this.actual ? this.actual.id : null
      return this.documentos.filter((d) => {
        if (this.q ? !d.nombre.toLowerCase().includes(this.q) : this.carpetaDe(d) !== abierta) {
          return false
        }
        if (this.filtro === 'imagenes') return this.esImagen(d.tipo)
        if (this.filtro === 'documentos') return !this.esImagen(d.tipo)
        return true
      })
    },
  },
  watch: {
    // La búsqueda recorre todas las carpetas: se quita al abrir una
    '$route.query.carpeta'() {
      this.texto = ''
    },
  },
  methods: {
    enlace(id) {
      return { name: 'drive', query: id ? { carpeta: id } : {} }
    },
    // Lo que apunte a una carpeta que ya no existe se muestra en la raíz
    carpetaDe(doc) {
      return this.porId[doc.carpeta] ? doc.carpeta : null
    },
    padreDe(carpeta) {
      return this.porId[carpeta.padre] ? carpeta.padre : null
    },
    rutaDe(id) {
      const ruta = []
      for (let c = this.porId[id]; c; c = this.porId[c.padre]) ruta.unshift(c)
      return ruta
    },
    ubicacion(id) {
      return ['Mis archivos', ...this.rutaDe(id).map((c) => c.nombre)].join(' / ')
    },
    // Ejecuta un cambio en el servidor y recarga el listado
    async aplicar(peticion, exito, fallo) {
      try {
        await peticion()
        toast.fire({ icon: 'success', title: exito })
      } catch (error) {
        toast.fire({ icon: 'error', title: errorMsg(error, fallo) })
      }
      await this.$store.dispatch('getDocumentos')
    },
    async pedirNombre(title, inputValue = '') {
      const { value } = await Swal.fire({
        title,
        input: 'text',
        inputValue,
        inputLabel: 'Nombre de la carpeta',
        inputAttributes: { maxlength: 80 },
        inputValidator: (v) => (v.trim() ? undefined : 'Escribe un nombre'),
        showCancelButton: true,
        confirmButtonText: 'Guardar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true,
      })
      return value && value.trim()
    },
    async crearCarpeta() {
      const padre = this.actual ? this.actual.id : null
      const nombre = await this.pedirNombre('Nueva carpeta')
      if (!nombre) return
      await this.aplicar(
        () => api.post('/documents/folders', { nombre, padre }),
        'Carpeta creada',
        'No se pudo crear la carpeta'
      )
    },
    async renombrarCarpeta(c) {
      const nombre = await this.pedirNombre('Renombrar carpeta', c.nombre)
      if (!nombre || nombre === c.nombre) return
      await this.aplicar(
        () => api.patch(`/documents/folders/${c.id}`, { nombre }),
        'Carpeta renombrada',
        'No se pudo renombrar la carpeta'
      )
    },
    async eliminarCarpeta(c) {
      if (!(await confirmar(`¿Eliminar la carpeta «${c.nombre}»?`, 'Debe estar vacía.'))) return
      await this.aplicar(
        () => api.delete(`/documents/folders/${c.id}`),
        'Carpeta eliminada',
        'No se pudo eliminar la carpeta'
      )
    },
    async mover(doc) {
      const origen = this.carpetaDe(doc) || ''
      const destinos = [null, ...this.carpetas.map((c) => c.id)]
        .map((id) => [id || '', this.ubicacion(id)])
        .sort((a, b) => a[1].localeCompare(b[1], 'es', { numeric: true }))
        .map(([id, lugar]) => [id, escaparHtml(lugar)])
      const { isConfirmed, value } = await Swal.fire({
        title: 'Mover archivo',
        input: 'select',
        inputLabel: doc.nombre,
        inputOptions: new Map(destinos),
        inputValue: origen,
        showCancelButton: true,
        confirmButtonText: 'Mover',
        cancelButtonText: 'Cancelar',
        reverseButtons: true,
      })
      if (!isConfirmed || value === origen) return
      await this.aplicar(
        () => api.patch(`/documents/${doc.id}`, { carpeta: value || null }),
        'Archivo movido',
        'No se pudo mover el archivo'
      )
    },
    url(doc) {
      return fileUrl(doc.url)
    },
    descarga(doc) {
      return downloadUrl(doc.url, doc.nombre)
    },
    esImagen(tipo) {
      return /^image\//.test(tipo || '')
    },
    etiquetaTipo(tipo) {
      return TIPOS[tipo] || tipo
    },
    icono(tipo) {
      if (this.esImagen(tipo)) return 'far fa-file-image'
      if (tipo === 'application/pdf') return 'far fa-file-pdf'
      if (/spreadsheet|csv/.test(tipo)) return 'far fa-file-excel'
      if (/wordprocessing/.test(tipo)) return 'far fa-file-word'
      if (/json|markdown/.test(tipo)) return 'far fa-file-code'
      return 'far fa-file-lines'
    },
    tamano(bytes) {
      return bytes > 1024 * 1024
        ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
        : `${Math.max(1, Math.ceil(bytes / 1024))} KB`
    },
    textoEstado(item) {
      return { pendiente: 'En cola', subiendo: `${item.progreso}%`, ok: 'Subido', error: 'Error' }[
        item.estado
      ]
    },
    tipoDe(file) {
      if (file.type && TIPOS[file.type]) return file.type
      const ext = file.name.split('.').pop().toLowerCase()
      return POR_EXTENSION[ext] || file.type
    },
    onSeleccion(e) {
      this.encolar([...e.target.files])
      e.target.value = ''
    },
    onDrop(e) {
      this.arrastrando = false
      this.encolar([...e.dataTransfer.files])
    },
    // Valida en el cliente y sube en cuanto se añaden
    encolar(files) {
      if (!this.listo) {
        toast.fire({ icon: 'info', title: 'Espera a que cargue el listado' })
        return
      }
      const maxBytes = this.limites.documentoMB * 1024 * 1024
      for (const file of files) {
        const tipo = this.tipoDe(file)
        let error = ''
        if (!TIPOS[tipo]) error = 'Tipo de archivo no permitido'
        else if (file.size > maxBytes) error = `Supera el máximo de ${this.limites.documentoMB} MB`
        this.cola.push({
          id: ++siguienteId,
          file,
          tipo,
          // Destino fijado al añadirlo, aunque después se abra otra carpeta
          carpeta: this.actual ? this.actual.id : '',
          progreso: 0,
          estado: error ? 'error' : 'pendiente',
          error,
        })
      }
      this.procesarCola()
    },
    async procesarCola() {
      if (this.subiendo) return
      this.subiendo = true
      let alguno = false
      for (const item of this.cola) {
        if (item.estado !== 'pendiente') continue
        item.estado = 'subiendo'
        try {
          const formData = new FormData()
          formData.append('file', new File([item.file], item.file.name, { type: item.tipo }))
          formData.append('carpeta', item.carpeta)
          await api.post('/documents/upload', formData, {
            onUploadProgress: (e) => {
              if (e.total) item.progreso = Math.round((e.loaded / e.total) * 100)
            },
          })
          item.estado = 'ok'
          alguno = true
        } catch (error) {
          item.estado = 'error'
          const res = error.response
          item.error =
            (res && res.data && res.data.message) ||
            (res && res.status === 413
              ? 'El archivo es demasiado grande'
              : 'No se pudo subir el archivo')
        }
      }
      this.subiendo = false
      if (alguno) await this.$store.dispatch('getDocumentos')
      // Las subidas correctas desaparecen de la cola al cabo de unos segundos
      setTimeout(() => {
        this.cola = this.cola.filter((i) => i.estado !== 'ok')
      }, 4000)
    },
    limpiarCola() {
      this.cola = this.cola.filter((i) => i.estado === 'subiendo')
    },
    previsualizar(doc) {
      Swal.fire({
        imageUrl: this.url(doc),
        imageAlt: doc.nombre,
        titleText: doc.nombre,
        width: 720,
        showCloseButton: true,
        showConfirmButton: false,
      })
    },
    async eliminar(doc) {
      const { isConfirmed } = await Swal.fire({
        title: '¿Eliminar este archivo?',
        text: `«${doc.nombre}» se borrará de forma permanente.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true,
        customClass: { confirmButton: 'btn-confirm-danger' },
      })
      if (isConfirmed) this.$store.dispatch('eliminarDocumento', doc)
    },
  },
  async created() {
    this.$store.dispatch('getLimites')
    this.listo = await this.$store.dispatch('getDocumentos')
    this.cargando = false
  },
}
</script>

<style scoped>
.ruta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-2);
  margin-bottom: var(--sp-3);
  font-size: var(--fs-sm);
}
.ruta i {
  font-size: 10px;
  color: var(--text-3);
}
.lugar {
  font-size: var(--fs-xs);
  white-space: nowrap;
}
.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-1);
  padding: var(--sp-6) var(--sp-4);
  margin-bottom: var(--sp-6);
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius);
  background: var(--bg-surface);
  text-align: center;
  transition:
    border-color var(--transition),
    background var(--transition);
}
.dropzone.activa {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.dropzone > i {
  font-size: 24px;
  color: var(--accent);
  margin-bottom: var(--sp-1);
}
.dropzone p {
  margin: 0;
  font-size: var(--fs-base);
  font-weight: 500;
}
.link-btn {
  border: 0;
  background: none;
  padding: 0;
  color: var(--accent);
  font-weight: 500;
  cursor: pointer;
}
.link-btn:hover {
  text-decoration: underline;
}
.cola {
  list-style: none;
  margin: 0;
  padding: 0;
}
.cola li {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  padding: 10px var(--sp-5);
  border-bottom: 1px solid var(--border);
  font-size: var(--fs-sm);
}
.cola li:last-child {
  border-bottom: 0;
}
.cola-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.cola .form-error {
  margin: 0;
}
.tam {
  white-space: nowrap;
}
.barra {
  height: 4px;
  background: var(--bg-hover);
  border-radius: 2px;
  overflow: hidden;
}
.barra span {
  display: block;
  height: 100%;
  background: var(--accent);
  transition: width 0.2s;
}
.buscador {
  width: 220px;
}
.archivo {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-width: 0;
  max-width: 520px;
}
.archivo a {
  color: var(--text);
  font-weight: 500;
}
.archivo a:hover {
  color: var(--accent);
}
.tipo-icono {
  width: 28px;
  font-size: 18px;
  text-align: center;
  color: var(--text-3);
  flex-shrink: 0;
}
.miniatura {
  width: 28px;
  height: 28px;
  object-fit: cover;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  flex-shrink: 0;
}
.fecha {
  white-space: nowrap;
}
@media (max-width: 640px) {
  .buscador {
    width: 100%;
  }
}
</style>
