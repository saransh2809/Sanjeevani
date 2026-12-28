"""Offline English-to-Devanagari name transliterator for Indian patient names."""

from __future__ import annotations

import re

# If text already contains Devanagari characters, return as-is.
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")

# High-frequency Indian first names & surnames (especially Chhattisgarh / Central India).
_COMMON_WORDS = {
    "aaditya": "आदित्य", "aditya": "आदित्य", "aarti": "आरती", "arti": "आरती",
    "abhishek": "अभिषेक", "ajay": "अजय", "akash": "आकाश", "amit": "अमित",
    "anil": "अनिल", "anita": "अनीता", "anjali": "अंजली", "ankit": "अंकित",
    "arjun": "अर्जुन", "arun": "अरुण", "asha": "आशा", "ashish": "आशीष",
    "ashok": "अशोक", "bharat": "भरत", "bharti": "भारती", "bhavna": "भावना",
    "deepak": "दीपक", "dev": "देव", "devi": "देवी", "dinesh": "दिनेश",
    "durga": "दुर्गा", "ganesh": "गणेश", "ganga": "गंगा", "geeta": "गीता",
    "gita": "गीता", "gopal": "गोपाल", "govind": "गोविंद", "hari": "हरि",
    "harish": "हरीश", "hemant": "हेमंत", "indira": "इंदिरा", "ishwar": "ईश्वर",
    "jagdish": "जगदीश", "jaya": "जया", "jitendra": "जितेंद्र", "jyoti": "ज्योति",
    "kailash": "कैलाश", "kamal": "कमल", "kamla": "कमला", "kanta": "कांता",
    "karan": "करण", "kavita": "कविता", "kiran": "किरण", "kishore": "किशोर",
    "komal": "कोमल", "krishna": "कृष्ण", "kumar": "कुमार", "kumari": "कुमारी",
    "lakhan": "लखन", "lakshmi": "लक्ष्मी", "laxmi": "लक्ष्मी", "lal": "लाल",
    "lata": "लता", "madan": "मदन", "madhu": "मधु", "mahesh": "महेश",
    "mamta": "ममता", "manisha": "मनीषा", "manju": "मंजू", "manoj": "मनोज",
    "maya": "माया", "meena": "मीना", "meera": "मीरा", "mohan": "मोहन",
    "mohit": "मोहित", "mukesh": "मुकेश", "munna": "मुन्ना", "narayan": "नारायण",
    "naresh": "नरेश", "neha": "नेहा", "neeraj": "नीरज", "nirmala": "निर्मला",
    "nisha": "निशा", "nitin": "नितिन", "om": "ओम", "pankaj": "पंकज",
    "parvati": "पार्वती", "pawan": "पवन", "pooja": "पूजा", "puja": "पूजा",
    "prakash": "प्रकाश", "pramod": "प्रमोद", "prasad": "प्रसाद", "prashant": "प्रशांत",
    "pratap": "प्रताप", "preeti": "प्रीति", "prem": "प्रेम", "priya": "प्रिया",
    "pushpa": "पुष्पा", "radha": "राधा", "rahul": "राहुल", "raj": "राज",
    "raja": "राजा", "rajesh": "राजेश", "rajeshwari": "राजेश्वरी", "rakesh": "राकेश",
    "ram": "राम", "ramesh": "रमेश", "rani": "रानी", "ravi": "रवि",
    "ravindra": "रविंद्र", "rekha": "रेखा", "rinku": "रिंकू", "rohit": "रोहित",
    "sandeep": "संदीप", "sandhya": "संध्या", "sanjay": "संजय", "santosh": "संतोष",
    "sapna": "सपना", "saransh": "सारांश", "sarita": "सरिता", "satish": "सतीश",
    "savita": "सविता", "seema": "सीमा", "shankar": "शंकर", "shanti": "शांति",
    "sheetal": "शीतल", "shiv": "शिव", "shiva": "शिवा", "shyam": "श्याम",
    "sita": "सीता", "smita": "स्मिता", "sneha": "स्नेहा", "soni": "सोनी",
    "sonia": "सोनिया", "sonu": "सोनू", "subhash": "सुभाष", "sudha": "सुधा",
    "sunil": "सुनील", "sunita": "सुनीता", "suraj": "सूरज", "suresh": "सुरेश",
    "sushma": "सुषमा", "swati": "स्वाति", "tara": "तारा", "umesh": "उमेश",
    "usha": "उषा", "vandana": "वंदना", "vijay": "विजय", "vikas": "विकास",
    "vikram": "विक्रम", "vimal": "विमल", "vinod": "विनोद", "vishal": "विशाल",
    "vivek": "विवेक", "yash": "यश", "yogesh": "योगेश",
    # Common surnames
    "agrawal": "अग्रवाल", "agarwal": "अग्रवाल", "ahirwar": "अहिरवार", "banjara": "बंजारा",
    "bhargava": "भार्गव", "chandra": "चंद्रा", "chandrakar": "चंद्राकर", "chaudhary": "चौधरी",
    "chauhan": "चौहान", "choudhary": "चौधरी", "das": "दास", "deshmukh": "देशमुख",
    "dewangan": "देवांगन", "dubey": "दुबे", "garg": "गर्ग", "gautam": "गौतम",
    "gond": "गोंड", "gupta": "गुप्ता", "jain": "जैन", "jaiswal": "जायसवाल",
    "joshi": "जोशी", "kashyap": "कश्यप", "kaur": "कौर", "khan": "खान",
    "khatri": "खत्री", "korram": "कोराम", "kurre": "कुर्रे", "mahto": "महतो",
    "malik": "मलिक", "mandavi": "मंडावी", "markam": "मरकाम", "mehta": "मेहता",
    "mishra": "मिश्रा", "nair": "नायर", "netam": "नेताम", "pandey": "पांडेय",
    "patel": "पटेल", "pathak": "पाठक", "prajapati": "प्रजापति", "rai": "राय",
    "rajput": "राजपूत", "rao": "राव", "rathore": "राठौर", "rawat": "रावत",
    "sahu": "साहू", "saxena": "सक्सेना", "sen": "सेन", "sharma": "शर्मा",
    "shrivastava": "श्रीवास्तव", "srivastava": "श्रीवास्तव", "shukla": "शुक्ला",
    "singh": "सिंह", "sinha": "सिन्हा", "sonkar": "सोनकर", "suryavanshi": "सूर्यवंशी",
    "tandon": "टंडन", "thakur": "ठाकुर", "tiwari": "तिवारी", "tripathi": "त्रिपाठी",
    "verma": "वर्मा", "vishwakarma": "विश्वकर्मा", "yadav": "यादव",
}

