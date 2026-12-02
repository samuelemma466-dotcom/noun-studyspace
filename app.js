const STORAGE_KEY = 'studyspace-noun-prototype-v1';
function localDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const todayISO = localDateISO();
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
const tomorrowISO = localDateISO(tomorrow);

function freshState() {
  return {
    courses: [
      { id: 'sample-1', code: 'DEMO 101', name: 'Introduction to Communication', faculty: 'Arts', progress: 68, notes: '', sample: true },
      { id: 'sample-2', code: 'DEMO 102', name: 'Foundations of Computing', faculty: 'Computing', progress: 42, notes: '', sample: true },
      { id: 'sample-3', code: 'DEMO 103', name: 'Principles of Management', faculty: 'Management Sciences', progress: 81, notes: '', sample: true },
    ],
    tasks: [
      { id: 'task-1', title: 'Review the Week 2 reading', courseId: 'sample-1', due: todayISO, done: false },
      { id: 'task-2', title: 'Try 10 practice questions', courseId: 'sample-2', due: todayISO, done: false },
      { id: 'task-3', title: 'Make a one-page topic summary', courseId: 'sample-3', due: todayISO, done: true },
      { id: 'task-4', title: 'Plan next week’s study sessions', courseId: 'sample-1', due: tomorrowISO, done: false },
    ],
    studyMinutes: 235,
    streak: 4,
    targetHours: 6,
    circles: {
      'sample-1': [
        { id: 'm-1', courseId: 'sample-1', user: 'Guest student', text: 'Welcome to the study circle! Feel free to ask questions about this course.', timestamp: new Date().toISOString() },
      ],
    },
    resources: [],
    voiceEnabled: false,
    aiHistory: [],
    recentSearches: [],
    aiTeacher: {
      active: false,
      mode: 'explain',
      courseId: null,
      topic: '',
      history: [],
      listening: false,
      speaking: false,
    },
    aiSettings: {
      provider: 'local',
      openaiApiKey: '',
      openaiModel: 'gpt-4o-mini',
    },
  };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return freshState();
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed.courses) || !Array.isArray(parsed.tasks)) return freshState();
    return {
      ...freshState(),
      ...parsed,
      circles: parsed.circles || freshState().circles,
      resources: Array.isArray(parsed.resources) ? parsed.resources : [],
      aiHistory: Array.isArray(parsed.aiHistory) ? parsed.aiHistory : [],
      voiceEnabled: parsed.voiceEnabled === true,
      recentSearches: Array.isArray(parsed.recentSearches) ? parsed.recentSearches : [],
      aiTeacher: parsed.aiTeacher || freshState().aiTeacher,
      aiSettings: parsed.aiSettings || freshState().aiSettings,
    };
  } catch {
    return freshState();
  }
}

let state = loadState();
let activeView = 'dashboard';
let activeCourseId = null;
let timerDuration = 25 * 60;
let timerRemaining = timerDuration;
let timerRunning = false;
let timerInterval = null;
let toastTimeout = null;
let voiceRecognition = null;
let voiceListening = false;
let speechUtterance = null;
const floatingVoiceBtn = document.querySelector('#floating-voice');

const pageContent = document.querySelector('#page-content');
const courseModal = document.querySelector('#course-modal');
const taskModal = document.querySelector('#task-modal');
const proModal = document.querySelector('#pro-modal');

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { showToast('Your browser could not save this update.'); }
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function getCourse(courseId) {
  return state.courses.find(course => course.id === courseId);
}

function courseName(courseId) {
  const course = getCourse(courseId);
  return course ? course.name : 'General study';
}

function formatToday() {
  return new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
}

function formatDue(isoDate) {
  if (!isoDate) return 'No date';
  if (isoDate === todayISO) return 'Today';
  if (isoDate === tomorrowISO) return 'Tomorrow';
  const date = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(date.getTime())) return 'No date';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(date);
}

function safeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('show'), 2800);
}

const viewNames = {
  dashboard: 'Overview', courses: 'My courses', 'course-detail': 'Course space', planner: 'Study planner',
  focus: 'Focus room', progress: 'My progress', resources: 'Resource hub', circles: 'Study circles',
  'ai-studio': 'AI studio', 'circles-chat': 'Circle chat', 'resource-finder': 'Find materials',
};

