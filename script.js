const loading = document.getElementById('loading');
const cells = [...document.querySelectorAll('.cell')];
const statusText = document.getElementById('ttt-status');
const roundsText = document.getElementById('rounds');
const resetTttButton = document.getElementById('ttt-reset');

const typingInput = document.getElementById('typing-input');
const startTypingButton = document.getElementById('typing-start');
const pauseTypingButton = document.getElementById('typing-pause');
const resetTypingButton = document.getElementById('typing-reset');
const nextPromptButton = document.getElementById('typing-next');
const packSelect = document.getElementById('typing-pack');
const typingPromptEl = document.getElementById('typing-prompt');
const typingStatusEl = document.getElementById('typing-status');
const grossWpmEl = document.getElementById('gross-wpm');
const wordsProgressEl = document.getElementById('words-progress');
const bestWpmEl = document.getElementById('best-wpm');
const progressBarEl = document.getElementById('typing-progress');

const PROMPT_PACKS = {
  standard: [
    'Small steps every day can lead to amazing discoveries.',
    'Clean code is easier to read, test, and improve over time.',
    'Consistency beats intensity when building a lasting habit.'
  ],
  code: [
    'const total = items.reduce((sum, n) => sum + n, 0);',
    'def bisect(arr, target): return sorted(arr).index(target)',
    'git commit -m "feat: gamelife responsive python games"'
  ],
  focus: [
    'Accuracy first, then rhythm, then speed—never rush a typo.',
    'Short focused sprints keep your wrists relaxed and sharp.'
  ]
};

const STORAGE_BEST_KEY = 'gamelife_best_net_wpm';
const SPRINT_DURATION = 60;

let pyodide = null;
let pyNewGame = null;
let pyPlayTtt = null;
let pyTypingResult = null;
let rounds = 0;

let currentPack = 'standard';
let promptIndex = 0;
let typingInterval = null;
let typingState = 'idle'; // 'idle' | 'running' | 'paused' | 'finished'
let elapsedAccumulatedMs = 0;
let activeSegmentStartMs = null;
let bestNetWpm = Number(localStorage.getItem(STORAGE_BEST_KEY) || 0);

/* Mobile Navigation */
const menuToggle = document.getElementById('menu-toggle');
const mobileDrawer = document.getElementById('mobile-drawer');

if (menuToggle && mobileDrawer) {
  menuToggle.addEventListener('click', () => {
    const expanded = menuToggle.getAttribute('aria-expanded') === 'true';
    menuToggle.setAttribute('aria-expanded', String(!expanded));
    mobileDrawer.hidden = expanded;
  });

  mobileDrawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      menuToggle.setAttribute('aria-expanded', 'false');
      mobileDrawer.hidden = true;
    });
  });
}

/* FAQ Accordion */
document.querySelectorAll('.faq-q').forEach((btn) => {
  btn.addEventListener('click', () => {
    const expanded = btn.getAttribute('aria-expanded') === 'true';
    const panel = btn.nextElementSibling;
    btn.setAttribute('aria-expanded', String(!expanded));
    const icon = btn.querySelector('span');
    if (icon) icon.textContent = expanded ? '+' : '−';
    if (panel) panel.hidden = expanded;
  });
});

/* Contact Form Validation */
const contactForm = document.getElementById('contact-form');
const formStatus = document.getElementById('form-status');

if (contactForm && formStatus) {
  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(contactForm);
    const name = String(data.get('name') || '').trim();
    const email = String(data.get('email') || '').trim();
    const message = String(data.get('message') || '').trim();

    if (!name || !email || !message) {
      formStatus.style.color = '#b23a3a';
      formStatus.textContent = 'Please fill in your name, email, and message.';
      return;
    }

    formStatus.style.color = '#16835e';
    formStatus.textContent = `Thanks, ${name}! Connect this form to your backend or Formspree endpoint to receive messages.`;
    contactForm.reset();
  });
}

/* Scroll Reveal Animations */
const revealEls = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  revealEls.forEach((el) => observer.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('is-visible'));
}

/* Typing Sprint Helpers */
function getPromptsForPack() {
  return PROMPT_PACKS[currentPack] || PROMPT_PACKS.standard;
}

