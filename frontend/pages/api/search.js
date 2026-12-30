import { getSearch } from "../../lib/db";
import { withJsonErrors } from "../../lib/apiErrors.mjs";
import { createSearchHandler } from "../../lib/searchHandler.mjs";

export default withJsonErrors(createSearchHandler(getSearch));
