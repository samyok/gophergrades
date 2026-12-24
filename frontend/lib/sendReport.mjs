/**
 * Posts a broken-link report to /api/report. Resolves to whether the report
 * was accepted, so a rejected or unreachable request is never shown as sent.
 */
export const sendReport = async (report) => {
  try {
    const res = await fetch("/api/report", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(report),
    });
    return res.ok;
  } catch {
    return false;
  }
};