function getCurrentPrompt() {
  const list = getPromptsForPack();
  return list[promptIndex % list.length];
}

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderPromptHighlight(typed) {
  if (!typingPromptEl) return;
  const target = getCurrentPrompt();
  let html = '';
  let hasError = false;

  for (let i = 0; i < target.length; i += 1) {
    const ch = target[i] === ' ' ? ' ' : escapeHtml(target[i]);
    if (i < typed.length) {
      if (typed[i] === target[i]) {
        html += `<span class="char-correct">${ch}</span>`;
      } else {
        hasError = true;
        html += `<span class="char-wrong">${ch}</span>`;
      }
    } else if (i === typed.length && typingState === 'running') {
      html += `<span class="char-current">${ch}</span>`;
    } else {
      html += ch;
    }
  }

  if (typed.length > target.length) {
    hasError = true;
  }

  typingPromptEl.innerHTML = html;
  if (typingInput) typingInput.classList.toggle('is-error', hasError);
}

function getElapsedSeconds() {
  const activeMs =
    typingState === 'running' && activeSegmentStartMs !== null
      ? performance.now() - activeSegmentStartMs
      : 0;
  return Math.min(SPRINT_DURATION, (elapsedAccumulatedMs + activeMs) / 1000);
}

function syncBestWpmDisplay() {
  if (bestWpmEl) bestWpmEl.textContent = String(bestNetWpm);
}

/* Pyodide Game Engine (Python inside JavaScript) */
async function boot() {
  syncBestWpmDisplay();
  resetTyping({ cyclePrompt: false });

  try {
    pyodide = await loadPyodide();
    await pyodide.runPythonAsync(`
import random

WIN_LINES = [
    (0, 1, 2), (3, 4, 5), (6, 7, 8),
    (0, 3, 6), (1, 4, 7), (2, 5, 8),
    (0, 4, 8), (2, 4, 6),
]

board = [""] * 9
game_finished = False

def winner(cells):
    for a, b, c in WIN_LINES:
        if cells[a] and cells[a] == cells[b] == cells[c]:
            return cells[a]
    if all(cells):
        return "draw"
    return None

def new_ttt_game():
    global board, game_finished
    board = [""] * 9
    game_finished = False
    return board.copy()

def _choose_computer_move(cells):
    for a, b, c in WIN_LINES:
        line = [cells[a], cells[b], cells[c]]
        if line.count("O") == 2 and line.count("") == 1:
            return (a, b, c)[line.index("")]
    for a, b, c in WIN_LINES:
        line = [cells[a], cells[b], cells[c]]
        if line.count("X") == 2 and line.count("") == 1:
            return (a, b, c)[line.index("")]
    if cells[4] == "":
        return 4
    open_corners = [i for i in (0, 2, 6, 8) if cells[i] == ""]
    if open_corners:
        return random.choice(open_corners)
    free = [i for i, value in enumerate(cells) if value == ""]
    return random.choice(free) if free else None

def play_ttt(index):
    global board, game_finished
    if game_finished or index < 0 or index > 8 or board[index]:
        return [board.copy(), "That square is not available.", "playing"]

    board[index] = "X"
    result = winner(board)
    if result == "X":
        game_finished = True
        return [board.copy(), "You win! Great strategy! 🎉", "win"]
    if result == "draw":
        game_finished = True
        return [board.copy(), "It's a draw! Good game. 🤝", "draw"]

    move = _choose_computer_move(board)
    if move is not None:
        board[move] = "O"

    result = winner(board)
    if result == "O":
        game_finished = True
        return [board.copy(), "The computer wins this round. Try again!", "lose"]
    if result == "draw":
        game_finished = True
        return [board.copy(), "It's a draw! Good game. 🤝", "draw"]

    return [board.copy(), "Computer played. Your turn!", "playing"]

def typing_result(text, target, elapsed_seconds):
    elapsed_seconds = max(float(elapsed_seconds), 0.5)
    minutes = elapsed_seconds / 60.0

    compared = min(len(text), len(target))
    correct = sum(1 for i in range(compared) if text[i] == target[i])
    extra_chars = max(0, len(text) - len(target))
    wrong_chars = (compared - correct) + extra_chars

    total_typed = len(text)
    accuracy = 100 if total_typed == 0 else max(0, round((correct / total_typed) * 100))

    gross_wpm = round((total_typed / 5.0) / minutes)
    net_chars = max(0, correct - wrong_chars)
    net_wpm = round((net_chars / 5.0) / minutes)

    typed_words = text.split()
    target_words = target.split()
    matched_words = sum(
        1 for i, word in enumerate(typed_words)
        if i < len(target_words) and word == target_words[i]
    )

    completed = (text == target)
    return [net_wpm, gross_wpm, accuracy, correct, wrong_chars, matched_words, len(target_words), completed]
    `);

    pyNewGame = pyodide.globals.get('new_ttt_game');
    pyPlayTtt = pyodide.globals.get('play_ttt');
    pyTypingResult = pyodide.globals.get('typing_result');

    if (loading) {
      loading.textContent = '✓ Python game engine is ready — have fun!';
      loading.style.color = '#16835e';
    }
    if (resetTttButton) resetTttButton.disabled = false;
    if (startTypingButton) startTypingButton.disabled = false;
    if (resetTypingButton) resetTypingButton.disabled = false;
    if (pauseTypingButton) pauseTypingButton.disabled = true;

    const proxy = pyNewGame();
    renderBoard(proxy.toJs());
    proxy.destroy();
  } catch (error) {
    if (loading) {
      loading.textContent = 'Python could not load. Please check your internet connection and refresh.';
      loading.style.color = '#b23a3a';
    }
    console.error(error);
  }
}