function setView(view) {
  activeView = view;
  if (view !== 'course-detail') activeCourseId = null;
  document.querySelectorAll('[data-view]').forEach(button => {
    button.classList.toggle('active', button.dataset.view === view || (view === 'course-detail' && button.dataset.view === 'courses') || (view === 'circles-chat' && button.dataset.view === 'circles'));
  });
  document.querySelector('#current-section').textContent = viewNames[view] || 'StudySpace';
  renderView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function taskMarkup(task, showDue = true) {
  const title = escapeHtml(task.title);
  const course = escapeHtml(courseName(task.courseId));
  const due = formatDue(task.due);
  return `<label class="task-row">
    <input class="task-check" type="checkbox" data-task-toggle="${escapeHtml(task.id)}" ${task.done ? 'checked' : ''} aria-label="Mark ${title} ${task.done ? 'not done' : 'done'}" />
    <span class="task-main"><span class="task-title ${task.done ? 'done' : ''}">${title}</span><span class="task-sub">${course}</span></span>
    ${showDue ? `<span class="task-tag ${due === 'Today' && !task.done ? 'soon' : ''}">${escapeHtml(due)}</span>` : ''}
  </label>`;
}

function courseMark(course, index) {
  const letters = escapeHtml((course.code || course.name).replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'C');
  return `<span class="course-mark ${index % 4 ? `color-${index % 4}` : ''}">${letters}</span>`;
}

function courseListMarkup(limit = Infinity) {
  if (!state.courses.length) return `<div class="empty-state"><strong>Your course list starts here.</strong>Add any course from any faculty to make a study space.</div>`;
  const courses = state.courses.slice(0, limit);
  return `<div class="course-list">${courses.map((course, index) => {
    const progress = Math.max(0, Math.min(100, Number(course.progress) || 0));
    return `<div class="course-row">
      ${courseMark(course, index)}
      <div><div class="course-title">${escapeHtml(course.name)}</div><div class="course-meta">${escapeHtml(course.code || course.faculty)}${course.sample ? ' · sample course' : ` · ${escapeHtml(course.faculty)}`}</div></div>
      <div class="progress-wrap"><div class="progress-track"><div class="progress-fill" style="width:${progress}%"></div></div><span class="progress-num">${progress}%</span></div>
    </div>`;
  }).join('')}</div>`;
}

function overviewView() {
  const complete = state.tasks.filter(task => task.done).length;
  const todo = state.tasks.filter(task => !task.done).length;
  const hours = Math.floor(state.studyMinutes / 60);
  const minutes = state.studyMinutes % 60;
  const weeklyProgress = Math.min(100, Math.round((state.studyMinutes / (Math.max(1, state.targetHours) * 60)) * 100));
  const todayTasks = state.tasks.filter(task => task.due === todayISO).slice(0, 4);
  return `<div class="welcome-row">
      <div><div class="eyebrow">YOUR STUDY SPACE · SAMPLE DASHBOARD</div><h1>Welcome back, learner <span aria-hidden="true">☀</span></h1><p class="welcome-copy">These are sample courses and tasks. Add yours to make this space your own.</p></div>
      <div class="today-date">${escapeHtml(formatToday())}</div>
    </div>
    <section class="hero-card">
      <div class="hero-copy"><div class="hero-kicker"><span>✦</span> YOUR PACE. YOUR PLAN.</div><h2>Make space for the future you’re studying for.</h2><p>Choose one small task, find your focus and build momentum—one study session at a time.</p><div class="hero-actions"><button class="button button-lime" data-action="focus-start">Start a focus session <span>→</span></button><button class="hero-link" data-view="planner">Plan my week</button></div></div>
      <div class="hero-illustration" aria-hidden="true"><div class="hero-sun"></div><div class="hero-book"><span></span><span></span><span></span><span></span></div><div class="hero-plant"><i></i></div></div>
    </section>
    <section class="stats-grid" aria-label="Study summary">
      <div class="stat-card"><div class="stat-top"><span>Study time this week</span><span class="stat-icon">◷</span></div><div class="stat-value-row"><span class="stat-value">${hours}<small>h</small> ${minutes}<small>m</small></span><span class="stat-meta">of ${state.targetHours}h goal</span></div></div>
      <div class="stat-card"><div class="stat-top"><span>Tasks checked off</span><span class="stat-icon lilac">☑</span></div><div class="stat-value-row"><span class="stat-value">${complete}<small>/${state.tasks.length}</small></span><span class="stat-meta stat-positive">${todo} to go</span></div></div>
      <div class="stat-card"><div class="stat-top"><span>Study rhythm</span><span class="stat-icon peach">✦</span></div><div class="stat-value-row"><span class="stat-value">${state.streak}<small> days</small></span><span class="stat-meta">keep it gentle</span></div></div>
      <div class="stat-card"><div class="stat-top"><span>Weekly goal</span><span class="stat-icon">↗</span></div><div class="stat-value-row"><span class="stat-value">${weeklyProgress}<small>%</small></span><span class="stat-meta">you’re building</span></div></div>
    </section>
    <div class="dashboard-grid">
      <div class="column-stack">
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Today’s plan</h2><p>Keep it simple. You can always adjust.</p></div><button class="text-link" data-view="planner">Open planner <span>→</span></button></div>
          <div class="task-list">${todayTasks.length ? todayTasks.map(task => taskMarkup(task)).join('') : `<div class="empty-state"><strong>A little breathing room.</strong>No tasks planned for today. Add one when you’re ready.</div>`}</div>
          <div class="course-add-row"><button class="text-link" data-action="add-task">＋ Add a study task</button></div>
        </section>
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Your courses</h2><p>One study space for any course or faculty.</p></div><button class="text-link" data-view="courses">See all <span>→</span></button></div>
          ${courseListMarkup(3)}<div class="course-add-row"><button class="text-link" data-action="add-course">＋ Add a course</button></div>
        </section>
      </div>
      <div class="column-stack">
        <section class="panel focus-card"><div class="focus-head"><div><h2>Focus room</h2><p>A little quiet can go a long way.</p></div><span class="focus-pulse">◉</span></div><div class="mini-timer"><div class="timer-ring" id="timer-ring"><span id="timer-display">${formatTimer(timerRemaining)}</span></div><div class="timer-copy"><strong id="timer-status">25-minute focus</strong><span>Small breaks are part of learning.</span></div></div><button class="button button-dark" data-action="focus-start">Start focusing <span>→</span></button></section>
        <section class="panel encourage-card"><div class="encourage-icon">✧</div><div class="encourage-copy"><h3>Try a quick recall</h3><p>Close your notes and write down three things you remember.</p><button data-action="quick-recall">Start a 3-minute recall →</button></div></section>
        <section class="panel encourage-card"><div class="encourage-icon">◎</div><div class="encourage-copy"><h3>Study alongside others</h3><p>Try a quiet, friendly study circle with learners across faculties.</p><button data-view="circles">Explore study circles →</button></div></section>
        <section class="panel panel-pad"><div class="panel-heading"><div><h2>Your study goal</h2><p>No pressure—progress, not perfection.</p></div><span class="stat-icon">♧</span></div><div class="progress-wrap"><div class="progress-track" style="height:8px"><div class="progress-fill" style="width:${weeklyProgress}%"></div></div><span class="progress-num">${weeklyProgress}%</span></div><p class="chart-caption">You’ve studied ${hours}h ${minutes}m toward your ${state.targetHours}-hour weekly goal.</p></section>
      </div>
    </div>`;
}

function coursesView() {
  const cards = state.courses.map((course, index) => {
    const courseTasks = state.tasks.filter(task => task.courseId === course.id);
    const percent = Math.max(0, Math.min(100, Number(course.progress) || 0));
    return `<article class="panel course-card"><div class="course-card-top">${courseMark(course, index)}<span class="faculty-pill">${escapeHtml(course.faculty)}</span></div><h3>${escapeHtml(course.name)}</h3><p>${escapeHtml(course.code || 'Course')} ${course.sample ? '· sample' : ''}</p><div class="progress-wrap" style="margin-top:17px"><div class="progress-track"><div class="progress-fill" style="width:${percent}%"></div></div><span class="progress-num">${percent}%</span></div><div class="course-card-footer"><span>${courseTasks.filter(task => !task.done).length} open tasks</span><button class="course-open" data-action="open-course" data-course-id="${escapeHtml(course.id)}">Open course →</button></div></article>`;
  }).join('');
  return `<div class="page-title-row"><div><div class="section-kicker">YOUR LEARNING, ALL IN ONE PLACE</div><h1>My courses</h1><p>Add courses from any faculty and organize your study around them.</p></div><button class="button button-dark" data-action="add-course">＋ Add course</button></div>
    ${state.courses.length ? `<div class="course-grid">${cards}</div>` : `<section class="panel panel-pad"><div class="empty-state"><strong>No courses added yet.</strong>Start with one course from any programme or faculty.</div></section>`}
    <div class="resource-tip panel"><div class="encourage-icon">✦</div><div><strong>Built to fit your programme.</strong><p>Add the courses you are taking this semester. Your planner, tasks and notes stay organized around your own course list.</p></div></div>`;
}

function courseDetailView() {
  const course = getCourse(activeCourseId);
  if (!course) return coursesView();
  const tasks = state.tasks.filter(task => task.courseId === course.id);
  const percent = Math.max(0, Math.min(100, Number(course.progress) || 0));
  const circleMessages = (state.circles && state.circles[course.id]) || [];
  const resources = (state.resources || []).filter(r => r.courseId === course.id);
  return `<div class="page-title-row"><div><button class="text-link" data-view="courses">← All courses</button><div class="section-kicker" style="margin-top:13px">${escapeHtml(course.faculty)} · ${escapeHtml(course.code || 'COURSE')}</div><h1>${escapeHtml(course.name)}</h1><p>Your own space for planning, focus and notes.</p></div><button class="button button-dark" data-action="add-course-task">＋ Add a task</button></div>
    <div class="planner-layout"><div class="column-stack"><section class="panel panel-pad"><div class="panel-heading"><div><h2>Course progress</h2><p>Update this as you work through your materials.</p></div><span class="stat-value">${percent}%</span></div><div class="progress-wrap"><div class="progress-track" style="height:8px"><div class="progress-fill" style="width:${percent}%"></div></div></div><div class="course-add-row"><label class="task-sub">Progress <input aria-label="Course progress percentage" type="range" min="0" max="100" value="${percent}" data-course-progress="${escapeHtml(course.id)}" style="width:100%;accent-color:#6d9a74;margin-top:10px" /></label></div></section>
    <section class="panel panel-pad"><div class="panel-heading"><div><h2>Course tasks</h2><p>Assignments, reading and revision you want to remember.</p></div><button class="text-link" data-action="add-course-task">＋ Add task</button></div><div class="task-list">${tasks.length ? tasks.map(task => taskMarkup(task)).join('') : `<div class="empty-state"><strong>No tasks for this course yet.</strong>Add a reading session, assignment or revision goal.</div>`}</div></section></div>
    <section class="panel panel-pad"><div class="panel-heading"><div><h2>My course notes</h2><p>Saved privately on this device.</p></div><span class="stat-icon lilac">✎</span></div><textarea class="notes-box" data-course-notes="${escapeHtml(course.id)}" maxlength="3000" placeholder="Write a reminder, key idea or question to revisit…">${escapeHtml(course.notes || '')}</textarea><p class="chart-caption">Notes are stored in this browser in the prototype. Avoid entering private information.</p></section></div>

    <section class="panel panel-pad"><div class="panel-heading"><div><h2>Study circle · ${escapeHtml(course.name)}</h2><p>Chat with others studying this course. You’re not reading alone.</p></div></div>
      <div class="chat-list" id="chat-list-${escapeHtml(course.id)}">${circleMessages.length ? circleMessages.map(msg => chatMessageMarkup(msg)).join('') : `<div class="empty-state"><strong>No messages yet.</strong>Start the conversation and invite your classmates.</div>`}</div>
      <div class="chat-input-row"><input type="text" id="chat-input-${escapeHtml(course.id)}" placeholder="Type a message…" maxlength="300" /><button class="button button-dark button-small" data-action="send-circle-message" data-course-id="${escapeHtml(course.id)}">Send</button></div>
    </section>

    <section class="panel panel-pad"><div class="panel-heading"><div><h2>Course resources</h2><p>Notes, links, PDFs and videos shared for this course — from NOUN or anywhere else.</p></div><button class="button button-dark button-small" data-action="add-resource" data-course-id="${escapeHtml(course.id)}">＋ Add material</button></div>
      <div class="resource-list">${resources.length ? resources.map(res => resourceMarkup(res)).join('') : `<div class="empty-state"><strong>No resources shared yet.</strong>Add a course material link, PDF or note to help others.</div>`}</div>
    </section>`;
}

function chatMessageMarkup(msg) {
  const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isMe = msg.user === 'Guest student';
  return `<div class="chat-message ${isMe ? 'chat-me' : ''}"><div class="chat-bubble">${escapeHtml(msg.text)}</div><div class="chat-meta">${escapeHtml(msg.user)} <span>·</span> <span class="chat-time">${time}</span></div></div>`;
}

function resourceMarkup(res) {
  const typeLabel = { pdf: 'PDF', link: 'Link', video: 'Video', note: 'Note' }[res.type] || 'File';
  return `<article class="resource-item"><div class="resource-head"><span class="resource-type">${typeLabel}</span><span class="resource-source">${escapeHtml(res.source || 'Shared')}</span></div><h4>${escapeHtml(res.title)}</h4><p class="resource-desc">${escapeHtml(res.desc || '')}</p><div class="resource-foot"><a href="${escapeHtml(res.url || '#')}" target="_blank" rel="noopener" class="text-link resource-open">Open material →</a><span class="resource-time">${new Date(res.timestamp).toLocaleDateString()}</span></div></article>`;
}

function circlesView() {
  const cards = state.courses.map((course, index) => {
    const msgCount = ((state.circles && state.circles[course.id]) || []).length;
    return `<article class="panel course-card circle-entry"><div class="course-card-top">${courseMark(course, index)}<span class="faculty-pill">${escapeHtml(course.faculty)}</span></div><h3>${escapeHtml(course.name)}</h3><p>${escapeHtml(course.code || 'Course')} · ${msgCount} ${msgCount === 1 ? 'message' : 'messages'}</p><div class="course-card-footer"><span>${msgCount} ${msgCount === 1 ? 'message' : 'messages'}</span><button class="course-open" data-action="open-circle" data-course-id="${escapeHtml(course.id)}">Open circle →</button></div></article>`;
  }).join('');
  return `<div class="page-title-row"><div><div class="section-kicker">STUDY CAN FEEL LIGHTER TOGETHER</div><h1>Study circles</h1><p>Join a course circle so you don’t have to read alone. Ask questions, share materials and keep each other going.</p></div><button class="button button-dark" data-action="add-course">＋ Add a course first</button></div>
    ${state.courses.length ? `<div class="course-grid">${cards}</div>` : `<section class="panel panel-pad"><div class="empty-state"><strong>No courses yet.</strong>Add a course to unlock its study circle.</div></section>`}
    <section class="panel circle-callout"><h3>Make room for all kinds of learners.</h3><p>Study circles should be welcoming and useful whether you study at a centre, at home, online or between work shifts. This prototype keeps messages in your browser; live groups would need student-safety and moderation tools.</p></section>`;
}

function circlesChatView() {
  const course = getCourse(activeCourseId);
  if (!course) return circlesView();
  const messages = (state.circles && state.circles[course.id]) || [];
  return `<div class="page-title-row"><div><button class="text-link" data-view="circles">← All circles</button><div class="section-kicker">${escapeHtml(course.faculty)} · ${escapeHtml(course.code || 'COURSE')}</div><h1>${escapeHtml(course.name)} circle</h1><p>Talk with classmates studying this course.</p></div></div>
    <div class="chat-page"><div class="chat-list" id="chat-list-active">${messages.length ? messages.map(msg => chatMessageMarkup(msg)).join('') : `<div class="empty-state chat-empty"><strong>No messages yet.</strong>Be the first to say hello.</div>`}</div>
    <div class="chat-input-row"><input type="text" id="chat-input-active" placeholder="Type a message…" maxlength="300" /><button class="button button-dark button-full" data-action="send-circle-message-active">Send</button></div></div>`;
}

function plannerView() {
  const openTasks = state.tasks.filter(task => !task.done);
  const doneTasks = state.tasks.filter(task => task.done);
  const sorted = [...openTasks, ...doneTasks].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const dueToday = openTasks.filter(task => task.due === todayISO).length;
  return `<div class="page-title-row"><div><div class="section-kicker">A PLAN THAT CAN FLEX WITH YOU</div><h1>Study planner</h1><p>Break your learning into clear, manageable next steps.</p></div><button class="button button-dark" data-action="add-task">＋ Add a task</button></div>
    <div class="planner-layout"><section class="panel panel-pad"><div class="panel-heading"><div><h2>Your tasks</h2><p>${dueToday ? `${dueToday} open ${dueToday === 1 ? 'task' : 'tasks'} planned for today` : 'Set a small goal and build from there.'}</p></div><span class="stat-icon lilac">☑</span></div><div class="task-list">${sorted.length ? sorted.map(task => taskMarkup(task)).join('') : `<div class="empty-state"><strong>Nothing on the list yet.</strong>Add your first study task when you’re ready.</div>`}</div></section>
      <div class="column-stack"><section class="panel planner-tip"><span class="tip-label">✦ STUDY TIP</span><h3>Make the first step tiny.</h3><p>Instead of “study the whole unit,” try “read two pages and note one question.” Starting small can make it easier to keep going.</p><button class="text-link" data-action="add-task">Add a small task <span>→</span></button></section>
      <section class="panel panel-pad"><div class="panel-heading"><div><h2>Set your weekly goal</h2><p>Choose a goal that fits your week.</p></div></div><label class="task-sub" for="weekly-goal">Study hours per week <strong id="goal-value">${state.targetHours} hours</strong></label><input id="weekly-goal" type="range" min="1" max="20" value="${state.targetHours}" style="width:100%;accent-color:#6d9a74;margin:17px 0 8px"/><p class="chart-caption">You can change this whenever life gets busy.</p></section></div></div>`;
}

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = (seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

function focusView() {
  const ratio = timerDuration ? 1 - timerRemaining / timerDuration : 0;
  const voiceBtn = state.voiceEnabled ? `<button class="button button-light button-small" data-action="voice-toggle" title="Voice commands"><span class="voice-dot">●</span> Voice on</button>` : `<button class="button button-light button-small" data-action="voice-toggle" title="Voice commands"><span class="voice-dot">○</span> Voice off</button>`;
  return `<div class="page-title-row"><div><div class="eyebrow">A QUIETER PLACE TO BEGIN</div><h1>Focus room</h1><p>Choose a session length, silence distractions and work on one thing.</p></div>${voiceBtn}</div>
    <div class="focus-page-grid"><section class="panel focus-stage"><div><div class="eyebrow">YOUR CURRENT SESSION</div><div class="big-timer-ring" id="big-timer-ring" style="background:conic-gradient(#8872bd ${Math.max(0, ratio * 100)}%, #e1dcf1 ${Math.max(0, ratio * 100)}% 100%)"><span class="big-timer-text" id="big-timer-display">${formatTimer(timerRemaining)}</span></div><h2 id="focus-title">${timerRunning ? 'You’re in a focus session' : 'Ready when you are'}</h2><p id="focus-subtitle">A short session counts. Take a break when you need one.</p><div class="focus-controls"><button class="button button-dark" data-action="timer-toggle">${timerRunning ? 'Pause session' : 'Start session'}</button><button class="button button-light" data-action="timer-reset">Reset</button></div></div></section>
    <div class="column-stack"><section class="panel panel-pad"><div class="panel-heading"><div><h2>Choose a session</h2><p>Pick what feels manageable right now.</p></div></div><div class="session-options">${[[15,'Quick reset','A short start'],[25,'Classic focus','A steady session'],[45,'Deep focus','For longer tasks']].map(([min,label,desc]) => `<button class="session-option ${timerDuration === min * 60 ? 'active' : ''}" data-minutes="${min}"><span>${label}</span><span>${min} min · ${desc}</span></button>`).join('')}</div></section>
      <section class="panel planner-tip"><span class="tip-label">✧ YOUR FOCUS TIP</span><h3>Choose one finish line.</h3><p>Before you begin, write down what “done for now” looks like. You can save your next step in the planner.</p><button class="text-link" data-action="add-task">Add a task <span>→</span></button></section>
      ${teacherChatMarkup()}</div></div>`;
}

function progressView() {
  const done = state.tasks.filter(task => task.done).length;
  const total = state.tasks.length;
  const hours = Math.floor(state.studyMinutes / 60);
  const mins = state.studyMinutes % 60;
  const courseAvg = state.courses.length ? Math.round(state.courses.reduce((sum, course) => sum + (Number(course.progress) || 0), 0) / state.courses.length) : 0;
  const bars = [24, 45, 32, 66, 42, 82, Math.min(94, Math.max(18, Math.round((state.studyMinutes / (Math.max(1, state.targetHours) * 60)) * 70)))];
  return `<div class="page-title-row"><div><div class="section-kicker">NOTICE THE PROGRESS YOU’RE MAKING</div><h1>My progress</h1><p>Use these gentle check-ins to see what’s working for you.</p></div><span class="faculty-pill">This week</span></div>
    <div class="progress-overview"><section class="panel progress-card"><div class="stat-top"><span>Time studied</span><span class="stat-icon">◷</span></div><div class="stat-value">${hours}h ${mins}m</div><p class="chart-caption">Toward a ${state.targetHours}-hour goal</p></section><section class="panel progress-card"><div class="stat-top"><span>Tasks completed</span><span class="stat-icon lilac">☑</span></div><div class="stat-value">${done}<small>/${total}</small></div><p class="chart-caption">Every checked box counts.</p></section><section class="panel progress-card"><div class="stat-top"><span>Course progress</span><span class="stat-icon peach">↗</span></div><div class="stat-value">${courseAvg}%</div><p class="chart-caption">Average across your courses</p></section></div>
    <section class="panel chart-panel"><div class="panel-heading"><div><h2>Your study rhythm</h2><p>Illustrative weekly view based on your sessions.</p></div><span class="faculty-pill">Hours</span></div><div class="chart-bars">${bars.map((height, index) => `<div class="chart-day"><div class="chart-bar" style="height:${height}%"></div><span>${['M','T','W','T','F','S','S'][index]}</span></div>`).join('')}</div><p class="chart-caption">Start with a rhythm that works for your week. There is no penalty for taking a rest day.</p></section>
    <div class="badge-row"><span class="badge"><span>✦</span> Showing up for yourself</span><span class="badge"><span>✓</span> ${state.streak}-day study rhythm</span><span class="badge"><span>♧</span> Keep building at your pace</span></div>`;
}

function resourcesView() {
  const resources = (state.resources || []).slice().reverse();
  const byCourse = {};
  (state.resources || []).forEach(r => { if (!byCourse[r.courseId]) byCourse[r.courseId] = []; byCourse[r.courseId].push(r); });
  const courseOptions = state.courses.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
  return `<div class="page-title-row"><div><div class="section-kicker">COURSE MATERIALS FROM ANYWHERE</div><h1>Resource hub</h1><p>NOUN doesn’t have every course material, so here you can collect links, PDFs and videos from NOUN and other schools to help your study group.</p></div><button class="button button-dark" data-action="open-resource-form">＋ Add material</button></div>
    <div class="resource-filters"><label>Filter by course <select id="resource-course-filter"><option value="">All courses</option>${courseOptions}</select></label><label>Type <select id="resource-type-filter"><option value="">All types</option><option>PDF</option><option>Link</option><option>Video</option><option>Note</option></select></label></div>
    <div class="finder-cta"><button class="button button-dark" data-view="resource-finder">🔍 Find materials for any course →</button></div>
    <div class="resource-grid">${resources.length ? resources.map(res => resourceCardMarkup(res)).join('') : `<div class="empty-state"><strong>No resources yet.</strong>Add your first course material, or use “Find materials” above to discover links from NOUN, YouTube, OpenStax and more.</div>`}</div>
    <section class="panel circle-callout"><h3>Why a shared library?</h3><p>Many students miss materials because NOUN doesn’t provide every course handout. When you add a link or note here, others in your course circle can find it too. Always share only materials you have the right to share.</p></section>`;
}

function resourceCardMarkup(res) {
  const course = getCourse(res.courseId);
  const typeLabel = { pdf: 'PDF', link: 'Link', video: 'Video', note: 'Note' }[res.type] || 'File';
  return `<article class="panel resource-card"><div class="resource-card-top"><span class="resource-type">${typeLabel}</span><span class="resource-source">${escapeHtml(res.source || 'Shared')}</span></div><h3>${escapeHtml(res.title)}</h3><p class="resource-desc">${escapeHtml(res.desc || '')}</p><p class="resource-course"><strong>Course:</strong> ${course ? escapeHtml(course.name) : 'General'}</p><div class="resource-foot"><a href="${escapeHtml(res.url || '#')}" target="_blank" rel="noopener" class="button button-dark button-small">Open material →</a><span class="resource-time">${new Date(res.timestamp).toLocaleDateString()}</span></div></article>`;
}

/* ---------------- Resource Finder (helps students find materials) ---------------- */

const SEARCH_ENGINES = [
  { name: 'NOUN courseware', url: 'https://www.google.com/search?q=site:nou.edu.ng+{query}+course+material', icon: '🏫' },
  { name: 'YouTube videos', url: 'https://www.youtube.com/results?search_query={query}+lecture+tutorial', icon: '▶️' },
  { name: 'Google Scholar', url: 'https://scholar.google.com/scholar?q={query}', icon: '🎓' },
  { name: 'OpenStax (free textbooks)', url: 'https://openstax.org/search?query={query}', icon: '📘' },
  { name: 'Internet Archive', url: 'https://archive.org/search?query={query}', icon: '📚' },
  { name: 'General web search', url: 'https://www.google.com/search?q={query}+study+guide+pdf', icon: '🔍' },
];

function buildSearchUrl(template, query) {
  return template.replace('{query}', encodeURIComponent(query));
}

function resourceFinderView() {
  const courseOptions = state.courses.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)} (${escapeHtml(c.code || 'no code')})</option>`).join('');
  const recent = (state.recentSearches || []).slice(0, 5);
  return `<div class="page-title-row"><div><div class="section-kicker">FIND COURSE MATERIALS ANYWHERE</div><h1>Find materials</h1><p>NOUN doesn’t provide every course handout. Enter your course and topic, and the app will open search links to NOUN, YouTube, OpenStax, Google Scholar and more — in any browser.</p></div><button class="button button-dark" data-action="add-resource">＋ Save a found link</button></div>

    <section class="panel panel-pad finder-panel"><div class="panel-heading"><div><h2>Search for your course</h2><p>Pick a course or type your own, then add the topic you need.</p></div></div>
      <form id="finder-form" class="form-stack">
        <label>Course<select id="finder-course"><option value="">Choose your course</option>${courseOptions}</select></label>
        <label>Or type course code/name<input type="text" id="finder-custom-course" maxlength="60" placeholder="e.g. CIT 101 or Introduction to Computing" /></label>
        <label>Topic or keyword<input type="text" id="finder-topic" required maxlength="120" placeholder="e.g. database normalization, photosynthesis, public speaking" /></label>
        <button class="button button-dark button-full" type="submit">Find materials →</button>
      </form>
      <div id="finder-results" class="finder-results"></div>
    </section>

    <section class="panel circle-callout"><h3>Where it searches</h3><p>${SEARCH_ENGINES.map(e => `<span class="finder-chip">${e.icon} ${escapeHtml(e.name)}</span>`).join(' ')}</p><p class="chart-caption">All links open in a new tab. You can then save any useful result to your resource hub.</p></section>

    ${recent.length ? `<section class="panel panel-pad"><div class="panel-heading"><div><h2>Recent searches</h2><p>Quickly reopen searches you ran before.</p></div></div><div class="finder-grid">${recent.map(s => `<button class="button button-light button-small finder-recent" data-search="${escapeHtml(s.query)}">${escapeHtml(s.query)}</button>`).join('')}</div></section>` : ''}`;
}

function renderFinderResults(course, topic) {
  const query = `${course ? course + ' ' : ''}${topic}`.trim();
  const results = SEARCH_ENGINES.map(engine => {
    const url = buildSearchUrl(engine.url, query);
    return `<article class="finder-result"><div class="finder-result-head"><span class="finder-chip">${engine.icon}</span><span class="finder-engine">${escapeHtml(engine.name)}</span></div><h4>${escapeHtml(query)} · ${escapeHtml(engine.name)}</h4><a href="${url}" target="_blank" rel="noopener" class="button button-dark button-small finder-open">Open in new tab →</a><button class="button button-light button-small finder-save" data-engine="${escapeHtml(engine.name)}" data-query="${escapeHtml(query)}" data-url="${escapeHtml(url)}">Save to library</button></article>`;
  }).join('');
  document.querySelector('#finder-results').innerHTML = results;
}

function saveFoundMaterial(engine, query, url) {
  state.resources = state.resources || [];
  state.resources.push({ id: safeId(), title: `${query} — ${engine}`, courseId: '', type: 'link', source: engine, url, desc: `Found via ${engine} search`, timestamp: new Date().toISOString() });
  state.recentSearches = state.recentSearches || [];
  if (!state.recentSearches.some(s => s.query === query)) {
    state.recentSearches.unshift({ query, timestamp: new Date().toISOString() });
    state.recentSearches = state.recentSearches.slice(0, 20);
  }
  saveState();
  showToast('Saved to your resource library.');
  renderView();
}

/* ---------------- AI Teacher (live class feel in Focus Room) ---------------- */

const TEACHER_MODES = [
  { id: 'explain', label: 'Explain', icon: '💡', desc: 'Break down a topic simply' },
  { id: 'discuss', label: 'Discuss', icon: '🗣️', desc: 'Talk through ideas together' },
  { id: 'quiz', label: 'Quiz Me', icon: '❓', desc: 'Practice questions and answers' },
  { id: 'review', label: 'Review', icon: '📋', desc: 'Summarise what you learned' },
];

function teacherModeLabel(modeId) {
  const m = TEACHER_MODES.find(m => m.id === modeId);
  return m ? m.label : 'Explain';
}

function generateTeacherResponse(input, context) {
  const t = String(input || '').toLowerCase().trim();
  const course = context.courseId ? getCourse(context.courseId) : null;
  const courseName = course ? course.name : 'this course';
  const courseCode = course ? course.code : '';

  const lower = t;
  const isGreeting = /^(hi|hello|hey|good (morning|afternoon|evening)|start|begin|let'.?s start)/.test(lower);
  const isExplain = /explain|what is|what are|how does|help me understand|teach me/.test(lower);
  const isQuiz = /quiz|test me|question|practice|exercise|exam/.test(lower);
  const isReview = /review|summary|summarise|recap|what did|key point/.test(lower);
  const isDiscuss = /discuss|talk about|chat|conversation|tell me more/.test(lower);
  const isBye = /bye|goodbye|stop|end|finish|quit|leave/.test(lower);

  const mode = context.mode || 'explain';
  let response = '';

  if (isBye) {
    response = `That's a good stopping point for ${courseName}. You did well today. Come back whenever you're ready to continue.`;
  } else if (isGreeting && !context.topic) {
    response = `Hello! I'm your AI teacher for ${courseName}${courseCode ? ` (${courseCode})` : ''}. What topic would you like to learn about today? You can say it or type it.`;
  } else if (isExplain) {
    response = `Here's a simple way to think about "${escapeHtml(input)}" in ${courseName}:\n\n1. The main idea: break the topic into one clear sentence.\n2. Why it matters: think of one real example from your daily life.\n3. What to remember: note one key point to write down.\n\nWould you like me to go deeper, or would you rather try a quick quiz?`;
  } else if (isQuiz) {
    response = `Let's do a quick quiz for ${courseName}.\n\nQuestion 1: What is the most important thing to remember about "${escapeHtml(context.topic || input)}"?\n\nTake your time. There's no wrong answer — we learn by trying.`;
  } else if (isReview) {
    response = `Here's a quick review of what we covered in ${courseName}:\n\n- You asked about: ${escapeHtml(context.topic || input)}\n- Keep going: one small step at a time is enough.\n\nWant to discuss anything else, or shall we wrap up for today?`;
  } else if (isDiscuss) {
    response = `I'm here to discuss "${escapeHtml(context.topic || input)}" with you. What's on your mind? We can talk through it step by step, just like in a study group.`;
  } else {
    response = `I'm your teacher for ${courseName}. You can ask me to explain a topic, quiz you, review what you learned, or just discuss. What would you like to do?`;
  }

  return response;
}

