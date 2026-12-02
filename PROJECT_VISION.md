# StudySpace — NOUN Study Companion
## Complete Project Vision & Feature Plan

> A mobile-friendly, low-data prototype for a NOUN-wide student study companion. Independent concept, not an official NOUN service.

---

## 1. Problem Statement
NOUN students who:
- Have difficulty finding time to read/study
- Struggle with reading alone (no study partners)
- Cannot access all course materials (NOUN doesn't provide every handout)
- Need concepts explained in simpler, clearer ways

---

## 2. Core App Shell (Already Built)

### Navigation & Layout
- Sidebar navigation (desktop) / bottom mobile nav
- Views: Dashboard, My Courses, Study Planner, Focus Room, My Progress, Study Resources, Study Circles, AI Studio, Find Materials
- Course detail view (click into a course)
- Responsive design (mobile, tablet, desktop breakpoints)
- PWA: installable via manifest.webmanifest, offline via service worker (sw.js)

### Data
- All data stored in browser `localStorage` (no account, no cloud)
- Storage key: `studyspace-noun-prototype-v1`
- Sample/demo courses pre-loaded (marked as `sample: true`)

### Existing Features
- Add courses from any faculty/programme with code, name, faculty, progress %
- Track course progress via range slider
- Create and complete study tasks with due dates (Today/Tomorrow/date)
- Task checkboxes with strike-through when done
- 15 / 25 / 45 minute focus sessions with timer ring
- Weekly study goal tracker (hours/week)
- Progress dashboard: study time, tasks checked off, streak, weekly goal %
- Study rhythm chart (illustrative weekly bars)
- Course notes (textarea, saved per course)
- Toast notifications
- Escape key to close modals
- Spacebar to pause/start timer in Focus view

---

## 3. Study Circle Chat (Study Together, Not Alone)

**Purpose:** Students who struggle reading alone can ask classmates questions.

- One chat room per course
- Access from: Course detail page → "Study circle" section, or Study Circles view → open course circle
- Send text messages (max 300 chars)
- Messages saved in `localStorage` under `state.circles[courseId]`
- Messages show: user name, timestamp, bubble styling (me vs others)
- Current user shown as "Guest student"
- Empty state when no messages yet
- Recent message count shown on course circle cards
- Callout panel explaining prototype limits (needs moderation for live launch)

---

## 4. Resource Hub & Resource Finder (Find Materials from Anywhere)

**Purpose:** NOUN doesn't provide every course material. Students can collect links, PDFs, videos, and notes from NOUN and other schools.

### Resource Hub
- List of shared resources with title, type (PDF/Link/Video/Note), source, description, course, date
- Filter by course and type dropdowns
- "Add material" button opens modal form
- Resources linked to specific courses (or general)
- Open material in new tab

### Resource Finder (App Helps You Search)
**Purpose:** Instead of manually pasting links, the app generates direct search links so students find materials instantly.

- Search form: pick a course (or type custom), enter topic/keyword
- Generates direct search URLs to:
  - NOUN courseware (`site:nou.edu.ng`)
  - YouTube (lectures & tutorials)
  - Google Scholar (academic papers)
  - OpenStax (free textbooks)
  - Internet Archive (books & papers)
  - General web search (study guide PDFs)
- Each result: "Open in new tab →" button + "Save to library" button
- Saved materials go to Resource Hub
- Recent searches saved (last 20), shown as quick-reload buttons
- Voice command: "find materials"

---

## 5. AI Studio (Simplify Hard Concepts)

**Purpose:** Paste a course topic/reading you find hard. Get it re-explained in plain language.

- Text input (textarea, max ~3000 chars)
- "Explain simply" button → local text simplifier
- Output: simplified explanation broken into bullet points (main idea, why it matters, what to remember)
- "Read aloud" button using browser SpeechSynthesis API
- "Clear" button
- Local explanation history (last 50)
- Disclaimer: local helper, not a real LLM — check facts against course guide

---

## 6. AI Teacher — Live Class in Focus Room (NEW)

**Purpose:** Make the Focus Room feel like a live class with an AI teacher you can talk to, like ChatGPT voice mode.

### Location
- Rendered inside the Focus Room view alongside the timer
- Panel: "AI Teacher · Live Class"

### Teaching Modes
| Mode | Icon | What it does |
|------|------|-------------|
| Explain | 💡 | Break topic into simple steps with real-life examples |
| Discuss | 🗣️ | Back-and-forth conversation, explore ideas together |
| Quiz Me | ❓ | Practice questions one at a time with feedback |
| Review | 📋 | Summarise key points and reflect on learning |

### Conversation
- Student types message OR uses voice (🎙️ button)
- AI teacher responds (text bubble + read-aloud)
- Conversation history saved in `localStorage` (last 100 messages)
- Teacher knows your selected course and references it
- Topic field to set current subject
- Enter key to send
- Voice listening indicator (dot glows when listening)

### AI Providers (Settings in panel)
1. **Local** (default, no key needed): Template-based responses. Always works offline.
2. **OpenAI** (real AI): Uses OpenAI Chat Completions API (`gpt-4o-mini`). Natural, intelligent conversation like ChatGPT.
   - User enters API key in settings input (stored in `localStorage` only)
   - System prompt: patient NOUN teacher, warm, short responses, speaks naturally for voice
   - Falls back to local responses if API key missing or request fails
   - Honest note: API costs money per message; key stays in browser

### Voice Conversation
- Web Speech API recognition (Chrome/Edge best)
- Teacher listens → transcribes → sends as message → speaks response back
- Speaking state tracked (`state.aiTeacher.speaking`)
- Auto-reads every teacher response via SpeechSynthesis

---

## 7. Voice Commands (App-Wide)

**Purpose:** Control the app hands-free, helpful when you can't type.

- Floating voice button (bottom-right, always visible) + topbar voice button
- Listening pulse animation when active
- Commands:
  - "start focus" / "begin focus" / "start session"
  - "pause" / "stop session"
  - "reset" / "restart timer"
  - "add task" / "new task"
  - "add course" / "new course"
  - "planner" / "my plan"
  - "progress" / "my progress"
  - "resources" / "resource hub"
  - "circles" / "study circle"
  - "ai studio" / "explain"
  - "find materials" / "search" / "resource finder"
- Fallback: if browser doesn't support SpeechRecognition, voice button hides and shows toast

---

## 8. StudySpace Plus (Preview Only — Future Premium)
Already in UI as a modal/preview:
- Unlimited practice (build quizzes from your own notes)
- Study coach (step-by-step help grounded in your materials)
- Offline study packs
- Deeper progress insights
- "Join early-access list" (demo only, no data sent)

---

## 9. Future / Roadmap Ideas (Not Yet Built)

### Backend & Multi-User
- Real backend (Node.js/Express + database)
- User accounts & login (matriculation number, email, password)
- Cross-device sync (data follows the student)
- Real multi-user study circles (not just localStorage)
- Moderation & safety tools for circles
- Admin dashboard for NOUN stakeholders

### Real AI Teacher
- OpenAI API as default (not optional fallback)
- Course-aware AI tutor (knows actual NOUN course content)
- AI-generated practice quizzes from notes
- Voice conversation with low latency

### Live Classes
- WebRTC for live audio/video study rooms
- Scheduled live class sessions
- Screen sharing for group study

### Resources
- File uploads (PDF, images, documents) not just links
- Cloud storage for uploaded materials
- Resource ratings/reviews
- Verified NOUN course material integration

### Engagement
- Streaks with real calendar tracking
- Badges and achievements
- Study reminders/notifications
- Study buddy matching

### Content & Partnerships
- Real NOUN course data (with university approval)
- Partner with other schools for material sharing
- Accessibility audit (WCAG compliance)
- Data handling & privacy review with NOUN stakeholders

### Monetization (Future)
- StudySpace Plus subscription
- Payment integration
- Early access waitlist (real)

---

## 10. Tech Stack (Current Prototype)
- **HTML5, CSS3, vanilla JavaScript** (no build step, no frameworks)
- **Web Speech API** (voice recognition + speech synthesis)
- **localStorage** (client-side database)
- **Service Worker** (offline PWA)
- **Web App Manifest** (installable)
- **OpenAI API** (optional, for real AI teacher)

---

## 11. How to Run
```sh
cd /home/biggiesam/noun-studyspace
python3 -m http.server 4173
```
Open `http://localhost:4173`

---

## 12. Honest Limitations (Prototype Stage)
| Feature | Current | Real Launch Needs |
|---------|---------|-------------------|
| Chat | localStorage only, one user | Backend + real accounts |
| AI Teacher | Local templates or OpenAI API key | Backend, rate limiting, cost mgmt |
| Voice | Chrome/Edge Web Speech | Cross-browser support |
| Resources | Links only, no file upload | File storage + CDN |
| Live class | Not included | WebRTC |
| Multi-user | Not included | Auth + database |

---

## 13. GitHub
- Repository: https://github.com/samuelemma466-dotcom/noun-studyspace
- Branch: `main`

---

*End of Project Vision*