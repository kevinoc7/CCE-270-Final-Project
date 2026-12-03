"use strict";

const fullnessLabels = {
  lots: "Lots of spaces",
  some: "Some spaces",
  nearly: "Nearly full",
  full: "Full",
};
const reportStorageKey = "holyspot-fullness-reports";
const sourceData = window.HOLYSPOT_LOT_DATA;
const eligibilityApi = window.HolySpotEligibility;
const dailyReports = window.HolySpotDailyReports;
const permitSelect = document.querySelector("#permit");
const parkingDate = document.querySelector("#parking-date");
const seasonSelect = document.querySelector("#season");
const housingCheckbox = document.querySelector("#housing");
const checkEligibility = document.querySelector("#check-eligibility");
const eligibilityStatus = document.querySelector("#eligibility-status");
const lotStrip = document.querySelector(".lot-strip");
const detailsHeading = document.querySelector("#details-heading");
const permitDetail = document.querySelector("#permit-detail");
const walkingDistance = document.querySelector("#walking-distance");
const walkingTime = document.querySelector("#walking-time");
const selectedFullness = document.querySelector("#selected-fullness");
const reportDetail = document.querySelector("#report-detail");
const reportStatus = document.querySelector("#report-status");
const submitReport = document.querySelector("#submit-report");
const currentLocation = document.querySelector("#current-location");
const useLocation = document.querySelector("#use-location");
const locationStatus = document.querySelector("#location-status");
const destination = document.querySelector("#destination");
const destinationStatus = document.querySelector("#destination-status");
const dropPin = document.querySelector("#drop-pin");
const mapsApiKey = document.querySelector("#maps-api-key");
const enableMaps = document.querySelector("#enable-maps");
const campusMap = document.querySelector("#google-map");
const mapArtwork = document.querySelector("#map-artwork");
const mapHighlight = document.querySelector("#map-highlight");
const mapSelectionStatus = document.querySelector("#map-selection-status");
const routeStatus = document.querySelector("#route-status");
const lotDirections = document.querySelector("#lot-directions");
const walkingDirections = document.querySelector("#walking-directions");

let reports = loadReports();
let eligibleLots = [];
let selectedLot = null;
let routes = new Map();
let directionsService = null;
let directionsRenderer = null;
let map = null;
let geocoder = null;
let selectedMapMarker = null;
let mapMarkerRequest = 0;
let pinDropEnabled = false;
let routeRequestId = 0;

if (parkingDate) {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  parkingDate.value = local.toISOString().slice(0, 16);
}

function loadReports() {
  try {
    const saved = window.localStorage.getItem(reportStorageKey);
    if (!saved) return {};
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Saved fullness reports have an invalid format.");
    }

    const validReports = Object.fromEntries(
      Object.entries(parsed).filter(([, report]) =>
        report &&
        Object.prototype.hasOwnProperty.call(fullnessLabels, report.status) &&
        typeof report.submittedAt === "string" &&
        !Number.isNaN(Date.parse(report.submittedAt))
      ),
    );
    const currentReports = dailyReports.keepCurrentDayReports(validReports);
    if (Object.keys(currentReports).length !== Object.keys(validReports).length) {
      if (Object.keys(currentReports).length) {
        window.localStorage.setItem(reportStorageKey, JSON.stringify(currentReports));
      } else {
        window.localStorage.removeItem(reportStorageKey);
      }
    }
    return currentReports;
  } catch (error) {
    reportStatus.textContent = `Unable to load saved reports: ${error.message}`;
    return {};
  }
}

function getLotLabel(lot) {
  return lot.number === 45 ? "45BCD" : String(lot.number);
}

function getLotOrigin(lot) {
  return lot.address || `Parking Lot ${getLotLabel(lot)}, Brigham Young University, Provo, UT`;
}

function getReport(lot) {
  return reports[String(lot.number)];
}

