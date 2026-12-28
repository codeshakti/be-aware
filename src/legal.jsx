const Doc = ({ title, children }) => (
  <article className="narrow legal">
    <h1>{title}</h1>
    <p className="muted">Borrador: sustituye los datos entre corchetes y revísalo con un abogado antes de publicarlo.</p>
    {children}
  </article>
)

export const Legal = () => (
  <Doc title="Aviso legal">
    <h2>Titular</h2>
    <p>Be Aware es un sitio web titularidad de [nombre o razón social], con NIF [NIF] y domicilio en [dirección]. Contacto: [email].</p>
    <h2>Objeto</h2>
    <p>Este sitio reúne proyectos solidarios y las organizaciones que los impulsan, y permite a las organizaciones publicar sus proyectos.</p>
    <h2>Responsabilidad sobre el contenido</h2>
    <p>Las organizaciones son responsables de la información de sus proyectos. Puedes denunciar cualquier proyecto desde su ficha, y el titular podrá ocultarlo mientras se revisa.</p>
    <h2>Propiedad intelectual</h2>
    <p>El diseño, el logotipo y el código de la web pertenecen a [titular]. Las imágenes y textos de terceros se usan con permiso de sus autores y conservan sus derechos.</p>
    <h2>Legislación</h2>
    <p>Este aviso se rige por la legislación española. Para cualquier conflicto, las partes se someten a los juzgados de [ciudad].</p>
  </Doc>
)

export const Privacy = () => (
  <Doc title="Política de privacidad">
    <h2>Responsable</h2>
    <p>[Nombre o razón social], NIF [NIF], [dirección], [email].</p>
    <h2>Qué datos tratamos y para qué</h2>
    <ul>
      <li>Cuenta: nombre, apellidos, email, país y contraseña cifrada. Para gestionar tu acceso.</li>
      <li>Organizaciones y proyectos que publicas, incluido el NIF de la organización. Para verificar quién publica cada proyecto.</li>
      <li>Mensajes del formulario de contacto. Para responderte.</li>
      <li>Denuncias de proyectos. Para revisarlas.</li>
    </ul>
    <h2>Base legal</h2>
    <p>La ejecución del servicio que pides al registrarte, y el interés legítimo en moderar los contenidos y atender las denuncias.</p>
    <h2>Cuánto tiempo los conservamos</h2>
    <p>Mientras mantengas la cuenta. Los mensajes de contacto, hasta [plazo]. Después, los borramos o los anonimizamos.</p>
    <h2>Quién más accede</h2>
    <p>Proveedores de alojamiento y de envío de correo, que actúan por encargo nuestro. No vendemos datos ni los cedemos con fines comerciales.</p>
    <h2>Tus derechos</h2>
    <p>Puedes pedir acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a [email]. Si no quedas satisfecho, puedes reclamar ante la Agencia Española de Protección de Datos.</p>
  </Doc>
)

export const Cookies = () => (
  <Doc title="Política de cookies">
    <h2>Qué cookies usamos</h2>
    <p>Solo una cookie técnica, llamada <code>sid</code>, que mantiene tu sesión iniciada. Es estrictamente necesaria para el servicio, así que no pedimos consentimiento para usarla.</p>
    <h2>Duración</h2>
    <p>Una semana, o hasta que cierres sesión.</p>
    <h2>Lo que no hacemos</h2>
    <p>No usamos cookies de analítica, publicidad ni seguimiento de terceros.</p>
  </Doc>
)
