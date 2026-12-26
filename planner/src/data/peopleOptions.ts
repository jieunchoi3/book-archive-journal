export const MBTI = [
  'INTJ', 'INTP', 'ENTJ', 'ENTP',
  'INFJ', 'INFP', 'ENFJ', 'ENFP',
  'ISTJ', 'ISFJ', 'ESTJ', 'ESFJ',
  'ISTP', 'ISFP', 'ESTP', 'ESFP',
]

export const FIELDS = [
  'Arts & Entertainment', 'Business', 'Computer science', 'Design', 'Education', 'Engineering',
  'Fashion', 'Film', 'Finance', 'Food and business', 'Healthcare', 'Illustration', 'Legal',
  'Marketing and media', 'Music', 'Photography', 'Science', 'Technology', 'Travel',
]

const CODES =
  'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG KP MK NO OM PK PW PS PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB UY UZ VU VA VE VN YE ZM ZW'

/** Named the way the imported list already names them, so a country is not offered twice. */
const NAMES: Record<string, string> = {
  US: 'America',
  KR: 'Korea',
  HK: 'Hongkong',
  TT: 'Trinidad',
  TR: 'Turkey',
  GB: 'United Kingdom',
}

const english = new Intl.DisplayNames(['en'], { type: 'region' })
export const COUNTRIES = [...CODES.split(' '), 'US', 'KR']
  .map((code) => NAMES[code] ?? english.of(code) ?? code)
  .sort((a, b) => a.localeCompare(b))
