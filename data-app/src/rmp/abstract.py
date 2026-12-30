from abc import ABC, abstractmethod
from db.Models import ClassDistribution, Distribution, Professor, Session
from multiprocessing import Pool
from sqlalchemy import select
from aiohttp import encode_basic_auth
from gql.transport.aiohttp import AIOHTTPTransport
from gql import Client, gql

class AbstractRMP(ABC):
    """Defines the interface to get reviews from Rate My Professor (RMP)."""

    def __init__(self):
        self.SCHOOLS = [
            {"id": "U2Nob29sLTEyNTc=", "name": "University of Minnesota, Twin Cities"},  # University of Minnesota, Twin Cities
            {"id": "U2Nob29sLTEzNzI=", "name": "University of Minnesota, Duluth"},  # University of Minnesota, Duluth
            {"id": "U2Nob29sLTE0MjQ4", "name": "University of Minnesota, Rochester"},  # University of Minnesota, Rochester
            {"id": "U2Nob29sLTQyODA=", "name": "University of Minnesota, Morris"},  # University of Minnesota, Morris
            {"id": "U2Nob29sLTQ2MDM=", "name": "University of Minnesota, Crookston"}  # University of Minnesota, Crookston
        ]
        RMPHeaders = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3",
            "Origin": "https://www.ratemyprofessors.com",
            "Referer": "https://www.ratemyprofessors.com/",
            "Sec-Fetch-Site": "same-origin",
            "Sec-Fetch-Mode": "cors",
            "Authorization": encode_basic_auth("test", "test"),
        }
        self.transport = AIOHTTPTransport(url="https://www.ratemyprofessors.com/graphql", headers=RMPHeaders)
        self.gqlClient = Client(transport=self.transport, fetch_schema_from_transport=False)



    def get_prof_by_school_and_name(self, college: dict[str, str], professor_name: str) -> list[dict[str, str | float | int]] | None:
        """Returns the search results for a name at one school, or None when the search itself failed."""
        query = gql("""
            query NewSearchTeachersQuery($professorName: String!, $schoolID: ID!){
                newSearch{
                    teachers(query: {text: $professorName, schoolID: $schoolID}, first: 300){
                        edges{
                            node{
                                avgDifficulty
                                avgRating
                                numRatings
                                id
                                firstName
                                lastName
                                legacyId
                                school{
                                    id
                                }
                            }
                        }
                    }
                }
            }
        """)
        try:
            result = self.gqlClient.execute(query, variable_values={"professorName": professor_name, "schoolID": college["id"]})
        except TimeoutError:
            print(f"[RMP ERROR] Timeout when searching for {professor_name} at {college['name']}")
            return None
        except Exception as e:
            print(f"[RMP ERROR] Unknown error {e} when searching for {professor_name} at {college['name']}")
            return None
        print(f"[RMP GQL] Searched for {professor_name} at {college['name']}")
        return result["newSearch"]["teachers"]["edges"]


    @abstractmethod
    def update_prof_by_name(self, prof: Professor) -> None:
        pass

    def shown_profs(self) -> list[Professor]:
        """Returns the professors the site has a page for: those who taught a Twin Cities class."""
        twin_cities_prof_ids = select(Distribution.professor_id).join(ClassDistribution, Distribution.class_id == ClassDistribution.id).where(ClassDistribution.campus == "UMNTC")
        session = Session()
        try:
            return session.query(Professor).filter(Professor.id.in_(twin_cities_prof_ids)).order_by(Professor.name).all()
        finally:
            session.close()

    def update_profs(self) -> None:
        profs = self.shown_profs()
        # Any higher gets rate limited by RMP
        with Pool(5) as p:
            p.map(self.update_prof_by_name, profs)