/* ---------------- Real AI (OpenAI) ---------------- */

async function callOpenAI(messages) {
  const settings = state.aiSettings || {};
  const apiKey = settings.openaiApiKey || '';
  const model = settings.openaiModel || 'gpt-4o-mini';
  if (!apiKey) return null;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.7,
        max_tokens: 500,
      }),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => '');
      throw new Error(`OpenAI error ${response.status}: ${err}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || null;
  } catch (e) {
    console.error('OpenAI call failed:', e);
    return null;
  }
}

async function getTeacherResponseAI(input, context) {
  const course = context.courseId ? getCourse(context.courseId) : null;
  const courseName = course ? course.name : 'this course';
  const courseCode = course ? course.code : '';

  const systemPrompt = `You are a patient, friendly AI teacher for a NOUN (National Open University of Nigeria) student. The student is studying "${courseName}"${courseCode ? ` (${courseCode})` : ''}. 

Teaching mode: ${context.mode || 'explain'}.
- If mode is "explain": Break topics down into simple, clear steps with real-life examples. Be encouraging.
- If mode is "discuss": Have a back-and-forth conversation, ask questions, explore ideas together.
- If mode is "quiz": Ask practice questions one at a time, wait for the answer, then give feedback.
- If mode is "review": Summarise key points and help the student reflect on what they learned.

Keep responses short (2-4 sentences usually), warm, and easy to understand. Speak like a real teacher in a live class. Avoid jargon unless you explain it. The student may be listening via voice, so write naturally for speaking.`;

  const messages = [
    { role: 'system', content: systemPrompt },
  ];

  // Include recent history for context
  const recent = (state.aiTeacher.history || []).slice(-10);
  recent.forEach(m => {
    messages.push({ role: m.role === 'teacher' ? 'assistant' : 'user', content: m.text });
  });
  messages.push({ role: 'user', content: input });

  const aiReply = await callOpenAI(messages);
  if (aiReply) return aiReply;

  // Fallback to local responses if API fails or no key
  return generateTeacherResponse(input, context);
}

function teacherSpeak(text) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(text));
  utterance.lang = 'en-US';
  utterance.rate = 0.95;
  utterance.onstart = () => { state.aiTeacher.speaking = true; renderView(); };
  utterance.onend = () => { state.aiTeacher.speaking = false; state.aiTeacher.listening = false; renderView(); };
  utterance.onerror = () => { state.aiTeacher.speaking = false; state.aiTeacher.listening = false; renderView(); };
  window.speechSynthesis.speak(utterance);
}

function teacherStopSpeak() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  state.aiTeacher.speaking = false;
  state.aiTeacher.listening = false;
  renderView();
}

function addTeacherMessage(role, text) {
  state.aiTeacher.history = state.aiTeacher.history || [];
  state.aiTeacher.history.push({ role, text, timestamp: new Date().toISOString() });
  if (state.aiTeacher.history.length > 100) state.aiTeacher.history = state.aiTeacher.history.slice(-100);
  saveState();
}

function teacherChatMarkup() {
  const history = state.aiTeacher.history || [];
  const messages = history.map(msg => {
    const isTeacher = msg.role === 'teacher';
    const time = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `<div class="teacher-message ${isTeacher ? 'teacher-msg' : 'student-msg'}">
      <div class="teacher-bubble ${isTeacher ? 'teacher-bubble-teacher' : 'teacher-bubble-student'}">${escapeHtml(msg.text)}</div>
      <div class="teacher-meta">${isTeacher ? '🎓 AI Teacher' : '👤 You'} <span>·</span> <span class="teacher-time">${time}</span></div>
    </div>`;
  }).join('');

  const modeButtons = TEACHER_MODES.map(m => `
    <button class="teacher-mode-btn ${state.aiTeacher.mode === m.id ? 'active' : ''}" data-action="ai-teacher-mode" data-mode="${m.id}">${m.icon} ${m.label}</button>
  `).join('');

  return `<section class="panel teacher-panel"><div class="panel-heading"><div><h2>AI Teacher · Live Class</h2><p>Learn together, just like a real class.</p></div></div>
    <div class="teacher-mode-row">${modeButtons}</div>
    <div class="teacher-chat-list" id="teacher-chat-list">${history.length ? messages : `<div class="teacher-empty"><strong>Class hasn't started yet.</strong>Pick a mode, name your topic, and say hello to your teacher.</div>`}</div>
    <div class="teacher-input-row">
      <input type="text" id="teacher-input" placeholder="Ask your teacher… (type or use voice)" maxlength="300" />
      <button class="button button-dark button-small" data-action="ai-teacher-send">Send</button>
      <button class="button button-light button-small teacher-voice-btn" data-action="ai-teacher-voice" title="Voice conversation">
        <span class="teacher-voice-dot">${state.aiTeacher.listening ? '●' : '🎙️'}</span>
      </button>
    </div>
    <div class="teacher-topic-row"><label>Topic <input type="text" id="teacher-topic" maxlength="80" placeholder="e.g. photosynthesis, public speaking" /></label></div>

    <div class="teacher-settings-row">
      <label class="teacher-settings-label">AI Settings</label>
      <select id="ai-provider" class="teacher-settings-select">
        <option value="local" ${state.aiSettings?.provider === 'local' ? 'selected' : ''}>Local (no key needed)</option>
        <option value="openai" ${state.aiSettings?.provider === 'openai' ? 'selected' : ''}>OpenAI (real AI teacher)</option>
      </select>
      <input type="password" id="ai-api-key" placeholder="OpenAI API key" value="${escapeHtml(state.aiSettings?.openaiApiKey || '')}" maxlength="200" />
      <button class="button button-light button-small teacher-save-settings" data-action="ai-save-settings">Save</button>
      <p class="teacher-settings-note">Enter your OpenAI API key for a real, intelligent teacher. Key stays in your browser only.</p>
    </div>
  </section>`;
}

async function handleTeacherMessage(input) {
  if (!input || !input.trim()) return;
  const context = { mode: state.aiTeacher.mode || 'explain', courseId: state.aiTeacher.courseId, topic: state.aiTeacher.topic || input.trim() };
  addTeacherMessage('student', input.trim());
  state.aiTeacher.speaking = true;
  renderView();
  const response = await getTeacherResponseAI(input.trim(), context);
  addTeacherMessage('teacher', response);
  state.aiTeacher.topic = state.aiTeacher.topic || input.trim();
  state.aiTeacher.speaking = false;
  saveState();
  renderView();
  teacherSpeak(response);
}

function startTeacherVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast('Voice conversation is not supported in this browser. Use the text box instead.');
    return;
  }
  if (state.aiTeacher.listening) {
    state.aiTeacher.listening = false;
    state.aiTeacher.speaking = false;
    renderView();
    return;
  }
  state.aiTeacher.listening = true;
  state.aiTeacher.speaking = false;
  saveState();
  renderView();

  const rec = new SpeechRecognition();
  rec.continuous = false;
  rec.interimResults = false;
  rec.lang = 'en-US';
  rec.onresult = event => {
    const transcript = event.results[0][0].transcript.trim();
    state.aiTeacher.listening = false;
    saveState();
    renderView();
    if (transcript) {
      document.querySelector('#teacher-input').value = transcript;
      handleTeacherMessage(transcript);
    }
  };
  rec.onend = () => {
    state.aiTeacher.listening = false;
    saveState();
    renderView();
  };
  rec.onerror = () => {
    state.aiTeacher.listening = false;
    saveState();
    renderView();
  };

  try { rec.start(); } catch (e) {
    state.aiTeacher.listening = false;
    saveState();
    renderView();
    showToast('Could not start the microphone.');
  }
}

function aiStudioView() {
  return `<div class="page-title-row"><div><div class="section-kicker">LEARN IN YOUR OWN WORDS</div><h1>AI studio</h1><p>Paste a course topic, reading or note you find hard. The studio will re-explain it in simpler terms and can read it aloud so you don’t have to read alone.</p></div></div>
    <div class="ai-layout"><section class="panel panel-pad ai-input-side"><div class="panel-heading"><div><h2>Paste your course text</h2><p>Paste a paragraph, topic or reading you want to understand better.</p></div></div>
      <textarea class="notes-box" id="ai-input" rows="8" placeholder="Paste course text here… e.g. “Photosynthesis is the process by which green plants use sunlight to synthesize foods…”"></textarea>
      <div class="ai-actions"><button class="button button-dark" data-action="ai-explain">Explain simply <span>→</span></button><button class="button button-light button-small" data-action="ai-read" id="ai-read-btn" disabled>Read aloud <span>🔊</span></button><button class="button button-light button-small" data-action="ai-clear">Clear</button></div>
      <p class="chart-caption">This is a local helper. It rewrites ideas in plain language so the picture is clearer. For exact facts, still check your course guide.</p></section>
      <section class="panel panel-pad ai-output-side"><div class="panel-heading"><div><h2>Simplified explanation</h2><p>Clearer wording, broken into small pieces.</p></div></div><div class="ai-output" id="ai-output"><div class="empty-state"><strong>Nothing explained yet.</strong>Paste some course text and tap “Explain simply.”</div></div></section></div>`;
}

function renderView() {
  const views = {
    dashboard: overviewView, courses: coursesView, planner: plannerView, focus: focusView,
    progress: progressView, resources: resourcesView, circles: circlesView,
    'circles-chat': circlesChatView, 'ai-studio': aiStudioView, 'course-detail': courseDetailView,
    'resource-finder': resourceFinderView,
  };
  pageContent.innerHTML = activeView === 'course-detail' ? courseDetailView() : (views[activeView] || overviewView)();
  document.querySelector('#current-section').textContent = viewNames[activeView] || 'StudySpace';
  syncTimerDisplay();
  attachVoiceButton();
  setupAiReadButton();
}

function fillTaskCourseSelect(selectedId) {
  const select = document.querySelector('#task-course-select');
  const options = state.courses.map(course => `<option value="${escapeHtml(course.id)}" ${selectedId === course.id ? 'selected' : ''}>${escapeHtml(course.name)}</option>`).join('');
  select.innerHTML = `<option value="">General study</option>${options}`;
  if (selectedId) select.value = selectedId;
}

function openTaskModal(courseId = '') {
  fillTaskCourseSelect(courseId);
  taskModal.showModal();
  taskModal.querySelector('input[name="title"]').focus();
}

function syncTimerDisplay() {
  const display = formatTimer(timerRemaining);
  ['#timer-display', '#big-timer-display'].forEach(selector => {
    const element = document.querySelector(selector);
    if (element) element.textContent = display;
  });
  const status = document.querySelector('#timer-status');
  if (status) status.textContent = timerRunning ? 'Focus session in progress' : `${Math.round(timerDuration / 60)}-minute focus`;
  const focusTitle = document.querySelector('#focus-title');
  if (focusTitle) focusTitle.textContent = timerRunning ? 'You’re in a focus session' : 'Ready when you are';
  const button = document.querySelector('[data-action="timer-toggle"]');
  if (button) button.textContent = timerRunning ? 'Pause session' : 'Start session';
  const ring = document.querySelector('#big-timer-ring');
  if (ring) {
    const percent = Math.max(0, 1 - timerRemaining / timerDuration) * 100;
    ring.style.background = `conic-gradient(#8872bd ${percent}%, #e1dcf1 ${percent}% 100%)`;
  }
  const miniRing = document.querySelector('#timer-ring');
  if (miniRing) {
    const percent = Math.max(0, 1 - timerRemaining / timerDuration) * 100;
    miniRing.style.background = `conic-gradient(#8872bd ${percent}%, #ded7f0 ${percent}% 100%)`;
  }
}