/* Tic-Tac-Toe Controls */
function renderBoard(board) {
  const finished = statusText?.dataset.finished === 'true';
  cells.forEach((cell, i) => {
    cell.textContent = board[i];
    cell.classList.toggle('o', board[i] === 'O');
    cell.disabled = Boolean(board[i]) || finished || !pyPlayTtt;
  });
}

function playCell(index) {
  if (!pyPlayTtt) return;
  const proxy = pyPlayTtt(index);
  const [board, message, outcome] = proxy.toJs();
  proxy.destroy();

  if (statusText) {
    statusText.textContent = message;
    const finished = outcome !== 'playing';
    statusText.dataset.finished = String(finished);
    if (finished) {
      rounds += 1;
      if (roundsText) roundsText.textContent = String(rounds);
    }
  }
  renderBoard(board);
}

cells.forEach((cell) =>
  cell.addEventListener('click', () => playCell(Number(cell.dataset.index)))
);

if (resetTttButton) {
  resetTttButton.addEventListener('click', () => {
    if (!pyNewGame) return;
    if (statusText) {
      statusText.dataset.finished = 'false';
      statusText.textContent = 'Your turn! Choose a square.';
    }
    const proxy = pyNewGame();
    renderBoard(proxy.toJs());
    proxy.destroy();
  });
}

/* Typing Sprint Controls */
function updateTypingStats(forceFinish = false) {
  if (!pyTypingResult || !typingInput) return;

  const typed = typingInput.value;
  renderPromptHighlight(typed);

  const elapsed = Math.max(getElapsedSeconds(), 0.5);
  const remaining = Math.max(0, Math.ceil(SPRINT_DURATION - getElapsedSeconds()));
  const timerEl = document.getElementById('timer');
  if (timerEl) timerEl.textContent = String(remaining);

  if (progressBarEl) {
    const pct = Math.min(100, Math.round((typed.length / Math.max(getCurrentPrompt().length, 1)) * 100));
    progressBarEl.style.width = `${pct}%`;
  }

  const proxy = pyTypingResult(typed, getCurrentPrompt(), elapsed);
  const [netWpm, grossWpm, accuracy, , , matchedWords, totalWords, completed] = proxy.toJs();
  proxy.destroy();

  const wpmEl = document.getElementById('wpm');
  const accEl = document.getElementById('accuracy');
  if (wpmEl) wpmEl.textContent = String(netWpm);
  if (grossWpmEl) grossWpmEl.textContent = String(grossWpm);
  if (accEl) accEl.textContent = `${accuracy}%`;
  if (wordsProgressEl) wordsProgressEl.textContent = `${matchedWords}/${totalWords}`;

  if (completed || forceFinish || remaining === 0) {
    if (netWpm > bestNetWpm && typed.length > 0) {
      bestNetWpm = netWpm;
      localStorage.setItem(STORAGE_BEST_KEY, String(bestNetWpm));
      syncBestWpmDisplay();
    }
    stopTyping(
      completed
        ? `Completed at ${netWpm} Net WPM (${accuracy}% accuracy)!`
        : `Time's up! Final: ${netWpm} Net WPM (${accuracy}% accuracy).`
    );
  }
}

