export interface DemoLead {
  id: string
  name: string
  role: string
  company: string
  category: string
  score: number
  daysAgo: number
  saved: boolean
}

export const demoLeads: DemoLead[] = [
  {
    id: 'demo-01',
    name: 'Mina Park',
    role: 'Founder',
    company: 'Goodfolk Studio',
    category: 'Design services',
    score: 94,
    daysAgo: 1,
    saved: false,
  },
  {
    id: 'demo-05',
    name: 'Noor Rahman',
    role: 'Partnerships Lead',
    company: 'Fieldnote',
    category: 'Education',
    score: 54,
    daysAgo: 2,
    saved: false,
  },
  {
    id: 'demo-02',
    name: 'Evan Brooks',
    role: 'Marketing Lead',
    company: 'Peakline Labs',
    category: 'Software',
    score: 86,
    daysAgo: 4,
    saved: true,
  },
  {
    id: 'demo-03',
    name: 'Sofia Alvarez',
    role: 'Operations Director',
    company: 'Harbor & Pine',
    category: 'Retail',
    score: 76,
    daysAgo: 8,
    saved: false,
  },
  {
    id: 'demo-04',
    name: 'Jordan Reed',
    role: 'Founder',
    company: 'Northstar Creative',
    category: 'Creative agency',
    score: 68,
    daysAgo: 15,
    saved: true,
  },
]

export const isHighPotential = (lead: DemoLead) => lead.score >= 80
export const isNewThisWeek = (lead: DemoLead) => lead.daysAgo <= 7
