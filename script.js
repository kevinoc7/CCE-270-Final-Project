"use strict";

const fullnessLabels = {
  lots: "Lots of spaces",
  some: "Some spaces",
  nearly: "Nearly full",
  full: "Full",
};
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
const lotTypeDetail = document.querySelector("#lot-type-detail");
const requiredPermitsDetail = document.querySelector("#required-permits-detail");
const walkingDistance = document.querySelector("#walking-distance");
const walkingTime = document.querySelector("#walking-time");
const selectedFullness = document.querySelector("#selected-fullness");
const reportDetail = document.querySelector("#report-detail");
const reportStatus = document.querySelector("#report-status");
const submitReport = document.querySelector("#submit-report");
const currentLocation = document.querySelector("#current-location");
const useLocation = document.querySelector("#use-location");
const dropCurrentPin = document.querySelector("#drop-current-pin");
const locationStatus = document.querySelector("#location-status");
const currentLotInput = document.querySelector("#current-lot");
const currentLotButton = document.querySelector("#set-current-lot");
const currentLotStatus = document.querySelector("#current-lot-status");
const destination = document.querySelector("#destination");
const destinationStatus = document.querySelector("#destination-status");
const dropPin = document.querySelector("#drop-pin");
const mapsApiKey = document.querySelector("#maps-api-key");
const enableMaps = document.querySelector("#enable-maps");
const campusMap = document.querySelector("#google-map");
const mapArtwork = document.querySelector("#map-artwork");
const lotMapPins = document.querySelector("#lot-map-pins");
const lotPinStatus = document.querySelector("#lot-pin-status");
const mapHighlight = document.querySelector("#map-highlight");
const mapSelectionStatus = document.querySelector("#map-selection-status");
const showLotMapButton = document.querySelector("#show-lot-map");
const showGoogleMapButton = document.querySelector("#show-google-map");
const routeStatus = document.querySelector("#route-status");
const directDirections = document.querySelector("#direct-directions");
const lotDirections = document.querySelector("#lot-directions");
const walkingDirections = document.querySelector("#walking-directions");

let reports = {};
let reportsAvailable = false;
let eligibleLots = [];
let selectedLot = null;
let routes = new Map();
let directionsService = null;
let directionsRenderer = null;
let map = null;
let geocoder = null;
let selectedMapMarker = null;
let currentLocationMarker = null;
let destinationMarker = null;
let mapMarkerRequest = 0;
let pinDropMode = null;
let routeRequestId = 0;
let reportRequestId = 0;
let resolvedDestination = null;

if (parkingDate) {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  parkingDate.value = local.toISOString().slice(0, 16);
}

function getSupabaseSettings() {
  const config = window.HOLYSPOT_SUPABASE_CONFIG || {};
  if (!config.url || !config.anonKey) {
    throw new Error("Set the Supabase project URL and publishable key in supabase-config.js.");
  }

  let projectUrl;
  try {
    projectUrl = new URL(config.url);
  } catch {
    throw new Error("The Supabase project URL in supabase-config.js is invalid.");
  }
  if (projectUrl.protocol !== "https:" && projectUrl.protocol !== "http:") {
    throw new Error("The Supabase project URL must use HTTP or HTTPS.");
  }

  return { projectUrl: projectUrl.origin, anonKey: config.anonKey };
}

