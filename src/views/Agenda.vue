<template>
  <div>
    <PageHeader title="Agenda" subtitle="Contactos de agenda-backend">
      <button class="btn btn-secondary" :disabled="cargando" @click="cargar">
        <i class="fas fa-rotate" :class="{ 'fa-spin': cargando }"></i> Actualizar
      </button>
    </PageHeader>

    <p v-if="error" class="alert-inline tone-danger">
      <i class="fas fa-triangle-exclamation"></i> {{ error }}
    </p>

    <div class="grid-main-side">
      <AppPanel title="Contactos" :count="visibles.length" flush>
        <template #actions>
          <div class="segmented">
            <button :class="{ active: !soloFavoritos }" @click="soloFavoritos = false">
              Todos
            </button>
            <button :class="{ active: soloFavoritos }" @click="soloFavoritos = true">
              Favoritos
            </button>
          </div>
          <div class="input-icon buscador">
            <i class="fas fa-magnifying-glass"></i>
            <input
              v-model="q"
              type="search"
              class="form-control"
              placeholder="Buscar contacto…"
              aria-label="Buscar contacto"
            />
          </div>
        </template>

        <Loading :carga="cargando && !contactos.length" mensaje="Cargando contactos…" />
        <EmptyState
          v-if="!cargando && !error && !visibles.length"
          icon="far fa-address-book"
          title="Sin contactos"
          :text="contactos.length ? 'Ningún contacto coincide.' : 'Crea el primero.'"
        />
        <div v-if="visibles.length" class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Teléfono</th>
                <th>Email</th>
                <th class="col-actions"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in visibles" :key="c.id">
                <td>
                  <span class="nombre">{{ c.nombre }}</span>
                  <p v-if="c.notas" class="muted notas">{{ c.notas }}</p>
                </td>
                <td class="tabular">
                  <a :href="`tel:${c.telefono}`">{{ c.telefono }}</a>
                </td>
                <td>
                  <a v-if="c.email" :href="`mailto:${c.email}`">{{ c.email }}</a>
                  <span v-else class="muted">—</span>
                </td>
                <td class="col-actions">
                  <button
                    class="btn btn-ghost btn-icon"
                    :class="{ favorito: c.favorito }"
                    :title="c.favorito ? 'Quitar de favoritos' : 'Marcar como favorito'"
                    :aria-label="c.favorito ? 'Quitar de favoritos' : 'Marcar como favorito'"
                    @click="alternarFavorito(c)"
                  >
                    <i class="fa-star" :class="c.favorito ? 'fas' : 'far'"></i>
                  </button>
                  <button
                    class="btn btn-ghost btn-icon"
                    title="Editar"
                    :disabled="guardando"
                    aria-label="Editar"
                    @click="editar(c)"
                  >
                    <i class="fas fa-pen"></i>
                  </button>
                  <button
                    class="btn btn-ghost btn-icon danger"
                    title="Eliminar"
                    aria-label="Eliminar"
                    @click="eliminar(c)"
                  >
                    <i class="far fa-trash-can"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AppPanel>

      <AppPanel :title="editando ? 'Editar contacto' : 'Nuevo contacto'">
        <form novalidate @submit.prevent="guardar">
          <fieldset :disabled="guardando">
            <div class="form-group">
              <label for="a-nombre">Nombre</label>
              <input
                id="a-nombre"
                ref="nombre"
                v-model.trim="form.nombre"
                class="form-control"
                maxlength="100"
                required
              />
            </div>
            <div class="form-group">
              <label for="a-telefono">Teléfono</label>
              <input
                id="a-telefono"
                v-model.trim="form.telefono"
                type="tel"
                class="form-control"
                required
              />
              <span class="form-hint">Solo números, de 6 a 15 dígitos.</span>
            </div>
            <div class="form-group">
              <label for="a-email">Email (opcional)</label>
              <input id="a-email" v-model.trim="form.email" type="email" class="form-control" />
            </div>
            <div class="form-group">
              <label for="a-notas">Notas (opcional)</label>
              <textarea
                id="a-notas"
                v-model="form.notas"
                class="form-control"
                rows="4"
                maxlength="500"
              ></textarea>
            </div>
            <div class="form-group">
              <label class="casilla">
                <input v-model="form.favorito" type="checkbox" />
                Favorito
              </label>
            </div>
            <p v-if="errorForm" class="form-error">{{ errorForm }}</p>
            <div class="botones">
              <button v-if="editando" type="button" class="btn btn-secondary" @click="cancelar">
                Cancelar
              </button>
              <button type="submit" class="btn btn-primary" :disabled="!formValido || guardando">
                <i class="fas" :class="editando ? 'fa-floppy-disk' : 'fa-plus'"></i>
                {{ guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear contacto' }}
              </button>
            </div>
          </fieldset>
        </form>
      </AppPanel>
    </div>
  </div>
</template>

<script>
import api from '@/api'
import Loading from '@/components/Loading.vue'
import PageHeader from '@/components/ui/PageHeader.vue'
import AppPanel from '@/components/ui/AppPanel.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import { toast, confirmar, errorMsg } from '@/utils/ui'

const VACIO = () => ({ nombre: '', telefono: '', email: '', notas: '', favorito: false })

export default {
  name: 'Agenda',
  components: { Loading, PageHeader, AppPanel, EmptyState },
  data() {
    return {
      contactos: [],
      cargando: false,
      guardando: false,
      error: '',
      errorForm: '',
      q: '',
      soloFavoritos: false,
      editando: null,
      form: VACIO(),
    }
  },
  computed: {
    visibles() {
      const q = this.q.trim().toLowerCase()
      return this.contactos
        .filter(
          (c) =>
            (!this.soloFavoritos || c.favorito) &&
            (!q || `${c.nombre} ${c.telefono} ${c.email} ${c.notas}`.toLowerCase().includes(q))
        )
        .sort((a, b) => b.favorito - a.favorito || a.nombre.localeCompare(b.nombre, 'es'))
    },
    formValido() {
      return this.form.nombre && this.form.telefono
    },
  },
  methods: {
    async cargar() {
      this.cargando = true
      this.error = ''
      try {
        const { data } = await api.get('/agenda')
        this.contactos = data.contactos
      } catch (error) {
        this.error = errorMsg(error, 'No se pudieron cargar los contactos')
      } finally {
        this.cargando = false
      }
    },
    sustituir(contacto) {
      this.contactos = this.contactos.map((c) => (c.id === contacto.id ? contacto : c))
    },
    editar({ id, ...campos }) {
      this.editando = id
      this.form = campos
      this.errorForm = ''
      this.$refs.nombre.focus()
    },
    cancelar() {
      this.editando = null
      this.form = VACIO()
      this.errorForm = ''
    },
    async guardar() {
      if (!this.formValido || this.guardando) return
      this.guardando = true
      this.errorForm = ''
      try {
        if (this.editando) {
          const { data } = await api.put(`/agenda/${this.editando}`, this.form)
          this.sustituir(data.contacto)
          toast.fire({ icon: 'success', title: 'Contacto actualizado' })
        } else {
          const { data } = await api.post('/agenda', this.form)
          this.contactos.push(data.contacto)
          toast.fire({ icon: 'success', title: 'Contacto creado' })
        }
        this.cancelar()
      } catch (error) {
        this.errorForm = errorMsg(error, 'No se pudo guardar el contacto')
      } finally {
        this.guardando = false
      }
    },
    async alternarFavorito(c) {
      try {
        const { data } = await api.patch(`/agenda/${c.id}/favorito`)
        this.sustituir(data.contacto)
        if (this.editando === c.id) this.form.favorito = data.contacto.favorito
      } catch (error) {
        toast.fire({ icon: 'error', title: errorMsg(error, 'No se pudo cambiar el favorito') })
      }
    },
    async eliminar(c) {
      if (!(await confirmar(`¿Eliminar a «${c.nombre}»?`))) return
      try {
        await api.delete(`/agenda/${c.id}`)
        this.contactos = this.contactos.filter((x) => x.id !== c.id)
        if (this.editando === c.id) this.cancelar()
        toast.fire({ icon: 'success', title: 'Contacto eliminado' })
      } catch (error) {
        toast.fire({ icon: 'error', title: errorMsg(error, 'No se pudo eliminar') })
      }
    },
  },
  created() {
    this.cargar()
  },
}
</script>

<style scoped>
.buscador {
  width: 220px;
}
.nombre {
  font-weight: 500;
}
.notas {
  margin: 2px 0 0;
  font-size: var(--fs-xs);
  white-space: pre-line;
}
.favorito {
  color: #d97706;
}
.casilla {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  margin: 0;
}
.botones {
  display: flex;
  justify-content: flex-end;
  gap: var(--sp-2);
}
@media (max-width: 640px) {
  .buscador {
    width: 100%;
  }
}
</style>
