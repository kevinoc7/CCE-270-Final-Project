# HolySpot

## Purpose
HolySpot helps BYU Provo students and faculty find parking lots that match their permit, see the latest user-reported lot fullness, and compare walking routes to a destination. Users can open Google Maps directions to their selected lot and get Google Maps walking directions from that lot to their destination.

## Inputs
- Parking permit type, selected from the categories shown on the supplied campus parking map.
- Current location, entered by the user or shared through browser location permission.
- Destination, entered as a place/address or selected by dropping a pin. This is optional.
- Clicking a lot while the current-location or destination field is active fills that field with the selected lot.
- Lot fullness report, submitted by a user as they arrive at a lot. Choose one: Lots of spaces, Some spaces, Nearly full, or Full.
- Supabase project URL and publishable key configured in `supabase-config.js` for shared reports.

## Calculations
- Determine which lots match the user's parking permit using the campus parking map's lot and permit information.
- If a destination is provided, request a walking route from each suggested lot to the destination using Google Maps walking directions. Use Google Maps' route distance and estimated walking duration; do not substitute straight-line distance or calculate a walking speed.
- Resolve numbered parking-lot destinations within BYU Provo. Use the same resolved destination for in-app walking routes and Google Maps directions links.
- Suggest permit-eligible lots ordered by Google Maps walking distance, shortest first. Show the latest fullness report as information for the user, not as a guarantee that a space is available.
- Use the user's current location as the origin for directions to the selected parking lot. Walking estimates to the destination start at the parking lot, not at the user's current location.
- Show all lots when no destination is provided; do not rank them by distance.

## Outputs
- A campus map based on `sources/byu parking.pdf`, with lot numbers and permit categories, and permit/time rules from `sources/parking rules.pdf`.
- For a selected lot, show its latest shared fullness report and when it was submitted. Show "No report" when none exists; show "Status unavailable" if the shared backend cannot be reached. Do not imply that a report guarantees current availability.
- When a destination is provided, show Google Maps walking distance in miles, or feet for distances below 1/4 mile, and estimated walking time in minutes.
- Distinguish permit categories, fullness reports, and recommended lots visually; include a text/icon legend so meaning does not depend on color alone.
- Show the pedestrian route on the map when available and provide a link to open the walking directions in Google Maps. Provide a separate Google Maps directions link from the user's current location to the selected lot.
- When a destination is entered, provide a direct Google Maps walking link from the current-location field to that destination, even if a different lot is selected.

## Look and feel
The opening screen shows the BYU campus parking map, permit selector, current-location input, and optional destination search/pin control. Use the supplied map as the reference for lot locations, lot numbers, and permit categories. Show lot fullness separately from permit colors: green for Lots of spaces, yellow for Some spaces, orange for Nearly full, and red for Full. A recommended-lot outline must remain visually distinct from both.

## Validation
- Reference route: Lot 56 at 250 E 800 N, Provo, UT 84604 to the Harold B. Lee Library (HBLL), 2060 Lee Lane, Provo, UT 84602. Google Maps walking directions are expected to report about 1/2 mile and 12 minutes; display the returned Google Maps distance and duration with units.
- Entering "Lot 23" as the destination resolves it to BYU in Provo, and the in-app route and Google Maps walking link use the same resolved location.
- With the current-location field active, clicking Lot 23 fills it with BYU Lot 23. Entering the Harold B. Lee Library as the destination opens direct walking directions from Lot 23 to the library. Clicking a lot while the destination field is active fills that field instead.
- Clicking the selected lot again clears the selection and its lot-specific details while keeping any entered current location and destination.
- With no destination entered, show all lots and do not rank them by distance.
- After a fullness report is submitted for a lot, show that selected status and its submission time for that lot. Lots without reports show "No report."
- Verify a report submitted in one browser is shown after searching from another browser, and that backend errors do not appear as "No report."

## Out of scope
Do not calculate routes or walking speed independently of Google Maps walking directions. Do not claim that a user-reported fullness status is a live or guaranteed count of available spaces. Users submit fullness reports themselves; automatic arrival detection is not required.

## Users
- BYU Provo students and faculty
- They know their parking permit and desired destination.
- They may provide their current location to get directions to a selected lot.
- They need help identifying permit-compatible lots, understanding recent fullness reports, and comparing walks to their destination.

## Screens
- The opening screen shows the campus parking map and asks for a permit type and current location. Destination entry is optional.
- When a destination is entered, show suggested permit-compatible lots ordered by Google Maps walking distance, shortest first. Without a destination, show all lots.
- Selecting a lot shows its fullness report, walking route details when a destination is available, and directions links to Google Maps. Clicking that lot again clears the selection.
- Provide a control for users to report a lot's fullness when they arrive.

## Platform and structure
- The platform will be a webapp

## Team workflow
- Kevin: created the Git Hub Repo
- Kobe:
- Pieter:
