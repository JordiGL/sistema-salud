# Menú

Cómo es el menú de una aplicación, en el ordenador y en el móvil, y su código. Usa los colores y las piezas de [PLANTILLA.md](PLANTILLA.md): `Button`, `Badge`, `Collapse`, `Segmented`, `createPreference` y `useCloseOnBack`.

Es para webs con cuenta y varias pantallas. Una web informativa lleva el menú arriba y no necesita esto.

**Índice:** 1 Dónde va · 2 Qué lleva · 3 Grupos · 4 Estados · 5 Móvil · 6 Accesibilidad · 7 Código · 8 Antes de darlo por hecho

---

## 1. Dónde va

| | Ordenador (desde 1024 px) | Móvil |
|---|---|---|
| **Menú** | Fijo a la izquierda, 280 px, siempre a la vista | Entra desde la izquierda, 300 px, al tocar ☰ |
| **Cabecera** | No hay: el título va en la página | Fija arriba, 56 px: ☰ y el nombre de la pantalla |
| **Contenido** | Deja 280 px a la izquierda | Todo el ancho |

**Es el mismo menú en los dos sitios.** Un solo componente (`MenuContent`) y dos formas de enseñarlo. Lo que se añade en uno aparece en el otro.

## 2. Qué lleva

```
┌──────────────────────────┐
│ Logo                [⇥]  │  Cabecera: marca y cerrar sesión
├──────────────────────────┤
│ MENÚ                     │
│ ┌──────────────────────┐ │
│ │ ⌂ Inicio             │ │  Pantalla suelta
│ └──────────────────────┘ │
│ ┌──────────────────────┐ │
│ │ 🛒 Ventas      [3] ⌃ │ │  Grupo: se pliega
│ ├──────────────────────┤ │
│ │   Pedidos            │ │  ← abierta: fondo gris y negrita
│ │   Clientes           │ │
│ │   Facturas           │ │
│ └──────────────────────┘ │
├──────────────────────────┤
│ [ES|CA]          [◐] [⚙] │  Pie: preferencias
└──────────────────────────┘
```

| Parte | Lleva | No lleva |
|---|---|---|
| **Cabecera** | Logo y el botón de cerrar sesión | Nombre del usuario, avisos |
| **Centro** | Las pantallas. Es lo único que se desplaza | Acciones («Nuevo pedido» va en su pantalla) |
| **Pie** | Idioma, tema y ajustes | Pantallas de uso diario |

- **La cabecera y el pie no se mueven** aunque el menú sea largo.
- **Lo que no se puede usar no se enseña:** ni una pantalla sin permiso, ni una vacía que no sirve de nada todavía.
- Ocultar no es proteger. **El permiso lo comprueba el servidor**, en cada página.
- Los nombres, de una o dos palabras. Si no caben en 280 px, son largos.
- El icono es distinto en cada pantalla. Si dos se parecen, uno sobra.

## 3. Grupos

Con siete pantallas o menos, **sin grupos**: una lista. Con más, en grupos que se pliegan.

- Entre dos y siete pantallas por grupo. Un grupo de una sola es una pantalla suelta.
- La pantalla más usada va **suelta y la primera**, con la misma caja que las cabeceras de grupo.
- La cabecera entera es el botón de plegar: icono, nombre, cuántas pantallas hay dentro y la flecha.
- **De entrada, todo abierto.** Se recuerdan en el dispositivo los que se pliegan. Así, un grupo nuevo aparece abierto.
- Un grupo sin ninguna pantalla visible no se enseña.
- No hay grupos dentro de grupos.

## 4. Estados

| Estado | Pantalla | Cabecera de grupo |
|---|---|---|
| Normal | Texto `muted-foreground`, sin fondo | Texto `foreground`, fondo `muted` |
| Ratón encima | Fondo `hover`, texto `foreground` | Fondo `muted-strong` |
| **Abierta** | Fondo `muted-strong`, texto `foreground`, negrita y `aria-current="page"` | Si está plegado y dentro está la pantalla abierta, fondo `muted-strong` |
| Foco | Borde interior `ring` | Borde interior `ring` |

- **El color de marca no se usa en el menú.** Lo abierto se distingue por el tono y la negrita.
- Al pasar el ratón cambia el tono, nunca el color del icono.
- Sin barra lateral ni borde marcado en la pantalla abierta.
- Cerrar sesión es la excepción: con el ratón encima se tiñe de rojo suave.
- El menú marca **una sola pantalla**. En `/pedidos/12` sigue marcada «Pedidos».

## 5. Móvil

