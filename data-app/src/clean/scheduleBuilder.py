import pandas as pd
from abstract import CleanBase
import requests
from requests.adapters import HTTPAdapter
from urllib3.util import Retry
from typing import Optional
import warnings

warnings.filterwarnings("ignore")

API_URL = "https://schedulebuilder.umn.edu/api.php"
# Schedule Builder answers with these for terms and courses it does not serve.
REJECTED_STATUSES = (400, 404)
RETRIED_STATUSES = (500, 502, 503, 504)

class ScheduleBuilderCleaner(CleanBase):
    def __init__(self):
        super().__init__()
        retries = Retry(total=3, backoff_factor=1, status_forcelist=RETRIED_STATUSES, raise_on_status=False)
        self.session = requests.Session()
        self.session.mount(API_URL, HTTPAdapter(max_retries=retries))

    def fetch(self, params: dict) -> Optional[requests.Response]:
        """Query Schedule Builder, retrying outages.

        :return: The response, or None when Schedule Builder rejects the request.
        :raises requests.RequestException: If Schedule Builder is still failing or unreachable after the retries.
        """
        resp = self.session.get(API_URL, params=params)
        if resp.status_code in REJECTED_STATUSES:
            return None
        resp.raise_for_status()
        return resp

    def fetch_unknown_prof(self, x: pd.DataFrame) -> pd.DataFrame:
        dept = x["SUBJECT"].iloc[0]
        catalog_nbr = x["CATALOG_NBR"].iloc[0]
        if not x["NAME"].isnull().any():
            print(f"[SB PRESENT] Skipping search for {dept} {catalog_nbr}")
            return x
        
        term = str(x["TERM"].iloc[0])
        institution = str(x["INSTITUTION"].iloc[0])
        campus = str(x["CAMPUS"].iloc[0])

        course_resp = self.fetch(
            {
                "type": "course",
                "institution": institution,
                "campus": campus,
                "term": term,
                "subject": dept,
                "catalog_nbr": catalog_nbr,
            }
        )

        if course_resp is None:
            print(f"[SB REJECTED] No section data for {dept} {catalog_nbr}, using Unknown Instructor")
            return x.fillna({"NAME": "Unknown Instructor"})

        data = course_resp.json()
        
        sections = data.get("sections", [])

        if len(sections) == 0:
            # No data to work with.
            return x.fillna({"NAME": "Unknown Instructor"})

        sections_resp = self.fetch(
            {
                "type": "sections",
                "institution": institution,
                "campus": campus,
                "term": term,
                "class_nbrs": ", ".join([str(x) for x in data["sections"]]),
            }
        )

        if sections_resp is None:
            print(f"[SB REJECTED] No section data for {dept} {catalog_nbr}, using Unknown Instructor")
            return x.fillna({"NAME": "Unknown Instructor"})

        root = []
        children = []
        for item in sections_resp.json():
            if not item.get("auto_enroll_sections?"):
                if not item.get("meetings"):
                    # This course just doesn't meet so skip it
                    continue

                for meeting in item["meetings"]:
                    if meeting.get("instructors"):
                        instructor_info = meeting["instructors"][0]
                        root.append(
                            (
                                item["id"],
                                instructor_info.get("label_name", "Unknown Instructor"),
                                instructor_info.get("internet_id", ""),
                                item.get('section_number',"")
                            )
                        )
                        break
            else:
                children.append((item["section_number"], item["auto_enroll_sections"][0]))

        root_df = pd.DataFrame(root, columns=['id', 'NAME', 'INTERNET_ID', "CLASS_SECTION"])
        children_df = pd.DataFrame(children, columns=['CLASS_SECTION', 'root_id'])

        merged_instructors = pd.merge(root_df, children_df, left_on='id', right_on='root_id', how='outer')

        del merged_instructors['root_id']
        del merged_instructors['id']

        merged_instructors["CLASS_SECTION_y"].fillna(merged_instructors["CLASS_SECTION_x"], inplace=True)
        del merged_instructors["CLASS_SECTION_x"]
        merged_instructors.rename(columns={"CLASS_SECTION_y": "CLASS_SECTION"}, inplace=True)

        merged_total = pd.merge(x, merged_instructors, on='CLASS_SECTION', how='left')
        merged_total["NAME_x"].fillna(merged_total["NAME_y"], inplace=True)
        del merged_total["NAME_y"]
        merged_total.rename(columns={"NAME_x": "NAME"}, inplace=True)

        merged_total["INTERNET_ID_x"].fillna(merged_total["INTERNET_ID_y"], inplace=True)
        del merged_total["INTERNET_ID_y"]
        merged_total.rename(columns={"INTERNET_ID_x": "INTERNET_ID"}, inplace=True)

        merged_total["NAME"] = merged_total["NAME"].astype("string")
        merged_total["INTERNET_ID"] = merged_total["INTERNET_ID"].astype("string")

        merged_total["NAME"].fillna("Unknown Instructor", inplace=True)

        print(f"[SB SEARCH] Filled data for {dept} {catalog_nbr}")

        return merged_total

