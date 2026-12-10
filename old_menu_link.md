# Menu Viejo links

Scope: only the collapsible **Menu Viejo** section (`#show_old_settings`) in
`src/app/modules/shared/components/menu/menu.component.html`, lines 1616–1744.
The separate `old-menu` component is out of scope and was not inventoried,
moved, or deleted.

Kinds used below:

- **Internal** — `routerLink` in this app.
- **Legacy (external)** — `[attr.href]="external_base_url + '/#/…'"`, where
  `external_base_url` is `RestService.getExternalAppUrl()`
  (`src/app/modules/shared/services/rest.service.ts:260`).

## Summary

| Item | Count |
|---|---|
| Menu Viejo links | 12 |
| Internal in Menu Viejo | 12 |
| Legacy external in Menu Viejo | 0 |
| Targets verified in routes | 12 / 12 |

Route check: 10 targets are in `src/app/app.routes.ts`; the 2 rentals targets
are in `src/app/modules/rentals/rentals-routing.module.ts` (`list-reservation`
at line 14, `calendar-stock` at line 19, under the `rentals` parent).

The whole section only renders for `USER` accounts, inside
`@if (!show_old_menu && rest.user?.type == 'USER')` at `menu.component.html:5`.

Important duplicate note: lines 1520–1595 of `menu.component.html` are inside
an HTML comment (`<!--li …` at line 1520 through `</li!-->` at line 1595).
Links found there are commented out, not active duplicates. The table below
marks them as such, because for 8 of the 12 links Menu Viejo is the only
active copy in the menu today.

## Where to put the links (suggestion)

| Candidate home | Where exactly | Reason | Verdict |
|---|---|---|---|
| Bottom collapsed sidebar section (current place) | Keep `#show_old_settings` at the end of the sidebar in `menu.component.html:1616` | Already working, permission guards intact, reachable for a few days, and removal is deleting one block | Recommended for a few days |
| Dedicated internal page `/menu-viejo` | New list page linked once from the sidebar bottom | Frees the sidebar during its rebuild and groups production, payroll, and rentals links in one place | Fallback if the sidebar must be clean now |
| Merge into natural main sections | Production, payroll, and rentals sections of the current menu | Many links already have a main-menu home, so no new page is needed | Long term only, after duplicates are verified active |
| Header button or user dropdown | `header.component.html` | Visible even when the sidebar is closed | Rejected: header and notification dropdown are already crowded |
| One link to the legacy root | Single `external_base_url + '/#/'` shortcut | Simplest temporary shortcut | Rejected: these 12 links are internal deep links and would be lost |

Chosen for now (per the approved plan): keep the current bottom collapsed
sidebar section. No link was moved and no target was rewritten in this pass.

## Inventory — where each link points and where it is now

Current location for every row: Menu Viejo (`#show_old_settings`) in
`src/app/modules/shared/components/menu/menu.component.html`, at the line shown.

| # | Label | Target | Kind | Where it is now | Permission guard | Route check | Duplicate elsewhere in `menu.component.html` |
|---|---|---|---|---|---|---|---|
| 1 | Areas de producción | `/list-production-area` | Internal | Menu Viejo, line 1632 | `add_items` (line 1630) | OK, `app.routes.ts` | Active internal, line 1305; commented internal, line 1521 |
| 2 | Articulos de producción | `/list-production-area-item` | Internal | Menu Viejo, line 1640 | `add_items` (line 1638) | OK, `app.routes.ts` | Commented internal only, line 1527 — Viejo is the only active copy |
| 3 | Producción | `/list-requisition` | Internal | Menu Viejo, line 1648 | `add_requisition \|\| global_requisition` (line 1646) | OK, `app.routes.ts` | Commented internal only (exact), line 1533 — Viejo is the only active exact copy; related legacy external subroutes `/list-requisition/requisition` and `/list-requisition/store` at lines 741, 751, 861, 871 |
| 4 | Checador | `/users-checking-clock` | Internal | Menu Viejo, line 1658 | `add_asistance` (line 1656) | OK, `app.routes.ts` | Commented internal only, line 1541 — Viejo is the only active copy |
| 5 | Lista Asistencia | `/users-attendance` | Internal | Menu Viejo, line 1668 | `view_asistance \|\| add_asistance` (line 1666) | OK, `app.routes.ts` | Commented internal only, line 1549 — Viejo is the only active copy |
| 6 | Validar Producción | `/validate-production` | Internal | Menu Viejo, line 1678 | `add_stock \|\| global_add_stock` (line 1676) | OK, `app.routes.ts` | Commented internal only, line 1557 — Viejo is the only active copy |
| 7 | Distribuir | `/list-shipping` | Internal | Menu Viejo, line 1688 | `send_shipping \|\| global_send_shipping` (line 1686) | OK, `app.routes.ts` | Active legacy external, lines 731 and 821; active internal, line 831; commented internal, line 1565 |
| 8 | Registro de Pago | `/save-production-payment` | Internal | Menu Viejo, line 1698 | `add_payroll` (line 1696) | OK, `app.routes.ts` | Commented internal only, line 1573 — Viejo is the only active copy |
| 9 | Nóminas | `/list-payroll` | Internal | Menu Viejo, line 1708 | `view_payroll \|\| add_payroll` (line 1706) | OK, `app.routes.ts` | Commented legacy external only, line 1581 — Viejo internal is the only active copy |
| 10 | Variables de pago | `/save-worklog-rules` | Internal | Menu Viejo, line 1718 | `add_payroll` (line 1716) | OK, `app.routes.ts` | Commented internal only, line 1589 — Viejo is the only active copy |
| 11 | Reservaciones | `/rentals/list-reservation` | Internal | Menu Viejo, line 1727 | None (visible to all `USER` accounts in the menu) | OK, `rentals-routing.module.ts:14` | Active internal, line 1597 |
| 12 | Inventario Por dias | `/rentals/calendar-stock` | Internal | Menu Viejo, line 1735 | None (visible to all `USER` accounts in the menu) | OK, `rentals-routing.module.ts:19` | Active internal, lines 581, 1132, 1605 |

## Removal checklist (when the temporary period ends)

- [ ] Confirm the end date or trigger for the temporary period. Still open.
- [ ] For rows 2, 3, 4, 5, 6, 8, 9, and 10, give the link a new active home first, because Menu Viejo is its only active copy today.
- [ ] Rows 1, 7, 11, and 12 already have other active copies, so they can be removed from Menu Viejo without losing access.
- [ ] Delete the whole `#show_old_settings` block (`menu.component.html`, lines 1616–1744) in one change.
- [ ] Rebuild with `npm run build` and click one production link and one rentals link with a permitted user.