| Qué pasa | Qué hace el menú |
|---|---|
| Se elige una pantalla | Se cierra al llegar a ella |
| Se elige la que ya está abierta | Se cierra |
| Se toca fuera, la X o Escape | Se cierra |
| «Atrás» con el menú abierto | Se cierra y la pantalla no cambia |
| «Atrás» después de elegir | Vuelve a la pantalla anterior, sin abrir el menú |

**Cuidado con «atrás» y los enlaces.** Al abrirse, el menú añade una entrada al historial, para que «atrás» lo cierre. Si al tocar un enlace se cierra a la vez, quitar esa entrada puede **anular el cambio de pantalla**. Por eso, en el móvil:

1. Los enlaces llevan `replace`: la pantalla nueva ocupa la entrada del menú.
2. El menú no se cierra al tocar, sino **cuando cambia la dirección**. `AppShell` guarda en cuál se abrió y, al cambiar, lo cierra y la olvida.

Entra y sale en 300 ms. Con `loading.tsx` en las pantallas, la dirección cambia al momento y el menú no parece parado.

## 6. Accesibilidad

- `<nav>` con nombre, y las pantallas en una lista (`<ul>`).
- Las pantallas son **enlaces**, no botones: se pueden abrir en otra pestaña.
- La cabecera de grupo es un botón con `aria-expanded`. El número de pantallas no forma parte de su nombre.
- Los botones de solo icono, con texto para lectores de pantalla y `title`.
- El panel del móvil lleva título y descripción ocultos, y devuelve el foco al ☰ al cerrarse.
- Lo plegado no recibe el foco (lo hace `Collapse`).
- Cada pantalla y cada cabecera mide 44 px de alto.
- «Saltar al contenido» es lo primero que recibe el foco.
- **Un solo `h1`**, el de la página. En el móvil el nombre ya está en la cabecera: el `h1` se oculta a la vista con `sr-only lg:not-sr-only`.

---

## 7. Código

### Las pantallas

Añadir una pantalla es añadir una línea aquí y su nombre en `messages/`.

**`src/config/menu.ts`**

```ts
import { FileText, House, Package, Settings, ShoppingCart, Users, type LucideIcon } from 'lucide-react';

export interface MenuItem {
  /** Nombre en `messages/`: `Menu.items.<key>`. También el del permiso. */
  key: string;
  /** Sin el idioma: `/pedidos`. */
  href: string;
  icon: LucideIcon;
}

export interface MenuGroup {
  /** Nombre en `messages/`: `Menu.groups.<key>`. */
  key: string;
  icon: LucideIcon;
  items: MenuItem[];
}

/** El menú, en orden. Una pantalla suelta o un grupo que se pliega. */
export const MENU: (MenuItem | MenuGroup)[] = [
  { key: 'home', href: '/', icon: House },
  {
    key: 'sales',
    icon: ShoppingCart,
    items: [
      { key: 'orders', href: '/pedidos', icon: Package },
      { key: 'customers', href: '/clientes', icon: Users },
      { key: 'invoices', href: '/facturas', icon: FileText },
    ],
  },
];

/** Va en el pie, no en la lista. */
export const SETTINGS: MenuItem = { key: 'settings', href: '/ajustes', icon: Settings };
```

**`src/config/navigation.ts`**

```ts
import { createNavigation } from 'next-intl/navigation';
import { APP } from './app';

/** Enlaces y direcciones sin el idioma: `/pedidos`, no `/es/pedidos`. */
export const { Link, usePathname, useRouter } = createNavigation({
  locales: APP.locales,
  defaultLocale: APP.defaultLocale,
});
```

### La lógica

**`src/lib/menu.ts`**

```ts
import type { MenuGroup, MenuItem } from '@/config/menu';

type Entry = MenuItem | MenuGroup;

export const isGroup = (entry: Entry): entry is MenuGroup => 'items' in entry;

/** Todas las pantallas, también las de dentro de los grupos. */
export const flatten = (menu: Entry[]): MenuItem[] =>
  menu.flatMap((entry) => (isGroup(entry) ? entry.items : [entry]));

/** Solo las pantallas permitidas. Un grupo que se queda vacío desaparece. */
export function visibleMenu(menu: Entry[], allowed: readonly string[]): Entry[] {
  return menu
    .map((entry) =>
      isGroup(entry) ? { ...entry, items: entry.items.filter((item) => allowed.includes(item.key)) } : entry,
    )
    .filter((entry) => (isGroup(entry) ? entry.items.length > 0 : allowed.includes(entry.key)));
}

/**
 * La pantalla abierta. En `/pedidos/12` es `/pedidos`; si también hay una `/pedidos/nuevo`
 * en el menú, gana la dirección más larga, para no marcar dos.
 */
export function activeItem(items: MenuItem[], pathname: string): MenuItem | undefined {
  return items
    .filter(({ href }) => pathname === href || (href !== '/' && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
}
```