async function requestSupabaseReports(method, query, body) {
  const { projectUrl, anonKey } = getSupabaseSettings();
  const endpoint = new URL("/rest/v1/lot_reports", projectUrl);
  Object.entries(query).forEach(([key, value]) => endpoint.searchParams.set(key, value));

  const headers = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    Accept: "application/json",
  };
  if (body) {
    headers["Content-Type"] = "application/json";
    headers.Prefer = "return=representation";
  }

  const response = await fetch(endpoint, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Supabase request failed (HTTP status ${response.status})${detail ? `: ${detail}` : "."}`,
    );
  }

  const reportsResponse = await response.json();
  if (!Array.isArray(reportsResponse)) {
    throw new Error("Supabase returned an invalid fullness report response.");
  }
  return reportsResponse;
}

function parseReportRecord(record) {
  if (
    !record ||
    !Number.isInteger(record.lot_number) ||
    !Object.prototype.hasOwnProperty.call(fullnessLabels, record.status) ||
    typeof record.submitted_at !== "string" ||
    Number.isNaN(Date.parse(record.submitted_at)) ||
    typeof record.report_date !== "string"
  ) {
    throw new Error("Supabase returned a fullness report with an invalid format.");
  }
  return {
    lotNumber: record.lot_number,
    status: record.status,
    submittedAt: record.submitted_at,
    reportDate: record.report_date,
  };
}

async function loadReports() {
  const today = dailyReports.localDateKey(new Date());
  const rows = await requestSupabaseReports("GET", {
    select: "lot_number,status,submitted_at,report_date",
    report_date: `eq.${today}`,
    order: "submitted_at.desc",
  });
  const currentReports = {};
  rows.forEach((row) => {
    const report = parseReportRecord(row);
    const key = String(report.lotNumber);
    if (!currentReports[key] && report.reportDate === today) {
      currentReports[key] = report;
    }
  });
  return dailyReports.keepCurrentDayReports(currentReports);
}

async function refreshReports() {
  const requestId = ++reportRequestId;
  reportsAvailable = false;
  reportStatus.textContent = "Refreshing shared fullness reports…";
  renderLotMapPins();
  renderLotCards();
  renderSelectedLot();

  try {
    const latestReports = await loadReports();
    if (requestId !== reportRequestId) return false;
    reports = latestReports;
    reportsAvailable = true;
    reportStatus.textContent = "Shared fullness reports are up to date.";
  } catch (error) {
    if (requestId !== reportRequestId) return false;
    reports = {};
    reportsAvailable = false;
    reportStatus.textContent = `Unable to load shared fullness reports: ${error.message}`;
  }

  renderLotMapPins();
  renderLotCards();
  renderSelectedLot();
  return reportsAvailable;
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
  if (!destinationValue) return null;
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  if (origin) url.searchParams.set("origin", origin);
  url.searchParams.set("destination", destinationValue);
  if (travelMode) url.searchParams.set("travelmode", travelMode);
  return url.toString();
}

function getDestinationSearch(destinationValue) {
  const lotMatch = destinationValue.match(
    /^(?:(?:byu|brigham young university)\s+)?(?:parking\s+)?lot\s*#?\s*(\d+)(?:,\s*brigham young university,\s*provo,\s*(?:ut|utah))?$/i,
  );
  if (lotMatch) {
    return {
      address: `Parking Lot ${lotMatch[1]}, Brigham Young University, Provo, Utah`,
      isCampusLot: true,
      lotNumber: lotMatch[1],
    };
  }
  return { address: destinationValue, isCampusLot: false };
}

function resolveDestination(destinationValue) {
  const search = getDestinationSearch(destinationValue);
  return new Promise((resolve, reject) => {
    try {
      geocoder.geocode(
        {
          address: search.address,
          ...(search.isCampusLot ? { region: "us" } : {}),
        },
        (results, status) => {
          const isProvoUtah = (candidate) =>
            /\bprovo\b/i.test(candidate.formatted_address || "") &&
            /\b(?:ut|utah)\b/i.test(candidate.formatted_address || "");
          const result = search.isCampusLot
            ? results?.find((candidate) => {
                const isNumberedLot = new RegExp(
                  `\\blot\\s*#?\\s*${search.lotNumber}\\b`,
                  "i",
                ).test(candidate.formatted_address || "");
                return isNumberedLot && isProvoUtah(candidate);
              })
            : results?.[0];
          const location = result?.geometry?.location;
          if (status !== "OK" || !location) {
            const message = search.isCampusLot
              ? `Google Maps could not verify BYU Lot ${search.lotNumber} in Provo, Utah. Use a street address or drop a destination pin instead.`
              : `Google Maps could not resolve “${destinationValue}”. Check the destination and try again.`;
            reject(new Error(message));
            return;
          }
          resolve({ location, urlValue: location.toUrlValue(8) });
        },
      );
    } catch (error) {
      reject(error);
    }
  });
}