function startTimer() {
  if (timerRunning) return;
  if (timerRemaining <= 0) timerRemaining = timerDuration;
  timerRunning = true;
  timerInterval = setInterval(() => {
    timerRemaining -= 1;
    if (timerRemaining <= 0) {
      clearInterval(timerInterval);
      timerRunning = false;
      timerRemaining = 0;
      state.studyMinutes += Math.round(timerDuration / 60);
      saveState();
      showToast('Focus session complete. Take a well-earned break.');
      renderView();
      return;
    }
    syncTimerDisplay();
  }, 1000);
  syncTimerDisplay();
}

function pauseTimer() {
  timerRunning = false;
  clearInterval(timerInterval);
  timerInterval = null;
  syncTimerDisplay();
}

function resetTimer() {
  pauseTimer();
  timerRemaining = timerDuration;
  syncTimerDisplay();
}

/* ---------------- Voice commands (Web Speech API) ---------------- */

function initVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return null;
  const rec = new SpeechRecognition();
  rec.continuous = false;
  rec.interimResults = false;
  rec.lang = 'en-US';
  rec.onresult = event => {
    const transcript = event.results[0][0].transcript.trim();
    handleVoiceCommand(transcript);
    showToast('Heard: ' + escapeHtml(transcript));
    voiceListening = false;
    attachVoiceButton();
  };
  rec.onend = () => { voiceListening = false; attachVoiceButton(); };
  rec.onerror = () => { voiceListening = false; attachVoiceButton(); };
  return rec;
}

