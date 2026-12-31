import about from '../content/about.json'
import list from '../content/experience.json'

export interface Experience {
  id: string
  role: string
  company: string
  duration: string
  location: string
  responsibilities: string[]
  tech: string[]
}

export const experience: Experience[] = list
export { about }
