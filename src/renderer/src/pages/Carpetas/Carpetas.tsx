import { Notice } from '../../components/Notice'
import { PageHeader } from '../../components/PageHeader'

export function Carpetas() {
  return (
    <section>
      <PageHeader
        title="Carpetas"
        subtitle="Organiza tus tarjetas como están guardadas en la vida real."
      />
      <Notice title="Próximamente">
        Aquí podrás crear carpetas dentro de carpetas (por ejemplo, un binder y sus páginas, o una
        caja y sus divisores) y mover muchas tarjetas a la vez.
      </Notice>
    </section>
  )
}
