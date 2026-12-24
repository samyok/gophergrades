from .abstract import AbstractRMP
from db.Models import Professor, Session

class RMP(AbstractRMP):
    """Concrete implementation of the AbstractRMP interface."""

    def update_prof_by_name(self, prof: Professor) -> None:
        profMatches = []
        for school in self.SCHOOLS:
            schoolMatches = self.get_prof_by_school_and_name(school, prof.name)
            if schoolMatches is None:
                print(f"[RMP Fail] Search failed for {prof.name}, keeping their stored RMP values")
                return
            profMatches.extend(schoolMatches)

        profMatches = list(filter(lambda x: str.strip(x["node"]["firstName"] + " " + x["node"]["lastName"]) == prof.name, profMatches))
        if len(profMatches) == 1:
            RMP_Prof = profMatches[0]["node"]
            rmpValues = {
                Professor.RMP_score: RMP_Prof["avgRating"],
                Professor.RMP_diff: RMP_Prof["avgDifficulty"],
                Professor.RMP_link: f"https://www.ratemyprofessors.com/professor/{RMP_Prof['legacyId']}"
            }
            print(f"[RMP Update] Gave {prof.name} an RMP score of {RMP_Prof['avgRating']}")
        else:
            # Without a unique exact match, values stored by an earlier run belong to someone else.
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
