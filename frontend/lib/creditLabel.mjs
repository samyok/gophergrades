export const creditLabel = (creditMin, creditMax) => {
  const isRange = creditMax > creditMin;
  const amount = isRange ? `${creditMin}-${creditMax}` : `${creditMin}`;
  const unit = !isRange && creditMin === 1 ? "Credit" : "Credits";
  return `${amount} ${unit}`;
};
