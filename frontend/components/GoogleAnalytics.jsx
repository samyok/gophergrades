import Script from "next/script";
import { gtagInitScript, gtagScriptUrl } from "../lib/analytics.mjs";

export default function GoogleAnalytics({ measurementId }) {
  return (
    <>
      <Script
        src={gtagScriptUrl(measurementId)}
        strategy={"afterInteractive"}
      />
      <Script id={"google-analytics"} strategy={"afterInteractive"}>
        {gtagInitScript(measurementId)}
      </Script>
    </>
  );
}
