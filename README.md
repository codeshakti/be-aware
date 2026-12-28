# Be Aware

Web para conectar organizaciones solidarias y sus proyectos con personas que quieren colaborar.
Nació como proyecto de bootcamp en 2017; esta versión 2 moderniza la base.

**Stack:** React 18, React Router, Vite, Express 4 y SQLite (`node:sqlite`, sin servidor de base de datos).

## Arrancar
Requiere Node 22.13 o superior.

    npm install
    npm run build
    npm start        # http://localhost:3006

Para desarrollar: `npm start` en una terminal y `npx vite` en otra.
Pruebas de la API: `npm test`.

## Marca
Tinta #14213d, sol #f2cf2f y blanco. Titulares en Newsreader, texto en Instrument Sans.
El logotipo (`Mark` en `src/ui.jsx`) redibuja el punto y el trazo del original.

## Qué cambia respecto a la v1
- Contraseñas cifradas con scrypt y sesiones en cookie HttpOnly (antes texto plano y login en el navegador).
- Solo el propietario de una organización crea o borra sus proyectos.
- Rutas que el front pedía y no existían, y el NIF ya se guarda.
- Buscador, ficha de proyecto, formulario de contacto funcional y diseño adaptable a móvil.
- MongoDB sustituido por SQLite. No migra datos de una base MongoDB existente.