function formatReportTime(isoDate) {
  return new Date(isoDate).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function setAnchor(anchor, url) {
  if (!url) {
    anchor.removeAttribute("href");
    anchor.setAttribute("aria-disabled", "true");
    anchor.classList.add("disabled-link");
    return;
  }
  anchor.href = url;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.removeAttribute("aria-disabled");
  anchor.classList.remove("disabled-link");
}

function mapsDirectionsUrl(origin, destinationValue, travelMode) {
  if (!origin || !destinationValue) return null;
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("origin", origin);
  url.searchParams.set("destination", destinationValue);
  if (travelMode) url.searchParams.set("travelmode", travelMode);
  return url.toString();
}

function updateDirectionsLinks() {
  if (!selectedLot) {
    setAnchor(lotDirections, null);
    setAnchor(walkingDirections, null);
    return;
  }

  setAnchor(
    lotDirections,
    mapsDirectionsUrl(currentLocation.value.trim(), getLotOrigin(selectedLot)),
  );
  setAnchor(
    walkingDirections,
    mapsDirectionsUrl(getLotOrigin(selectedLot), destination.value.trim(), "walking"),
  );
}

function formatDistance(meters) {
  const feet = meters * 3.28084;
  if (feet < 1320) return `${Math.round(feet)} ft`;
  return `${(meters / 1609.344).toFixed(1)} mi`;
}

function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  return minutes < 1 ? "Less than 1 min" : `${minutes} min`;
}

function fullnessText(report) {
  return report ? `● ${fullnessLabels[report.status]}` : "No report";
}

function renderLotCards() {
  const destinationEntered = Boolean(destination.value.trim());
  const shouldRank = destinationEntered && mapsReady() && routes.size > 0;
  const lots = [...eligibleLots];
  if (shouldRank) {
    lots.sort((first, second) => {
      const firstRoute = routes.get(first.number);
      const secondRoute = routes.get(second.number);
      if (firstRoute && !firstRoute.error && (!secondRoute || secondRoute.error)) return -1;
      if ((!firstRoute || firstRoute.error) && secondRoute && !secondRoute.error) return 1;
      return (firstRoute?.durationSeconds ?? Infinity) - (secondRoute?.durationSeconds ?? Infinity);
    });
  }

  lotStrip.replaceChildren();
  if (!lots.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = permitSelect.value
      ? "No source-backed lots match this permit and time."
      : "Choose a permit and select “Check eligible lots” to see matching parking.";
    lotStrip.appendChild(empty);
    return;
  }

  const successfulRoutes = lots.filter((lot) => {
    const route = routes.get(lot.number);
    return route && !route.error;
  });
  const recommendedLot = shouldRank && successfulRoutes.length ? successfulRoutes[0] : null;

  lots.forEach((lot) => {
    const button = document.createElement("button");
    const report = getReport(lot);
    const route = routes.get(lot.number);
    const isRecommended = recommendedLot && lot.number === recommendedLot.number;
    const reportTime = report ? document.createElement("span") : null;
    button.type = "button";
    button.className = `lot-card${isRecommended ? " recommended" : ""}${selectedLot?.number === lot.number ? " active" : ""}`;
    button.setAttribute("aria-pressed", String(selectedLot?.number === lot.number));

    const number = document.createElement("span");
    number.className = "lot-number";
    number.textContent = `Lot ${getLotLabel(lot)}`;
    button.dataset.lot = String(lot.number);

    const fullness = document.createElement("span");
    fullness.className = `lot-status${report ? ` fullness-${report.status}` : ""}`;
    fullness.textContent = fullnessText(report);

    if (reportTime) {
      reportTime.className = "report-time";
      reportTime.textContent = `Last reported: ${formatReportTime(report.submittedAt)}`;
    }

    const summary = document.createElement("span");
    summary.className = "recommendation";
    if (isRecommended) {
      summary.textContent = "Recommended: shortest Google Maps walk";
    } else if (route && !route.error) {
      summary.textContent = `${formatDistance(route.distanceMeters)} · ${formatDuration(route.durationSeconds)} walk`;
    } else if (destinationEntered && route?.error) {
      summary.textContent = "Google Maps route unavailable";
    } else if (destinationEntered && mapsReady()) {
      summary.textContent = "Finding Google Maps walking route…";
    } else {
      summary.textContent = lot.special.length ? lot.special.join(", ") : "Permit eligible";
    }

    button.append(number, fullness);
    if (reportTime) button.appendChild(reportTime);
    button.appendChild(summary);
    button.addEventListener("click", () => selectLot(lot));
    lotStrip.appendChild(button);
  });
}

