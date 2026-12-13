# MEJORAS-20: dominio propio

**Para qué:** que la web no quede bloqueada en redes que filtran `vercel.app` (como la wifi del hospital).
Un dominio propio lo suele resolver, pero no está garantizado: algunos filtros bloquean también los dominios recién registrados.

**Qué cambia:** solo la dirección de la web. La API, la base de datos y los recordatorios siguen igual. No hay que tocar código.

En los pasos, `midominio.app` es el dominio que elijas.

## 0. Antes de comprar

- [ ] Comprueba en el hospital que con datos móviles carga y con la wifi no. Así confirmas que es el filtro.
- [ ] Elige un nombre corto y sin datos personales ni palabras como «salud» o «cáncer»: la dirección la ve quien administra la red.

## 1. Comprar el dominio

- **Recomendado:** en Vercel (**Domains → Buy**). Queda configurado solo.
- Si Vercel no vende la extensión que quieres (por ejemplo `.es`), cómpralo en un registrador y conéctalo en el paso 2.

Suele costar entre 10 y 20 € al año. Mira el precio **de renovación**, no solo el del primer año, y deja activada la renovación automática.

## 2. Conectarlo a la web

1. Vercel → proyecto **sistema-salud** (la web, no la API) → **Settings → Domains → Add**.
2. Escribe `midominio.app`.
3. Si lo compraste fuera, pon en tu registrador los registros DNS que te muestre Vercel.
4. Espera a que salga como válido y abre `https://midominio.app`. Ya deberías poder entrar con contraseña.

**Antes de seguir, pruébalo en la wifi del hospital.** Si también lo bloquea, no hagas los pasos siguientes.

## 3. Limpiar en la dirección antigua

En **cada dispositivo y cuenta**, todavía desde la dirección `vercel.app`:

- [ ] Ajustes → Notificaciones: desactívalas. Si no, podrían llegarte dobles.
- [ ] Ajustes → Cuenta: quita la huella. No sirve en el dominio nuevo.
- [ ] Desinstala la app.

## 4. Cambiar las variables de la huella

Vercel → proyecto **sistema-salud-api-app** (la API) → **Settings → Environment Variables**, en *Production*:

| Variable | Valor |
|---|---|
| `WEBAUTHN_ORIGIN` | `https://midominio.app` (sin barra final) |
| `WEBAUTHN_RP_ID` | `midominio.app` (sin `https://`) |

Después, **Deployments → Redeploy** del último despliegue de producción: las variables no se aplican hasta entonces.

## 5. Redirigir la dirección antigua

Proyecto de la web → **Settings → Domains** → en la dirección `vercel.app`, **Edit → Redirect to** `midominio.app`.

Así los enlaces y marcadores antiguos siguen funcionando. En el hospital hay que usar la dirección nueva, porque la antigua seguirá bloqueada.

## 6. En cada dispositivo, con la dirección nueva

- [ ] Entrar con la contraseña.
- [ ] Instalar la app.
- [ ] Activar la huella.
- [ ] Activar las notificaciones.
- [ ] Revisar el tema y la apariencia (se guardan por dirección).

Avisa a la familia antes: tendrán que hacer lo mismo y necesitan saber su contraseña.

## Volver atrás

Quita la redirección, devuelve las dos variables a la dirección `vercel.app` y vuelve a desplegar la API. Los datos no se ven afectados en ningún caso.
