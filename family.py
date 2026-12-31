"""YOUR FAMILY. This is the only file with facts in it. Everything else is generated from it.

The people below are INVENTED, to show how it works. Replace them with your own.
After every change run ./view.sh (look at it) or ./publish.sh (update the private site).
"""

TITLE = "The Example family"
SUBTITLE = "A made-up family, to show how the archive works"
START = "I001"          # the person the tree starts from: you

# Where each fact comes from. key: (title, detail, link or "")
SOURCES = {
    "FAM": ("Family information", "Told by the family, 2026", ""),
    "REG": ("Birth register of Exampletown, 1901", "Entry 12, read from the scanned page", "https://example.org/register/12"),
    "LST": ("Passenger list, 1935", "A name and an age only", "https://example.org/list/7"),
}

# How sure we are of a person:
#   record    an official record names them         testimony  somebody who was there said so
#   family    the family says so                   strong     several clues agree, no single proof
#   lead      a possible match. Never use it to climb another generation.
#
# Ids are permanent: never renumber, never reuse. Take the next free number.
# Ids must stay neutral (I001). An id with a name in it fails the privacy check.
# living: True = alive (hidden in any public copy) · False = dead · None = not known
# born / died: (date, place). Dates: "9 MAY 1901", "MAY 1901", "1901", "ABT 1901", "BEF 1901", "AFT 1901".
#   A dead person with no date: died=("Y", "")
# he: the name in Hebrew, or "" if you do not need Hebrew.
PEOPLE = {
    "I001": dict(given="Noa", surname="Example", he="נועה דוגמה", sex="F", living=True, grade="family",
                 facts=[("The starting point of this tree.", "FAM")]),
    "I002": dict(given="Amos", surname="Example", he="עמוס דוגמה", sex="M", living=True, grade="family",
                 facts=[("Father of the person the tree starts from.", "FAM")]),
    "I003": dict(given="Rina", surname="Sample", he="רינה סמפל", sex="F", living=True, grade="family",
                 facts=[("Mother of the person the tree starts from.", "FAM")]),
    "I004": dict(given="Baruch", surname="Example", he="ברוך דוגמה", sex="M", living=False, grade="record",
                 born=("12 MAR 1901", "Exampletown"), died=("4 JUN 1970", "Haifa, Israel"), buried="Haifa, Israel",
                 occupation="Carpenter",
                 facts=[("His birth entry names his parents as Yosef and Dina.", "REG"),
                        ("A Baruch Example, aged 34, is on a passenger list of 1935. The name and the age fit, so this is probably him. The list names no relatives, so it is not proof.", "LST")]),
    "I005": dict(given="Miriam", surname="Model", he="מרים מודל", sex="F", living=False, grade="family",
                 born=("ABT 1908", ""), died=("Y", ""),
                 facts=[("Baruch's wife. The family does not remember her parents.", "FAM")]),
    "I006": dict(given="Yosef", surname="Example", he="יוסף דוגמה", sex="M", living=False, grade="record",
                 died=("Y", ""), facts=[("Named as the father in Baruch's birth entry.", "REG")]),
    "I007": dict(given="Dina", surname="", he="דינה", sex="F", living=False, grade="record",
                 died=("Y", ""), facts=[("Named as the mother in Baruch's birth entry. Her birth surname is not given.", "REG")]),
}

# (husband or None, wife or None, [children])
FAMILIES = [
    ("I002", "I003", ["I001"]),
    ("I004", "I005", ["I002"]),
    ("I006", "I007", ["I004"]),
]

# Every place used above. (country today, latitude, longitude, how exact: city / county / region / country)
PLACES = {
    "Exampletown": ("Slovakia", 48.894, 18.044, "country"),
    "Haifa, Israel": ("Israel", 32.819, 34.999, "city"),
}

# Life events that are not birth, death or burial. ("I004 I005" = both), kind, date or None, place or None, text, source
# kinds: marriage, migration, residence, military
EVENTS = [
    ("I004", "migration", "1935", "Haifa, Israel", "Came by ship, if the passenger list is his", "LST"),
]

# The map draws a journey between any two dated places. List the ones no source describes, so they are not drawn.
NOT_JOURNEYS = set()

# Sources that disagree. Show both; never pick one quietly.
# person, title, what each source says, where it stands, open / resolved, "SOURCE KEYS"
CONFLICTS = [
    ("I004", "Year of birth", "1901 in the birth register. The family always said 1903.",
     "1901 is shown, because the register was written that year.", "open", "REG FAM"),
]

# What is still missing, and the record that would answer it. status: partial (there is a trail) / cold (there is none)
QUESTIONS = [
    ("I005", "cold", "Who were Miriam's parents?", "Her headstone. A Hebrew stone usually names the father."),
    ("I007", "partial", "What was Dina's birth surname?", "Her marriage entry in the Exampletown register."),
]

# title, subtitle, era, region, tag (discovery / migration), "PEOPLE", one line, body, "SOURCES"
STORIES = [
    ("A name in a register", "How one page added a generation", "1901", "Exampletown", "discovery", "I004 I006 I007",
     "The family knew Baruch. One page gave him parents.",
     "Nobody alive remembered the names of Baruch's parents. His birth entry has both.", "REG"),
]

# Pictures. file, category (portrait / document / headstone / obituary), "PEOPLE", caption, source
# If a living person is in the picture or named in the caption, it is left out of public copies by itself.
PICTURES = [
    ("sources/example-register.png", "document", "I004 I006 I007", "Baruch's birth entry (an invented example)", "REG"),
]

# Extra words that must never appear in a public copy: nicknames, married names, street names, phone numbers.
PRIVATE_WORDS = []