_VOWELS_INDEP = {
    "aa": "आ", "ai": "ऐ", "au": "औ", "ee": "ई", "oo": "ऊ",
    "a": "अ", "e": "ए", "i": "इ", "o": "ओ", "u": "उ",
}

_VOWELS_MATRA = {
    "aa": "ा", "ai": "ै", "au": "ौ", "ee": "ी", "oo": "ू",
    "a": "", "e": "े", "i": "ि", "o": "ो", "u": "ु",
}

_CONSONANTS = [
    ("ksh", "क्ष"), ("gya", "ज्ञ"),
    ("kh", "ख"), ("gh", "घ"), ("ch", "च"), ("jh", "झ"),
    ("th", "थ"), ("dh", "ध"), ("ph", "फ"), ("bh", "भ"), ("sh", "श"),
    ("k", "क"), ("g", "ग"), ("c", "क"), ("j", "ज"), ("t", "त"), ("d", "द"),
    ("n", "न"), ("p", "प"), ("f", "फ"), ("b", "ब"), ("m", "म"), ("y", "य"),
    ("r", "र"), ("l", "ल"), ("v", "व"), ("w", "व"), ("s", "स"), ("h", "ह"),
    ("z", "ज़"), ("q", "क"), ("x", "क्स"),
]


def _transliterate_word(word: str) -> str:
    clean = re.sub(r"[^a-zA-Z]", "", word).lower()
    if not clean:
        return ""
    if clean in _COMMON_WORDS:
        return _COMMON_WORDS[clean]

    out: list[str] = []
    i = 0
    n = len(clean)
    while i < n:
        # Match consonant
        cons_match = None
        for latin, dev in _CONSONANTS:
            if clean.startswith(latin, i):
                cons_match = (latin, dev)
                break
        if cons_match:
            latin, dev = cons_match
            i += len(latin)
            # Match following vowel
            vow_match = None
            for vlat in ("aa", "ai", "au", "ee", "oo", "a", "e", "i", "o", "u"):
                if clean.startswith(vlat, i):
                    vow_match = vlat
                    break
            if vow_match:
                if vow_match == "a":
                    out.append(dev)
                else:
                    out.append(dev + _VOWELS_MATRA[vow_match])
                i += len(vow_match)
            else:
                # Word-final consonant drops halant for natural Hindi spelling
                if i < n:
                    out.append(dev + "्")
                else:
                    out.append(dev)
            continue

        # Match independent vowel
        vow_match = None
        for vlat in ("aa", "ai", "au", "ee", "oo", "a", "e", "i", "o", "u"):
            if clean.startswith(vlat, i):
                vow_match = vlat
                break
        if vow_match:
            out.append(_VOWELS_INDEP[vow_match])
            i += len(vow_match)
            continue

        i += 1
    return "".join(out)


def transliterate_name_to_hindi(name: str) -> str:
    raw = (name or "").strip()
    if not raw:
        return ""
    if _DEVANAGARI_RE.search(raw):
        return raw
    words = [w for w in raw.split() if w.strip()]
    return " ".join(filter(None, (_transliterate_word(w) for w in words)))
