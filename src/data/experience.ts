export interface Experience {
  id: string
  role: string
  company: string
  duration: string
  location: string
  responsibilities: string[]
  tech: string[]
}

export const experience: Experience[] = [
  {
    id: 'exp-baazi',
    role: 'Software Development Engineer',
    company: 'Baazi Games',
    duration: 'Jul 2025 — Present',
    location: 'New Delhi, India',
    responsibilities: [
      'Built an i18n system across poker apps + game engine for 200,000+ users in 10+ languages',
      'Architected 25+ responsive screen flows across 3 production React Native apps (iOS & Android), cutting UI bugs 30%',
      'Shipped 10+ full-stack features end-to-end — UI to REST API — with real-time game state at sub-200ms latency',
      'Built a desktop game-testing automation framework + CI pipelines (Selenium, PyAutoGUI, Gemini API), halving manual QA',
    ],
    tech: ['React Native', 'Node.js', 'TypeScript', 'MongoDB', 'Python'],
  },
  {
    id: 'exp-sail',
    role: 'Development Intern',
    company: 'Steel Authority of India (SAIL)',
    duration: 'May 2025 — Jun 2025',
    location: 'New Delhi, India',
    responsibilities: [
      'Built a full-stack bill-processing system with authentication and document upload via a responsive web UI',
      'Integrated Tesseract OCR + Poppler to auto-extract structured fields from images and PDFs',
      'Achieved 85% extraction accuracy, sharply reducing manual data-entry time',
    ],
    tech: ['Python', 'Flask', 'React', 'Tesseract OCR'],
  },
]

export const about = {
  summary:
    'I build end-to-end — from React and React Native interfaces down to Node and Flask services, REST APIs, and the databases behind them. Equally at home on the front and the back, with strong CS fundamentals.',
  education: ['B.Tech, Computer Science — G.L Bajaj ITM', 'Greater Noida · 2022–2026'],
  achievements: ['Amazon ML Summer School 2025 — selected nationwide', 'LeetCode 1877 · 650+ solved · top 5.44% globally'],
  interests: ['DSA', 'WebSockets', 'real-time systems', 'ML', 'WebGL'],
}
