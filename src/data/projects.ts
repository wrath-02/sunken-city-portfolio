import all from '../content/projects.json'

export type ProjectStatus = 'Completed' | 'Live' | 'Experimental'

export interface Project {
  id: string
  title: string
  status: ProjectStatus
  summary: string
  description: string
  stack: string[]
  features: string[]
  github: string
  demo: string
}

export const projects = all.listed as Project[]

/** Not in the list above on purpose: its chest only comes up once everything else has been found. */
export const treasure = all.treasure as Project
