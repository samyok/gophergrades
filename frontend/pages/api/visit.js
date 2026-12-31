import { createVisitHandler } from "../../lib/visitHandler.mjs";

export const config = { api: { bodyParser: { sizeLimit: "8kb" } } };

export default createVisitHandler({
  measurementId: process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
  apiSecret: process.env.GA_API_SECRET,
});
