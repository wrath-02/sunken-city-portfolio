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
    id: 'kaido',
    title: 'Kaido',
    status: 'Live',
    summary: 'A fast, Claude-first code editor for macOS and Windows, built on Zed.',
    description:
      'A free desktop code editor with Claude Code at its centre. Kaido is my fork of Kade, which is itself built on Zed, so it has Zed’s speed, Git that works the way it does in VS Code, and Claude chats right beside your files. I gave it its own name and look, added the features below, and run its website and its Mac and Windows releases.',
    stack: ['Rust', 'GPUI', 'Claude Code', 'macOS', 'Windows'],
    features: [
      'A Spotify player in the status bar that plays by itself, without the Spotify app',
      'Color themes made for VS Code, found on Open VSX and installed with one click',
      'The README, changelog and downloads of an extension, before you install it',
      'Looks for a new version every day, and installs it for you on the Mac',
    ],
    github: 'https://github.com/wrath-02/kaido',
    demo: 'https://kaido-editor.vercel.app',
  },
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

/** Not in the list above on purpose: its chest only comes up once everything else has been found. */
export const treasure: Project = {
  id: 'sunken-city',
  title: 'Sunken City',
  status: 'Completed',
  summary: 'This portfolio: a drowned city you explore by submarine, right in the browser.',
  description:
    'The project you have been inside all along. A city, a shipwreck and everything that lives past the last line, drawn in real time with three.js and React. There is no game engine underneath: the driving, the water, the way the creatures move and the sound were all made for this one place. You found everything in it, so this one is yours to open.',
  stack: ['Three.js', 'TypeScript', 'React', 'GLSL', 'Web Audio'],
  features: [
    'The city builds itself from the same data as the résumé: a new project becomes a new chest',
    'Its own shaders for caustics, silt, algae and the murk that closes in as you go deeper',
    'Whales recorded by NOAA, slowed down until they are far too big',
    'Runs on a phone, and the plain résumé page never loads any of the 3D',
  ],
  github: 'https://github.com/wrath-02/sunken-city-portfolio',
  demo: '',
}