function attachVoiceButton() {
  const btn = document.querySelector('[data-action="voice-toggle"]');
  if (btn) {
    const dot = btn.querySelector('.voice-dot');
    if (dot) {
      dot.textContent = voiceListening ? '●' : (state.voiceEnabled ? '●' : '○');
      dot.style.color = voiceListening ? '#c9e7a7' : (state.voiceEnabled ? '#4c8067' : '#8d9992');
    }
    btn.title = voiceListening ? 'Listening…' : (state.voiceEnabled ? 'Voice commands on' : 'Turn on voice commands');
  }
  if (floatingVoiceBtn) {
    floatingVoiceBtn.classList.toggle('listening', voiceListening);
    floatingVoiceBtn.title = voiceListening ? 'Listening…' : (state.voiceEnabled ? 'Voice commands on' : 'Turn on voice commands');
  }
}

function toggleVoice() {
  if (!voiceRecognition) {
    showToast('Your browser doesn’t support voice commands yet.');
    if (floatingVoiceBtn) floatingVoiceBtn.style.display = 'none';
    return;
  }
  if (voiceListening) {
    try { voiceRecognition.stop(); } catch {}
    voiceListening = false;
    state.voiceEnabled = false;
    saveState();
    showToast('Voice commands off.');
    attachVoiceButton();
    return;
  }
  if (!state.voiceEnabled) {
    state.voiceEnabled = true;
    saveState();
    showToast('Voice commands on. Say “start focus” or “add a task.”');
    attachVoiceButton();
    return;
  }
  voiceListening = true;
  attachVoiceButton();
  try { voiceRecognition.start(); } catch (e) {
    voiceListening = false;
    attachVoiceButton();
    showToast('Couldn’t start the microphone.');
  }
}

