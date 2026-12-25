import { getSearch } from "../../lib/db";
import { createSearchHandler } from "../../lib/searchHandler.mjs";

export default createSearchHandler(getSearch);
