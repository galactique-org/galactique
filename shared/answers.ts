export type Reading = {
  id: string
  version: number
  title: string
  excerpt: string
  category: string
  format: string
  team: string
  acknowledged: boolean
  count?: number
}
export type Answers = {
  rows: Reading[]
  more: boolean
  total: number
  services: string[]
  partial: boolean
}
export const synonyms = [
  ['computer', 'laptop', 'notebook', 'pc'],
  ['passcode', 'password', 'login', 'signin'],
  ['screen', 'monitor', 'display'],
  ['wireless', 'wifi'],
  ['office', 'building', 'workplace'],
  ['telephone', 'mobile', 'cellphone', 'phone'],
  ['remote', 'vpn'],
  ['printer', 'printing', 'print'],
  ['order', 'request', 'requesting'],
]