function updateDirectionsLinks() {
  const destinationValue = destination.value.trim();
  let resolvedValue = null;
  if (resolvedDestination?.query === destinationValue) {
    resolvedValue = resolvedDestination.urlValue;
  } else if (!mapsReady()) {
    resolvedValue = getDestinationSearch(destinationValue).address;
  }
  setAnchor(
    directDirections,
    mapsDirectionsUrl(currentLocation.value.trim(), resolvedValue, "walking"),
  );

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
    mapsDirectionsUrl(getLotOrigin(selectedLot), resolvedValue, "walking"),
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
  if (report) return `● ${fullnessLabels[report.status]}`;
  return reportsAvailable ? "No report" : "Status unavailable";
}

function getLotType(lot) {
  const specialLabels = {
    "45bcd": "45BCD housing lot",
    "housing-overflow": "Housing overflow",
    "overnight-storage": "Overnight storage (authorized only)",
    "break-exception": "Spring/Summer exception",
    cfsl: "CFSL stalls",
    disability: "Disability stalls",
    ev: "Electric vehicle stalls",
    motorcycle: "Motorcycle stalls",
    official: "Official stalls",
    restricted: "Restricted stalls",
    service: "Service stalls",
    timed: "Timed stalls",
    visitor: "Visitor stalls",
    x: "X-pass stalls",
  };
  const areaTypes = lot.areas.map((area) =>
    sourceData.areaLegend[area] || (area === "ambiguous" ? "Area needs verification" : area),
  );
  const specialTypes = lot.special.map((special) => specialLabels[special] || special);
  return [...new Set([...areaTypes, ...specialTypes])].join("; ") || "Type not mapped";
}

function getRequiredPermits(lot) {
  if (lot.sourceStatus === "ambiguous") return "Source permit area is ambiguous";

  const restrictedStallPermits = {
    visitor: ["V"],
    restricted: [],
    ev: ["EV"],
    service: ["service"],
    official: ["O"],
    disability: ["disability"],
    x: ["X"],
    motorcycle: ["motorcycle"],
    cfsl: ["cfsl"],
  };
  const restrictedStalls = lot.special.filter((special) =>
    Object.prototype.hasOwnProperty.call(restrictedStallPermits, special),
  );
  const permits = Object.entries(sourceData.permitRules)
    .filter(([permit, rule]) => {
      if (restrictedStalls.some((special) => !restrictedStallPermits[special].includes(permit))) {
        return false;
      }

      const areaMatch = rule.areas?.some((area) => lot.areas.includes(area));
      const lotMatch = rule.lots?.includes(lot.number);
      const stallMatch = Boolean(rule.stallType && lot.special.includes(rule.stallType.toLowerCase()));
      if (rule.stallType && !stallMatch) return false;
      return Boolean(areaMatch || lotMatch || stallMatch);
    })
    .map(([permit]) => {
      const labels = { cfsl: "CFSL", disability: "Disability", motorcycle: "Motorcycle", service: "Service" };
      return labels[permit] || permit;
    });

  return permits.length ? permits.join(", ") : "No permit identified in source rules";
}

function getLotAvailability(report) {
  return report ? `Reported ${fullnessLabels[report.status]}` : "No report; availability unknown";
}

function getRouteMode() {
  if (destination.value.trim()) return "destination";
  if (currentLocation.value.trim()) return "current-location";
  return null;
}

function getAvailableLots(lots) {
  return lots.filter((lot) => getReport(lot)?.status !== "full");
}

