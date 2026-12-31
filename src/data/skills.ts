import list from '../content/skills.json'

export interface Skill {
  id: string
  name: string
  level: number // 0..100
  category: 'core' | 'mobile' | 'backend' | 'tooling'
  /** what I use it for, shown when the tablet is scanned */
  about: string
}

export const skills = list as Skill[]
