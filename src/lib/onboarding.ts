import {
  CalendarDays, Coffee, GraduationCap, HeartPulse, Hotel, Landmark, ListChecks, PackageCheck,
  Scissors, ShoppingBag, Sparkles, Tag, Ticket, UsersRound, Utensils,
} from 'lucide-react'

export const categories = [
  { name: 'Restaurant', Icon: Utensils },
  { name: 'Barbershop', Icon: Scissors },
  { name: 'Café & Bakery', Icon: Coffee },
  { name: 'Clinic', Icon: HeartPulse },
  { name: 'Events', Icon: Ticket },
  { name: 'Hair & Nail Salon', Icon: Scissors },
  { name: 'Hotel', Icon: Hotel },
  { name: 'Public services', Icon: Landmark },
  { name: 'Retail', Icon: ShoppingBag },
  { name: 'Spa & Wellness', Icon: Sparkles },
  { name: 'University', Icon: GraduationCap },
  { name: 'Other', Icon: Tag },
]

export const guestOptions = [
  { id: 'waitlist', name: 'Waitlist', description: 'Walk-ins wait their turn', Icon: ListChecks },
  { id: 'reservations', name: 'Reservations', description: 'Guests book a time', Icon: CalendarDays },
  { id: 'pickup', name: 'Pickup orders', description: 'Orders ready to collect', Icon: PackageCheck },
  { id: 'guest_list', name: 'Guest list', description: 'Names at the door for events', Icon: UsersRound },
] as const

export type GuestOption = (typeof guestOptions)[number]['id']

const countryCodes = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT ' +
  'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG ' +
  'UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' ')

export function countriesFor(language: string) {
  const names = new Intl.DisplayNames([language], { type: 'region' })
  const collator = new Intl.Collator(language)
  return countryCodes.map(code => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => collator.compare(a.name, b.name))
}

export const timezones = [...new Set([
  'UTC', 'Asia/Kolkata', Intl.DateTimeFormat().resolvedOptions().timeZone,
  ...(Intl.supportedValuesOf?.('timeZone') ?? []),
])].sort()

export const extraLocationOptions = ['None', '1–4', '5–19', '20 or more']
export const referralOptions = ['Google', 'Social media', 'A recommendation', 'An AI assistant', 'Other']
export const logoTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
