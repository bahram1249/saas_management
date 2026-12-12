# ADR-0010: Persian-first localization with a lightweight typed dictionary

Status: Accepted
Date: 2026-12-12

## Context

Default UI is Persian/RTL; English is required through the same architecture. We need Jalali dates, Persian digits, mixed-direction technical values and no hardcoded strings. A heavy i18n framework with route prefixes is not required for a two-locale app.

## Decision

Use a shared `packages/localization` package with typed `fa`/`en` dictionaries, a locale preference stored in a cookie/profile, and `dir`/`lang` set from the resolved locale. Provide `formatNumber`, `formatDate` (Jalali for fa), `formatMoneyIrr` and mixed-direction helpers. Backend returns stable error codes; clients map codes to localized messages. Technical identifiers render LTR.

## Alternatives Considered

- next-intl with `[locale]` routes: viable, but adds routing complexity without SEO requirement for the portal.
- Hardcoded Persian strings: prohibited.
- Runtime machine translation: unacceptable for product quality.

## Consequences

Dictionaries must be kept in sync (typed keys). Locale-specific formatting is centralized. Server components resolve locale from cookie/profile; no translation in backend logic.

## Affected Components

`packages/localization`, both web apps, UI guidelines, API error codes.
