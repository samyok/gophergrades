from abc import ABC, abstractmethod
import pandas as pd
from nameparser import HumanName
from nameparser.config import Constants

# The registrar writes given names after the comma, so a word nameparser knows as a title is a first
# name there ("Suen,King Yiu"). The titles the files do hold are "Professor" ("Allen,Professor B"),
# "Dr." ("Hastings,Dr. Angie") and "Md", the abbreviation of Mohammad written before the name the
# person goes by ("Bhuiyan,Md Momen").
# It writes degrees after the surname ("Gaston MSW,LICSW,Rosie"); the ones added here are those it
# uses that nameparser does not know.
NAME_CONSTANTS = Constants(titles=["professor", "dr", "md"])
NAME_CONSTANTS.suffix_acronyms.add("licsw", "msw", "vmd")

class CleanBase(ABC):
    """Base class for data cleaning operations."""

    @abstractmethod
    def fetch_unknown_prof(self, x: pd.DataFrame) -> pd.DataFrame:
        """Abstract method to find professor names for courses.
        
        Occasionally the data provided is incomplete and is missing professor names. 
        This function looks up the professor name based on the course information provided.
        :param x: DataFrame containing course information.
        :return: DataFrame with updated professor names.
        """
        pass

    def format_name(self, x: str) -> str:
        """This function cleans up professor names to a more standardized format.
        
        Data may contain terms such as "PhD", "MD", etc. which are not needed for display.
        :param x: The name string to be formatted.
        :return: Standardized name string.
        """
        if x == "Unknown Instructor":
            return x
        try:
            pieces = x.split(",")
        except AttributeError:
            print(f"Failed to parse {x}")
            return x
        # Degrees between the surname and the given names ("Warren,PhD,Clinton") would be read as the first name.
        degrees = pieces[1:-1]
        if degrees and all(HumanName(constants=NAME_CONSTANTS).is_suffix(degree.split()) for degree in degrees):
            x = f"{pieces[0]},{pieces[-1]}"
        name = HumanName(x, constants=NAME_CONSTANTS)
        if not name.last:
            # A lone given name that is a title ("Khan,Md") is the first name.
            return f"{name.title} {name.first}".strip()
        return f"{name.first} {name.last}"