function stopTyping(message) {
  clearInterval(typingInterval);
  typingInterval = null;

  if (typingState === 'running' && activeSegmentStartMs !== null) {
    elapsedAccumulatedMs += performance.now() - activeSegmentStartMs;
  }
  activeSegmentStartMs = null;
  typingState = 'finished';

  if (typingInput) typingInput.disabled = true;
  if (startTypingButton) {
    startTypingButton.disabled = true;
    startTypingButton.textContent = 'Finished';
  }
  if (pauseTypingButton) {
    pauseTypingButton.disabled = true;
    pauseTypingButton.textContent = 'Pause';
  }
  if (typingStatusEl) {
    typingStatusEl.textContent = `${message} Click Restart or Next prompt to go again.`;
  }
  renderPromptHighlight(typingInput ? typingInput.value : '');
}

function beginTyping() {
  if (!pyTypingResult || !typingInput) return;
  if (typingState === 'running' || typingState === 'finished') return;

  if (typingState === 'idle') {
    elapsedAccumulatedMs = 0;
    typingInput.value = '';
  }

  typingState = 'running';
  activeSegmentStartMs = performance.now();

  typingInput.disabled = false;
  typingInput.focus();

  if (startTypingButton) {
    startTypingButton.disabled = true;
    startTypingButton.textContent = 'Sprint in progress…';
  }
  if (pauseTypingButton) {
    pauseTypingButton.disabled = false;
    pauseTypingButton.textContent = 'Pause';
  }
  if (typingStatusEl) {
    typingStatusEl.textContent = 'Type the prompt — Net WPM penalizes typos.';
  }

  clearInterval(typingInterval);
  typingInterval = setInterval(() => updateTypingStats(false), 150);
  updateTypingStats(false);
}

function pauseOrResumeTyping() {
  if (typingState === 'running') {
    clearInterval(typingInterval);
    typingInterval = null;
    if (activeSegmentStartMs !== null) {
      elapsedAccumulatedMs += performance.now() - activeSegmentStartMs;
      activeSegmentStartMs = null;
    }
    typingState = 'paused';
    if (typingInput) typingInput.disabled = true;
    if (pauseTypingButton) pauseTypingButton.textContent = 'Resume';
    if (typingStatusEl) typingStatusEl.textContent = 'Paused. Click Resume when ready.';
  } else if (typingState === 'paused') {
    beginTyping();
  }
}

function resetTyping({ cyclePrompt = false } = {}) {
  clearInterval(typingInterval);
  typingInterval = null;

  if (cyclePrompt) {
    promptIndex = (promptIndex + 1) % getPromptsForPack().length;
  }

  typingState = 'idle';
  elapsedAccumulatedMs = 0;
  activeSegmentStartMs = null;

  if (typingInput) {
    typingInput.value = '';
    typingInput.disabled = true;
    typingInput.classList.remove('is-error');
  }

  const timerEl = document.getElementById('timer');
  const wpmEl = document.getElementById('wpm');
  const accEl = document.getElementById('accuracy');
  if (timerEl) timerEl.textContent = String(SPRINT_DURATION);
  if (wpmEl) wpmEl.textContent = '0';
  if (grossWpmEl) grossWpmEl.textContent = '0';
  if (accEl) accEl.textContent = '100%';
  if (wordsProgressEl) wordsProgressEl.textContent = `0/${getCurrentPrompt().split(/\s+/).length}`;
  if (progressBarEl) progressBarEl.style.width = '0%';

  if (startTypingButton) {
    startTypingButton.disabled = !pyTypingResult;
    startTypingButton.textContent = 'Start typing';
  }
  if (pauseTypingButton) {
    pauseTypingButton.disabled = true;
    pauseTypingButton.textContent = 'Pause';
  }
  if (typingStatusEl) typingStatusEl.textContent = 'Ready when you are.';

  renderPromptHighlight('');
}

if (packSelect) {
  packSelect.addEventListener('change', () => {
    currentPack = packSelect.value;
    promptIndex = 0;
    resetTyping({ cyclePrompt: false });
  });
}

if (nextPromptButton) {
  nextPromptButton.addEventListener('click', () => resetTyping({ cyclePrompt: true }));
}
if (startTypingButton) startTypingButton.addEventListener('click', beginTyping);
if (pauseTypingButton) pauseTypingButton.addEventListener('click', pauseOrResumeTyping);
if (resetTypingButton) {
  resetTypingButton.addEventListener('click', () => resetTyping({ cyclePrompt: false }));
}
if (typingInput) {
  typingInput.addEventListener('input', () => {
    if (typingState === 'running') updateTypingStats(false);
  });
}

boot();
