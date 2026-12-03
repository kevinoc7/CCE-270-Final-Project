(function (global) {
  "use strict";

  function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function keepCurrentDayReports(reports, now = new Date()) {
    const today = localDateKey(now);
    return Object.fromEntries(
      Object.entries(reports).filter(([, report]) => {
        const submittedAt = new Date(report.submittedAt);
        const reportDay = report.reportDate || localDateKey(submittedAt);
        return reportDay === today;
      }),
    );
  }

  function millisecondsUntilMidnight(now = new Date()) {
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return midnight.getTime() - now.getTime();
  }

  global.HolySpotDailyReports = { localDateKey, keepCurrentDayReports, millisecondsUntilMidnight };
})(window);