function renderSelectedLot() {
  if (!selectedLot) {
    detailsHeading.textContent = "Select a lot";
    permitDetail.textContent = "Not calculated";
    walkingDistance.textContent = "Not available";
    walkingTime.textContent = "Not available";
    reportDetail.textContent = "No report";
    selectedFullness.className = "status-pill";
    selectedFullness.textContent = "No report";
    setAnchor(lotDirections, null);
    setAnchor(walkingDirections, null);
    if (directionsRenderer) directionsRenderer.set("directions", null);
    updateMapHighlight(null);
    return;
  }

  const route = routes.get(selectedLot.number);
  const report = getReport(selectedLot);
  detailsHeading.textContent = `Lot ${getLotLabel(selectedLot)}`;
  permitDetail.textContent = selectedLot.areas.join(", ").toUpperCase();
  walkingDistance.textContent = route && !route.error ? formatDistance(route.distanceMeters) : "Not available";
  walkingTime.textContent = route && !route.error ? formatDuration(route.durationSeconds) : "Not available";
  reportDetail.textContent = report ? `${fullnessLabels[report.status]} — ${formatReportTime(report.submittedAt)}` : "No report";
  selectedFullness.className = `status-pill${report ? ` fullness-${report.status}` : ""}`;
  selectedFullness.textContent = fullnessText(report);
  updateDirectionsLinks();
  updateMapHighlight(selectedLot);

  if (directionsRenderer) {
    directionsRenderer.setDirections(route && !route.error ? route.directions : null);
  }
}

function selectLot(lot) {
  selectedLot = lot;
  renderSelectedLot();
  renderLotCards();
  lotStrip.querySelector(`[data-lot="${lot.number}"]`)?.focus();
}

function updateMapHighlight(lot) {
  if (!lot) {
    mapHighlight.hidden = true;
    mapSelectionStatus.textContent = "Select a lot to highlight its location on the campus map.";
    mapMarkerRequest += 1;
    if (selectedMapMarker) selectedMapMarker.setMap(null);
    selectedMapMarker = null;
    return;
  }

  const position = sourceData.mapLocations[String(lot.number)];
  if (position) {
    mapHighlight.hidden = false;
    mapHighlight.textContent = `Lot ${getLotLabel(lot)}`;
    mapHighlight.style.left = `${position.x}%`;
    mapHighlight.style.top = `${position.y}%`;
    mapSelectionStatus.textContent = `Selected: Lot ${getLotLabel(lot)}. Highlighted on the source campus map.`;
    const mapViewport = mapArtwork.parentElement;
    const markerTop = (mapArtwork.offsetHeight * position.y) / 100;
    const markerInView = markerTop - mapViewport.scrollTop;
    if (markerInView < 0 || markerInView > mapViewport.clientHeight) {
      mapViewport.scrollTop = Math.max(0, markerTop - mapViewport.clientHeight / 2);
    }
  } else {
    mapHighlight.hidden = true;
    mapSelectionStatus.textContent = `Lot ${getLotLabel(lot)} has no separate numbered location on the source map.`;
  }

  if (map && geocoder) {
    const requestId = ++mapMarkerRequest;
    geocoder.geocode({ address: getLotOrigin(lot) }, (results, status) => {
      if (requestId !== mapMarkerRequest || selectedLot?.number !== lot.number) return;
      if (status !== "OK" || !results?.[0]?.geometry?.location) {
        mapSelectionStatus.textContent += " Google Maps could not locate this lot.";
        return;
      }
      if (!selectedMapMarker) {
        selectedMapMarker = new window.google.maps.Marker({ map, title: `Lot ${getLotLabel(lot)}` });
      }
      selectedMapMarker.setPosition(results[0].geometry.location);
      selectedMapMarker.setTitle(`Lot ${getLotLabel(lot)}`);
      map.panTo(results[0].geometry.location);
    });
  }
}

function mapsReady() {
  return Boolean(window.google?.maps && directionsService);
}

function updateRouteStatus(message) {
  const paragraph = routeStatus.querySelector("p");
  paragraph.textContent = message;
}

function clearEligibility(message) {
  eligibleLots = [];
  routes = new Map();
  selectedLot = null;
  routeRequestId += 1;
  eligibilityStatus.textContent = message;
  updateRouteStatus("Select a valid permit and date to see lot suggestions.");
  renderLotCards();
  renderSelectedLot();
}

function renderEligibility() {
  const permit = permitSelect.value;
  if (!permit) {
    clearEligibility("Select a permit and date to check eligibility.");
    return;
  }

  const date = parkingDate.value ? new Date(parkingDate.value) : new Date();
  if (Number.isNaN(date.getTime())) {
    clearEligibility("Enter a valid parking date and time.");
    return;
  }

  const result = eligibilityApi.getEligibility(sourceData, {
    permit,
    date,
    season: seasonSelect.value,
    onCampusHousing: housingCheckbox.checked,
  });
  eligibleLots = result.eligible;
  routes = new Map();
  if (!eligibleLots.some((lot) => lot.number === selectedLot?.number)) {
    selectedLot = null;
  }

  eligibilityStatus.textContent =
    `${result.eligible.length} eligible lot${result.eligible.length === 1 ? "" : "s"} for ${permit}. Ambiguous lots and sign-controlled stalls are excluded.`;
  renderLotCards();
  renderSelectedLot();
  routeEligibleLots();
}

