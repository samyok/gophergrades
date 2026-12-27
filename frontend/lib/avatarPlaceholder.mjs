import { randomColor, readability, whiten } from "@chakra-ui/theme-tools";

/**
 * The first letter of a name's first and last word, or one letter for a
 * single word.
 */
export const initials = (name) => {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map((word) => [...word][0] ?? "").join("");
};

// How far the placeholder's colour is mixed toward white.
const SOFTEN = 0.3;

/**
 * The colours of the initials shown until an avatar's image loads: the
 * background Chakra's Avatar derives from `avatarName`, softened, and black
 * or white text, whichever reads better on it. One of the two always
 * reaches the 4.5 contrast small text needs.
 */
export const placeholderColors = (avatarName) => {
  const background = whiten(randomColor({ string: avatarName }), SOFTEN)({});
  const color =
    readability(background, "black") > readability(background, "white")
      ? "black"
      : "white";
  return { background, color };
};
