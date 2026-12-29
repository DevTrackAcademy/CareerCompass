/**
 * A curated list of Indian institutions, so that students can find theirs by typing a few letters.
 *
 * It is only a list of names. An institution becomes a college on DevTrack when a Super Admin registers it; until then a
 * student who picks it has no college, no college account exists, and nobody has to approve anything.
 *
 * Checked on 2026-12-28 against the UGC list of autonomous colleges of 2026-06-30, the lists of central, state, private and
 * deemed universities and Institutes of National Importance, the Departments of Technical Education of Telangana and Andhra
 * Pradesh, and the institutions' own websites. Within each group Telangana and Andhra Pradesh come first, which is also
 * the order of search results that fit equally well.
 */

/** Official name, city, state, and the short or earlier names that students type. */
const LIST = [
  // Indian Institutes of Technology
  ['Indian Institute of Technology Hyderabad', 'Sangareddy', 'Telangana', 'IIT Hyderabad', 'IITH'],
  ['Indian Institute of Technology Tirupati', 'Tirupati', 'Andhra Pradesh', 'IIT Tirupati'],
  ['Indian Institute of Technology Bombay', 'Mumbai', 'Maharashtra', 'IIT Bombay', 'IITB'],
  ['Indian Institute of Technology Delhi', 'New Delhi', 'Delhi', 'IIT Delhi', 'IITD'],
  ['Indian Institute of Technology Madras', 'Chennai', 'Tamil Nadu', 'IIT Madras', 'IITM'],
  ['Indian Institute of Technology Kharagpur', 'Kharagpur', 'West Bengal', 'IIT Kharagpur', 'IIT KGP'],
  ['Indian Institute of Technology Kanpur', 'Kanpur', 'Uttar Pradesh', 'IIT Kanpur', 'IITK'],
  ['Indian Institute of Technology Roorkee', 'Roorkee', 'Uttarakhand', 'IIT Roorkee'],
  ['Indian Institute of Technology Guwahati', 'Guwahati', 'Assam', 'IIT Guwahati'],
  ['Indian Institute of Technology (BHU) Varanasi', 'Varanasi', 'Uttar Pradesh', 'IIT BHU'],
  ['Indian Institute of Technology (Indian School of Mines) Dhanbad', 'Dhanbad', 'Jharkhand', 'IIT ISM Dhanbad', 'ISM Dhanbad'],
  ['Indian Institute of Technology Bhilai', 'Bhilai', 'Chhattisgarh', 'IIT Bhilai'],
  ['Indian Institute of Technology Bhubaneswar', 'Bhubaneswar', 'Odisha', 'IIT Bhubaneswar'],
  ['Indian Institute of Technology Dharwad', 'Dharwad', 'Karnataka', 'IIT Dharwad'],
  ['Indian Institute of Technology Gandhinagar', 'Gandhinagar', 'Gujarat', 'IIT Gandhinagar'],
  ['Indian Institute of Technology Goa', 'Farmagudi', 'Goa', 'IIT Goa'],
  ['Indian Institute of Technology Indore', 'Indore', 'Madhya Pradesh', 'IIT Indore'],
  ['Indian Institute of Technology Jammu', 'Jammu', 'Jammu and Kashmir', 'IIT Jammu'],
  ['Indian Institute of Technology Jodhpur', 'Jodhpur', 'Rajasthan', 'IIT Jodhpur'],
  ['Indian Institute of Technology Mandi', 'Mandi', 'Himachal Pradesh', 'IIT Mandi'],
  ['Indian Institute of Technology Palakkad', 'Palakkad', 'Kerala', 'IIT Palakkad'],
  ['Indian Institute of Technology Patna', 'Patna', 'Bihar', 'IIT Patna'],
  ['Indian Institute of Technology Ropar', 'Rupnagar', 'Punjab', 'IIT Ropar'],

  // National Institutes of Technology
  ['National Institute of Technology Warangal', 'Warangal', 'Telangana', 'NIT Warangal', 'NITW'],
  ['National Institute of Technology Andhra Pradesh', 'Tadepalligudem', 'Andhra Pradesh', 'NIT Andhra Pradesh', 'NIT Tadepalligudem'],
  ['National Institute of Technology Tiruchirappalli', 'Tiruchirappalli', 'Tamil Nadu', 'NIT Trichy', 'NITT'],
  ['National Institute of Technology Karnataka', 'Mangaluru', 'Karnataka', 'NIT Karnataka', 'NITK Surathkal'],
  ['National Institute of Technology Calicut', 'Kozhikode', 'Kerala', 'NIT Calicut', 'NITC'],
  ['National Institute of Technology Rourkela', 'Rourkela', 'Odisha', 'NIT Rourkela'],
  ['National Institute of Technology Agartala', 'Agartala', 'Tripura', 'NIT Agartala'],
  ['National Institute of Technology Arunachal Pradesh', 'Yupia', 'Arunachal Pradesh', 'NIT Arunachal Pradesh'],
  ['National Institute of Technology Delhi', 'New Delhi', 'Delhi', 'NIT Delhi'],
  ['National Institute of Technology Durgapur', 'Durgapur', 'West Bengal', 'NIT Durgapur'],
  ['National Institute of Technology Goa', 'Cuncolim', 'Goa', 'NIT Goa'],
  ['National Institute of Technology Hamirpur', 'Hamirpur', 'Himachal Pradesh', 'NIT Hamirpur'],
  ['National Institute of Technology Jamshedpur', 'Jamshedpur', 'Jharkhand', 'NIT Jamshedpur'],
  ['National Institute of Technology Kurukshetra', 'Kurukshetra', 'Haryana', 'NIT Kurukshetra'],
  ['National Institute of Technology Manipur', 'Imphal', 'Manipur', 'NIT Manipur'],
  ['National Institute of Technology Meghalaya', 'Shillong', 'Meghalaya', 'NIT Meghalaya'],
  ['National Institute of Technology Mizoram', 'Aizawl', 'Mizoram', 'NIT Mizoram'],
  ['National Institute of Technology Nagaland', 'Chümoukedima', 'Nagaland', 'NIT Nagaland', 'NIT Chumoukedima'],
  ['National Institute of Technology Patna', 'Patna', 'Bihar', 'NIT Patna'],
  ['National Institute of Technology Puducherry', 'Karaikal', 'Puducherry', 'NIT Puducherry'],
  ['National Institute of Technology Raipur', 'Raipur', 'Chhattisgarh', 'NIT Raipur'],
  ['National Institute of Technology Sikkim', 'Ravangla', 'Sikkim', 'NIT Sikkim'],
  ['National Institute of Technology Silchar', 'Silchar', 'Assam', 'NIT Silchar'],
  ['National Institute of Technology Srinagar', 'Srinagar', 'Jammu and Kashmir', 'NIT Srinagar'],
  ['National Institute of Technology Uttarakhand', 'Srinagar', 'Uttarakhand', 'NIT Uttarakhand'],
  ['Dr. B. R. Ambedkar National Institute of Technology Jalandhar', 'Jalandhar', 'Punjab', 'NIT Jalandhar'],
  ['Malaviya National Institute of Technology Jaipur', 'Jaipur', 'Rajasthan', 'MNIT Jaipur', 'NIT Jaipur'],
  ['Maulana Azad National Institute of Technology Bhopal', 'Bhopal', 'Madhya Pradesh', 'MANIT Bhopal', 'NIT Bhopal'],
  ['Motilal Nehru National Institute of Technology Allahabad', 'Prayagraj', 'Uttar Pradesh', 'MNNIT Allahabad', 'NIT Allahabad'],
  ['Sardar Vallabhbhai National Institute of Technology Surat', 'Surat', 'Gujarat', 'SVNIT Surat', 'NIT Surat'],
  ['Visvesvaraya National Institute of Technology Nagpur', 'Nagpur', 'Maharashtra', 'VNIT Nagpur', 'NIT Nagpur'],

  // Institutes of Information Technology
  ['International Institute of Information Technology Hyderabad', 'Hyderabad', 'Telangana', 'IIIT Hyderabad', 'IIITH'],
  ['Rajiv Gandhi University of Knowledge Technologies Basar', 'Basar', 'Telangana', 'RGUKT Basar', 'IIIT Basar'],
  ['Rajiv Gandhi University of Knowledge Technologies Nuzvid', 'Nuzvid', 'Andhra Pradesh', 'RGUKT Nuzvid', 'IIIT Nuzvid'],
  ['Rajiv Gandhi University of Knowledge Technologies RK Valley', 'RK Valley', 'Andhra Pradesh', 'RGUKT RK Valley', 'IIIT Idupulapaya'],
  ['Indian Institute of Information Technology Design and Manufacturing Kurnool', 'Kurnool', 'Andhra Pradesh', 'IIITDM Kurnool', 'IIIT Kurnool'],
  ['Indian Institute of Information Technology Sri City', 'Sri City', 'Andhra Pradesh', 'IIIT Sri City', 'IIITS'],
  ['Indian Institute of Information Technology Allahabad', 'Prayagraj', 'Uttar Pradesh', 'IIIT Allahabad', 'IIITA'],
  ['International Institute of Information Technology Bangalore', 'Bengaluru', 'Karnataka', 'IIIT Bangalore', 'IIITB'],
  ['Indraprastha Institute of Information Technology Delhi', 'New Delhi', 'Delhi', 'IIIT Delhi', 'IIITD'],
  ['Atal Bihari Vajpayee Indian Institute of Information Technology and Management Gwalior', 'Gwalior', 'Madhya Pradesh', 'ABV IIITM Gwalior', 'IIIT Gwalior'],

  // Central universities and national institutes
  ['University of Hyderabad', 'Hyderabad', 'Telangana', 'UoH', 'Hyderabad Central University', 'HCU'],
  ['The English and Foreign Languages University', 'Hyderabad', 'Telangana', 'EFLU', 'English and Foreign Languages University'],
  ['Central University of Andhra Pradesh', 'Anantapuramu', 'Andhra Pradesh', 'CUAP'],
  ['University of Delhi', 'New Delhi', 'Delhi', 'Delhi University', 'DU'],
  ['Jawaharlal Nehru University', 'New Delhi', 'Delhi', 'JNU'],
  ['Banaras Hindu University', 'Varanasi', 'Uttar Pradesh', 'BHU'],
  ['Indian Institute of Science', 'Bengaluru', 'Karnataka', 'IISc Bangalore', 'IISc'],

  // State universities
  ['Osmania University', 'Hyderabad', 'Telangana', 'OU'],
  ['Jawaharlal Nehru Technological University Hyderabad', 'Hyderabad', 'Telangana', 'JNTU Hyderabad', 'JNTUH'],
  ['Kakatiya University', 'Warangal', 'Telangana', 'KU Warangal'],
  ['Mahatma Gandhi University, Nalgonda', 'Nalgonda', 'Telangana', 'MGU Nalgonda'],
  ['Palamuru University', 'Mahabubnagar', 'Telangana'],
  ['Satavahana University', 'Karimnagar', 'Telangana'],
  ['Telangana University', 'Nizamabad', 'Telangana'],
  ["Veeranari Chakali Ilamma Women's University", 'Hyderabad', 'Telangana', 'VCIWU', 'Telangana Mahila Viswavidyalayam', 'Koti Womens College'],
  ['Andhra University', 'Visakhapatnam', 'Andhra Pradesh', 'AU Visakhapatnam'],
  ['Sri Venkateswara University', 'Tirupati', 'Andhra Pradesh', 'SV University', 'SVU'],
  ['Acharya Nagarjuna University', 'Guntur', 'Andhra Pradesh', 'ANU Guntur', 'Nagarjuna University'],
  ['Jawaharlal Nehru Technological University Kakinada', 'Kakinada', 'Andhra Pradesh', 'JNTU Kakinada', 'JNTUK'],
  ['Jawaharlal Nehru Technological University Anantapur', 'Anantapuramu', 'Andhra Pradesh', 'JNTU Anantapur', 'JNTUA'],
  ['Jawaharlal Nehru Technological University Gurajada Vizianagaram', 'Vizianagaram', 'Andhra Pradesh', 'JNTU Vizianagaram', 'JNTU GV'],
  ['Adikavi Nannaya University', 'Rajamahendravaram', 'Andhra Pradesh', 'AKNU', 'Nannaya University Rajahmundry'],
  ['Krishna University', 'Machilipatnam', 'Andhra Pradesh'],
  ['Rayalaseema University', 'Kurnool', 'Andhra Pradesh'],
  ['Sri Krishnadevaraya University', 'Anantapuramu', 'Andhra Pradesh', 'SK University', 'SKU Anantapur'],
  ['Sri Padmavati Mahila Visvavidyalayam', 'Tirupati', 'Andhra Pradesh', 'SPMVV', 'Padmavathi Womens University'],
  ['Vikrama Simhapuri University', 'Nellore', 'Andhra Pradesh', 'VSU Nellore'],
  ['Yogi Vemana University', 'Kadapa', 'Andhra Pradesh', 'YVU'],
  ['Anna University', 'Chennai', 'Tamil Nadu'],
  ['Visvesvaraya Technological University', 'Belagavi', 'Karnataka', 'VTU'],
  ['Savitribai Phule Pune University', 'Pune', 'Maharashtra', 'SPPU', 'Pune University'],
  ['University of Mumbai', 'Mumbai', 'Maharashtra', 'Mumbai University'],

  // Private and deemed universities
  ['Birla Institute of Technology and Science Pilani, Hyderabad Campus', 'Hyderabad', 'Telangana', 'BITS Hyderabad', 'BITS Pilani Hyderabad'],
  ['Anurag University', 'Hyderabad', 'Telangana'],
  ['Mahindra University', 'Hyderabad', 'Telangana'],
  ['Malla Reddy University', 'Hyderabad', 'Telangana', 'MRU Hyderabad'],
  ['SR University', 'Warangal', 'Telangana', 'SR Engineering College'],
  ['Koneru Lakshmaiah Education Foundation', 'Vaddeswaram', 'Andhra Pradesh', 'KL University', 'KLU', 'KLEF'],
  ['GITAM (Deemed to be University)', 'Visakhapatnam', 'Andhra Pradesh', 'GITAM', 'GITAM University', 'Gandhi Institute of Technology and Management'],
  ["Vignan's Foundation for Science, Technology and Research", 'Guntur', 'Andhra Pradesh', 'Vignan University', 'VFSTR'],
  ['VIT-AP University', 'Amaravati', 'Andhra Pradesh', 'VIT Amaravati', 'VIT AP'],
  ['SRM University, Andhra Pradesh', 'Amaravati', 'Andhra Pradesh', 'SRM AP', 'SRM University AP'],
  ['Aditya University', 'Surampalem', 'Andhra Pradesh', 'Aditya Engineering College'],
  ['Mohan Babu University', 'Tirupati', 'Andhra Pradesh', 'MBU', 'Sree Vidyanikethan Engineering College'],
  ['Siddhartha Academy of Higher Education', 'Vijayawada', 'Andhra Pradesh', 'VR Siddhartha Engineering College', 'Siddhartha University'],
  ['GMR Institute of Technology', 'Rajam', 'Andhra Pradesh', 'GMRIT'],
  ['Madanapalle Institute of Technology and Science', 'Madanapalle', 'Andhra Pradesh', 'MITS Madanapalle'],
  ['Birla Institute of Technology and Science Pilani', 'Pilani', 'Rajasthan', 'BITS Pilani'],
  ['Vellore Institute of Technology', 'Vellore', 'Tamil Nadu', 'VIT Vellore', 'VIT'],
  ['SRM Institute of Science and Technology', 'Kattankulathur', 'Tamil Nadu', 'SRMIST', 'SRM University Chennai'],
  ['Manipal Academy of Higher Education', 'Manipal', 'Karnataka', 'Manipal University', 'MAHE'],
  ['Lovely Professional University', 'Phagwara', 'Punjab', 'LPU'],

  // Engineering colleges
  ['Chaitanya Bharathi Institute of Technology', 'Hyderabad', 'Telangana', 'CBIT', 'CBIT Hyderabad'],
  ['VNR Vignana Jyothi Institute of Engineering and Technology', 'Hyderabad', 'Telangana', 'VNR VJIET', 'VNRVJIET', 'Vallurupalli Nageswara Rao Vignana Jyothi Institute of Engineering and Technology'],
  ['Vasavi College of Engineering', 'Hyderabad', 'Telangana', 'VCE Hyderabad'],
  ['Gokaraju Rangaraju Institute of Engineering and Technology', 'Hyderabad', 'Telangana', 'GRIET'],
  ['Mahatma Gandhi Institute of Technology', 'Hyderabad', 'Telangana', 'MGIT'],
  ['CVR College of Engineering', 'Hyderabad', 'Telangana', 'CVR Ibrahimpatnam'],
  ['CMR College of Engineering and Technology', 'Hyderabad', 'Telangana', 'CMRCET'],
  ['Maturi Venkata Subba Rao Engineering College', 'Hyderabad', 'Telangana', 'MVSR Engineering College', 'MVSR'],
  ['Institute of Aeronautical Engineering', 'Hyderabad', 'Telangana', 'IARE'],
  ['Sreenidhi Institute of Science and Technology', 'Hyderabad', 'Telangana', 'SNIST'],
  ['B. V. Raju Institute of Technology', 'Narsapur', 'Telangana', 'BVRIT', 'Padmasri Dr. B. V. Raju Institute of Technology'],
  ['Kakatiya Institute of Technology and Science', 'Warangal', 'Telangana', 'KITS Warangal', 'KITSW'],
  ['Gayatri Vidya Parishad College of Engineering', 'Visakhapatnam', 'Andhra Pradesh', 'GVP College of Engineering', 'GVPCE'],
  ['Anil Neerukonda Institute of Technology and Sciences', 'Visakhapatnam', 'Andhra Pradesh', 'ANITS'],
  ['MVGR College of Engineering', 'Vizianagaram', 'Andhra Pradesh', 'MVGR', 'Maharaj Vijayaram Gajapathi Raj College of Engineering'],
  ['Sagi Rama Krishnam Raju Engineering College', 'Bhimavaram', 'Andhra Pradesh', 'SRKR Engineering College', 'SRKR'],
  ['R.V.R. & J.C. College of Engineering', 'Guntur', 'Andhra Pradesh', 'RVR and JC', 'RVRJCCE'],
  ['Bapatla Engineering College', 'Bapatla', 'Andhra Pradesh', 'BEC Bapatla'],
  ['Prasad V. Potluri Siddhartha Institute of Technology', 'Vijayawada', 'Andhra Pradesh', 'PVP Siddhartha', 'PVPSIT'],
  ['Lakireddy Bali Reddy College of Engineering', 'Mylavaram', 'Andhra Pradesh', 'LBRCE'],
  ['Seshadri Rao Gudlavalleru Engineering College', 'Gudlavalleru', 'Andhra Pradesh', 'Gudlavalleru Engineering College', 'GEC Gudlavalleru'],
  ['G. Pulla Reddy Engineering College', 'Kurnool', 'Andhra Pradesh', 'GPREC'],

  // Polytechnic colleges
  ['Government Polytechnic, Hyderabad', 'Hyderabad', 'Telangana', 'Government Polytechnic Masab Tank'],
  ['Government Polytechnic, Warangal', 'Warangal', 'Telangana'],
  ['Government Polytechnic, Vijayawada', 'Vijayawada', 'Andhra Pradesh'],
  ['Andhra Polytechnic', 'Kakinada', 'Andhra Pradesh', 'Government Polytechnic Kakinada'],
  ['Sri Venkateswara Government Polytechnic', 'Tirupati', 'Andhra Pradesh', 'SV Government Polytechnic', 'Government Polytechnic Tirupati'],

  // Degree colleges
  ['Nizam College', 'Hyderabad', 'Telangana'],
  ['Loyola Academy', 'Secunderabad', 'Telangana', 'Loyola Academy Alwal'],
  ["Bhavan's Vivekananda College of Science, Humanities and Commerce", 'Secunderabad', 'Telangana', "Bhavan's Vivekananda College", 'Bhavans Sainikpuri'],
  ['St. Francis College for Women', 'Hyderabad', 'Telangana', 'St Francis Begumpet'],
  ['Andhra Loyola College', 'Vijayawada', 'Andhra Pradesh', 'ALC Vijayawada'],
  ['P.B. Siddhartha College of Arts and Science', 'Vijayawada', 'Andhra Pradesh', 'PB Siddhartha', 'Parvathaneni Brahmayya Siddhartha College of Arts and Science'],
  ['Sri Venkateswara Arts College', 'Tirupati', 'Andhra Pradesh', 'SV Arts College', 'SVAC'],
];