function getWalkingRoute(lot, destinationValue) {
  return new Promise((resolve) => {
    try {
      directionsService.route(
        {
          origin: getLotOrigin(lot),
          destination: destinationValue,
          travelMode: window.google.maps.TravelMode.WALKING,
        },
        (directions, status) => {
          const leg = directions?.routes?.[0]?.legs?.[0];
          if (status !== "OK" || !leg) {
            resolve({ error: `Google Maps returned ${status || "no walking route"}.` });
            return;
          }
          if (
            typeof leg.distance?.value !== "number" ||
            typeof leg.duration?.value !== "number" ||
            !Number.isFinite(leg.distance.value) ||
            !Number.isFinite(leg.duration.value) ||
            leg.distance.value < 0 ||
            leg.duration.value < 0
          ) {
            resolve({ error: "Google Maps returned no usable walking distance or duration." });
            return;
          }
          resolve({
            directions,
            distanceMeters: leg.distance.value,
            durationSeconds: leg.duration.value,
          });
        },
      );
    } catch (error) {
      resolve({ error: `Google Maps request failed: ${error.message}` });
    }
  });
}

async function routeEligibleLots() {
  const destinationValue = destination.value.trim();
  const requestId = ++routeRequestId;
  routes = new Map();
  if (directionsRenderer) directionsRenderer.set("directions", null);

  if (!destinationValue) {
    updateRouteStatus("No destination entered. Showing all eligible lots without a walking-time ranking.");
    renderLotCards();
    renderSelectedLot();
    return;
  }
  if (!eligibleLots.length) {
    updateRouteStatus("No eligible lots are available to route.");
    return;
  }
  if (!mapsReady()) {
    updateRouteStatus("Google Maps is not enabled. Add a browser API key in Google Maps setup to request walking routes.");
    renderLotCards();
    renderSelectedLot();
    return;
  }

  updateRouteStatus("Requesting Google Maps walking directions for eligible lots…");
  renderLotCards();
  const results = await Promise.all(
    eligibleLots.map(async (lot) => [lot.number, await getWalkingRoute(lot, destinationValue)]),
  );
  if (requestId !== routeRequestId) return;

  routes = new Map(results);
  const foundRoutes = [...routes.values()].filter((route) => !route.error).length;
  renderLotCards();
  renderSelectedLot();
  updateRouteStatus(
    foundRoutes
      ? `Google Maps returned walking routes for ${foundRoutes} of ${eligibleLots.length} eligible lots. Results are ordered by Google's estimated walking duration; unavailable routes are not estimated.`
      : "Google Maps could not find a walking route for these lots and destination. No distance or time was estimated.",
  );
}

function initializeGoogleMaps() {
  const mapsApi = window.google?.maps;
  if (!mapsApi?.DirectionsService || !mapsApi?.DirectionsRenderer || !mapsApi?.Map) {
    destinationStatus.textContent = "Google Maps loaded without the required map and directions services. Check the API key and enabled services.";
    return;
  }

  directionsService = new mapsApi.DirectionsService();
  directionsRenderer = new mapsApi.DirectionsRenderer({ suppressMarkers: false });
  map = new mapsApi.Map(campusMap, {
    center: { lat: 40.2518, lng: -111.6493 },
    zoom: 15,
    mapTypeControl: false,
    streetViewControl: false,
  });
  geocoder = new mapsApi.Geocoder();
  directionsRenderer.setMap(map);
  campusMap.hidden = false;
  mapArtwork.hidden = true;
  if (selectedLot) updateMapHighlight(selectedLot);
  map.addListener("click", (event) => {
    if (!pinDropEnabled || !event.latLng) return;
    const point = event.latLng.toUrlValue(6);
    destination.value = point;
    pinDropEnabled = false;
    destinationStatus.textContent = `Destination pin set at coordinates ${point}.`;
    routeEligibleLots();
  });

  destinationStatus.textContent = "Google Maps is ready. Click the map after selecting the destination-pin control to drop a pin.";
  if (destination.value.trim() && eligibleLots.length) routeEligibleLots();
}

