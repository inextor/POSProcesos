    Port the legacy component <LegacyName> from ~/Projects/POS
    (legacy files: src/app/pages/<legacy-kebab>/<legacy-kebab>.component.ts + .html (+ .css if behavior-relevant))
    to /home/nextor/Projects/POSProcesos as <NewName> (new files: src/app/pages/<new-kebab>/).

    Source of truth: the legacy code. Where the two repos disagree, legacy wins.

    Requirements:
    1. Rewrite as a standalone Angular 20 zone-based component per docs/CONVENTIONS.md
       (plain properties, no signals) and docs/html_conventions.md (@if/@for,
       one tag per line, button/anchor rules, no function calls in templates).
    2. Data layer: per-component this.rest.initRestSimple('<table>', [...]) for each
       endpoint the legacy component uses (<endpoint list, e.g. category, category_tree>).
       Do NOT register tables in RestService. Port any missing interfaces to
       src/app/modules/shared/RestModels/ + re-export + GetEmpty factory.
       Verify new/legacy model differences against the backend schema.php; legacy wins.
    3. Naming: snake_case, arrays end in _array; functions camelCase.
    4. Page flow: single forkJoin in ngOnInit (merge paramMap/queryParamMap observer
       with all static datasets via of(...) short-circuit); query params for filter/sort/page.
    5. Routes in src/app/app.routes.ts: <route list, e.g. list-foo, add-foo/:type,
       edit-foo/:id> with authGuard, mirroring legacy paths unless they violate conventions.
    6. Menu: in src/app/modules/shared/components/menu/menu.component.html (and old-menu
       if it references the component), replace any
       [attr.href]="external_base_url + '/#/<legacy-path>'" with internal
       routerLink="/<new-path>" + routerLinkActive. Keep the same permission guard
       (*@if (rest.user_permission.<perm>)*). Afterward grep the repo for remaining
       external links to <legacy-paths> — there must be none.
    7. Confirm destructive actions with ConfirmationService; showSuccess/showError via rest.
    8. Validate: npm run build, manual check of every route + menu entry, re-check
       docs/html_conventions.md after touching HTML.
