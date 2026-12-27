// Preview images are linked only by the codes the database stores, e.g.
// CSCI1133 and CSCI, so any other spelling is rejected before it can steer
// the internal API request or add another cached image.
export const isClassCode = (value) =>
  typeof value === "string" && /^[A-Z]{2,4}\d{4}[A-Z]?$/.test(value);

export const isDeptCode = (value) =>
  typeof value === "string" && /^[A-Z]{2,4}$/.test(value);