function handleVoiceCommand(text) {
  const t = text.toLowerCase();
  if (t.includes('start focus') || t.includes('begin focus') || t.includes('start session')) {
    setView('focus'); startTimer(); return;
  }
  if (t.includes('pause') || t.includes('stop session')) {
    pauseTimer(); return;
  }
  if (t.includes('reset') || t.includes('restart timer')) {
    resetTimer(); return;
  }
  if (t.includes('add task') || t.includes('new task')) {
    openTaskModal(); return;
  }
  if (t.includes('add course') || t.includes('new course')) {
    document.querySelector('#course-form').reset(); courseModal.showModal(); return;
  }
  if (t.includes('planner') || t.includes('my plan')) {
    setView('planner'); return;
  }
  if (t.includes('progress') || t.includes('my progress')) {
    setView('progress'); return;
  }
  if (t.includes('resources') || t.includes('resource hub')) {
    setView('resources'); return;
  }
  if (t.includes('circles') || t.includes('study circle')) {
    setView('circles'); return;
  }
  if (t.includes('ai studio') || t.includes('explain')) {
    setView('ai-studio'); return;
  }
  if (t.includes('find materials') || t.includes('search') || t.includes('resource finder')) {
    setView('resource-finder'); return;
  }
  showToast("I didn't catch that command. Try 'start focus', 'add task', 'open planner' or 'find materials.'");
}

