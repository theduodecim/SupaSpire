# SupaSpire

SupaSpire es un simulador educativo de arquitectura backend. El primer contrato, Café Connect, propone proteger el acceso de cada cliente a sus reservas.

## Ejecutar en local

Requiere Node.js 24 y un navegador con WebGL 2.

```sh
npm ci
npm run dev
```

Abre la URL de Vite y acepta el contrato de Sofía. Añade Database y Auth a las bases libres y enlázalos con Frontend. Selecciona las piezas en la mesa o en la lista lateral para configurar la tabla de reservas y el contexto de sesión. Aplica los cambios antes de ejecutar T1–T5.

Prueba primero con RLS desactivada y observa la fuga de reservas. Después activa RLS sin política y comprueba que bloquea también las lecturas legítimas. Una política de lectura por propietario autenticado permite aprobar las cinco pruebas y entregar la revisión vigente.

```sh
npm run typecheck
npm run build
npm run preview
```

## Estado

El contrato Café Connect se puede completar en escritorio. T3 ejecuta una regla Synsema WASM sobre las reservas ficticias. La descarga del motor se inicia al ejecutar la primera prueba que lo necesita.

Para habilitar el guardado, crea `.env.local` a partir de `.env.example` con la URL y la clave publicable del proyecto. Habilita el inicio de sesión anónimo de Supabase Auth y aplica la migración de `supabase/migrations` al proyecto de SupaSpire. El guardado usa una sesión real de jugador, separada de Alice y Bob. Puedes guardar un intento en curso o entregar para guardarlo automáticamente. Al recargar en el mismo perfil y origen del navegador, se recupera la revisión confirmada.

El proyecto del hackathon recibió la migración mediante SQL Editor. Si se adopta Supabase CLI en ese mismo proyecto, registra la versión aplicada en su historial antes de usar `supabase db push`.
