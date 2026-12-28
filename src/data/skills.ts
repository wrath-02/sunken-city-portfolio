export interface Skill {
  id: string
  name: string
  level: number // 0..100
  category: 'core' | 'mobile' | 'backend' | 'tooling'
  /** what I use it for, shown when the tablet is scanned */
  about: string
}

export const skills: Skill[] = [
  {
    id: 'javascript',
    name: 'JavaScript',
    level: 92,
    category: 'core',
    about: 'Async patterns, closures, event loop',
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    level: 90,
    category: 'core',
    about: 'Strict types, generics, safer refactors',
  },
  {
    id: 'python',
    name: 'Python',
    level: 88,
    category: 'core',
    about: 'Automation, data, ML pipelines',
  },
  {
    id: 'java',
    name: 'Java',
    level: 80,
    category: 'core',
    about: 'OOP, DSA, backend fundamentals',
  },
  {
    id: 'react',
    name: 'React',
    level: 92,
    category: 'core',
    about: 'Hooks, component systems, concurrent UI',
  },
  {
    id: 'react-native',
    name: 'React Native',
    level: 90,
    category: 'mobile',
    about: 'Cross-platform iOS + Android, native modules',
  },
  {
    id: 'nodejs',
    name: 'Node.js',
    level: 85,
    category: 'backend',
    about: 'REST + realtime APIs, auth, WebSockets',
  },
  {
    id: 'flask',
    name: 'Flask',
    level: 78,
    category: 'backend',
    about: 'Python APIs, services, integrations',
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    level: 82,
    category: 'backend',
    about: 'Schema design, aggregation, indexing',
  },
  {
    id: 'mysql',
    name: 'MySQL',
    level: 80,
    category: 'backend',
    about: 'Relational modelling, queries, joins',
  },
  {
    id: 'aws',
    name: 'AWS',
    level: 72,
    category: 'backend',
    about: 'S3, DynamoDB, cloud services',
  },
  {
    id: 'tailwind',
    name: 'Tailwind CSS',
    level: 88,
    category: 'tooling',
    about: 'Design tokens, utility composition, theming',
  },
]
