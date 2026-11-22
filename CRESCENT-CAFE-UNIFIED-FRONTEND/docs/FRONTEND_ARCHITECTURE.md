# Frontend architecture

```
src/
  app/                     Next.js routes. Each admin/rider route is ~5 lines: PortalShell + one feature page.
  components/              Customer-facing screens (menu, cart, checkout, order tracking, scan, chat).
    ui/                    Shared primitives: Modal (accessible), SafeImage, ui.tsx (Panel, DataTable, StatusPill, Feedback, BarChart).
  features/
    portal/                PortalShell (layout, nav, access control), usePage, ChatWorkspace.
    admin/                 One file per admin page + SettingsForm.
    rider/                 Dashboard, assignments, history, DeliveryCards, useLocationSharing.
  lib/
    api.ts                 Fetch client: auth header, single-flight refresh, timeouts, error mapping, downloads.
    session.ts             The only owner of token storage.
    format.ts              Money, percent, date and phone helpers (pure).
    validate.ts            Field validation used by dialogs (pure).
    settings-form.ts       Backend settings object <-> editable fields <-> minimal PATCH body (pure).
    use-api.ts             useApi: loading/error/data/reload, cache, realtime refetch.
    use-action.ts          useAction: busy/error/success for mutations.
    dialogs.tsx            useDialogs().form(...) / .confirm(...) replace window.prompt / confirm.
    models.ts, types.ts    Types for API responses.
    __tests__/             Unit tests (Vitest).
```

## Conventions

- **Money is integer paise everywhere.** Convert only at the edge with `rupeesToPaise` / `paiseToRupees`; these reject bad input instead of guessing.
- **Pages own their data.** A page calls `usePage(path)` (or `useApi` for several sources), renders `<Feedback />`, and runs mutations through `act.run(fn, successMessage)`, which refreshes the data on success.
- **No `window.prompt`/`confirm`/`alert`.** Ask with `useDialogs()`; dialogs validate, trap focus, close on Escape and return a Promise.
- **No `any`.** Add response shapes to `lib/models.ts`.
- **Pure logic goes in `lib/*.ts` with a test**; components stay thin.
- **Styling:** add classes to `globals.css` instead of inline `style={{}}`.

## Adding an admin page

1. Add the response type to `lib/models.ts`.
2. Create `features/admin/AdminThing.tsx` using `usePage`, `Panel`, `DataTable`, `useDialogs`.
3. Create `app/admin/thing/page.tsx` with `<PortalShell role="admin" section="thing"><AdminThing /></PortalShell>`.
4. Add the nav entry in `features/portal/PortalShell.tsx`.