/** How a student's profile names it, for example "Osmania University, Hyderabad, Telangana". */
export const INSTITUTIONS = LIST.map(([name, city, state, ...aliases]) => ({ name, city, state, aliases, label: [name, city, state].join(', ') }));

export const MAX_MATCHES = 8;
/** Other names and spellings that many people use for a city. */
const OTHER_NAMES = { Visakhapatnam: 'Vizag', Rajamahendravaram: 'Rajahmundry', Bengaluru: 'Bangalore', Tiruchirappalli: 'Trichy', Tirupati: 'Tirupathi', Prayagraj: 'Allahabad' };

/** Equal for "R.V.R. & J.C. College", "RVR and JC college" and "rvr & jc College", and for "Govt." and "Government". */
export function keyOf(text) {
  const words = text.normalize('NFKD').replace(/[\p{M}'’]/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/\bgovt\b/g, 'government').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // Initials are written with and without dots and spaces.
  return words.join(' ').replace(/\b(\p{L}) (?=\p{L}\b)/gu, '$1');
}

/** Whether a registered college is this institution. Its name may include the city or leave it out. */
function isSame({ name, city }, institution) {
  const [plain, place] = [keyOf(name), ` ${keyOf(city ?? '')}`];
  const names = [plain, plain + place, plain.endsWith(place) ? plain.slice(0, -place.length) : plain];
  return [institution.name, ...institution.aliases].some((other) => names.includes(keyOf(other)));
}

/**
 * All that a student can choose: first the registered colleges, then the institutions of the list which are not among
 * them, so that nothing is there twice. Only a registered college has an `id`.
 * @param {{ id: string, name: string, city?: string }[]} colleges
 */
export const allChoices = (colleges) => [
  ...colleges.map(({ id, name, city }) => ({ id, name, city, aliases: INSTITUTIONS.find((other) => isSame({ name, city }, other))?.aliases ?? [], label: [name, city].filter(Boolean).join(', ') })),
  ...INSTITUTIONS.filter((institution) => !colleges.some((college) => isSame(college, institution))),
];

/** The choices that contain every word typed so far, best first. A word fits when one in the name, place or short name begins with it. */
export function findChoices(choices, text) {
  const wanted = keyOf(text);
  if (!wanted) return [];
  const rank = ({ name, city, state, aliases }) => {
    const names = [name, ...aliases].map(keyOf);
    if (names.includes(wanted)) return 0;
    if (names.some((key) => key.startsWith(wanted))) return 1;
    const words = keyOf([...names, city, OTHER_NAMES[city], state].join(' ')).split(' ');
    return wanted.split(' ').every((word) => words.some((other) => other.startsWith(word))) ? 2 : -1;
  };
  return choices.map((choice) => ({ choice, rank: rank(choice) })).filter((entry) => entry.rank >= 0).sort((a, b) => a.rank - b.rank).map(({ choice }) => choice);
}
