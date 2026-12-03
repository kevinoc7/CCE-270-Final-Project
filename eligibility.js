(function (global) {
  "use strict";

  const studentPermits = new Set(["G", "Y", "U"]);
  const restrictedBreakLots = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 27, 28, 32, 38, 39, 50]);

  function minutesOfDay(date) {
    return date.getHours() * 60 + date.getMinutes();
  }

  function isOvernight(date) {
    const minutes = minutesOfDay(date);
    return minutes >= 60 && minutes < 300;
  }

  function isPermitAreaCompatible(lot, permit, rule) {
    if (!rule || lot.sourceStatus === "ambiguous") return false;
    if (rule.areas && rule.areas.some((area) => lot.areas.includes(area))) return true;
    if (rule.lots && rule.lots.includes(lot.number)) return true;
    return false;
  }

  function isSpecialStallAllowed(lot, permit, stallType) {
    if (stallType === "cfsl") return lot.special.includes("cfsl");
    if (stallType === "timed") return lot.special.includes("timed");
    if (stallType === "x") return lot.special.includes("x");
    if (stallType === "ev") return lot.special.includes("ev");
    if (stallType === "motorcycle") {
      return lot.special.includes("motorcycle") && lot.number >= 16 && lot.number <= 99;
    }
    if (stallType === "service") return lot.special.includes("service");
    if (stallType === "disability") return lot.special.includes("disability");
    if (stallType === "official") return lot.special.includes("official");
    return lot.special.length === 0;
  }

  function getEligibility(data, options) {
    const {
      permit,
      date = new Date(),
      season = "regular",
      onCampusHousing = false,
      stallType = "standard",
    } = options;

    if (!permit) return { eligible: [], disallowed: data.lots, reasons: {} };

    const rule = data.permitRules[permit];
    const overnight = isOvernight(date);
    const eligible = [];
    const disallowed = [];
    const reasons = {};

    data.lots.forEach((lot) => {
      let allowed = isPermitAreaCompatible(lot, permit, rule);

      if (!allowed) {
        if (permit === "V" && rule.lots && rule.lots.includes(lot.number)) allowed = true;
      }

      if (allowed && stallType !== "standard") {
        allowed = isSpecialStallAllowed(lot, permit, stallType);
      } else if (allowed && lot.special.some((special) =>
        ["visitor", "timed", "restricted", "ev", "service", "official", "disability", "x", "motorcycle", "cfsl"].includes(special)
      )) {
        if (!(permit === "V" && ["visitor", "timed"].includes(lot.special.find((special) => ["visitor", "timed"].includes(special))))) {
          allowed = false;
          reasons[lot.number] = "Special or sign-controlled stall";
        }
      }

      if (allowed && lot.number === 29) {
        allowed = false;
        reasons[lot.number] = "Lot 29 is overnight-storage-only when authorized";
      }

      if (allowed && overnight) {
        if (permit === "B" && (lot.areas.includes("b") || lot.number === 45)) allowed = true;
        else if (permit === "C" && (lot.areas.includes("c") || lot.number === 45)) allowed = true;
        else if (permit === "D" && (lot.areas.includes("riviera") || lot.number === 45)) allowed = true;
        else if (["A", "G", "Y", "U", "V", "EV"].includes(permit)) allowed = false;
        else if (onCampusHousing) allowed = true;
        else allowed = false;

        if (!allowed) reasons[lot.number] = "General overnight parking is prohibited from 1:00 AM to 5:00 AM";
      }

      if (allowed && ["spring-summer", "academic-break", "commencement"].includes(season)) {
        if (studentPermits.has(permit) || permit === "A") {
          if (restrictedBreakLots.has(lot.number)) {
            allowed = false;
            reasons[lot.number] = "Excluded during academic break or spring/summer";
          }
        }
      }

      if (allowed && season === "spring-summer" && lot.number === 37) {
        allowed = true;
      }

      if (allowed) eligible.push(lot);
      else disallowed.push(lot);
    });

    return { eligible, disallowed, reasons };
  }

  global.HolySpotEligibility = { getEligibility, isOvernight, minutesOfDay };
})(window);