function renderLotMapPins() {
  lotMapPins.replaceChildren();
  if (!reportsAvailable) {
    lotPinStatus.textContent = "Lot pins are hidden until shared fullness reports are available.";
    return;
  }

  const lotCandidates = permitSelect.value ? eligibleLots : sourceData.lots;
  const availableLots = getAvailableLots(lotCandidates);
  const unlocatedLots = availableLots.filter(
    (lot) => !sourceData.mapLocations[String(lot.number)],
  );
  const mappedLots = availableLots.filter(
    (lot) => sourceData.mapLocations[String(lot.number)],
  );
  const routeMode = getRouteMode();
  const successfulRoutes = routeMode && mapsReady()
    ? mappedLots.filter((lot) => {
        const route = routes.get(lot.number);
        return route && !route.error;
      })
    : [];
  const showWalkingTimes = successfulRoutes.length > 0;
  const pinLots = showWalkingTimes
    ? successfulRoutes
        .sort((first, second) =>
          routes.get(first.number).durationSeconds - routes.get(second.number).durationSeconds,
        )
        .slice(0, 3)
    : availableLots;

  pinLots.forEach((lot) => {
    const report = getReport(lot);

    const position = sourceData.mapLocations[String(lot.number)];
    const pin = document.createElement("button");
    const availability = getLotAvailability(report);
    const route = routes.get(lot.number);
    const walkingTimeLabel = showWalkingTimes && route && !route.error
      ? formatDuration(route.durationSeconds)
      : null;
    pin.type = "button";
    pin.className = `lot-map-pin${walkingTimeLabel ? " with-walk-time" : ""}`;
    pin.dataset.lot = String(lot.number);
    pin.dataset.status = report?.status || "no-report";
    pin.style.left = `${position.x}%`;
    pin.style.top = `${position.y}%`;
    pin.title = `Lot ${getLotLabel(lot)}. ${getLotType(lot)}. Permits: ${getRequiredPermits(lot)}. ${availability}.${walkingTimeLabel ? ` Walking time: ${walkingTimeLabel}.` : ""}`;
    pin.setAttribute("aria-label", pin.title);

    const label = document.createElement("span");
    label.className = "lot-pin-label";
    label.textContent = walkingTimeLabel ? `Lot ${getLotLabel(lot)}` : String(lot.number);
    pin.appendChild(label);
    if (walkingTimeLabel) {
      const time = document.createElement("span");
      time.className = "lot-pin-time";
      time.textContent = walkingTimeLabel;
      pin.appendChild(time);
    }
    pin.addEventListener("click", (event) => {
      event.stopPropagation();
      selectLot(lot);
    });
    lotMapPins.appendChild(pin);
  });

  const pinSummary = showWalkingTimes
    ? `Showing the ${lotMapPins.childElementCount} closest available lots by walking time.`
    : `Showing all ${lotMapPins.childElementCount} available lots without a walking-time ranking.`;
  lotPinStatus.textContent = `${pinSummary} ${unlocatedLots.length ? `${unlocatedLots.length} available lots lack a mapped position. ` : ""}No report means availability is unknown.`;
}

function renderLotCards() {
  const routeMode = getRouteMode();
  const shouldRank = Boolean(routeMode && mapsReady() && routes.size > 0);
  const lots = [...getAvailableLots(eligibleLots)];
  if (shouldRank) {
    lots.sort((first, second) => {
      const firstRoute = routes.get(first.number);
      const secondRoute = routes.get(second.number);
      if (firstRoute && !firstRoute.error && (!secondRoute || secondRoute.error)) return -1;
      if ((!firstRoute || firstRoute.error) && secondRoute && !secondRoute.error) return 1;
      return (firstRoute?.distanceMeters ?? Infinity) - (secondRoute?.distanceMeters ?? Infinity);
    });
  }

  lotStrip.replaceChildren();
  if (!lots.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = permitSelect.value
      ? "No available lots match this permit and time."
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
      summary.textContent = "Recommended: shortest Google Maps walking distance";
    } else if (route && !route.error) {
      summary.textContent = `${formatDistance(route.distanceMeters)} · ${formatDuration(route.durationSeconds)} walk`;
    } else if (routeMode && route?.error) {
      summary.textContent = "Google Maps route unavailable";
    } else if (routeMode && mapsReady()) {
      summary.textContent = "Finding Google Maps walking route…";
    } else {
      summary.textContent = lot.special.length ? lot.special.join(", ") : "Permit eligible";
    }

    button.append(number, fullness);
    if (reportTime) button.appendChild(reportTime);
    button.appendChild(summary);
    let locationFieldOnPointerDown = null;
    button.addEventListener("pointerdown", () => {
      const focused = document.activeElement;
      locationFieldOnPointerDown = focused === currentLocation || focused === destination ? focused : null;
    });
    button.addEventListener("click", () => {
      const focused = document.activeElement;
      const locationField = locationFieldOnPointerDown ||
        (focused === currentLocation || focused === destination ? focused : null);
      selectLot(lot, locationField);
    });
    lotStrip.appendChild(button);
  });
}

