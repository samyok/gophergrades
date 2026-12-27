# courseInfo.py - Handles API calls to UMN CourseInfo API for course attributes/libed information
# credit to https://github.com/003MattB/ScheduleBuilderImproved this github for saving us on how to use courseInfo

from .abstract import EnhanceBase
from db.Models import DepartmentDistribution, ClassDistribution, Libed, Session, and_
import requests
import datetime
from mapping.mappings import libed_mapping, catalog_mapping

# The attributes a Twin Cities course number carries in its last letter.
SUFFIX_LIBEDS = {"W": ["Writing Intensive"], "H": ["Honors"], "V": ["Writing Intensive", "Honors"]}


class CourseInfoEnhance(EnhanceBase):
    
    def _calculate_current_term(self) -> str:
        """
        Calculates the current UMN term code (STERM) based on the current date.
        Example: Fall 2025 -> (2025-1900) = 125, code = 9 -> "1259"
        """
        now = datetime.datetime.now()
        year = now.year
        month = now.month

        if 1 <= month <= 5:  # Spring
            semester_code = '3'
        elif 6 <= month <= 8:  # Summer
            semester_code = '5'
        else:  # Fall
            semester_code = '9'
        
        sterm = f"{year - 1900}{semester_code}"
        return sterm
    
    def enhance_helper(self, dept_dist: DepartmentDistribution) -> None:
        dept = dept_dist.dept_abbr
        campus = dept_dist.campus
        campus_str = str(campus)

        # Only process UMNTC and UMNRO campuses
        if campus_str not in ["UMNTC", "UMNRO"]:
            return
        
        current_term = self._calculate_current_term()
        link = f"https://courses.umn.edu/campuses/{campus_str.lower()}/terms/{current_term}/courses.json?q=subject_id={dept}"

        with requests.get(link) as url:
            try:
                req = url.json()
                courses = req.get("courses", [])
            except ValueError as e:
                print("[CI Enhance] JSON Error:", e)
                return
            
        for course in courses:
            course_nbr = course["catalog_number"]
            session = Session()
            class_dist = session.query(ClassDistribution).filter(and_(ClassDistribution.dept_abbr == dept, ClassDistribution.course_num == course_nbr, ClassDistribution.campus == campus)).first()
            if class_dist:

                class_dist.cred_min = course["credits_minimum"]
                class_dist.cred_max = course["credits_maximum"]
                class_dist.onestop = f"https://{catalog_mapping.get(campus_str)}.catalog.prod.coursedog.com/courses/{course['course_id']}1"
                class_dist.onestop_desc = course["description"]
                class_dist.class_desc = course["title"]

                class_dist.libeds.clear()
                
                for attribute in course.get("course_attributes", []):
                    family = attribute.get("family", "")
                    attr_id = attribute.get("attribute_id", "")
                    api_key = f"{family}_{attr_id}"
                    
                    if api_key in libed_mapping:
                        libed_name = libed_mapping[api_key]
                    elif attr_id in libed_mapping:
                        libed_name = libed_mapping[attr_id]
                    else:
                        continue
                    # Removed logging for libed not found due to many irrelevant unmapped attributes making it hard to monitor
                    # [CI Enhanced] Libed mapping not found for attribute: ONL_ONLINE / ONLINE
                    # [CI Enhanced] Libed mapping not found for attribute: DELM_08 / 08
                    # There are more examples like this but they are not useful to log
                    
                    libed_dist = session.query(Libed).filter(Libed.name == libed_name).first()
                    if class_dist not in libed_dist.class_dists:
                        libed_dist.class_dists.append(class_dist)
                        
                print(f"[CI Enhance] Updated [{class_dist.campus}] {class_dist.dept_abbr} {class_dist.course_num} : Libeds: ({class_dist.libeds})")
            session.commit()
            session.close()

        if campus_str == "UMNTC":
            self._tag_unlisted_classes_by_suffix(dept_dist, {course["catalog_number"] for course in courses})

    def _tag_unlisted_classes_by_suffix(self, dept_dist: DepartmentDistribution, listed_course_nums: set[str]) -> None:
        """
        Tags the classes the catalog does not list for the current term, which have no attributes to read,
        with what their suffix says. A listed class keeps exactly what the catalog gives it.
        """
        with Session() as session:
            libeds = {libed.name: libed for libed in session.query(Libed)}
            class_dists = session.query(ClassDistribution).filter(and_(ClassDistribution.dept_abbr == dept_dist.dept_abbr, ClassDistribution.campus == dept_dist.campus))
            for class_dist in class_dists:
                if class_dist.course_num in listed_course_nums:
                    continue
                for libed_name in SUFFIX_LIBEDS.get(class_dist.course_num[-1], []):
                    if libeds[libed_name] not in class_dist.libeds:
                        class_dist.libeds.append(libeds[libed_name])
            session.commit()
