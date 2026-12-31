import { withJsonErrors } from "./apiErrors.mjs";
import { DATA_CACHE_CONTROL } from "./cacheControl.mjs";

/**
 * Builds the handler of a JSON data route. The route says which query
 * parameter holds the id and how to load the record and its distributions;
 * the 404, the caching and the response shape are the same for every route.
 * `loadInfo` resolves to an empty list for an unknown id.
 */
export const dataApiHandler = ({
  param,
  loadInfo,
  loadDistributions,
  notFound,
}) =>
  withJsonErrors(async (req, res) => {
    const id = req.query[param];
    const [info] = await loadInfo(id);

    if (!info) {
      res.status(404).json({ success: false, error: notFound });
      return;
    }

    const distributions = await loadDistributions(id);

    res.setHeader("Cache-Control", DATA_CACHE_CONTROL);
    res.status(200).json({ success: true, data: { ...info, distributions } });
  });
