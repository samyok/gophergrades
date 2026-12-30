// "25%": a count as a share of a total. A count too small to round to 1%
// reads "<1%", so only a count of zero is ever "0%".
export const percentOf = (count, total) => {
  const percent = Math.round((count * 100) / total);
  return count > 0 && percent === 0 ? "<1%" : `${percent}%`;
};
