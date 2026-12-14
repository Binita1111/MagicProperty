"""Reference data. Districts: Nepal's 77 districts by province (14+8+13+11+12+10+9), cross-checked against several public sources.
Municipalities: a PARTIAL list of well-known urban municipalities (Nepal has 753 local levels in total); extend it in the admin site."""

DISTRICTS = {
    "Koshi": ["Taplejung", "Panchthar", "Ilam", "Jhapa", "Morang", "Sunsari", "Dhankuta", "Terhathum", "Sankhuwasabha", "Bhojpur",
              "Solukhumbu", "Okhaldhunga", "Khotang", "Udayapur"],
    "Madhesh": ["Saptari", "Siraha", "Dhanusha", "Mahottari", "Sarlahi", "Rautahat", "Bara", "Parsa"],
    "Bagmati": ["Sindhuli", "Ramechhap", "Dolakha", "Sindhupalchok", "Kavrepalanchok", "Lalitpur", "Bhaktapur", "Kathmandu", "Nuwakot",
                "Rasuwa", "Dhading", "Makwanpur", "Chitwan"],
    "Gandaki": ["Gorkha", "Lamjung", "Tanahun", "Syangja", "Kaski", "Manang", "Mustang", "Myagdi", "Parbat", "Baglung", "Nawalpur"],
    "Lumbini": ["Parasi", "Rupandehi", "Kapilvastu", "Arghakhanchi", "Gulmi", "Palpa", "Dang", "Pyuthan", "Rolpa", "Eastern Rukum",
                "Banke", "Bardiya"],
    "Karnali": ["Dolpa", "Mugu", "Humla", "Jumla", "Kalikot", "Dailekh", "Jajarkot", "Western Rukum", "Salyan", "Surkhet"],
    "Sudurpashchim": ["Bajura", "Bajhang", "Darchula", "Baitadi", "Dadeldhura", "Doti", "Achham", "Kailali", "Kanchanpur"],
}

# district -> well-known municipalities (partial)
MUNICIPALITIES = {
    "Kathmandu": ["Kathmandu", "Budhanilkantha", "Tarakeshwar", "Gokarneshwar", "Tokha", "Chandragiri", "Kageshwari-Manohara", "Nagarjun",
                  "Kirtipur", "Shankharapur", "Dakshinkali"],
    "Lalitpur": ["Lalitpur", "Godawari", "Mahalaxmi"],
    "Bhaktapur": ["Bhaktapur", "Madhyapur Thimi", "Changunarayan", "Suryabinayak"],
    "Kaski": ["Pokhara"],
    "Chitwan": ["Bharatpur"],
    "Parsa": ["Birgunj"],
    "Morang": ["Biratnagar"],
    "Sunsari": ["Itahari", "Dharan"],
    "Kailali": ["Dhangadhi"],
    "Dang": ["Ghorahi", "Tulsipur"],
    "Makwanpur": ["Hetauda"],
    "Dhanusha": ["Janakpur"],
    "Rupandehi": ["Butwal", "Tilottama"],
    "Banke": ["Nepalgunj"],
    "Surkhet": ["Birendranagar"],
}

DOCUMENT_CATEGORIES = [
    ("Land ownership certificate (Lalpurja)", "lalpurja", "property_document"),
    ("Land revenue receipt (Malpot)", "malpot-receipt", "property_document"),
    ("Citizenship certificate copy", "citizenship-copy", "legal"),
    ("Building permit / completion certificate", "building-permit", "property_document"),
    ("Architectural drawings and blueprints", "drawings", "property_document"),
    ("Tax clearance", "tax-clearance", "legal"),
    ("Sale agreement (template)", "sale-agreement-template", "contract_template"),
    ("Rental agreement (template)", "rental-agreement-template", "contract_template"),
    ("Construction contract (template)", "construction-contract-template", "contract_template"),
    ("Other", "other", "other"),
]
