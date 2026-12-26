# Tu propia copia

Para tener la app en tu cuenta de GitHub, con tus datos y tu contraseña. Es gratis, no hay que tocar código y son unos diez minutos.
Mejor desde un ordenador. Solo hace falta una [cuenta de GitHub](https://github.com/signup).

## 1. Copia la app

Abre <https://github.com/rgbarco99/vacaciones/fork> y pulsa **Create fork**. Deja el nombre `vacaciones`.

## 2. Activa la web

En **tu** copia: *Settings → Pages* y, en **Source**, elige **GitHub Actions**. Se guarda solo.

## 3. Publícala

En tu copia, pestaña **Actions**:

1. Pulsa **I understand my workflows, go ahead and enable them**.
2. A la izquierda, **Deploy**. A la derecha, **Run workflow** y otra vez **Run workflow**.
3. Espera uno o dos minutos a que salga en verde.

Si sale en rojo, casi seguro que falta el paso 2: hazlo y repite **Run workflow**.

## 4. Crea el sitio de tus datos

Abre [este enlace](https://github.com/new?name=vacaciones-data&visibility=private), comprueba que se llama `vacaciones-data` y que es
**Private**, marca **Add README** y créalo.

## 5. Abre tu app

Está en `https://TU-USUARIO.github.io/vacaciones/`. La primera vez te pide:

1. **Una contraseña** de 12 caracteres o más.
2. **Un token de GitHub**, que es la llave con la que la app guarda tus datos. El enlace para crearlo está en la propia pantalla:
   - *Repository access*: **Only select repositories**, y marca `vacaciones` y `vacaciones-data`.
   - *Permissions*: **Contents** en **Read and write**.
   - Pulsa **Generate token**, cópialo y pégalo en la app.

Al terminar enseña un **código de recuperación**. Guárdalo bien: si olvidas la contraseña, es la única forma de entrar.
Después elige dónde trabajas y cuántos días tienes.

## 6. Ponla en el móvil

Abre la misma dirección en el móvil, entra con tu contraseña y usa *Añadir a pantalla de inicio*.

## Más adelante

- **Mejoras nuevas**: en tu copia, **Sync fork → Update branch**. Si en un par de minutos no se ha publicado, *Actions → Deploy → Run workflow*.
- **El token caduca** al año. Se crea otro igual y se cambia en los ajustes de la app.
- **Privacidad**: la contraseña y el token son solo tuyos, no se los des a nadie, tampoco a quien te pasó la app. Tus datos se guardan
  cifrados en tu repositorio privado. Tu copia de la app es pública, pero ahí solo está el código y tu fichero de acceso, cifrado.
