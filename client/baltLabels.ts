// The survey stays unchanged. Use OSM area and building IDs for English
// captions so the map and physical signs share the same landmark names.
const landmarks: Readonly<Record<string, string>> = {
  w22971883: 'Fabijoniškių Forest Park',
  r7022851: 'Fabijoniškių Forest Park',
  w119509847: 'Ozo Park',
  w241107703: 'Jamanto Park',
  w275924284: 'Righteous Among the Nations Square',
  r4543071: 'Cedrono Pond',
  r8771112: 'Jomanto Park',
  r8420034: 'Jomanto Forest Park',
  w643463462: 'Baltupių Middle School',
  w838560251: 'Šeškinės Primary School',
  w838560252: 'Žygimanto Augusto School',
  w838560253: 'Radvilų High School',
  w839301295: 'Simono Stanevičiaus Middle School',
  w840074555: 'Ateities School',
  w867117298: 'School for the Visually Impaired',
  w867213287: 'Service Industry Training Centre',
  w870470561: 'Senvagės High School',
  w870470562: 'Vilnius Lyceum',
  w870546986: 'Jeruzalės Middle School',
  w874658831: 'Verkių School',
  w877611617: 'Fabijoniškių Construction College',
  w976874663: 'Customs Training Centre',
  w5097813: 'Akropolis Mall',
  w24663110: 'Holy Trinity Church',
  w24663111: 'Trinapolio Monastery',
  w341261001: 'Trinapolio Monastery',
  w32674905: 'Ozas Mall',
  w37644427: 'Valakupių Rehabilitation Centre',
  w52076579: 'Šiaurės Miestelio Technology Park',
  w52813396: 'Simatra Warehouse',
  w53312014: 'Fire Station 3',
  w53313181: 'Mykolas Romeris University',
  w53550055: 'Church of the Discovery of the Holy Cross',
  w53550592: 'St Joseph’s School',
  r934768: 'St Joseph’s Seminary',
  w60112609: 'Residential Care Home',
  w62040487: 'Ulonų Business Centre',
  w62201205: 'Pušyno Kelias Sanatorium',
  w62306170: 'Garages',
  w62307349: 'Atgaiva Day Centre',
  w69305117: 'Construction College Residence',
  w69360101: 'MRU Student Residence',
  w80180018: 'Ginto Šiurkaus Garage',
  w85658241: 'Rugutė Foundation',
  w86177535: 'Groceries',
  w87207748: 'Vichy Water Park',
  w99307035: 'Fabijoniškių Social Services',
  w102210872: 'Electronics College Residence',
  w103694366: 'Vilnius Technology Training Centre',
  w109261565: 'Forensic Medicine Service',
  w119769074: 'Jeruzalės Veterinary Clinic',
  w126482656: 'Construction College Residence',
  w134985086: 'Compensa Concert Hall',
  w135436256: 'Garage Association 506',
  w156305220: 'Upės Primary School',
  w162354966: 'Pušyno Kelias Children’s Unit',
  w193653752: 'Ermitažas Outdoor Centre',
  w258545895: 'SMK College of Social Sciences',
  w270044703: 'Air Monitoring Station 3',
  w275924286: 'Kalvarijų Funeral Home',
  w466162678: 'Gurtam Sports Centre',
  w642654626: 'Kazanas Kebabs',
  w750912920: 'Car Wash',
  w1088155600: 'Chapel of Our Lady of Sorrows',
  w1103860410: 'G12 Business Centre',
  w1126669283: 'Berautus Garage',
}

export function landmark(id: string, name: string) {
  return (
    landmarks[id] ??
    name.replace(/^(\d+) korpusas$/i, 'Block $1').replace(/^([IVX, ]+) stotelės?$/, 'Station $1')
  )
}

export const streetLabel = (name: string) =>
  name
    .replace(/ g\.$/, ' St.')
    .replace(/ kel\.$/, ' Rd.')
    .replace(/ kelias$/, ' Way')