function enableGoogleMaps() {
  const key = mapsApiKey.value.trim();
  if (!key) {
    destinationStatus.textContent = "Enter a Google Maps browser API key to enable routes and map pins.";
    return;
  }
  if (window.google?.maps) {
    destinationStatus.textContent = "Google Maps is already enabled.";
    return;
  }
  if (document.querySelector("#google-maps-loader")) {
    destinationStatus.textContent = "Google Maps is still loading.";
    return;
  }

  destinationStatus.textContent = "Loading Google Maps…";
  window.holySpotMapsReady = initializeGoogleMaps;
  window.gm_authFailure = () => {
    destinationStatus.textContent = "Google Maps rejected the API key. Check its restrictions and enabled services.";
  };
  const script = document.createElement("script");
  script.id = "google-maps-loader";
  script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=holySpotMapsReady`;
  script.async = true;
  script.onerror = () => {
    destinationStatus.textContent = "Google Maps could not be loaded. Check your connection and API key.";
  };
  document.head.appendChild(script);
  window.setTimeout(() => {
    if (!mapsReady() && destinationStatus.textContent === "Loading Google Maps…") {
      destinationStatus.textContent = "Google Maps did not initialize. Check the key, API restrictions, and billing setup.";
    }
  }, 15000);
}

function saveReport() {
  if (!selectedLot) {
    reportStatus.textContent = "Select an eligible lot before submitting a report.";
    return;
  }
  const checked = document.querySelector('input[name="fullness"]:checked');
  if (!checked) {
    reportStatus.textContent = "Choose one fullness status before submitting.";
    return;
  }

  const nextReports = {
    ...reports,
    [String(selectedLot.number)]: {
      status: checked.value,
      submittedAt: new Date().toISOString(),
      reportDate: dailyReports.localDateKey(new Date()),
    },
  };
  try {
    window.localStorage.setItem(reportStorageKey, JSON.stringify(nextReports));
  } catch (error) {
    reportStatus.textContent = `Unable to save this report in this browser: ${error.message}`;
    return;
  }

  reports = nextReports;
  reportStatus.textContent = "Report saved in this browser. It is user-submitted, not a live availability guarantee.";
  renderSelectedLot();
  renderLotCards();
}

checkEligibility.addEventListener("click", renderEligibility);
submitReport.addEventListener("click", saveReport);
enableMaps.addEventListener("click", enableGoogleMaps);
destination.addEventListener("change", () => {
  if (eligibleLots.length) routeEligibleLots();
  updateDirectionsLinks();
});
currentLocation.addEventListener("input", updateDirectionsLinks);

useLocation.addEventListener("click", () => {
  if (!navigator.geolocation) {
    locationStatus.textContent = "This browser does not support location sharing. Enter an address instead.";
    return;
  }

  locationStatus.textContent = "Requesting location permission…";
  navigator.geolocation.getCurrentPosition(
    (position) => {
      currentLocation.value = `${position.coords.latitude}, ${position.coords.longitude}`;
      locationStatus.textContent = "Current location added. Use Directions to lot to open Google Maps.";
      updateDirectionsLinks();
    },
    (error) => {
      locationStatus.textContent = `Unable to get your location: ${error.message} Enter an address instead.`;
    },
    { enableHighAccuracy: true, timeout: 10000 },
  );
});

dropPin.addEventListener("click", () => {
  if (!mapsReady()) {
    destinationStatus.textContent = "Enable Google Maps before dropping a destination pin. You can also enter a place or address.";
    return;
  }
  pinDropEnabled = true;
  destinationStatus.textContent = "Click the map to set the destination pin.";
});

if (sourceData) {
  const sourceBadge = document.querySelector(".map-toolbar .placeholder-badge");
  sourceBadge.textContent = "Lot locations from source map";
}

function resetReportsAtMidnight() {
  reports = {};
  try {
    window.localStorage.removeItem(reportStorageKey);
    reportStatus.textContent = "Daily fullness reports cleared at 12:00 AM local time. Lots show “No report” until updated.";
  } catch (error) {
    reportStatus.textContent = `Reports expired at midnight but could not be cleared from this browser: ${error.message}`;
  }
  renderLotCards();
  renderSelectedLot();
  window.setTimeout(resetReportsAtMidnight, dailyReports.millisecondsUntilMidnight());
}

window.setTimeout(resetReportsAtMidnight, dailyReports.millisecondsUntilMidnight());
window.addEventListener("storage", (event) => {
  if (event.key !== reportStorageKey) return;
  reports = loadReports();
  renderLotCards();
  renderSelectedLot();
});