/* ---------------- AI studio (local explainer + read aloud) ---------------- */

function explainText(text) {
  const trimmed = String(text).trim();
  if (!trimmed) return 'Please paste some course text first.';
  const sentences = trimmed.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
  const keyPoints = sentences.slice(0, 6);
  const summary = keyPoints.length ? keyPoints.join('. ') + '.' : trimmed;
  const simplified = [
    `In plain terms: ${summary}`,
    'Break it down:',
    '- What is the main idea? Focus on the one sentence that captures the topic.',
    '- Why does it matter? Think of one example from your course or daily life.',
    '- What comes next? Note one question to ask in your study circle.',
  ].join('\n');
  return simplified;
}

function runAiExplain() {
  const input = document.querySelector('#ai-input');
  const output = document.querySelector('#ai-output');
  if (!input || !output) return;
  const text = input.value.trim();
  if (!text) { output.innerHTML = `<div class="empty-state"><strong>Nothing explained yet.</strong>Paste some course text and tap “Explain simply.”</div>`; return; }
  const explanation = explainText(text);
  const html = `<div class="ai-explained"><p>${escapeHtml(explanation).replace(/\n/g, '<br>')}</p><div class="ai-meta"><span class="ai-tag">Simplified</span><span class="ai-tag">Read-aloud ready</span></div></div>`;
  output.innerHTML = html;
  const record = { id: safeId(), text: text.slice(0, 200), explanation, timestamp: new Date().toISOString() };
  state.aiHistory = [record, ...state.aiHistory].slice(0, 50);
  saveState();
  setupAiReadButton();
  showToast('Explanation ready. Tap “Read aloud” to hear it.');
}

function clearAi() {
  const input = document.querySelector('#ai-input');
  const output = document.querySelector('#ai-output');
  if (input) input.value = '';
  if (output) output.innerHTML = `<div class="empty-state"><strong>Nothing explained yet.</strong>Paste some course text and tap “Explain simply.”</div>`;
  stopAiRead();
}

function setupAiReadButton() {
  const btn = document.querySelector('#ai-read-btn');
  if (!btn) return;
  const output = document.querySelector('#ai-output');
  const text = output ? output.textContent.trim() : '';
  btn.disabled = !text || text.includes('Nothing explained yet');
  btn.onclick = () => toggleAiRead(output ? output.textContent : '');
}

function toggleAiRead(text) {
  if ('speechSynthesis' in window) {
    if (speechUtterance && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      speechUtterance = null;
      showToast('Reading stopped.');
      setupAiReadButton();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(String(text));
    utterance.lang = 'en-US';
    utterance.rate = 0.95;
    utterance.onend = () => { speechUtterance = null; setupAiReadButton(); };
    window.speechSynthesis.speak(utterance);
    speechUtterance = utterance;
    showToast('Reading aloud…');
    setupAiReadButton();
  } else {
    showToast('Read-aloud is not supported in this browser.');
  }
}

function stopAiRead() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  speechUtterance = null;
}

/* ---------------- Resource hub actions ---------------- */

