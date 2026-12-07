# HolySpot

HolySpot is a BYU Provo parking guide. Choose a parking permit and time to see eligible lots, check user-reported fullness, and find walking directions from a lot to a destination.

## Screenshots

Choose a permit and check which lots are eligible:

![HolySpot permit search with eligible lots on the campus map](screenshots/02-eligible-lots.png)

Select a lot to view its permit details, report status, and directions:

![HolySpot selected-lot details and fullness reporting controls](screenshots/03-lot-details.png)

## Requirements

- A modern browser with JavaScript enabled.
- Python 3 or the VS Code **Live Server** extension to serve the files locally.
- No npm packages, build tools, or package installation are required.
- Internet access is needed for shared Supabase fullness reports, Google Maps features, and external directions.

Google Maps is optional. Its browser API key enables the in-app Google map, geocoding, walking estimates, and route-based lot ranking. Without a key, the campus map and Google Maps directions links are still available.

## Run locally

From the project root, start a local web server:

```powershell
py -m http.server 8000
```

If the `py` launcher is unavailable, use:

```powershell
python -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) in your browser. Keep the server running while using the app; press **Ctrl+C** in the terminal to stop it. Serving the project from its root keeps the map, scripts, and source documents available at their expected relative paths.

Alternatively, open the project folder in VS Code, install the **Live Server** extension if needed, right-click `index.html`, and choose **Open with Live Server**.

## How to use

1. Select your permit, date and time, enforcement period, and housing status, then choose **Check eligible lots**.
2. Optionally enter your current location, use the browser's location control, or enter the lot you are currently at. Add a destination if you want walking directions. With Google Maps enabled, you can also set locations with map pins.
3. Review the eligible-lot list and campus map. A lot with no report is labeled **No report** (availability unknown); lots reported **Full** are excluded. When Google Maps routing is enabled, the app ranks eligible lots by walking duration and shows the closest three on the map.
4. Select a lot to view its permit area, lot type, privileges, and latest report. Use the directions links to open Google Maps.
5. To share a fullness update, select a lot, choose **Lots of spaces**, **Some spaces**, **Nearly full**, or **Full**, and submit the report. Reports are user-submitted estimates, not live or guaranteed space counts.

## Services and configuration

- **Core app:** `index.html`, `styles.css`, and the plain JavaScript files (`script.js`, `lot-data.js`, `eligibility.js`, and `daily-reports.js`). Permit and lot information is based on the source campus map and parking rules in `sources/`.
- **Supabase:** Shared fullness reports use the Supabase REST API. The project URL and publishable key are configured in `supabase-config.js`; the database table and access policies are defined in `supabase-schema.sql`. To use a different Supabase project, create the table by running that SQL in the Supabase SQL Editor, then update the URL and publishable key in the config. Never put a Supabase secret or service-role key in browser code.
- **Google Maps:** To enable in-app map pins and walking estimates, create a browser API key, restrict it to the app's origin, and enable the Maps JavaScript API, Directions service, and Geocoding API. Open **Google Maps setup** in the app, enter the key, and select **Enable Google Maps**. The app does not save the key. Google Maps direction links can be opened without configuring an API key.

The supplied campus map image and reference PDFs are in `sources/`; the app links to the source parking map from its map toolbar.