**`src/lib/menu.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { House } from 'lucide-react';
import { activeItem, flatten, visibleMenu } from './menu';

const item = (key: string, href: string) => ({ key, href, icon: House });
const menu = [item('home', '/'), { key: 'sales', icon: House, items: [item('orders', '/pedidos'), item('new', '/pedidos/nuevo')] }];

describe('menú', () => {
  it('marca una sola pantalla, la más concreta', () => {
    const active = (path: string) => activeItem(flatten(menu), path)?.key;
    expect(active('/')).toBe('home');
    expect(active('/pedidos/12')).toBe('orders');
    expect(active('/pedidos/nuevo')).toBe('new');
    // Ni «Inicio» en todas partes ni direcciones que solo empiezan igual.
    expect(active('/pedidos-viejos')).toBeUndefined();
  });

  it('quita lo no permitido y los grupos vacíos', () => {
    expect(visibleMenu(menu, ['home']).map((entry) => entry.key)).toEqual(['home']);
    expect(flatten(visibleMenu(menu, ['home', 'orders'])).map((entry) => entry.key)).toEqual(['home', 'orders']);
  });
});
```

### El panel del móvil

`Sheet` es el de shadcn/ui, con dos cambios: «atrás» lo cierra, y el texto oculto de la X va traducido (viene en inglés, «Close»).

**`src/components/ui/sheet.tsx`**

```tsx
// En components/ui/sheet.tsx, sustituir `const Sheet = SheetPrimitive.Root` por esto.
// Importar useCloseOnBack de '@/lib/close-on-back'.
function Sheet(props: React.ComponentProps<typeof SheetPrimitive.Root>) {
  useCloseOnBack(props.open === true, () => props.onOpenChange?.(false));
  return <SheetPrimitive.Root {...props} />;
}
```

### El menú

**`src/components/menu/menu-content.tsx`**

