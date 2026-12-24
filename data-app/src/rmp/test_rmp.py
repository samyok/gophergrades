import unittest
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, Professor
from src.rmp.rmp import RMP

SHARED_LINK = "https://www.ratemyprofessors.com/professor/1406081"


def rmp_result(first_name, last_name, legacy_id=2543210):
    return {"node": {"firstName": first_name, "lastName": last_name, "avgRating": 4.5, "avgDifficulty": 3.1, "legacyId": legacy_id}}


class UpdateProfByNameTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine)
        patcher = patch("src.rmp.rmp.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

        # A row as an earlier, looser name match left it: another Mackenzie's score and link.
        with self.Session() as session:
            session.add(Professor(id=4983, name="Mackenzie Havey", RMP_score=1.8, RMP_diff=2.5, RMP_link=SHARED_LINK))
            session.commit()
            self.prof = session.get(Professor, 4983)

    def update_with_results(self, results):
        rmp = RMP()
        rmp.SCHOOLS = rmp.SCHOOLS[:1]
        with patch.object(RMP, "get_prof_by_school_and_name", return_value=results):
            rmp.update_prof_by_name(self.prof)
        with self.Session() as session:
            prof = session.get(Professor, 4983)
            return prof.RMP_score, prof.RMP_diff, prof.RMP_link

    def test_no_exact_match_clears_stored_values(self):
        results = [rmp_result("Mackenzie", "Smith"), rmp_result("Lydia", "Mackenzie")]
        self.assertEqual(self.update_with_results(results), (None, None, None))

    def test_no_results_clears_stored_values(self):
        self.assertEqual(self.update_with_results([]), (None, None, None))

    def test_ambiguous_exact_match_clears_stored_values(self):
        results = [rmp_result("Mackenzie", "Havey", 1), rmp_result("Mackenzie", "Havey", 2)]
        self.assertEqual(self.update_with_results(results), (None, None, None))

    def test_unique_exact_match_is_stored(self):
        results = [rmp_result("Mackenzie", "Smith"), rmp_result("Mackenzie", "Havey")]
        self.assertEqual(
            self.update_with_results(results),
            (4.5, 3.1, "https://www.ratemyprofessors.com/professor/2543210"),
        )

    def test_failed_search_keeps_stored_values(self):
        self.assertEqual(self.update_with_results(None), (1.8, 2.5, SHARED_LINK))


if __name__ == "__main__":
    unittest.main()
