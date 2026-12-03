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
