// A card covering more than one term lists each term in a section that its
// dropdown button expands. A static (embedded) card is itself one button with
// no dropdown, so it lists none: the rows could never be shown, and each would
// be a button nested in the card's button.
export const hasTermRows = (dist, isStatic) =>
  !isStatic && dist.terms?.length > 1;