function renderSelectedLot() {
  if (!selectedLot) {
    detailsHeading.textContent = "Select a lot";
    permitDetail.textContent = "Not calculated";
    lotTypeDetail.textContent = "Not selected";
    requiredPermitsDetail.textContent = "Not selected";
    walkingDistance.textContent = "Not available";
    walkingTime.textContent = "Not available";
    reportDetail.textContent = reportsAvailable ? "No report" : "Status unavailable";
    selectedFullness.className = "status-pill";
    selectedFullness.textContent = reportsAvailable ? "No report" : "Status unavailable";
    updateDirectionsLinks();
    if (directionsRenderer) directionsRenderer.set("directions", null);
    updateMapHighlight(null);
    return;
  }

  const route = routes.get(selectedLot.number);
  const report = getReport(selectedLot);
  detailsHeading.textContent = `Lot ${getLotLabel(selectedLot)}`;
  permitDetail.textContent = selectedLot.areas.join(", ").toUpperCase();
  lotTypeDetail.textContent = getLotType(selectedLot);
  requiredPermitsDetail.textContent = getRequiredPermits(selectedLot);
  walkingDistance.textContent = route && !route.error ? formatDistance(route.distanceMeters) : "Not available";
  walkingTime.textContent = route && !route.error ? formatDuration(route.durationSeconds) : "Not available";
  reportDetail.textContent = report
    ? `${fullnessLabels[report.status]} — ${formatReportTime(report.submittedAt)}`
    : reportsAvailable ? "No report" : "Status unavailable";
  selectedFullness.className = `status-pill${report ? ` fullness-${report.status}` : ""}`;
  selectedFullness.textContent = fullnessText(report);
  updateDirectionsLinks();
  updateMapHighlight(selectedLot);

  if (directionsRenderer) {
    directionsRenderer.setDirections(route && !route.error ? route.directions : null);
  }
}

function selectLot(lot, locationField = null) {
  if (selectedLot?.number === lot.number) {
    selectedLot = null;
    renderSelectedLot();
    renderLotCards();
    lotStrip.querySelector(`[data-lot="${lot.number}"]`)?.focus();
    return;
  }

  selectedLot = lot;
  if (locationField) {
    locationField.value = getLotOrigin(lot);
    if (locationField === currentLocation) {
      locationStatus.textContent = `Lot ${getLotLabel(lot)} added as your starting location.`;
    } else {
      destinationStatus.textContent = `Lot ${getLotLabel(lot)} added as your destination.`;
    }
  }
  renderSelectedLot();
  renderLotCards();
  if (
    locationField === destination ||
    (locationField === currentLocation && !destination.value.trim())
  ) {
    routeEligibleLots();
  }
  lotStrip.querySelector(`[data-lot="${lot.number}"]`)?.focus();
}