```tsx
'use client';

import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Collapse } from '@/components/ui/collapse';
import { APP } from '@/config/app';
import { MENU, SETTINGS, type MenuGroup, type MenuItem } from '@/config/menu';
import { Link, usePathname } from '@/config/navigation';
import { activeItem, flatten, isGroup, visibleMenu } from '@/lib/menu';
import { createPreference } from '@/lib/preference';
import { cn } from '@/lib/utils';
import { LanguageSwitch } from './language-switch';

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'string');

// Se guardan los plegados, no los abiertos: un grupo nuevo aparece abierto.
const useClosedGroups = createPreference<string[]>('grupos-plegados', [], isTextList);

// El foco por dentro: fuera lo recortaría la caja del grupo.
const FOCUS =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:ring-0 focus-visible:ring-offset-0';

export interface MenuContentProps {
  /** Pantallas que puede ver esta cuenta (`key`). Las decide el servidor. */
  allowed: readonly string[];
  /** Botón de cerrar sesión. Sin él, no se enseña. */
  logout?: React.ReactNode;
  /** Solo en el móvil: cierra el panel. */
  onClose?: () => void;
}

export function MenuContent({ allowed, logout, onClose }: MenuContentProps) {
  const t = useTranslations('Menu');
  const pathname = usePathname();
  const [closed, setClosed] = useClosedGroups();

  const menu = visibleMenu(MENU, allowed);
  const active = activeItem([...flatten(menu), SETTINGS], pathname);

  // En el móvil, el enlace ocupa la entrada del historial que abrió el menú (`replace`) y el
  // menú se cierra al cambiar la dirección. Si ya se está ahí no cambia: se cierra aquí.
  const linkProps = (item: MenuItem) => ({
    href: item.href,
    replace: Boolean(onClose),
    'aria-current': item === active ? ('page' as const) : undefined,
    onClick: (event: React.MouseEvent) => {
      if (!onClose || pathname !== item.href) return;
      event.preventDefault();
      onClose();
    },
  });

  const screen = (item: MenuItem) => (
    <Button
      asChild
      variant="ghost"
      className={cn(
        'h-11 w-full justify-start gap-4 rounded-lg px-4',
        FOCUS,
        item === active
          ? 'bg-muted-strong font-semibold text-foreground hover:bg-muted-strong hover:text-foreground'
          : 'text-muted-foreground hover:text-foreground',
      )}
    >
      <Link {...linkProps(item)}>
        <item.icon aria-hidden />
        <span className="truncate">{t(`items.${item.key}`)}</span>
      </Link>
    </Button>
  );

  // Suelta, con la misma caja que las cabeceras de grupo.
  const looseScreen = (item: MenuItem) => (
    <Button
      asChild
      variant="ghost"
      className={cn(
        'h-11 w-full justify-start gap-3 rounded-lg border border-border px-3 font-semibold hover:bg-muted-strong hover:text-foreground',
        FOCUS,
        item === active ? 'bg-muted-strong' : 'bg-muted',
      )}
    >
      <Link {...linkProps(item)}>
        <item.icon aria-hidden />
        <span className="truncate">{t(`items.${item.key}`)}</span>
      </Link>
    </Button>
  );

  const group = ({ key, icon: Icon, items }: MenuGroup) => {
    const open = !closed.includes(key);
    // Plegado, el grupo de la pantalla abierta sigue destacado.
    const hidesActive = !open && items.some((item) => item === active);
    return (
      <div className="overflow-clip rounded-lg border border-border">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setClosed(open ? [...closed, key] : closed.filter((other) => other !== key))}
          className={cn(
            'flex h-11 w-full cursor-pointer items-center gap-3 px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted-strong',
            FOCUS,
            hidesActive ? 'bg-muted-strong' : 'bg-muted',
          )}
        >
          <Icon size={16} aria-hidden />
          <span className="flex-1 truncate text-left">{t(`groups.${key}`)}</span>
          {/* Fuera del nombre del botón: es cuántas pantallas hay dentro. */}
          <span aria-hidden>
            <Badge className="bg-card">{items.length}</Badge>
          </span>
          <ChevronDown
            size={16}
            aria-hidden
            className={cn('transition-transform duration-200', open && 'rotate-180')}
          />
        </button>
        <Collapse open={open}>
          <ul className="space-y-1 border-t border-border p-1.5">
            {items.map((item) => (
              <li key={item.key}>{screen(item)}</li>
            ))}
          </ul>
        </Collapse>
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col bg-card">
      {/* En el móvil deja hueco a la derecha para la X del panel. */}
      <div className={cn('flex shrink-0 items-center gap-4 border-b border-border p-6', onClose && 'pr-14')}>
        {/* Aquí, el logo de la web. */}
        <span className="min-w-0 flex-1 truncate text-lg font-bold">{APP.name}</span>
        {logout}
      </div>

      <nav aria-label={t('title')} className="min-h-0 flex-1 overflow-y-auto px-6 py-8">
        <p aria-hidden className="mb-4 pl-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          {t('title')}
        </p>
        <ul className="space-y-2">
          {menu.map((entry) => (
            <li key={entry.key}>{isGroup(entry) ? group(entry) : looseScreen(entry)}</li>
          ))}
        </ul>
      </nav>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 p-4">
        {APP.locales.length > 1 && <LanguageSwitch />}
        <div className="ml-auto flex items-center gap-1">
          {/* Aquí, el botón del tema, si la web tiene tema oscuro. */}
          <Button
            asChild
            variant={SETTINGS === active ? 'default' : 'outline'}
            size="icon"
            className="h-9 w-9"
            title={t(`items.${SETTINGS.key}`)}
          >
            <Link {...linkProps(SETTINGS)}>
              <SETTINGS.icon aria-hidden />
              <span className="sr-only">{t(`items.${SETTINGS.key}`)}</span>
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
```

El botón de ajustes es el único que usa el color de marca al estar abierto: es un icono pequeño, y solo con el tono no se vería.

**`src/components/menu/language-switch.tsx`**

```tsx
'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Segmented } from '@/components/ui/segmented';
import { APP, type Locale } from '@/config/app';
import { usePathname, useRouter } from '@/config/navigation';

/** Cambia de idioma sin salir de la pantalla ni perder los filtros de la dirección. */
export function LanguageSwitch() {
  const t = useTranslations('Menu');
  const locale = useLocale() as Locale;
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Segmented
      label={t('language')}
      variant="primary"
      value={locale}
      options={APP.locales.map((code) => ({ value: code, label: code.toUpperCase() }))}
      onChange={(next) => router.replace(`${pathname}${window.location.search}`, { locale: next })}
    />
  );
}
```

### El marco de la aplicación

**`src/components/menu/app-shell.tsx`**

