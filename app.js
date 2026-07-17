// ==========================================
// STATE MANAGEMENT & DEFAULTS
// ==========================================
const DEFAULT_HABITS = [
  { id: 'h-1', name: 'Drink water (3L)' },
  { id: 'h-2', name: 'Avoid sugar' },
  { id: 'h-3', name: 'Reading 1hr' },
  { id: 'h-4', name: 'Exercise' },
  { id: 'h-5', name: 'Walking 10k steps' }
];

let habits = [];
let checklist = {};
let currentLevel = 1;

// Active viewing date context (defaults to current date)
let activeDate = new Date();

// Cache actual today's details for highlighting
const realToday = new Date();
const todayYear = realToday.getFullYear();
const todayMonth = realToday.getMonth(); // 0-indexed
const todayDay = realToday.getDate();

// ==========================================
// UTILITIES
// ==========================================
function getDateKey(year, month, day) {
  const y = year;
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const iconSvg = type === 'success' 
    ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`
    : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;

  toast.innerHTML = `
    <span class="toast-icon">${iconSvg}</span>
    <span>${message}</span>
  `;
  container.appendChild(toast);
  
  // Slide in is handled by CSS, fade out here
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

// ==========================================
// STATE PERSISTENCE
// ==========================================
async function loadState() {
  try {
    const response = await fetch('/api/state');
    if (!response.ok) throw new Error('Network response was not ok');
    const data = await response.json();
    
    if (data.habits) {
      habits = data.habits;
    } else {
      habits = [...DEFAULT_HABITS];
      await saveState();
    }
    
    if (data.checklist) {
      checklist = data.checklist;
    } else {
      checklist = {};
      await saveState();
    }
  } catch (error) {
    console.error('Failed to load state from server:', error);
    showToast('Failed to load habits from server. Using defaults.', 'error');
    habits = [...DEFAULT_HABITS];
    checklist = {};
  }
}

async function saveState() {
  try {
    const response = await fetch('/api/state', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ habits, checklist })
    });
    if (!response.ok) throw new Error('Failed to save state to server');
  } catch (error) {
    console.error('Failed to save state:', error);
    showToast('Failed to save changes to server.', 'error');
  }
}

// ==========================================
// MAIN RENDER ENGINE
// ==========================================
function renderBoard() {
  const grid = document.getElementById('trackerGrid');
  const monthDisplay = document.getElementById('monthDisplay');
  if (!grid || !monthDisplay) return;

  const viewYear = activeDate.getFullYear();
  const viewMonth = activeDate.getMonth();

  // Get name of the month
  const monthNames = [
    "January", "February", "March", "April", "May", "June", 
    "July", "August", "September", "October", "November", "December"
  ];
  monthDisplay.textContent = `${monthNames[viewMonth]} ${viewYear}`;

  // Get total days in the active viewing month
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  // Clear current grid content
  grid.innerHTML = '';

  // 1. GENERATE HEADER ROW
  const headerRow = document.createElement('div');
  headerRow.className = 'grid-row header-row';
  
  const stickyHeader = document.createElement('div');
  stickyHeader.className = 'sticky-col';
  stickyHeader.textContent = 'dos';
  headerRow.appendChild(stickyHeader);

  // Generate date columns
  for (let d = 1; d <= daysInMonth; d++) {
    const cellDate = new Date(viewYear, viewMonth, d);
    const dayName = cellDate.toLocaleDateString('en-US', { weekday: 'short' });
    
    const dateCell = document.createElement('div');
    dateCell.className = 'grid-cell date-header-cell';
    dateCell.dataset.day = d;

    // Check if this cell is today
    const isItToday = (viewYear === todayYear && viewMonth === todayMonth && d === todayDay);
    if (isItToday) {
      dateCell.classList.add('is-today');
      dateCell.id = 'today-column-header';
    }

    dateCell.innerHTML = `
      <span class="date-num">${d}</span>
      <span class="date-day">${dayName}</span>
    `;

    // Add scroll to column behavior on click
    dateCell.addEventListener('click', () => {
      scrollToDay(d);
    });

    headerRow.appendChild(dateCell);
  }
  grid.appendChild(headerRow);

  // 2. GENERATE HABIT ROWS
  habits.forEach((habit) => {
    const habitRow = document.createElement('div');
    habitRow.className = 'grid-row';
    habitRow.dataset.habitId = habit.id;

    // Sticky column showing habit name and a hidden delete button
    const stickyHabitCell = document.createElement('div');
    stickyHabitCell.className = 'sticky-col';
    
    const habitWrapper = document.createElement('div');
    habitWrapper.className = 'habit-name-wrapper';
    
    const habitName = document.createElement('span');
    habitName.className = 'habit-name-text';
    habitName.textContent = habit.name;
    habitName.title = habit.name; // Tooltip for overflow text

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'habit-delete-btn';
    deleteBtn.ariaLabel = `Delete ${habit.name}`;
    deleteBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
    `;
    deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteHabit(habit.id, habit.name);
    });

    habitWrapper.appendChild(habitName);
    habitWrapper.appendChild(deleteBtn);
    stickyHabitCell.appendChild(habitWrapper);
    habitRow.appendChild(stickyHabitCell);

    // Checkboxes columns for the habit
    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = getDateKey(viewYear, viewMonth, d);
      const isChecked = !!checklist[`${habit.id}_${dateKey}`];
      
      const checkCell = document.createElement('div');
      checkCell.className = 'grid-cell grid-cell-data';
      checkCell.dataset.day = d;

      // Add columns today highlights
      const isItToday = (viewYear === todayYear && viewMonth === todayMonth && d === todayDay);
      if (isItToday) {
        checkCell.classList.add('is-today-col');
      }

      // Block any date that is not today
      const isLocked = !isItToday;
      
      if (isLocked) {
        checkCell.classList.add('is-locked-date');
      }

      const inputId = `chk-${habit.id}-${dateKey}`;
      
      checkCell.innerHTML = `
        <div class="checkbox-wrapper">
          <input type="checkbox" id="${inputId}" class="hidden-checkbox" ${isChecked ? 'checked' : ''} ${isLocked ? 'disabled' : ''}>
          <label for="${inputId}" class="custom-checkbox">
            <svg class="checkmark-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <polyline points="20 6 9 17 4 12" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></polyline>
            </svg>
          </label>
        </div>
      `;

      // Event listener on checkbox change
      const checkbox = checkCell.querySelector('.hidden-checkbox');
      checkbox.addEventListener('change', (e) => {
        toggleCheck(habit.id, dateKey, e.target.checked);
      });

      // Hover column highlights wiring
      checkCell.addEventListener('mouseenter', () => highlightColumn(d, true));
      checkCell.addEventListener('mouseleave', () => highlightColumn(d, false));

      habitRow.appendChild(checkCell);
    }
    grid.appendChild(habitRow);
  });

  // 3. GENERATE "+ ADD" ACTION BOTTOM ROW
  const addRow = document.createElement('div');
  addRow.className = 'grid-row add-row';

  const stickyAddCell = document.createElement('div');
  stickyAddCell.className = 'sticky-col';

  const addContainer = document.createElement('div');
  addContainer.className = 'add-habit-container';

  const inputEl = document.createElement('input');
  inputEl.type = 'text';
  inputEl.className = 'add-habit-input';
  inputEl.placeholder = 'Add new habit...';
  inputEl.ariaLabel = 'New habit name';

  const addBtn = document.createElement('button');
  addBtn.className = 'add-habit-btn';
  addBtn.ariaLabel = 'Submit new habit';
  addBtn.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
  `;

  // Action listeners for adding habit
  const triggerAdd = () => {
    const habitNameText = inputEl.value.trim();
    if (habitNameText) {
      addHabit(habitNameText);
      inputEl.value = '';
    } else {
      showToast('Please enter a habit name', 'error');
    }
  };

  addBtn.addEventListener('click', triggerAdd);
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      triggerAdd();
    }
  });

  addContainer.appendChild(inputEl);
  addContainer.appendChild(addBtn);
  stickyAddCell.appendChild(addContainer);
  addRow.appendChild(stickyAddCell);

  // Generate blank columns under add input to match grid structure
  for (let d = 1; d <= daysInMonth; d++) {
    const blankCell = document.createElement('div');
    blankCell.className = 'grid-cell grid-cell-blank';
    blankCell.dataset.day = d;
    
    const isItToday = (viewYear === todayYear && viewMonth === todayMonth && d === todayDay);
    if (isItToday) {
      blankCell.classList.add('is-today-col');
    }

    blankCell.addEventListener('mouseenter', () => highlightColumn(d, true));
    blankCell.addEventListener('mouseleave', () => highlightColumn(d, false));

    addRow.appendChild(blankCell);
  }
  grid.appendChild(addRow);

  // Refresh general statistics
  updateProgressStats();

  // Refresh RPG Stats
  updateRPGStats();
}

// ==========================================
// COLUMN HOVER HIGHLIGHT LOGIC
// ==========================================
function highlightColumn(day, isHighlight) {
  const cells = document.querySelectorAll(`.grid-cell[data-day="${day}"]`);
  cells.forEach(cell => {
    if (isHighlight) {
      cell.classList.add('col-hover');
    } else {
      cell.classList.remove('col-hover');
    }
  });
}

// ==========================================
// INTERACTIONS & SYSTEM HANDLERS
// ==========================================
function toggleCheck(habitId, dateKey, isChecked) {
  // Prevent modifying habits for any date other than today
  const todayKey = getDateKey(todayYear, todayMonth, todayDay);
  if (dateKey !== todayKey) {
    showToast('You can only modify habits for today!', 'error');
    renderBoard();
    return;
  }

  const stateKey = `${habitId}_${dateKey}`;
  if (isChecked) {
    checklist[stateKey] = true;
  } else {
    delete checklist[stateKey];
  }
  saveState();
  updateProgressStats();

  // Update RPG stats and check for level up
  const checkedKeys = Object.keys(checklist).filter(key => checklist[key] === true);
  const totalXp = checkedKeys.length * 10;
  const newLevel = Math.floor(totalXp / 100) + 1;
  
  if (newLevel > currentLevel) {
    triggerLevelUpCelebration(newLevel);
  }
  
  currentLevel = newLevel;
  updateRPGStats();
}

function addHabit(name) {
  const newId = `h-${Date.now()}`;
  habits.push({ id: newId, name: name });
  saveState();
  renderBoard();
  showToast(`Habit "${name}" added successfully!`);
}

function deleteHabit(id, name) {
  // Confirm via browser pop-up to avoid accidental deletions
  if (confirm(`Are you sure you want to delete "${name}"?`)) {
    // Filter habits
    habits = habits.filter(h => h.id !== id);
    
    // Clean up related checklist items in storage
    Object.keys(checklist).forEach(key => {
      if (key.startsWith(`${id}_`)) {
        delete checklist[key];
      }
    });

    saveState();
    renderBoard();
    showToast(`Deleted habit "${name}"`);
  }
}

// Calculates completion percentage for TODAY specifically
function updateProgressStats() {
  const statsPercent = document.getElementById('statsPercent');
  const progressBarFill = document.querySelector('.progress-bar-fill');
  if (!statsPercent || !progressBarFill) return;

  if (habits.length === 0) {
    statsPercent.textContent = '0%';
    progressBarFill.style.width = '0%';
    return;
  }

  const todayKey = getDateKey(todayYear, todayMonth, todayDay);
  let checkedCount = 0;

  habits.forEach(habit => {
    if (checklist[`${habit.id}_${todayKey}`]) {
      checkedCount++;
    }
  });

  const percentage = Math.round((checkedCount / habits.length) * 100);
  statsPercent.textContent = `${percentage}%`;
  progressBarFill.style.width = `${percentage}%`;
}

// ==========================================
// SCROLLING MECHANICS
// ==========================================
function scrollToDay(day, smooth = true) {
  const scrollWrapper = document.getElementById('gridScrollWrapper');
  if (!scrollWrapper) return;
  
  // Calculate position: (day - 1) * cellWidth
  // Cell width is 64px
  const targetX = (day - 1) * 64;
  
  scrollWrapper.scrollTo({
    left: targetX,
    behavior: smooth ? 'smooth' : 'auto'
  });
}

function autoScrollToToday() {
  const viewYear = activeDate.getFullYear();
  const viewMonth = activeDate.getMonth();
  
  // Only scroll if we are looking at the current year & month
  if (viewYear === todayYear && viewMonth === todayMonth) {
    // Introduce a minor layout settle timeout to ensure the grid is fully drawn
    setTimeout(() => {
      scrollToDay(todayDay, true);
    }, 150);
  }
}

// ==========================================
// EVENT LISTENERS & INITS
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
  // Load local storage content
  await loadState();
  
  // Calculate initial level
  const checkedKeys = Object.keys(checklist).filter(key => checklist[key] === true);
  const totalXp = checkedKeys.length * 10;
  currentLevel = Math.floor(totalXp / 100) + 1;

  // Main Render
  renderBoard();
  
  // Initial auto scroll to today
  autoScrollToToday();

  // RPG stats update
  updateRPGStats();

  // Level up close listener
  const closeBtn = document.getElementById('closeLevelUpBtn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      const modal = document.getElementById('levelUpModal');
      if (modal) {
        modal.classList.remove('is-active');
      }
    });
  }

  // Scroll Shadow Observer for the sticky column
  const scrollWrapper = document.getElementById('gridScrollWrapper');
  if (scrollWrapper) {
    scrollWrapper.addEventListener('scroll', () => {
      if (scrollWrapper.scrollLeft > 8) {
        scrollWrapper.classList.add('scrolled');
      } else {
        scrollWrapper.classList.remove('scrolled');
      }
    });
  }

  // Month navigation binds
  const prevBtn = document.getElementById('prevMonthBtn');
  const nextBtn = document.getElementById('nextMonthBtn');

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      activeDate.setMonth(activeDate.getMonth() - 1);
      renderBoard();
      // Scroll to start of the previous month
      setTimeout(() => {
        scrollToDay(1, false);
      }, 50);
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      activeDate.setMonth(activeDate.getMonth() + 1);
      renderBoard();
      // Scroll to start of the next month
      setTimeout(() => {
        scrollToDay(1, false);
      }, 50);
    });
  }
});

// ==========================================
// RPG SYSTEM LOGIC
// ==========================================
const STAT_MAPPING = {
  'h-1': 'VIT', // Drink water (3L) -> Vitality
  'h-2': 'CON', // Avoid sugar -> Constitution
  'h-3': 'WIS', // Reading 1hr -> Wisdom
  'h-4': 'STR', // Exercise -> Strength
  'h-5': 'DEX'  // Walking 10k steps -> Dexterity
};

function getRPGStatForHabit(habit) {
  if (!habit) return 'RES';
  
  if (STAT_MAPPING[habit.id]) {
    return STAT_MAPPING[habit.id];
  }
  
  const name = habit.name.toLowerCase();
  if (name.includes('water') || name.includes('drink') || name.includes('sleep') || name.includes('hydrate') || name.includes('meditat')) {
    return 'VIT';
  }
  if (name.includes('sugar') || name.includes('eat') || name.includes('food') || name.includes('diet') || name.includes('fasting')) {
    return 'CON';
  }
  if (name.includes('read') || name.includes('book') || name.includes('learn') || name.includes('study') || name.includes('code') || name.includes('write')) {
    return 'WIS';
  }
  if (name.includes('exercise') || name.includes('workout') || name.includes('gym') || name.includes('lift') || name.includes('stretch') || name.includes('train')) {
    return 'STR';
  }
  if (name.includes('walk') || name.includes('step') || name.includes('run') || name.includes('cycle') || name.includes('cardio')) {
    return 'DEX';
  }
  
  return 'RES';
}

function getRankName(level) {
  if (level >= 30) return 'Grandmaster';
  if (level >= 20) return 'Legend';
  if (level >= 15) return 'Paladin';
  if (level >= 10) return 'Champion';
  if (level >= 5) return 'Adventurer';
  return 'Novice';
}

function updateRPGStats() {
  const xpText = document.getElementById('xpText');
  const xpBarFill = document.getElementById('xpBarFill');
  const lvlBadge = document.getElementById('lvlBadge');
  const charRank = document.getElementById('charRank');

  const checkedKeys = Object.keys(checklist).filter(key => checklist[key] === true);
  const totalXp = checkedKeys.length * 10;
  const level = Math.floor(totalXp / 100) + 1;
  const xpInCurrentLevel = totalXp % 100;
  const xpNeededForNextLevel = 100;

  // Update profile header
  if (xpText) xpText.textContent = `${xpInCurrentLevel} / ${xpNeededForNextLevel} XP`;
  if (xpBarFill) xpBarFill.style.width = `${(xpInCurrentLevel / xpNeededForNextLevel) * 100}%`;
  if (lvlBadge) lvlBadge.textContent = `Level ${level}`;
  if (charRank) charRank.textContent = getRankName(level);

  // Compute stat counts
  const statCounts = { STR: 0, WIS: 0, VIT: 0, CON: 0, DEX: 0, RES: 0 };
  checkedKeys.forEach(key => {
    const parts = key.split('_');
    const habitId = parts[0];
    const habit = habits.find(h => h.id === habitId);
    const stat = habit ? getRPGStatForHabit(habit) : (STAT_MAPPING[habitId] || 'RES');
    if (statCounts[stat] !== undefined) {
      statCounts[stat]++;
    }
  });

  // Update DOM for each stat
  Object.keys(statCounts).forEach(stat => {
    const statValEl = document.getElementById(`stat-${stat}`);
    const statBarEl = document.getElementById(`bar-${stat}`);
    
    if (statValEl) statValEl.textContent = `+${statCounts[stat]}`;
    if (statBarEl) {
      // Scale bar to 20 completions per visual fill
      const percent = Math.min((statCounts[stat] / 20) * 100, 100);
      statBarEl.style.width = `${percent}%`;
    }
  });
}

function triggerLevelUpCelebration(newLevel) {
  const modal = document.getElementById('levelUpModal');
  const levelNum = document.getElementById('newLevelNum');
  if (modal && levelNum) {
    levelNum.textContent = newLevel;
    modal.classList.add('is-active');
    
    // Play full-screen confetti
    const duration = 2.5 * 1000;
    const end = Date.now() + duration;

    (function frame() {
      confetti({
        particleCount: 4,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#818cf8', '#c084fc', '#fbbf24']
      });
      confetti({
        particleCount: 4,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#818cf8', '#c084fc', '#fbbf24']
      });

      if (Date.now() < end) {
        requestAnimationFrame(frame);
      }
    }());

    // Play synthesis chime using Web Audio API
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      
      const playTone = (freq, startTime, duration) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        
        gain.gain.setValueAtTime(0.08, startTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        
        osc.start(startTime);
        osc.stop(startTime + duration);
      };
      
      const now = audioCtx.currentTime;
      playTone(261.63, now, 0.15); // C4
      playTone(329.63, now + 0.1, 0.15); // E4
      playTone(392.00, now + 0.2, 0.15); // G4
      playTone(523.25, now + 0.3, 0.45); // C5
    } catch (e) {
      console.log('Web Audio Level Up chime was blocked or unsupported.');
    }
  }
}