function updateMapHighlight(lot) {
  if (!lot || getReport(lot)?.status === "full") {
    mapHighlight.hidden = true;
    mapSelectionStatus.textContent = lot
      ? `Lot ${getLotLabel(lot)} is reported Full; no lot pin is shown.`
      : "Select a lot to highlight its location on the campus map.";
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

function setMapView(view) {
  const showGoogle = view === "google";
  if (showGoogle && !map) return false;

  campusMap.hidden = !showGoogle;
  mapArtwork.hidden = showGoogle;
  showLotMapButton.setAttribute("aria-pressed", String(!showGoogle));
  showGoogleMapButton.setAttribute("aria-pressed", String(showGoogle));
  if (showGoogle && window.google?.maps?.event) {
    window.google.maps.event.trigger(map, "resize");
  }
  return true;
}

function setGoogleMapMarker(kind, position, title) {
  if (!map || !window.google?.maps?.Marker) return;

  const existingMarker = kind === "current" ? currentLocationMarker : destinationMarker;
  if (existingMarker) {
    existingMarker.setPosition(position);
    existingMarker.setTitle(title);
  } else {
    const marker = new window.google.maps.Marker({ map, position, title });
    if (kind === "current") currentLocationMarker = marker;
    else destinationMarker = marker;
  }
  map.panTo(position);
}

function beginPinDrop(mode) {
  if (!map) {
    const message = "Enable Google Maps before dropping a location pin.";
    if (mode === "current") locationStatus.textContent = message;
    else destinationStatus.textContent = message;
    return;
  }

  pinDropMode = mode;
  setMapView("google");
  if (mode === "current") {
    locationStatus.textContent = "Click the Google map to set your current-location pin.";
  } else {
    destinationStatus.textContent = "Click the Google map to set your destination pin.";
  }
}

function setCurrentLot() {
  const enteredLot = currentLotInput.value.trim().replace(/^lot\s*/i, "").toLowerCase();
  const lot = sourceData.lots.find((item) =>
    getLotLabel(item).toLowerCase() === enteredLot || String(item.number) === enteredLot,
  );
  if (!lot) {
    currentLotStatus.textContent = enteredLot
      ? `Lot ${currentLotInput.value.trim()} was not found in the source-backed lot list.`
      : "Enter a lot number or name first.";
    return;
  }

  currentLocation.value = getLotOrigin(lot);
  currentLotInput.value = `Lot ${getLotLabel(lot)}`;
  currentLotStatus.textContent = `Current location set to Lot ${getLotLabel(lot)}.`;
  locationStatus.textContent = "Using the selected lot as your current location.";
  if (currentLocationMarker) {
    currentLocationMarker.setMap(null);
    currentLocationMarker = null;
  }
  selectLot(lot);
  updateDirectionsLinks();
  if (eligibleLots.length && !destination.value.trim()) routeEligibleLots();

  if (map && geocoder) {
    geocoder.geocode({ address: getLotOrigin(lot) }, (results, status) => {
      if (status !== "OK" || !results?.[0]?.geometry?.location) {
        locationStatus.textContent += " Google Maps could not locate this lot for a map marker.";
        return;
      }
      setGoogleMapMarker("current", results[0].geometry.location, `Current location: Lot ${getLotLabel(lot)}`);
    });
  }
}

function mapsReady() {
  return Boolean(window.google?.maps && directionsService && geocoder);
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
  renderLotMapPins();
}

async function renderEligibility() {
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

  await refreshReports();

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
  renderLotMapPins();
  routeEligibleLots();
}

function getWalkingRoute(origin, destinationLocation) {
  return new Promise((resolve) => {
    try {
      directionsService.route(
        {
          origin,
          destination: destinationLocation,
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
  const currentLocationValue = currentLocation.value.trim();
  const routeMode = getRouteMode();
  const requestId = ++routeRequestId;
  routes = new Map();
  resolvedDestination = null;
  updateDirectionsLinks();
  if (directionsRenderer) directionsRenderer.set("directions", null);

  if (!routeMode) {
    updateRouteStatus("No destination or current location entered. Showing all eligible lots without a walking-time ranking.");
    renderLotCards();
    renderSelectedLot();
    renderLotMapPins();
    return;
  }
  const availableLots = getAvailableLots(eligibleLots);
  if (!availableLots.length) {
    updateRouteStatus("No eligible lots are available to route.");
    renderLotCards();
    renderLotMapPins();
    return;
  }
  if (!mapsReady()) {
    updateRouteStatus("Open directions to your destination in Google Maps without an API key, or select a lot for lot-specific directions. Add a browser API key for walking estimates and route ranking inside this app.");
    renderLotCards();
    renderSelectedLot();
    renderLotMapPins();
    return;
  }

  updateRouteStatus(
    routeMode === "destination"
      ? "Resolving destination and requesting Google Maps walking directions…"
      : "Requesting Google Maps walking directions from your current location…",
  );
  renderLotCards();
  renderLotMapPins();
  let destinationLocation = currentLocationValue;
  if (routeMode === "destination") {
    try {
      const destinationResult = await resolveDestination(destinationValue);
      if (requestId !== routeRequestId) return;
      destinationLocation = destinationResult.location;
      resolvedDestination = {
        query: destinationValue,
        urlValue: destinationResult.urlValue,
      };
      updateDirectionsLinks();
    } catch (error) {
      if (requestId !== routeRequestId) return;
      const message = error instanceof Error
        ? error.message
        : "Google Maps could not resolve this destination.";
      routes = new Map(availableLots.map((lot) => [lot.number, { error: message }]));
      renderLotCards();
      renderSelectedLot();
      renderLotMapPins();
      updateRouteStatus(message);
      return;
    }
  }

  const results = await Promise.all(
    availableLots.map(async (lot) => [
      lot.number,
      await getWalkingRoute(
        routeMode === "destination" ? getLotOrigin(lot) : currentLocationValue,
        routeMode === "destination" ? destinationLocation : getLotOrigin(lot),
      ),
    ]),
  );
  if (requestId !== routeRequestId) return;

  routes = new Map(results);
  const foundRoutes = [...routes.values()].filter((route) => !route.error).length;
  renderLotCards();
  renderSelectedLot();
  renderLotMapPins();
  if (!foundRoutes) {
    updateRouteStatus(
      "Google Maps could not find a walking route for these lots and location. No distance or time was estimated.",
    );
    return;
  }

  const routeMessage = foundRoutes === availableLots.length
    ? `Google Maps walking routes are ready for all ${availableLots.length} available lots. The three shortest walking times are pinned on the map.`
    : `Google Maps walking routes are ready for ${foundRoutes} of ${availableLots.length} available lots. The closest lots with routes are pinned; other lots have no walking-time estimate.`;
  updateRouteStatus(routeMessage);
}

function initializeGoogleMaps() {
  const mapsApi = window.google?.maps;
  if (
    !mapsApi?.DirectionsService ||
    !mapsApi?.DirectionsRenderer ||
    !mapsApi?.Map ||
    !mapsApi?.Geocoder
  ) {
    destinationStatus.textContent =
      "Google Maps loaded without the required map, directions, and geocoding services. Check the API key and enabled services.";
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
  showGoogleMapButton.hidden = false;
  setMapView("source");
  if (selectedLot) updateMapHighlight(selectedLot);
  map.addListener("click", (event) => {
    if (!pinDropMode || !event.latLng) return;
    const mode = pinDropMode;
    const point = event.latLng.toUrlValue(6);
    pinDropMode = null;

    if (mode === "current") {
      currentLocation.value = point;
      currentLotInput.value = "";
      currentLotStatus.textContent = "Current location set by map pin.";
      locationStatus.textContent = "Current-location pin set. Use Directions to lot to open Google Maps.";
      setGoogleMapMarker("current", event.latLng, "Your current location");
      updateDirectionsLinks();
      if (eligibleLots.length && !destination.value.trim()) routeEligibleLots();
      return;
    }

    destination.value = point;
    destinationStatus.textContent = `Destination pin set at coordinates ${point}.`;
    setGoogleMapMarker("destination", event.latLng, "Your destination");
    routeEligibleLots();
    updateDirectionsLinks();
  });

  destinationStatus.textContent = "Google Maps is ready. Choose a location-pin control, then click the map to place it.";
  if ((destination.value.trim() || currentLocation.value.trim()) && eligibleLots.length) {
    routeEligibleLots();
  }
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

async function saveReport() {
  if (!selectedLot) {
    reportStatus.textContent = "Select an eligible lot before submitting a report.";
    return;
  }
  const checked = document.querySelector('input[name="fullness"]:checked');
  if (!checked) {
    reportStatus.textContent = "Choose one fullness status before submitting.";
    return;
  }

  reportRequestId += 1;
  submitReport.disabled = true;
  reportStatus.textContent = "Submitting shared fullness report…";
  try {
    const rows = await requestSupabaseReports(
      "POST",
      { select: "lot_number,status,submitted_at,report_date" },
      {
        lot_number: selectedLot.number,
        status: checked.value,
        report_date: dailyReports.localDateKey(new Date()),
      },
    );
    if (!rows.length) {
      throw new Error("Supabase did not confirm the submitted report.");
    }
    const report = parseReportRecord(rows[0]);
    reports = { ...reports, [String(report.lotNumber)]: report };
    if (reportsAvailable) {
      reportStatus.textContent =
        "Report saved and shared. It is user-submitted, not a live availability guarantee.";
      renderLotMapPins();
      renderSelectedLot();
      renderLotCards();
    } else {
      await refreshReports();
    }
  } catch (error) {
    reportStatus.textContent = `Unable to save the shared report: ${error.message}`;
  } finally {
    submitReport.disabled = false;
  }
}

checkEligibility.addEventListener("click", renderEligibility);
submitReport.addEventListener("click", saveReport);
enableMaps.addEventListener("click", enableGoogleMaps);
showLotMapButton.addEventListener("click", () => {
  pinDropMode = null;
  setMapView("source");
});
showGoogleMapButton.addEventListener("click", () => setMapView("google"));
dropCurrentPin.addEventListener("click", () => beginPinDrop("current"));
currentLotButton.addEventListener("click", setCurrentLot);
dropPin.addEventListener("click", () => beginPinDrop("destination"));
destination.addEventListener("input", () => {
  routeRequestId += 1;
  routes = new Map();
  renderLotCards();
  renderSelectedLot();
  renderLotMapPins();
  updateDirectionsLinks();
});
destination.addEventListener("change", () => {
  if (destinationMarker) {
    destinationMarker.setMap(null);
    destinationMarker = null;
  }
  if (eligibleLots.length) routeEligibleLots();
  updateDirectionsLinks();
});
currentLocation.addEventListener("input", () => {
  if (currentLocationMarker) {
    currentLocationMarker.setMap(null);
    currentLocationMarker = null;
  }
  currentLotInput.value = "";
  updateDirectionsLinks();
  if (!destination.value.trim()) {
    routeRequestId += 1;
    routes = new Map();
    renderLotCards();
    renderSelectedLot();
    renderLotMapPins();
  }
});
currentLocation.addEventListener("change", () => {
  if (!destination.value.trim() && eligibleLots.length) routeEligibleLots();
});

useLocation.addEventListener("click", () => {
  if (!navigator.geolocation) {
    locationStatus.textContent = "This browser does not support location sharing. Enter an address instead.";
    return;
  }

  locationStatus.textContent = "Requesting location permission…";
  navigator.geolocation.getCurrentPosition(
    (position) => {
      currentLocation.value = `${position.coords.latitude}, ${position.coords.longitude}`;
      currentLotInput.value = "";
      currentLotStatus.textContent = "Current location set using browser location sharing.";
      locationStatus.textContent = "Current location added. Use Directions to lot to open Google Maps.";
      setGoogleMapMarker("current", {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      }, "Your current location");
      updateDirectionsLinks();
      if (eligibleLots.length && !destination.value.trim()) routeEligibleLots();
    },
    (error) => {
      locationStatus.textContent = `Unable to get your location: ${error.message} Enter an address instead.`;
    },
    { enableHighAccuracy: true, timeout: 10000 },
  );
});

if (sourceData) {
  const sourceBadge = document.querySelector(".map-toolbar .placeholder-badge");
  sourceBadge.textContent = "Lot locations from source map";
  renderLotMapPins();
}

function refreshReportsAtMidnight() {
  refreshReports();
  window.setTimeout(refreshReportsAtMidnight, dailyReports.millisecondsUntilMidnight());
}

refreshReports();
window.setTimeout(refreshReportsAtMidnight, dailyReports.millisecondsUntilMidnight());