```tsx
'use client';

import { useState } from 'react';
import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { APP } from '@/config/app';
import { MENU, SETTINGS } from '@/config/menu';
import { usePathname } from '@/config/navigation';
import { activeItem, flatten } from '@/lib/menu';
import { MenuContent, type MenuContentProps } from './menu-content';

/** Menú fijo en el ordenador; en el móvil, cabecera con el menú en un panel. */
export function AppShell({
  children,
  ...menu
}: Omit<MenuContentProps, 'onClose'> & { children: React.ReactNode }) {
  const t = useTranslations('Menu');
  const pathname = usePathname();
  // Dirección en la que se abrió el menú. Al cambiar de pantalla se cierra, y se olvida: si no,
  // al volver con «atrás» se abriría otra vez.
  const [openAt, setOpenAt] = useState<string | null>(null);
  if (openAt !== null && openAt !== pathname) setOpenAt(null);
  const active = activeItem([...flatten(MENU), SETTINGS], pathname);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-md bg-card px-4 py-2 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('skip')}
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[280px] border-r border-border bg-card shadow-sm lg:block">
        <MenuContent {...menu} />
      </aside>

      <div className="lg:pl-[280px]">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-4 border-b border-border bg-card/95 px-4 lg:hidden">
          <Sheet open={openAt === pathname} onOpenChange={(open) => setOpenAt(open ? pathname : null)}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="shrink-0">
                <Menu aria-hidden />
                <span className="sr-only">{t('open')}</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[300px] p-0 sm:w-[350px]">
              <SheetTitle className="sr-only">{t('title')}</SheetTitle>
              <SheetDescription className="sr-only">{t('description')}</SheetDescription>
              <MenuContent {...menu} onClose={() => setOpenAt(null)} />
            </SheetContent>
          </Sheet>
          {/* No es un título para los lectores de pantalla: el h1 está en la página. */}
          <p aria-hidden className="truncate text-lg font-bold tracking-tight">
            {active ? t(`items.${active.key}`) : APP.name}
          </p>
        </header>

        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-7xl p-4 outline-none md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
```

### Dónde se pone

Las pantallas con menú van dentro de `(app)`, que no sale en la dirección. La de entrar queda fuera y no lo lleva.

```
src/app/[locale]/
  layout.tsx           html, textos y tema
  (app)/layout.tsx     el menú
  (app)/page.tsx       /es
  (app)/pedidos/page.tsx
  login/page.tsx       sin menú
```

**`src/app/[locale]/(app)/layout.tsx`**

```tsx
import { AppShell } from '@/components/menu/app-shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  // Con cuentas, las pantallas permitidas y el botón de salir vienen de la sesión (SESION.md).
  const allowed = ['home', 'orders', 'customers', 'invoices'];
  return <AppShell allowed={allowed}>{children}</AppShell>;
}
```

Al cambiar de pantalla **el marco no se vuelve a pintar en el servidor**. Sirve para enseñar el menú, no para proteger: la sesión y el permiso se comprueban en cada página.

### Textos

**`messages/es.json`**

```json
{
  "Menu": {
    "title": "Menú",
    "description": "Pantallas y preferencias",
    "open": "Abrir el menú",
    "skip": "Saltar al contenido",
    "language": "Idioma",
    "groups": { "sales": "Ventas" },
    "items": {
      "home": "Inicio",
      "orders": "Pedidos",
      "customers": "Clientes",
      "invoices": "Facturas",
      "settings": "Ajustes"
    }
  }
}
```

---

## 8. Antes de darlo por hecho

**En el ordenador**
- [ ] Con la ventana baja, el centro se desplaza y el pie sigue a la vista.
- [ ] Un grupo plegado sigue plegado al recargar.
- [ ] Al plegar el grupo de la pantalla abierta, su cabecera queda destacada.
- [ ] En una pantalla de detalle (`/pedidos/12`) sigue marcada su sección, y ninguna más.

**En el móvil, a 360 px**
- [ ] Se elige una pantalla: se abre y el menú se cierra.
- [ ] «Atrás» con el menú abierto lo cierra. «Atrás» después de elegir vuelve a la anterior.
- [ ] Tocar la pantalla en la que ya se está cierra el menú.
- [ ] La X no tapa el botón de cerrar sesión.

**En los dos**
- [ ] Todo con el teclado: el foco se ve, y lo plegado se salta.
- [ ] Una cuenta sin permiso no ve la pantalla, y si escribe la dirección tampoco entra.
- [ ] Cambiar de idioma no cambia de pantalla ni quita los filtros.
- [ ] axe-core sin fallos, con el menú abierto y cerrado, en claro y en oscuro.
