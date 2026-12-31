import unicodedata

from .abstract import AbstractRMP
from db.Models import Professor, Session
from mapping.mappings import professor_name_variants

class RMP(AbstractRMP):
    """Concrete implementation of the AbstractRMP interface."""

    PROFILE_URL = "https://www.ratemyprofessors.com/professor/"

    @staticmethod
    def spelling(name: str) -> str:
        """Returns a name without its accents, in one letter case and with single spaces between its words."""
        letters = unicodedata.normalize("NFD", name)
        return " ".join("".join(letter for letter in letters if not unicodedata.combining(letter)).casefold().split())

    def name_matches(self, name: str) -> list[dict] | None:
        """
        Returns the RMP profiles under this name at any school, or None when a search failed.
        RMP keeps a name as the profile's author typed it ("Gregory  Pawloski", "Colin Deyoung"), so
        without a profile spelled as the name is, the ones differing only in spacing, letter case or
        accents are returned.
        """
        matches = []
        for school in self.SCHOOLS:
            schoolMatches = self.get_prof_by_school_and_name(school, name)
            if schoolMatches is None:
                return None
            matches.extend(schoolMatches)
        named = [(match["node"]["firstName"] + " " + match["node"]["lastName"], match) for match in matches]
        return [match for rmpName, match in named if rmpName.strip() == name] or [
            match for rmpName, match in named if self.spelling(rmpName) == self.spelling(name)
        ]

    def linked_matches(self, prof: Professor) -> list[dict] | None:
        """
        Returns the profile the professor is linked to, fetched by its number instead of searched for,
        or None when the request failed. Only a profile still at one of the schools and spelled as the
        stored name is returned: a search puts such a profile before every other, so any other linked
        profile (gone, moved, renamed, respelled or under another of their names) is searched for again.
        """
        legacy_id = (prof.RMP_link or "").removeprefix(self.PROFILE_URL)
        if not legacy_id.isdigit():
            return []
        matches = self.get_prof_by_id(legacy_id)
        if matches is None:
            return None
        school_ids = {school["id"] for school in self.SCHOOLS}
        return [
            match for match in matches
            if match["node"]["school"]["id"] in school_ids
            and (match["node"]["firstName"] + " " + match["node"]["lastName"]).strip() == prof.name
        ]

    def update_prof_by_name(self, prof: Professor) -> None:
        # RMP may have the professor under a name the source files also use for them, so those are
        # searched when the stored name finds nobody. Names are compared as the import compares them.
        names = [prof.name, *(variant for variant, kept_name in professor_name_variants.items() if kept_name.casefold() == prof.name.casefold())]
        profMatches = self.linked_matches(prof)
        for name in names:
            if profMatches is None or profMatches:
                break
            profMatches = self.name_matches(name)
        if profMatches is None:
            print(f"[RMP Fail] Request failed for {prof.name}, keeping their stored RMP values")
            return

        if len(profMatches) == 1:
            RMP_Prof = profMatches[0]["node"]
            # RMP reports the averages of a profile nobody has rated as 0, below its scale of 1 to 5.
            rated = RMP_Prof["numRatings"] > 0
            rmpValues = {
                Professor.RMP_score: RMP_Prof["avgRating"] if rated else None,
                Professor.RMP_diff: RMP_Prof["avgDifficulty"] if rated else None,
                Professor.RMP_link: f"{self.PROFILE_URL}{RMP_Prof['legacyId']}"
            }
            if rated:
                print(f"[RMP Update] Gave {prof.name} an RMP score of {RMP_Prof['avgRating']}")
            else:
                print(f"[RMP Update] Linked {prof.name} to an RMP profile without ratings")
        else:
            # Without a unique profile under their name, values stored by an earlier run belong to someone else.
            rmpValues = {Professor.RMP_score: None, Professor.RMP_diff: None, Professor.RMP_link: None}
            if len(profMatches) == 0:
                print(f"[RMP Fail] Failed to find {prof.name}")
            else:
                print(f"[RMP Fail] Ambiguous match for {prof.name}")

        session = Session()
        try:
            session.query(Professor).filter(Professor.id == prof.id).update(rmpValues)
            session.commit()
        except Exception as e:
            print(f"[RMP Fail] Failed to update {prof.name} with unknown error {e}.")
        finally:
            session.close()
