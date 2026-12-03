# HolySpot Implementation Stages

Use the [campus parking map](<./sources/byu parking.pdf>) to identify numbered lots and their mapped areas. Use the [parking rules](<./sources/parking rules.pdf>) to define which permit privileges are valid in those areas and when restrictions apply.

## Stage 1 — Static page mockup

Lay out the campus map, permit selector, current-location control, optional destination search or pin, sample lot details, fullness legend, and report control. Use clearly marked sample data; do not calculate eligibility or routes yet.

**Check before moving on**
- The map and controls are understandable at desktop and mobile sizes.
- Sample lot details are visibly placeholders.
- Permit, fullness, and recommendation indicators have distinct meanings and a text/icon legend.

## Stage 2 — Source-backed lot and permit data

Build and review a table for every numbered lot with its map area/designation and special stall type. Keep map area codes separate from permit privileges. The map legend includes student (`y`), graduate (`g`), faculty/staff (`a`), Helaman (`c`), Heritage (`b`), restricted (`r`), plus visitor, timed, unpaid, Wyview, Wymount, Riviera, and EV areas.

Use the rules to encode permit-to-area compatibility, including A (A/C/G/Y/U), G (G/Y/U), Y (Y/U), B/C/D (matching area and U), and the specific rules for AA, O, PC, U, V, X, YM, YV, EV, motorcycle, service, disability, and CFSL privileges.

**Check before moving on**
- Audit every lot number and mapped designation against the map.
- Audit every permit rule against the regulations; flag ambiguous or unmapped lots instead of guessing.
- Preserve special-area and stall designations, such as visitor, timed, EV, restricted, and motorcycle parking.

## Stage 3 — Permit and time eligibility

Filter lots by the user's permit privilege, mapped lot area, date/season, current time, and documented exceptions. Keep this deterministic and testable without route calls.

Important rules to model include:
- General overnight parking is prohibited from 1:00 AM to 5:00 AM, with stated BYU-vehicle and on-campus-housing exceptions. B/C/D housing overnight access is restricted to the matching area and lot 45BCD.
- A, G, U, V, Y, and EV privileges also have 1:00 AM–5:00 AM restrictions in their specific rules.
- CFSL stalls allow 20 minutes. Timed-stall limits and enforcement hours depend on posted signs; the rules PDF does not give a time limit for every individual stall.
- During academic breaks and spring/summer, student access includes G/Y/U and certain A lots, excluding lots 1–17, 27, 28, 32, 38, 39, and 50. Lot 37 has a spring/summer enforcement exception.
- Lot 29 is identified for overnight vehicle storage when needed; treat it as a specific exception, not general overnight permission.

**Check before moving on**
- With a fixed clock and season, verify allowed and disallowed results for representative permits and lots.
- Test the overnight boundary, housing exceptions, visitor restrictions, CFSL limit, and seasonal exceptions.
- Missing or uncertain sign-specific restrictions must not be treated as permission to park.

## Stage 4 — Google Maps routes and ranking

For eligible lots and a provided destination, request Google Maps walking directions and order suggestions by Google's returned walking distance, shortest first. Keep directions from the user's current location to a selected lot separate from the walk from that lot to the destination.

The page's Google Maps setup accepts a browser API key for the current page; restrict the key to the deployed site and enable the required Google Maps APIs. Route requests use lot addresses where supplied and otherwise ask Google Maps to resolve the mapped lot number. Keep Google-returned distance and duration values; if Maps or a route is unavailable, state that explicitly instead of estimating.

**Check before moving on**
- For lot 56 to the Harold B. Lee Library, compare the returned distance (about 1/2 mile) and duration (about 12 minutes) with the reference case in `spec.md`; display the actual returned values with units.
- Test route failures and verify no straight-line distance or locally calculated walking speed is substituted.
- With no destination, show eligible lots without a distance ranking.

## Stage 5 — User fullness reports

Allow users to submit Lots of spaces, Some spaces, Nearly full, or Full for a lot. Store reports in Supabase so later searches from other browsers can show the latest status and submission time. Configure the project URL and publishable/anon key in [supabase-config.js](./supabase-config.js), and run [supabase-schema.sql](./supabase-schema.sql) in the Supabase SQL editor. Never put a Supabase `service_role` key in this browser app.

**Check before moving on**
- Verify every status can be submitted and remains visible after reload and from a separate browser.
- Lots without reports show “No report”; if the backend cannot be reached, show that report status is unavailable.
- The display does not present user reports as live or guaranteed availability.

## Stage 6 — Integrated acceptance and usability

Test the complete flow, including accessibility, small screens, location-permission denial, missing or ambiguous source data, seasonal/time-rule boundaries, and Google Maps errors.

**Check before release**
- Run all validation cases in `spec.md`.
- Distinguish permit eligibility, fullness, and recommended lots visually and with text/icons.
- Distances use miles, or feet below 1/4 mile; durations use minutes.
- No unsupported lot permission or stall time limit is displayed as fact.