function openResourceForm(courseId = '') {
  const modal = document.querySelector('#resource-modal');
  if (!modal) return;
  const courseSelect = modal.querySelector('#resource-course');
  const options = state.courses.map(c => `<option value="${escapeHtml(c.id)}" ${courseId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
  courseSelect.innerHTML = `<option value="">General / any course</option>${options}`;
  modal.querySelector('#resource-title').value = '';
  modal.querySelector('#resource-desc').value = '';
  modal.querySelector('#resource-url').value = '';
  modal.querySelector('#resource-type').value = 'link';
  modal.showModal();
  modal.querySelector('#resource-title').focus();
}

/* ---------------- Event listeners ---------------- */

document.addEventListener('click', event => {
  const nav = event.target.closest('[data-view]');
  if (nav) {
    event.preventDefault();
    setView(nav.dataset.view);
    return;
  }

  const sessionLength = event.target.closest('[data-minutes]');
  if (sessionLength) {
    pauseTimer();
    timerDuration = Number(sessionLength.dataset.minutes) * 60;
    timerRemaining = timerDuration;
    renderView();
    return;
  }

  const action = event.target.closest('[data-action]');

  const finderSave = event.target.closest('.finder-save');
  if (finderSave) {
    event.preventDefault();
    saveFoundMaterial(finderSave.dataset.engine, finderSave.dataset.query, finderSave.dataset.url);
    return;
  }

  const finderRecent = event.target.closest('.finder-recent');
  if (finderRecent) {
    event.preventDefault();
    const topic = finderRecent.dataset.search;
    const topicInput = document.querySelector('#finder-topic');
    if (topicInput) topicInput.value = topic;
    renderFinderResults('', topic);
    return;
  }

  if (!action) return;
  switch (action.dataset.action) {
    case 'add-course':
      document.querySelector('#course-form').reset();
      courseModal.showModal();
      courseModal.querySelector('input[name="name"]').focus();
      break;
    case 'add-task': openTaskModal(); break;
    case 'add-course-task': openTaskModal(activeCourseId); break;
    case 'open-pro': proModal.showModal(); break;
    case 'focus-start': setView('focus'); startTimer(); break;
    case 'timer-toggle': timerRunning ? pauseTimer() : startTimer(); break;
    case 'timer-reset': resetTimer(); break;
    case 'open-course':
      activeCourseId = action.dataset.courseId;
      activeView = 'course-detail';
      document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === 'courses'));
      document.querySelector('#current-section').textContent = 'Course space';
      renderView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'open-circle':
      activeCourseId = action.dataset.courseId;
      activeView = 'circles-chat';
      document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === 'circles'));
      document.querySelector('#current-section').textContent = 'Circle chat';
      renderView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;
    case 'quick-recall':
      timerDuration = 3 * 60;
      timerRemaining = timerDuration;
      setView('focus');
      startTimer();
      showToast('Try recalling three ideas without looking at your notes.');
      break;
    case 'resource': showToast(`${action.dataset.resource}: add one small step to your next study session.`); break;
    case 'circle-join': showToast('Study circles are a preview. Community features need moderation before launch.'); break;
    case 'create-circle': showToast('Circle creation is planned for a future version.'); break;
    case 'profile': showToast('This is a demo profile. No account has been created.'); break;
    case 'interest':
      proModal.close();
      showToast('Early access preview only. No information was sent or stored.');
      break;
    case 'voice-toggle': toggleVoice(); break;
    case 'send-circle-message': {
      const courseId = action.dataset.courseId;
      const input = document.querySelector(`#chat-input-${escapeHtml(courseId)}`);
      if (!input) break;
      const text = input.value.trim();
      if (!text) break;
      if (!state.circles) state.circles = {};
      if (!state.circles[courseId]) state.circles[courseId] = [];
      state.circles[courseId].push({ id: safeId(), courseId, user: 'Guest student', text, timestamp: new Date().toISOString() });
      saveState();
      input.value = '';
      renderView();
      break;
    }
    case 'send-circle-message-active': {
      if (!activeCourseId) break;
      const input = document.querySelector('#chat-input-active');
      if (!input) break;
      const text = input.value.trim();
      if (!text) break;
      if (!state.circles) state.circles = {};
      if (!state.circles[activeCourseId]) state.circles[activeCourseId] = [];
      state.circles[activeCourseId].push({ id: safeId(), courseId: activeCourseId, user: 'Guest student', text, timestamp: new Date().toISOString() });
      saveState();
      input.value = '';
      renderView();
      break;
    }
    case 'add-resource': openResourceForm(action.dataset.courseId); break;
    case 'open-resource-form': openResourceForm(); break;
    case 'ai-explain': runAiExplain(); break;
    case 'ai-read': {
      const output = document.querySelector('#ai-output');
      toggleAiRead(output ? output.textContent : '');
      break;
    }
    case 'ai-clear': clearAi(); break;
    case 'ai-teacher-mode': {
      state.aiTeacher.mode = action.dataset.mode || 'explain';
      saveState();
      renderView();
      showToast(`Mode: ${teacherModeLabel(state.aiTeacher.mode)}`);
      break;
    }
    case 'ai-teacher-send': {
      const input = document.querySelector('#teacher-input');
      if (!input) break;
      const text = input.value.trim();
      if (!text) break;
      input.value = '';
      handleTeacherMessage(text);
      break;
    }
    case 'ai-teacher-voice': {
      startTeacherVoice();
      break;
    }
    case 'ai-save-settings': {
      const providerSelect = document.querySelector('#ai-provider');
      const apiKeyInput = document.querySelector('#ai-api-key');
      if (providerSelect) state.aiSettings.provider = providerSelect.value;
      if (apiKeyInput) state.aiSettings.openaiApiKey = apiKeyInput.value.trim();
      saveState();
      renderView();
      showToast('AI settings saved. Key stays in your browser.');
      break;
    }
  }
});

document.addEventListener('change', event => {
  const taskToggle = event.target.closest('[data-task-toggle]');
  if (taskToggle) {
    const task = state.tasks.find(item => item.id === taskToggle.dataset.taskToggle);
    if (task) task.done = taskToggle.checked;
    saveState();
    renderView();
    return;
  }
  if (event.target.id === 'weekly-goal') {
    state.targetHours = Number(event.target.value);
    saveState();
    const label = document.querySelector('#goal-value');
    if (label) label.textContent = `${state.targetHours} hours`;
  }
  const courseProgress = event.target.closest('[data-course-progress]');
  if (courseProgress) {
    const course = getCourse(courseProgress.dataset.courseProgress);
    if (course) course.progress = Number(courseProgress.value);
    saveState();
    renderView();
  }
  if (event.target.id === 'resource-course-filter' || event.target.id === 'resource-type-filter') {
    renderView();
  }
});

document.addEventListener('input', event => {
  const notes = event.target.closest('[data-course-notes]');
  if (notes) {
    const course = getCourse(notes.dataset.courseNotes);
    if (course) {
      course.notes = notes.value;
      saveState();
    }
  }
  if (event.target.id === 'ai-input') {
    setupAiReadButton();
  }
});

document.querySelector('#course-form').addEventListener('submit', event => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const name = String(formData.get('name') || '').trim();
  const faculty = String(formData.get('faculty') || '').trim();
  if (!name || !faculty) return;
  state.courses.push({ id: safeId(), code: String(formData.get('code') || '').trim(), name, faculty, progress: 0, notes: '', sample: false });
  state.circles = state.circles || {};
  state.circles[state.courses[state.courses.length - 1].id] = [];
  saveState();
  courseModal.close();
  setView('courses');
  showToast('Course added. Your study space is ready.');
});

document.querySelector('#task-form').addEventListener('submit', event => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const title = String(formData.get('title') || '').trim();
  if (!title) return;
  state.tasks.push({ id: safeId(), title, courseId: String(formData.get('course') || ''), due: String(formData.get('due') || ''), done: false });
  saveState();
  event.currentTarget.reset();
  taskModal.close();
  renderView();
  showToast('Task added to your planner.');
});

document.querySelector('#finder-form').addEventListener('submit', event => {
  event.preventDefault();
  const courseSelect = document.querySelector('#finder-course');
  const customCourse = document.querySelector('#finder-custom-course');
  const topicInput = document.querySelector('#finder-topic');
  const course = courseSelect.value || customCourse.value.trim();
  const topic = topicInput.value.trim();
  if (!topic) return;
  renderFinderResults(course, topic);
  showToast('Search results ready — open any link in a new tab.');
});

const resourceForm = document.querySelector('#resource-form');
if (resourceForm) {
  resourceForm.addEventListener('submit', event => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get('title') || '').trim();
    const courseId = String(formData.get('course') || '').trim();
    const type = String(formData.get('type') || 'link').trim();
    const source = String(formData.get('source') || 'Shared').trim();
    const url = String(formData.get('url') || '').trim();
    const desc = String(formData.get('desc') || '').trim();
    if (!title || !url) return;
    state.resources = state.resources || [];
    state.resources.push({ id: safeId(), title, courseId, type, source, url, desc, timestamp: new Date().toISOString() });
    saveState();
    resourceForm.reset();
    document.querySelector('#resource-modal').close();
    renderView();
    showToast('Resource added to the library.');
  });
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') return;
  if (event.key === 'Enter' && document.activeElement?.id === 'teacher-input') {
    event.preventDefault();
    const input = document.querySelector('#teacher-input');
    if (input && input.value.trim()) {
      const text = input.value.trim();
      input.value = '';
      handleTeacherMessage(text);
    }
    return;
  }
  if (event.key === ' ' && !['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(document.activeElement?.tagName) && activeView === 'focus') {
    event.preventDefault();
    timerRunning ? pauseTimer() : startTimer();
  }
});

/* Initialize */
voiceRecognition = initVoice();
if (floatingVoiceBtn && !voiceRecognition) floatingVoiceBtn.style.display = 'none';
attachVoiceButton();
renderView();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
