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

export const projects: Project[] = [
  {
    id: 'doc-fusion',
    title: 'Doc Fusion',
    status: 'Completed',
    summary: 'An AI research-summarization platform that turns multi-PDF uploads into structured papers.',
    description:
      'A full-stack AI platform built with Python, Streamlit, and the Gemini API. It ingests multiple PDFs, generates 7-section structured summaries (Abstract, Introduction, Methodology, Results, Conclusion, References, Figure Captions), and exports IEEE/Arxiv-style 2-column LaTeX PDFs — cutting literature-review time by ~70%.',
    stack: ['Python', 'Streamlit', 'Gemini API', 'Milvus', 'LlamaParse'],
    features: [
      'Multi-PDF ingestion → 7-section structured summaries',
      'Exports IEEE / Arxiv-style 2-column LaTeX PDFs',
      'Semantic search over 1024-dim embeddings (e5-large-v2)',
      'Sub-second retrieval across large multi-paper corpora via Milvus',
    ],
    github: 'https://github.com/wrath-02/DocFusion',
    demo: '',
  },
  {
    id: 'bgmi-tournaments',
    title: 'BGMI Tournaments',
    status: 'Completed',
    summary: 'A full-stack web app to organize and join BGMI esports tournaments.',
    description:
      'A fully responsive full-stack web app that streamlines organizing and participating in BGMI tournaments. Built with React, Node.js, MongoDB, and Tailwind CSS — with OTP-based authentication, Razorpay payment integration, and an automated email service for post-registration notifications.',
    stack: ['React', 'Node.js', 'MongoDB', 'Tailwind CSS', 'Razorpay'],
    features: [
      'OTP-based authentication with Login / Signup',
      'Razorpay payment integration for entry fees',
      'Automated email notifications after registration',
      'Fully responsive tournament organization + participation flow',
    ],
    github: 'https://github.com/wrath-02/BGMI-Tournaments-main',
    demo: '',
  },
  {
    id: 'face-recognition',
    title: 'Multi-Person Face Recognition',
    status: 'Completed',
    summary: 'A real-time computer-vision system recognizing multiple faces at once.',
    description:
      'A real-time multi-person face-recognition system in Python using OpenCV and dlib, achieving 94% accuracy across varying lighting, angles, and distances. Frame processing was tuned with GPU acceleration and multithreading for ~30% faster, smoother real-time operation.',
    stack: ['Python', 'OpenCV', 'dlib', 'Multithreading'],
    features: [
      '94% accuracy across lighting, angle, and distance variation',
      'Real-time multi-face detection + recognition',
      'GPU acceleration + Python multithreading',
      '~30% faster frame processing / response time',
    ],
    github: 'https://github.com/wrath-02',
    demo: '',
  },
  {
    id: 'cyber-dev-city',
    title: 'Cyber Dev City',
    status: 'Completed',
    summary: 'My previous portfolio: an explorable cyberpunk city rendered in real-time 3D.',
    description:
      'The portfolio before this one, built with React, TypeScript, Three.js, and react-three-fiber. The whole city is procedurally generated; you fly through districts on scroll, free-roam with WASD, and a holographic guide narrates the tour. Tuned for instanced rendering and post-processing bloom.',
    stack: ['React', 'TypeScript', 'Three.js', 'React Three Fiber', 'Tailwind CSS'],
    features: [
      'Procedurally generated 3D city with instanced rendering',
      'Scroll-driven camera path + free-fly Explore mode',
      'Holographic voice guide with branching personas',
      'Bloom + post-processing, tuned for performance',
    ],
    github: 'https://github.com/wrath-02/cyber-dev-city-portfolio',
    demo: '',
  },
]
