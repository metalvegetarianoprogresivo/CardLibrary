import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'

export function Respaldo() {
  return (
    <section>
      <PageHeader title="Respaldo" subtitle="Protege tu inventario con copias de seguridad." />
      <Notice title="Próximamente">
        Aquí podrás exportar tu colección a CSV o JSON e importar un respaldo en JSON.
      </Notice>
    </section>
  )
}
