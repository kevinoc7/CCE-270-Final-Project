const fullnessLabels = {
  lots: "Lots of spaces",
  some: "Some spaces",
  nearly: "Nearly full",
  full: "Full",
};

const lotCards = document.querySelectorAll(".lot-card");
const detailsHeading = document.querySelector("#details-heading");
const selectedFullness = document.querySelector("#selected-fullness");
const reportDetail = document.querySelector("#report-detail");
const submitReport = document.querySelector("#submit-report");
const useLocation = document.querySelector("#use-location");
const locationStatus = document.querySelector("#location-status");
const dropPin = document.querySelector("#drop-pin");
const destination = document.querySelector("#destination");
const sourceData = window.HOLYSPOT_LOT_DATA;
const eligibilityApi = window.HolySpotEligibility;
const permitSelect = document.querySelector("#permit");
const parkingDate = document.querySelector("#parking-date");
const seasonSelect = document.querySelector("#season");
const housingCheckbox = document.querySelector("#housing");
const checkEligibility = document.querySelector("#check-eligibility");
const eligibilityStatus = document.querySelector("#eligibility-status");
const lotStrip = document.querySelector(".lot-strip");

if (parkingDate) {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  parkingDate.value = local.toISOString().slice(0, 16);
}

function renderEligibility() {
  if (!sourceData || !eligibilityApi) return;

  const permit = permitSelect.value;
  if (!permit) {
    eligibilityStatus.textContent = "Select a permit and date to check eligibility.";
    return;
  }

  const date = parkingDate.value ? new Date(parkingDate.value) : new Date();
  const result = eligibilityApi.getEligibility(sourceData, {
    permit,
    date,
    season: seasonSelect.value,
    onCampusHousing: housingCheckbox.checked,
  });

  eligibilityStatus.textContent =
    `${result.eligible.length} eligible lot${result.eligible.length === 1 ? "" : "s"} for ${permit}. Ambiguous lots and sign-controlled stalls are excluded.`;

  lotStrip.innerHTML = "";
  result.eligible.forEach((lot) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "lot-card";
    button.dataset.lot = String(lot.number);
    button.dataset.fullness = "no-report";
    button.innerHTML =
      `<span class="lot-number">Lot ${lot.number}</span>` +
      `<span class="lot-status">Sample eligibility result</span>` +
      `<span class="recommendation">${lot.special.length ? lot.special.join(", ") : "No special stall designation"}</span>`;
    button.addEventListener("click", () => {
      detailsHeading.innerHTML = `Lot ${lot.number} <span class="placeholder-label">Eligible sample</span>`;
      document.querySelector("#permit-detail").textContent =
        sourceData.permitRules[permit]?.areas?.join(", ") || permit;
      reportDetail.textContent = "No report";
      selectedFullness.textContent = "No report";
      selectedFullness.className = "status-pill";
    });
    lotStrip.appendChild(button);
  });

  if (!result.eligible.length) {
    const empty = document.createElement("p");
    empty.className = "placeholder-notice";
    empty.textContent = "No source-backed lots match this permit and time.";
    lotStrip.appendChild(empty);
  }
}

checkEligibility.addEventListener("click", renderEligibility);

if (sourceData) {
  const sourceBadge = document.querySelector(".map-toolbar .placeholder-badge");
  if (sourceBadge) {
    const counted = sourceData.lots.length;
    sourceBadge.textContent = `Source-backed: ${counted} mapped records`;
  }
}

function setFullness(fullness) {
  selectedFullness.className = `status-pill fullness-${fullness}`;
  selectedFullness.textContent = `● ${fullnessLabels[fullness]}`;
}

lotCards.forEach((card) => {
  card.addEventListener("click", () => {
    const lotName = card.dataset.lot === "45" ? "45BCD" : card.dataset.lot;
    detailsHeading.innerHTML = `Lot ${lotName} <span class="placeholder-label">Sample</span>`;
    setFullness(card.dataset.fullness);
    reportDetail.textContent =
      card.dataset.fullness === "lots"
        ? "Sample: 2:15 PM today"
        : card.dataset.fullness === "nearly"
          ? "Sample: 2:45 PM today"
          : "Sample: 2:30 PM today";

    lotCards.forEach((item) => item.classList.remove("active"));
    card.classList.add("active");
  });
});

submitReport.addEventListener("click", () => {
  const checked = document.querySelector('input[name="fullness"]:checked');
  if (!checked) return;

  setFullness(checked.value);
  reportDetail.textContent = `Sample submission: ${fullnessLabels[checked.value]}, time not saved`;
});

useLocation.addEventListener("click", () => {
  locationStatus.textContent =
    "Location permission is a future feature; enter an address in this mockup.";
});

dropPin.addEventListener("click", () => {
  destination.value = "Pinned destination (sample)";
  destination.focus();
});
