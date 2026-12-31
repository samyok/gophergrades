import unittest
from base64 import b64encode
from unittest.mock import patch

from gql.transport.exceptions import TransportQueryError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from db.Models import Base, ClassDistribution, DepartmentDistribution, Distribution, Professor
from src.rmp.rmp import RMP

SHARED_LINK = "https://www.ratemyprofessors.com/professor/1406081"


TWIN_CITIES = "U2Nob29sLTEyNTc="


def rmp_result(first_name, last_name, legacy_id=2543210, school=TWIN_CITIES):
    return {"node": {"firstName": first_name, "lastName": last_name, "avgRating": 4.5, "avgDifficulty": 3.1, "numRatings": 12, "legacyId": legacy_id, "school": {"id": school}}}


def unrated_rmp_result(first_name, last_name, legacy_id=2066361):
    """A profile nobody has rated, as RMP returns it: averages of 0 on its scale of 1 to 5."""
    return {"node": {"firstName": first_name, "lastName": last_name, "avgRating": 0, "avgDifficulty": 0, "numRatings": 0, "legacyId": legacy_id}}


class TransportTest(unittest.TestCase):
    def test_requests_verify_the_tls_certificate(self):
        self.assertIs(RMP().transport.ssl, True)

    def test_requests_carry_the_basic_authorization_header(self):
        transport = RMP().transport
        self.assertEqual(transport.headers["Authorization"], "Basic " + b64encode(b"test:test").decode())
        self.assertIsNone(transport.auth)


class ShownProfsTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine)
        patcher = patch("src.rmp.abstract.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

        def taught(campus):
            return [Distribution(classdist=ClassDistribution(campus=campus, dept_abbr="MATH", course_num="1271", class_desc="Calculus I", total_students=0, total_grades={}))]

        with self.Session() as session:
            session.add_all(DepartmentDistribution(campus=campus, dept_abbr="MATH", dept_name="Mathematics") for campus in ["UMNTC", "UMNDL"])
            session.add_all([
                Professor(id=1, name="Zoe Twin Cities", dists=taught("UMNTC")),
                Professor(id=2, name="Duluth Only", dists=taught("UMNDL")),
                Professor(id=3, name="Both Campuses", dists=taught("UMNDL") + taught("UMNTC")),
                Professor(id=4, name="No Classes"),
            ])
            session.commit()

    def test_only_professors_of_a_twin_cities_class_are_returned_by_name(self):
        self.assertEqual([prof.name for prof in RMP().shown_profs()], ["Both Campuses", "Zoe Twin Cities"])

    def test_only_shown_professors_are_searched_for(self):
        searched = []
        rmp = RMP()
        with patch("src.rmp.abstract.Pool") as pool:
            pool.return_value.__enter__.return_value.map.side_effect = lambda update, profs: searched.extend(prof.name for prof in profs)
            rmp.update_profs()
        self.assertEqual(searched, ["Both Campuses", "Zoe Twin Cities"])


class UpdateProfByNameTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine)
        patcher = patch("src.rmp.rmp.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)
        # The linked profile is gone, so the names are searched.
        patcher = patch.object(RMP, "get_prof_by_id", return_value=[])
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

    def test_unrated_profile_is_linked_without_a_score(self):
        self.assertEqual(
            self.update_with_results([unrated_rmp_result("Mackenzie", "Havey")]),
            (None, None, "https://www.ratemyprofessors.com/professor/2066361"),
        )

    def test_failed_search_keeps_stored_values(self):
        self.assertEqual(self.update_with_results(None), (1.8, 2.5, SHARED_LINK))


class UpdateProfWithNameVariantTest(unittest.TestCase):
    """Ariel Ibarra Pino is listed in professor_name_variants as the kept name of Ariel Pino."""

    LINK = "https://www.ratemyprofessors.com/professor/2758337"

    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine)
        patcher = patch("src.rmp.rmp.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)
        # The linked profile is gone, so the names are searched.
        patcher = patch.object(RMP, "get_prof_by_id", return_value=[])
        patcher.start()
        self.addCleanup(patcher.stop)

        # The rating the migration moved over from the profile RMP has under the short name.
        with self.Session() as session:
            session.add(Professor(id=717, name="Ariel Ibarra Pino", RMP_score=3.6, RMP_diff=2.9, RMP_link=self.LINK))
            session.commit()
            self.prof = session.get(Professor, 717)

    def update_with_results(self, results_by_name):
        rmp = RMP()
        rmp.SCHOOLS = rmp.SCHOOLS[:1]
        searched = []

        def search(school, name):
            searched.append(name)
            return results_by_name[name]

        with patch.object(RMP, "get_prof_by_school_and_name", side_effect=search):
            rmp.update_prof_by_name(self.prof)
        with self.Session() as session:
            prof = session.get(Professor, 717)
            return (prof.RMP_score, prof.RMP_diff, prof.RMP_link), searched

    def test_a_profile_under_the_name_without_the_middle_name_is_kept(self):
        results = [rmp_result("Ariel", "Pino", 2758337), rmp_result("Ariel", "Hernandez")]

        values, searched = self.update_with_results({"Ariel Ibarra Pino": results, "Ariel Pino": results})

        self.assertEqual(values, (4.5, 3.1, self.LINK))
        self.assertEqual(searched, ["Ariel Ibarra Pino", "Ariel Pino"])

    def test_a_stored_name_in_another_letter_case_has_the_same_other_names(self):
        with self.Session() as session:
            session.get(Professor, 717).name = "Ariel Ibarra PINO"
            session.commit()
            self.prof = session.get(Professor, 717)
        results = [rmp_result("Ariel", "Pino", 2758337)]

        values, searched = self.update_with_results({"Ariel Ibarra PINO": results, "Ariel Pino": results})

        self.assertEqual(values, (4.5, 3.1, self.LINK))
        self.assertEqual(searched, ["Ariel Ibarra PINO", "Ariel Pino"])

    def test_a_profile_under_the_stored_name_comes_first(self):
        results = [rmp_result("Ariel Ibarra", "Pino", 1), rmp_result("Ariel", "Pino", 2)]

        values, searched = self.update_with_results({"Ariel Ibarra Pino": results})

        self.assertEqual(values, (4.5, 3.1, "https://www.ratemyprofessors.com/professor/1"))
        self.assertEqual(searched, ["Ariel Ibarra Pino"])

    def test_no_profile_under_either_name_clears_stored_values(self):
        results = [rmp_result("Ariel", "Hernandez")]

        values, _ = self.update_with_results({"Ariel Ibarra Pino": results, "Ariel Pino": results})

        self.assertEqual(values, (None, None, None))

    def test_failed_search_for_the_other_name_keeps_stored_values(self):
        values, _ = self.update_with_results({"Ariel Ibarra Pino": [], "Ariel Pino": None})

        self.assertEqual(values, (3.6, 2.9, self.LINK))


class UpdateProfWithRespelledNameTest(unittest.TestCase):
    """RMP spells a profile as its author typed it: "Gregory  Pawloski", "Colin Deyoung", "Vivian Franco Diaz"."""

    LINK = "https://www.ratemyprofessors.com/professor/2543210"

    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine)
        patcher = patch("src.rmp.rmp.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)
        # The linked profile is gone, so the names are searched.
        patcher = patch.object(RMP, "get_prof_by_id", return_value=[])
        patcher.start()
        self.addCleanup(patcher.stop)

    def update_with_results(self, name, results):
        with self.Session() as session:
            # Replaces the professor of an earlier subtest.
            session.merge(Professor(id=1, name=name, RMP_score=4.0, RMP_diff=2.0, RMP_link=self.LINK))
            session.commit()
            prof = session.get(Professor, 1)
        rmp = RMP()
        rmp.SCHOOLS = rmp.SCHOOLS[:1]
        with patch.object(RMP, "get_prof_by_school_and_name", return_value=results):
            rmp.update_prof_by_name(prof)
        with self.Session() as session:
            prof = session.get(Professor, 1)
            return prof.RMP_score, prof.RMP_diff, prof.RMP_link

    def test_a_profile_spelled_with_other_spacing_is_kept(self):
        for first_name, last_name in [("Gregory ", "Pawloski"), (" Gregory", "Pawloski "), ("Gregory", " Pawloski")]:
            with self.subTest(first_name=first_name, last_name=last_name):
                self.assertEqual(self.update_with_results("Gregory Pawloski", [rmp_result(first_name, last_name)]), (4.5, 3.1, self.LINK))

    def test_a_profile_spelled_in_another_letter_case_is_kept(self):
        self.assertEqual(self.update_with_results("Colin DeYoung", [rmp_result("Colin", "Deyoung")]), (4.5, 3.1, self.LINK))

    def test_a_profile_spelled_without_the_accent_is_kept(self):
        self.assertEqual(self.update_with_results("Vivian Franco Díaz", [rmp_result("Vivian", "Franco Diaz")]), (4.5, 3.1, self.LINK))

    def test_a_profile_spelled_with_a_decomposed_accent_is_kept(self):
        self.assertEqual(self.update_with_results("Vivian Franco Díaz", [rmp_result("Vivian", "Franco Di\u0301az")]), (4.5, 3.1, self.LINK))

    def test_the_profile_spelled_as_stored_comes_before_a_respelled_one(self):
        results = [rmp_result("Colin", "Deyoung", 1), rmp_result("Colin", "DeYoung", 2)]
        self.assertEqual(
            self.update_with_results("Colin DeYoung", results),
            (4.5, 3.1, "https://www.ratemyprofessors.com/professor/2"),
        )

    def test_two_respelled_profiles_are_ambiguous(self):
        results = [rmp_result("Colin", "Deyoung", 1), rmp_result("colin", "deyoung", 2)]
        self.assertEqual(self.update_with_results("Colin DeYoung", results), (None, None, None))

    def test_a_differently_named_profile_is_not_attached(self):
        # The profiles the shipped database held for these people before they were cleared.
        for name, first_name, last_name in [
            ("Bradford Delapena", "Adriana", "Bradford"),
            ("Archelle Georgiou", "Tryphon", "Georgiou"),
            ("Megan Gunnar", "John", "Gunnar Carlsson"),
            ("Lepp", "Richard", "Leppert"),
            ("Mick Kuehn", "Rose", "Kuehni"),
            ("Paloma Gonzalez Bellido", "Paloma", "Gonzalez-Bellido"),
        ]:
            with self.subTest(name=name):
                self.assertEqual(self.update_with_results(name, [rmp_result(first_name, last_name)]), (None, None, None))


class UpdateLinkedProfTest(unittest.TestCase):
    """A professor already linked to a profile is refreshed from that profile, not searched for."""

    LINK = "https://www.ratemyprofessors.com/professor/2758337"

    def setUp(self):
        engine = create_engine("sqlite://", poolclass=StaticPool)
        Base.metadata.create_all(engine)
        self.Session = sessionmaker(bind=engine)
        patcher = patch("src.rmp.rmp.Session", self.Session)
        patcher.start()
        self.addCleanup(patcher.stop)

    def update(self, profile, searched=(), link=LINK):
        """Returns the stored values and the requests made, with `profile` as the answer for the linked profile."""
        with self.Session() as session:
            session.add(Professor(id=717, name="Ariel Ibarra Pino", RMP_score=3.6, RMP_diff=2.9, RMP_link=link))
            session.commit()
            prof = session.get(Professor, 717)
        requests = []

        def fetch(legacy_id):
            requests.append(("profile", legacy_id))
            return profile

        def search(school, name):
            requests.append(("search", school["name"], name))
            return list(searched) if school["id"] == TWIN_CITIES else []

        with patch.object(RMP, "get_prof_by_id", side_effect=fetch), patch.object(RMP, "get_prof_by_school_and_name", side_effect=search):
            RMP().update_prof_by_name(prof)
        with self.Session() as session:
            prof = session.get(Professor, 717)
            return (prof.RMP_score, prof.RMP_diff, prof.RMP_link), requests

    def test_a_linked_professor_takes_one_request(self):
        values, requests = self.update([rmp_result("Ariel Ibarra", "Pino", 2758337)])

        self.assertEqual(values, (4.5, 3.1, self.LINK))
        self.assertEqual(requests, [("profile", "2758337")])

    def test_an_unlinked_professor_is_searched_for_at_every_school(self):
        values, requests = self.update(None, searched=[rmp_result("Ariel Ibarra", "Pino")], link=None)

        self.assertEqual(values, (4.5, 3.1, "https://www.ratemyprofessors.com/professor/2543210"))
        self.assertEqual([request[0] for request in requests], ["search"] * 5)

    def test_a_failed_request_keeps_stored_values_without_searching(self):
        values, requests = self.update(None)

        self.assertEqual(values, (3.6, 2.9, self.LINK))
        self.assertEqual(requests, [("profile", "2758337")])

    def test_a_linked_profile_that_is_not_theirs_any_more_is_searched_for_again(self):
        for reason, profile in [
            ("gone", []),
            ("renamed", [rmp_result("Ariel", "Hernandez", 2758337)]),
            ("at another university", [rmp_result("Ariel Ibarra", "Pino", 2758337, school="U2Nob29sLTE=")]),
        ]:
            with self.subTest(reason=reason):
                values, requests = self.update(profile)

                self.assertEqual(values, (None, None, None))
                self.assertEqual([request[0] for request in requests], ["profile"] + ["search"] * 10)
                with self.Session() as session:
                    session.query(Professor).delete()
                    session.commit()

    def test_a_profile_under_the_stored_name_replaces_a_linked_one_under_another_name(self):
        for reason, first_name in [("their other name", "Ariel"), ("respelled", "ariel ibarra")]:
            with self.subTest(reason=reason):
                values, requests = self.update([rmp_result(first_name, "Pino", 2758337)], searched=[rmp_result(first_name, "Pino", 2758337), rmp_result("Ariel Ibarra", "Pino", 1)])

                self.assertEqual(values, (4.5, 3.1, "https://www.ratemyprofessors.com/professor/1"))
                self.assertEqual([request[0] for request in requests], ["profile"] + ["search"] * 5)
                with self.Session() as session:
                    session.query(Professor).delete()
                    session.commit()

    def test_a_link_that_is_not_a_profile_address_is_searched_for(self):
        _, requests = self.update(None, link="")

        self.assertEqual([request[0] for request in requests], ["search"] * 10)


class GetProfByIdTest(unittest.TestCase):
    def fetch(self, **answer):
        rmp = RMP()
        with patch.object(rmp.gqlClient, "execute", **answer) as execute:
            return rmp.get_prof_by_id("1406081"), execute

    def test_the_profile_is_asked_for_by_its_node_id(self):
        profile = rmp_result("Lydia", "MacKenzie", 1406081)

        matches, execute = self.fetch(return_value=profile)

        self.assertEqual(matches, [profile])
        self.assertEqual(execute.call_args.kwargs["variable_values"], {"id": b64encode(b"Teacher-1406081").decode()})

    def test_a_profile_rmp_does_not_have_is_an_empty_list(self):
        not_found = TransportQueryError("Not Found", errors=[{"message": "Not Found", "path": ["node"]}])
        for answer in [{"return_value": {"node": None}}, {"side_effect": not_found}]:
            with self.subTest(answer=answer):
                self.assertEqual(self.fetch(**answer)[0], [])

    def test_a_failed_request_is_none(self):
        for error in [TimeoutError(), TransportQueryError("Internal", errors=[{"message": "Internal server error"}]), ConnectionError()]:
            with self.subTest(error=error):
                self.assertIsNone(self.fetch(side_effect=error)[0])


if __name__ == "__main__":
    unittest.main()
