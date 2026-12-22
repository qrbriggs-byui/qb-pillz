(() => {
  'use strict';

  function getDueInfo(pill, doses) {
    if (!pill || !Array.isArray(doses) || doses.length === 0) return null;

    const latestDose = doses.reduce((latest, dose) => {
      if (!Number.isFinite(dose?.takenAt)) return latest;
      return !latest || dose.takenAt > latest.takenAt ? dose : latest;
    }, null);
    if (!latestDose) return null;

    const intervalHours = Number(pill.intervalHours);
    const dueAt = Number.isFinite(intervalHours) && intervalHours > 0
      ? latestDose.takenAt + intervalHours * 60 * 60 * 1000
      : null;

    return { latestDose, dueAt };
  }

  function eventKey(pillId, dueAt) {
    if (pillId === undefined || pillId === null || !Number.isFinite(dueAt)) return null;
    return `${encodeURIComponent(String(pillId))}:${dueAt}`;
  }

  globalThis.PillNotifications = Object.freeze({ getDueInfo, eventKey });
})();
