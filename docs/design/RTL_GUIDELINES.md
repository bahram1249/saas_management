# RTL Guidelines

## Document

- Default `<html lang="fa" dir="rtl">`; English `<html lang="en" dir="ltr">`.
- Locale comes from user preference/cookie and is applied server-side to avoid flashes.
- Theme and locale are independent.

## Layout

- Use CSS logical properties: `margin-inline-start`, Tailwind `ms-*`/`me-*`, `ps-*`/`pe-*`, `start-*`/`end-*`, `text-start`/`text-end`, `border-s`/`border-e`.
- Flex/grid order is direction-aware by default. Do not use `flex-row-reverse` to “fix” RTL.
- Sidebar sits inline-start (right in RTL). Chevrons in navigation point inline-end.
- Progress bars and steppers flow inline-start → inline-end; step numbers remain meaningful.

## Typography

- Vazirmatn for Persian; Inter fallback for Latin text. Both loaded locally or via a vetted font source.
- Persian line-height 1.75 body; headings tighter. Latin technical text uses mono.
- Avoid `letter-spacing` on Persian script.

## Mixed content

- Domains, IPs, CIDRs, URLs, paths (`/var/lib/...`), ports, image tags, env keys, tokens, versions, code, commands, logs, connection strings: `<bdi dir="ltr" class="font-mono">…</bdi>` or a dedicated `CodeValue` component, left-aligned even in RTL.
- Emails/phone numbers: LTR, but punctuation follows the sentence.
- Wrap long technical strings (`overflow-wrap:anywhere`) and provide copy actions.
- Use `bdi` around interpolated technical values inside Persian sentences to isolate direction.

## Icons & imagery

- Directional icons (arrows, chevrons, back/next, send) mirror in RTL.
- Non-directional icons (database, server, clock, play) do not mirror.
- Logos and screenshots do not mirror.

## Numbers, dates, currency

- Persian digits in prose/labels for fa; Latin digits for technical values (ports, versions, IPs).
- Jalali dates for fa with `Intl.DateTimeFormat('fa-IR-u-ca-persian')`; English locale uses Gregorian.
- Times displayed in user's timezone preference (default Asia/Tehran), stored UTC.
- Money stored in IRR rials; display in toman with explicit unit.

## Forms

- Labels right-aligned in RTL; inputs inherit direction.
- Email/password/domain/token inputs are LTR with `dir="ltr"` and `text-align:start` handled deliberately.
- Validation icons appear inline-end.

## Testing

- Check 360/768/1440 widths in fa and en.
- Check long domains, mixed Persian/Latin sentences, tables with numeric columns, breadcrumbs, dialogs, toasts.
- Screen-reader language: `lang` on technical spans where pronunciation differs (`lang="en"` for English values inside fa).
