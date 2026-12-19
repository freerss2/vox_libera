/*
 *   "Vox-Libera" - Learn Any Language
 *   Application engine
 */

"use strict";

/* global app_version, engine_ver, locales, course_locales, topics, courses, manifest */ // eslint-disable-line no-unused-vars
/* global initNarrator, getRandomNarrator, toggleBubble, setNarratorEmotion, narratorNeutralEmotion */ // eslint-disable-line no-unused-vars
/* global updateFavicon, startAppAuth, langDirection, I18nManager, Settings */ // eslint-disable-line no-unused-vars
/* global updateCharacterBubble, isUserLoggedIn, syncManager, hideNarrator, parseMarkdown */ // eslint-disable-line no-unused-vars
/* global applyThemePreference */ // eslint-disable-line no-unused-vars

// First, report the components versions
console.log('app_version='+app_version);
console.log('engine_ver='+engine_ver);
console.log('lesson_data_ver='+manifest['version']);

// compare current URL and current course data with a matching record in "courses"
// print error on mismatch(es)
function verifyCourseParameters() {
  // get a directory name from location
  const currDir = location.pathname.split('/').pop().replace('.html', '');
  let found = false;
  courses.forEach( c => {
    if (c.ref == currDir) {
      found = true;
      // check code and title match
      if (manifest.icon_code != c.code) {
        console.log(`ERROR: manifest.icon_code "${manifest.icon_code}" is not matching course.code "${c.code}"`);
      }
      if (manifest.metadata.title != c.title) {
        console.log(`ERROR: manifest.metadata.title "${manifest.metadata.title}" is not matching course.title "${c.title}"`);
      }
    }
  } );
  if ( ! found ) {
    console.log(`ERROR: course ${currDir} is not listed in "courses"`);
  }
}

verifyCourseParameters();

const GENERAL_TOPIC_ID = 'all';
const DEFAULT_SCREEN_ID = 'dictionary';

document.getElementById('versions-info').innerHTML =
  '<table>' +
  '<tr><td>app version</td><td>&nbsp;v' + app_version + '</td></tr>' +
  '<tr><td>engine version</td><td>&nbsp;v' + engine_ver + '</td></tr>' +
  '<tr><td>lesson data</td><td>&nbsp;v' + manifest['version'] + '</td></tr></table>'
  ;

const settings = new Settings(
    {
      "userInterfaceLanguage": {"default": "en"},
      "nightTheme":            {"default": "system"},
      "gameDifficulty":        {"default": "easy"},
      "hideWellLearned":       {"default": 0, "type": "int"},
      "showTranscription":     {"default": 0, "type": "int"},
      "currentTopic":          {"default": GENERAL_TOPIC_ID},
      "currentScreenId":       {"default": DEFAULT_SCREEN_ID},
      "topicsCompletion":      {"default": {}, "type": "json"},
      "wordStats":             {"default": {}, "type": "json"},
      "forceCloudSync":        {"default": 0, "type": "int", "trackChanges": false}
    }
);
applyThemePreference(settings.getNightTheme());

// Global flag for special "final" game
let finalGameForTopic = '';

const hideWellLearnedElm = document.getElementById('hide-well-learned');
hideWellLearnedElm.checked = settings.getHideWellLearned() === 1;

const showTransToggleElm = document.getElementById('show-trans-toggle');
showTransToggleElm.checked = settings.getShowTranscription() === 1;

const userLang = settings.getUserInterfaceLanguage();

const langSelectElements = document.getElementsByClassName('ui-lang-select');

[...langSelectElements].forEach(langSelect => {

  // Configure UI selector
  langSelect.innerHTML = '';
  Object.keys(locales).forEach(langCode => {
      const langName = locales[langCode].__title__ || langCode;
      const option = document.createElement('option');
      option.value = langCode;
    option.textContent = langName;
    if (langCode === userLang) option.selected = true;
    langSelect.appendChild(option);
  });
  langSelect.value = userLang;
  // Callback for UI language change
  langSelect.addEventListener('change', (event) => {
      const newLang = event.target.value;

    settings.setUserInterfaceLanguage(newLang);
    settings.markAsChanged();

    i18n.setLanguage(newLang);

    location.reload();
  });

});

const difficultySettings = {
    easy:   { itemsPerRound: 5, totalChoices: 4, totalQuestions: 5,  sentenceFactor: 1.5, finalGoal: 5},
    medium: { itemsPerRound: 6, totalChoices: 6, totalQuestions: 7,  sentenceFactor: 1.7, finalGoal: 7},
    hard:   { itemsPerRound: 7, totalChoices: 8, totalQuestions: 9,  sentenceFactor: 1.9, finalGoal: 9}
};

var pairItemsInRound = 0;

// Autofix for wrong inputs
if ( ! Object.hasOwn(topics, GENERAL_TOPIC_ID) ) topics[GENERAL_TOPIC_ID] = {"name": "All topics", "index": 0, "words": [], "sentences": []};

if ( ! topics[settings.getCurrentTopic()] ) {
    settings.setCurrentTopic(GENERAL_TOPIC_ID);
}

// instantiate I18nManager
if (course_locales) {
  Object.keys(course_locales).forEach(langCode => {
    if (locales[langCode]) {
      const langLocales = course_locales[langCode];
      locales[langCode]['cl'] =
          {...langLocales["interface"], ...langLocales["content"]};
      locales[langCode]['explanations'] = {...langLocales["explanations"]};
      locales[langCode]['story'] = {...langLocales["story"]};
      locales[langCode]['sort_set'] = {...langLocales["sort_set"]};
    }
  })
}

const i18n = new I18nManager(locales);
i18n.setLanguage(userLang);

const systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
const nightThemeToggleElm = document.getElementById('night-theme-toggle');
const themeMoonIcon = document.getElementById('theme-moon-icon');
const themeSunIcon = document.getElementById('theme-sun-icon');
const themeMenuLabel = document.getElementById('theme-menu-label');

function nightThemeIsEnabled() {
    const preference = settings.getNightTheme();
    return preference === 'dark' || (preference === 'system' && systemThemeQuery.matches);
}

function syncNightThemeControls() {
    applyThemePreference(settings.getNightTheme());
    const isNightThemeEnabled = nightThemeIsEnabled();
    nightThemeToggleElm.checked = isNightThemeEnabled;
    themeMoonIcon.classList.toggle('hidden', isNightThemeEnabled);
    themeSunIcon.classList.toggle('hidden', !isNightThemeEnabled);
    themeMenuLabel.textContent = i18n.t(isNightThemeEnabled ? 'menu|day-theme' : 'menu|night-theme');
}

function saveNightTheme(preference) {
    settings.setNightTheme(preference);
    settings.markAsChanged();
    syncNightThemeControls();
}

window.toggleNightThemeFromMenu = function() {
    saveNightTheme(nightThemeIsEnabled() ? 'light' : 'dark');
    closeQuickSettings();
};

window.toggleNightThemeFromSwitch = function() {
    saveNightTheme(nightThemeToggleElm.checked ? 'dark' : 'light');
};

syncNightThemeControls();

const onSystemThemeChange = () => {
    if (settings.getNightTheme() === 'system') {
        syncNightThemeControls();
    }
};
if (typeof systemThemeQuery.addEventListener === 'function') {
    systemThemeQuery.addEventListener('change', onSystemThemeChange);
} else {
    systemThemeQuery.addListener(onSystemThemeChange);
}

// init speaking engine
const courseTargetLanguage = manifest.target_language;
const langSpeakCodes = {
  "ar": "ar-EG", // Language code (ar-SA - arabic Saudi)
  "he": "he-IL"
  };
const targetLangSpeakCode = (courseTargetLanguage in langSpeakCodes) ? langSpeakCodes[courseTargetLanguage] : '';

// calculate user/target language directions (LTR/RTL)
const targetDir = langDirection(courseTargetLanguage);
const userDir = langDirection(userLang);

// Screen types
const SCREENS = [
  { id: 'explanations',    shared: 1, exercise: 0, screen_type: 'text',         name: 'Explanations',      inputs: ['explanations'] },
  { id: 'abc',             shared: 1, exercise: 0, screen_type: 'dictionary',   name: 'Dictionary',        inputs: ['abc'] },
  { id: 'dictionary',      shared: 1, exercise: 0, screen_type: 'dictionary',   name: 'Dictionary',        inputs: ['words'] },
  { id: 'sentences',       shared: 1, exercise: 0, screen_type: 'dictionary',   name: 'Sentences',         inputs: ['sentences'] },
  { id: 'flashcards-abc',  shared: 0, exercise: 0, screen_type: 'flashcards',   name: 'Flashcards ABC',    inputs: ['abc'] },
  { id: 'flashcards',      shared: 0, exercise: 0, screen_type: 'flashcards',   name: 'Flashcards words',  inputs: ['words'] },
  { id: 'flashcards-sent', shared: 0, exercise: 0, screen_type: 'flashcards',   name: 'Flashcards sent',   inputs: ['sentences'] },
  { id: 'story',           shared: 0, exercise: 0, screen_type: 'text',         name: 'Story',             inputs: ['story'] },
  { id: 'matching-abc',    shared: 0, exercise: 1, screen_type: 'matching',     name: 'Matching ABC',      inputs: ['abc'] },
  { id: 'matching',        shared: 0, exercise: 1, screen_type: 'matching',     name: 'Matching',          inputs: ['words'] },
  { id: 'quiz_u2t',        shared: 0, exercise: 1, screen_type: 'quiz_u2t',     name: 'Quiz: 👤 → 🌍',     inputs: ['words', 'sentences'] },
  { id: 'quiz_t2u',        shared: 0, exercise: 1, screen_type: 'quiz_t2u',     name: 'Quiz: 🌍 → 👤',     inputs: ['words', 'sentences'] },
  { id: 'quiz_audio',      shared: 0, exercise: 1, screen_type: 'quiz_audio',   name: 'Audio-Quiz',        inputs: ['words', 'sentences'] },
  { id: 'sorting',         shared: 0, exercise: 1, screen_type: 'sorting',      name: 'Sort',              inputs: ['sort_set'] },
  { id: 'sent_u2t',        shared: 0, exercise: 1, screen_type: 'sent_u2t',     name: 'Sentence: 👤 → 🌍', inputs: ['sentences'] },
  { id: 'sent_t2u',        shared: 0, exercise: 1, screen_type: 'sent_t2u',     name: 'Sentence: 🌍 → 👤', inputs: ['sentences'] },
  { id: 'sent_audio',      shared: 0, exercise: 1, screen_type: 'sent_audio',   name: 'Audio-Sentence',    inputs: ['sentences'] },
  { id: 'final',           shared: 0, exercise: 1, screen_type: 'random',       name: 'Topic final',       inputs: ['words', 'sentences'] }
];

var topicScreens = [];
// list of words/phrases that should appear as a dictionary on round completion
var roundRecap = [];
// word(s) that caused a trouble during the last game
var gameErrorData = [];
let currentPairsSetIndex = null;
let lastRenderedTopicId = null;
let lastRenderedScreenId = null;
var gameScreenId = null;
var pairsSetId = null;
var sortSetId = null;

// Fisher–Yates shuffle
function shuffle(array) {
    let currentIndex = array.length, randomIndex;

    while (currentIndex !== 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;

        [array[currentIndex], array[randomIndex]] = [
            array[randomIndex], array[currentIndex]
        ];
    }
    return array;
}

// animated scroll to the top of given element
function scrollToTop(elementId) {
    const container = document.getElementById(elementId);

    container.scrollTo({
        top: 0,
        behavior: 'smooth'
    });
}

// ---------------- Side menu (drawer) control ---------------------

function renderDrawer() {
    applyTopicToDisplay();
}

// show the current screen name in menu as "selected"
function showActiveExerciseInMenu() {
  document.querySelectorAll('.exercise-node').forEach(n => n.classList.remove('current'));
  const activeNode = document.querySelector(`[data-id="${settings.getCurrentScreenId()}"]`);
  if (activeNode) activeNode.classList.add('current');
}

// Try to apply translation according to course locales
function i18n_ct(text) {
  if (i18n.userLang == 'en') return text;  // by default never translate to English
  const translation = i18n.t(`cl|${text}`);
  if (translation.startsWith('cl|')) return text;  // better original English instead of "key"
  return translation;
}

// Apply topic to displayed elements
// - title in menu
// - completion status
// - show/hide nodes in exercises path
function applyTopicToDisplay() {
  const topicTitle = i18n_ct(topics[settings.getCurrentTopic()].name);
  document.getElementById('current-topic-name').textContent = topicTitle;

  displayTopicCompletionState();
  updateDrawerStats();
  // Hide/show topic-settings
  const topicSettings = document.getElementById('topic-settings');
  if (settings.getCurrentTopic() == GENERAL_TOPIC_ID) {
    topicSettings.classList.add('hidden');
  } else {
    topicSettings.classList.remove('hidden');
  }
}

// Show-hide side menu
function toggleDrawer() {
    const drawer = document.getElementById('drawer');
    const overlay = document.getElementById('overlay');
    scrollToTop('drawer-content');

    // if opening - refresh statistics display
    if ( !drawer.classList.contains('open') ) updateDrawerStats();

    // hide the toolbar if still open
    const quickMenuPanel = document.getElementById('nav-settings-lower-panel');
    if (! quickMenuPanel.classList.contains('hidden') ) {
        quickMenuPanel.classList.add('hidden');
        window.changeBubbleState('wakeup');
    }

    // Toggle classes for both elements
    drawer.classList.toggle('open');
    overlay.classList.toggle('active');
}

// Set reaction on click for any button in side menu
document.querySelectorAll('.drawer button').forEach(btn => {
    if ( ! btn.classList.contains('nav-arrow') )
    btn.addEventListener('click', () => {
        toggleDrawer();
    });
});

// Initialize side menu
function initMenu() {
    // 1. Populate list of screens
    renderDrawer();
    // 2. Read and apply settings
    const savedDifficulty = settings.getGameDifficulty()
    setGamesDifficulty(savedDifficulty);
    const radioToSelect = document.getElementById(`diff-${savedDifficulty}`);
    if (radioToSelect) {
        radioToSelect.checked = true;
    }
}

// --------------- Screens navigation -------------------------

function loadNextScreen(fromWinDialog=false) {
    const currentScreenId = settings.getCurrentScreenId();
    if (currentScreenId == 'final' && fromWinDialog) {
        // if entered this code from WinScreen and current screen is 'final'
        // open special dialog box for topic summary
        showTopicResults();
        return;
    }
    // if this is the first screen of first lesson - open the lessons map
    const topicId = settings.getCurrentTopic();
    if ( currentScreenId == 'explanations' && topicId == GENERAL_TOPIC_ID) {
        // go to next lesson?
        const nextTopicId = getNextPrevTopicId(1);
        if (nextTopicId) {
            settings.setCurrentTopic(nextTopicId);
            initTopic(nextTopicId, true);
            resetTopicScopedState();
            showTopicsCards();
            return;
        }
    }
    loadPrevNextScreen(1);
}

function showTopicResults() {

    showTopicsCards();

    const topicId = settings.getCurrentTopic();
    const topicTitle = i18n_ct(topics[topicId].name);
    const data = getTopicStats(topicId);

    // hide last played screen
    // hideAllScreens();
    // replace last round title with congratulations
    // showScreenTitle(i18n.t('main|completed'));

    // generate Markdown summary
    const repeatPrompt = i18n.t('main|sum-repeat');
    const nextPrompt = i18n.t('main|sum-next');
    const title = i18n.t('modal_results|title');
    const wordsLearned = i18n.t('modal_results|words_learned');
    const sentCount = i18n.t('menu|sent_count');
    const accuracy = i18n.t('modal_results|accuracy');

    // get graded class name 'stat-value ...' for words/sentences
    const wordsClasses = gradedStatDisplayClass(data.wordsSuccess);
    const sentsClasses = gradedStatDisplayClass(data.sentencesSuccess);
    const markdownText = `### ##text-center## ${title}
### ##text-center## ${topicTitle}
##text-center## ${wordsLearned} ##stat-value## ${data.wordsCount}
##text-center## ${accuracy} ##${wordsClasses}## ${Math.round(data.wordsSuccess)}%
##text-center## ${sentCount} ##stat-value## ${data.sentencesCount}
##text-center## ${accuracy} ##${sentsClasses}## ${Math.round(data.sentencesSuccess)}%

##bubble-buttons## [✔ ${repeatPrompt}](#repeat) &nbsp;|&nbsp; [${nextPrompt} ▶▶](#next)`;

    const actions = {
        'repeat': () => {renderCurrentScreen();},
        'next':   () => {nextTopic();}
    };

    const markdownConf = buildMarkdownConf(
        courseTargetLanguage, targetDir, userLang, userDir);
    // visualize the popup
    document.getElementById('narrator-container').classList.remove('hidden');
    // show as "hint"
    updateCharacterBubble(markdownText, markdownConf, actions);

    // animate success
    const bubble = document.getElementById('speech-bubble');
    triggerSuccessEffect(bubble);
    setTimeout(() => { triggerSuccessEffect(bubble); }, 1500);
    setTimeout(() => { triggerSuccessEffect(bubble); }, 2500);
}

function getCurrGameIdex() {
  return topicScreens.findIndex(m => m.id === settings.getCurrentScreenId());
}

function loadPrevNextScreen(delta) {
  // find current screen index
  const currGameIndex = getCurrGameIdex();
  const newGameIndex = currGameIndex+delta;
  if (newGameIndex >= 0 && newGameIndex < topicScreens.length) {
    const next_screen_id = topicScreens[newGameIndex].id;
    settings.setCurrentScreenId(next_screen_id);
    settings.markAsChanged();
    renderCurrentScreen();
  } else {
    // if last - move to next topic
    switchTopic(delta);
  }
}

// show current screen
function renderCurrentScreen() {
  const topicId = settings.getCurrentTopic();
  const screenId = settings.getCurrentScreenId();
  const shouldReset = lastRenderedTopicId !== topicId || lastRenderedScreenId !== screenId;
  const preserveFinalProgress = screenId === 'final' && lastRenderedScreenId === 'final' && lastRenderedTopicId === topicId;

  if (shouldReset) {
    resetTopicScopedState(preserveFinalProgress);
  }

  lastRenderedTopicId = topicId;
  lastRenderedScreenId = screenId;

  applyTopicToDisplay();

  const screen_id = settings.getCurrentScreenId();
  initFinalProgress(screen_id);
  // Render screen according to current type
  renderScreen(screen_id);
}

// try to find topic key name by given index
function getTopic(topicIndex) {
    for (let key in topics) {
      if (topics[key].index == topicIndex) return key;
    }
    return '';
}

function nextTopic() {
  switchTopic(1);
}

// Move one topic forward (+1) or backward (-1)
// do nothing if it is impossible
function switchTopic(direction) {
  // find topic with next id
  const nextTopicId = getNextPrevTopicId(direction);
  if (! nextTopicId) return;

  // if found - load screen
  // reset screen to default (first)
  initTopic(nextTopicId, true);
  settings.markAsChanged();
  // start the game
  renderCurrentScreen();
}

function getNextPrevTopicId(direction) {
  // get current topic index
  let topicIndex = topics[settings.getCurrentTopic()].index;
  // find topic using new index
  return getTopic(topicIndex+direction);
}


window.toggleTopicCards = function() {
    const panel = document.getElementById('course-map');
    if (panel.classList.contains('hidden')) {
        showTopicsCards();
    } else if (settings.getCurrentScreenId() === 'final'
        && !document.getElementById('narrator-container').classList.contains('hidden')) {
        toggleBubble();
    } else {
       renderCurrentScreen();
    }
}

// show topics cards with current topic highlighted
function showTopicsCards() {
    hideAllScreens();
    document.getElementById('course-map').classList.remove('hidden');
    const cardsContainer = document.getElementById('course-map-cards');
    cardsContainer.innerHTML = '';
    const currentTopicId = settings.getCurrentTopic();
    const words_stat = i18n.t('menu|words_count');
    const sent_stat = i18n.t('menu|sent_count');
    const curr_topic_index = topics[currentTopicId].index+1;
    for (let key in topics) {
        const topic = topics[key];
        addCardToTopicsList(topic, key, cardsContainer, currentTopicId, words_stat, sent_stat);
    }
    const [statWords, statSents] = getTopicStatsHtml(GENERAL_TOPIC_ID, words_stat, sent_stat);
    addDictToTopicsList(cardsContainer, 'words', statWords);
    addDictToTopicsList(cardsContainer, 'sentences', statSents);
    const total_lessons = Object.keys(topics).length;
    const progress_percents = Math.ceil((curr_topic_index/total_lessons) * 100);
    const progress_title = i18n.t('main|progress_title');
    const total_progress_text = `${progress_title} ${progress_percents}% (${curr_topic_index}/${total_lessons})`;
    displayScreenTitleData(i18n.t('main|course_map'), total_progress_text, total_lessons, curr_topic_index);
    const currentTopicCard = document.getElementById('current-topic-card');
    showActiveExerciseInMenu();
    if (currentTopicCard) {
        scrollCardInside(currentTopicCard);
    }
}

// Add ditionary card to topic cards list
// with links for general words/sentences dictionary
// inputs: ['words', 'sentences'] },
function addDictToTopicsList(cardsContainer, inputType, statHtml) {
    const card = document.createElement('div');
    const title = i18n.t(`menu|${inputType}_dict`);
    let icon = inputType === 'words' ? '📖' : '💬';
    icon = window.replaceSmiliesWithImages(icon);
    card.innerHTML = `
        <span class="course-map-icon">
        <span class="topic-progress-icon locked">${icon}</span>
        </span>
        <span class="course-map-text">
        <div class="course-map-card-title">${title}</div>
        ${statHtml}
        </span>`;
    card.classList.add('course-map-card');
    card.addEventListener('click', () => {
        showCourseDictionary([inputType], title);
    });
    cardsContainer.appendChild(card);
}

// Get topic stats in two HTML strings
function getTopicStatsHtml(topic_id, words_stat, sent_stat) {
    const stat_data = getTopicStats(topic_id);
    if (! stat_data) {
        return ['', ''];
    }
    const statWords = `<span class="stat-label" data-i18n="menu|words_count">${words_stat}</span>
        ${stat_data.wordsCount} / ${Math.round(stat_data.wordsSuccess)}%`;
    const statSents = `<span class="stat-label" data-i18n="menu|sent_count">${sent_stat}</span>
        ${stat_data.sentencesCount} / ${Math.round(stat_data.sentencesSuccess)}%`;
    return [statWords, statSents];
}

function addCardToTopicsList(topic, key, cardsContainer, currentTopicId, words_stat, sent_stat) {
        const card = document.createElement('div');
        const state = getTopicState(key);
        let icon = state ? '✔' : '🔒';
        let icon_class = state ? 'completed' : 'locked';
    if (topic.index === 0) {
        icon_class = 'locked';
    }
        card.classList.add('course-map-card');
        if (key === currentTopicId) {
            card.classList.add('active');
            card.id = 'current-topic-card';
            icon = '▶';
            icon_class = 'active';
        }
    if (topic.index === 0) {
        icon = '📚';
    }
    icon = window.replaceSmiliesWithImages(icon);
    const topicName = (topic.index === 0) ? manifest.metadata.title : i18n_ct(topic.name);
    const [statWords, statSents] = getTopicStatsHtml(key, words_stat, sent_stat);
    const lessonNumber = topic.index === 0 ? '' : `<div class="course-map-card-index">Lesson ${topic.index}</div>`;
        card.innerHTML = `
          <span class="course-map-icon">
            <span class="topic-progress-icon ${icon_class}">${icon}</span>
          </span>
          <span class="course-map-text">
        ${lessonNumber}
            <div class="course-map-card-title">${topicName}</div>
            <div> ${statWords} &nbsp; ${statSents} </div>
          </span>`;
    if (icon_class === 'active' && topic.index !== 0) {
        showCurrentTopicScreens(card, key);
    } else {
        card.addEventListener('click', () => {switchToTopic(key);});
    }
        cardsContainer.appendChild(card);
    }

// click on topic selection card
function switchToTopic(topicId) {
    // pass special parameter - reset to initial screen
    initTopic(topicId, true);
    renderCurrentScreen();
}

function showCurrentTopicScreens(card, topicId) {
    const state = getTopicState(topicId);

    // Add "Mark as completed" switch
    const settingItem = document.createElement('div');
    settingItem.className = 'setting-item card-completion-setting';
    const completionPrompt = i18n.t('menu|topic_completed');
    settingItem.innerHTML = `
        <span data-i18n="menu|topic_completed">${completionPrompt}</span>
        <label class="switch">
            <input type="checkbox" onchange="toggleTopicPassedFromCard('${topicId}')" ${state ? 'checked' : ''}>
            <span class="slider round"></span>
        </label>
    `;
    card.appendChild(settingItem);

    const ul = document.createElement('ul');
    ul.className = 'exercise-path';
    topicScreens.forEach((screen, index) => {
        const li = document.createElement('li');
        // replace UTF-8 icons with SVG
        const screen_name = window.replaceSmiliesWithImages(i18n.t(`screens|${screen.id}`));
        li.className = 'exercise-node';
        li.setAttribute('data-id', screen.id);
        li.innerHTML = `
            <span class="node-icon">${index + 1}</span>
            <span class="node-name" data-i18n="screens|${screen.id}">${screen_name}</span>
        `;
        li.onclick = () => {
            settings.setCurrentScreenId(screen.id);
            settings.markAsChanged();
            renderCurrentScreen();
        };

        ul.appendChild(li);
    });
    card.appendChild(ul);
}

// make sure all elements have a right style for "course map" cards scrolling
function setupCourseMapScroll() {
  const container = document.getElementById('course-map-cards');
  const app = document.getElementById('course-map');
  if (!container || !app) return;

  app.style.display = 'flex';
  app.style.flexDirection = 'column';
  app.style.height = '100dvh';
  app.style.overflow = 'hidden';

  let el = container.parentElement;
  while (el && el !== app) {
    el.style.display = 'flex';
    el.style.flexDirection = 'column';
    el.style.flex = '1';
    el.style.minHeight = '0';
    el.style.overflow = 'hidden';
    el = el.parentElement;
  }

  // enable scroll for specific DOM element
  container.style.flex = '1';
  container.style.minHeight = '0';
  container.style.overflowY = 'auto';
  container.style.overflowX = 'hidden';
  container.style.maxHeight = 'none';
}

// Usage:
// scrollCardInside(currentTopicCard);
function scrollCardInside(card) {
  const container = card.parentElement;

 if (!container || !card) return;

  const containerTop = container.getBoundingClientRect().top;
  const cardTop = card.getBoundingClientRect().top;
  const offset = 16;

  container.scrollTo({
    top: container.scrollTop + (cardTop - containerTop) - offset,
    behavior: 'smooth'
  });
}

// initialize topic
function initTopic(topicId, reset_first_screen) {
  settings.setCurrentTopic(topicId);
  resetTopicScopedState();
  let currentScreenId = settings.getCurrentScreenId();
  // Copy SCREENS with a relevant screens only
  // For 'all' topic use only shared == 1
  // For any topic: check if it contains "sentences" (and skip all screens requiring sentences)
  // For any topic: check if it contains "explanations" (and skip "explanations" screen if missing)
  const currTopic = topics[settings.getCurrentTopic()];
  topicScreens = [];
  [...SCREENS].forEach(src_screen => {
    const screen = structuredClone(src_screen);
    let useScreen = true;
    const screenInputs = screen['inputs'];
    if (topicId == GENERAL_TOPIC_ID) {
      if (screen['shared'] == 1) {
        if (screen['screen_type'] === 'text') {
          if (!currTopic['explanations']) useScreen = false;
        } else {
          // collect from all topics their abc/wors/sentences
          const inputToCollect = screenInputs[0];
          let allTopicsInputs = [];
          for (let key in topics) {
            let t = topics[key];
            if (t[inputToCollect]) allTopicsInputs.push(...t[inputToCollect]);
          }
          if ( ! allTopicsInputs.length ) useScreen = false;
        }
      } else {
        useScreen = false;
      }
    } else {
      // if this screen require some limited set of inputs, make sure the topic contains them
      if (screen['screen_type'] === 'text') {
        // check if currTopic contains respective input
        const expectedInput = screenInputs[0];
        if (!currTopic[expectedInput]) useScreen = false;
      } else {
        let presentInputs = [];
        screenInputs.forEach(input => {
          if (currTopic[input] && currTopic[input].length) presentInputs.push(input);
        });
        if (!presentInputs.length) {
          useScreen = false;
        }
      }
    }
    if ( useScreen ) {
      // if this topic contains pairs_set, fix input_types for the relevant screens
      if (Array.isArray(currTopic.pairs_set) && currTopic.pairs_set.length) {
        if (screen.screen_type == 'matching' || screen.screen_type.startsWith('quiz')) {
          screen.inputs = ['pairs_set'];
        }
      }
      topicScreens.push(screen);
    }
  });
  if (reset_first_screen || !topicScreens.some(screen => screen.id === currentScreenId)) {
    currentScreenId = topicScreens[0].id;
  }
  settings.setCurrentScreenId(currentScreenId);
  initMenu();
}

// by screen id get the whole record
function getScreenRecord(screen_id) {
  return topicScreens.find(r => r.id == screen_id);
}

// get screen_type by screen id
function getScreenType(screen_id) {
  const record = getScreenRecord(screen_id);
  if (record) return record.screen_type;
  return DEFAULT_SCREEN_ID;
}

function getSetElementCount(setRecord) {
    if (Array.isArray(setRecord?.words)) {
        return setRecord.words.length;
    }
    if (Array.isArray(setRecord?.data)) {
        if (setRecord.type === 'pairs') {
            return setRecord.data.length;
        }
        return Math.min(...setRecord.data.map(entry => Array.isArray(entry) ? entry.length : 0));
    }
    return 0;
}

function pickSetByStats(sets, statsPrefix, previousIndex = null) {
    if (!Array.isArray(sets) || sets.length === 0) {
        return null;
    }

    const stats = getStats();
    const scoredSets = sets.map((setRecord, index) => {
        const statKey = `${statsPrefix}|${setRecord.id}`;
        const setStats = stats[statKey] || { attempts: 0, success: 0 };
        const elementCount = getSetElementCount(setRecord);
        const attempts = Number(setStats.attempts) || 0;
        const successRate = attempts > 0 ? Number(setStats.success || 0) / attempts : 0;

        return {
            index,
            setRecord,
            attempts,
            successRate,
            elementCount,
            underPracticed: attempts < elementCount
        };
    });

    const underPracticed = scoredSets.filter(item => item.underPracticed);
    let candidates = underPracticed.length ? underPracticed : scoredSets;

    if (candidates.length > 1 && previousIndex !== null) {
        const preferredCandidates = candidates.filter(item => item.index !== previousIndex);
        if (preferredCandidates.length) {
            candidates = preferredCandidates;
        }
    }

    if (candidates.length === 0) {
        return null;
    }

    const bestPriority = underPracticed.length
        ? Math.min(...candidates.map(item => item.attempts))
        : Math.min(...candidates.map(item => item.successRate));
    const samePriority = candidates.filter(item => (
        underPracticed.length ? item.attempts : item.successRate
    ) === bestPriority);

    if (samePriority.length === 0) {
        return candidates[0].index;
    }

    const orderedSamePriority = samePriority.slice().sort((a, b) => a.index - b.index);
    if (previousIndex !== null) {
        const availableCandidates = orderedSamePriority.filter(item => item.index !== previousIndex);
        if (availableCandidates.length > 0) {
            const randomCandidate = availableCandidates[Math.floor(Math.random() * availableCandidates.length)];
            return randomCandidate.index;
        }

        const fallbackIndex = (previousIndex + 1) % sets.length;
        const fallbackCandidate = orderedSamePriority.find(item => item.index === fallbackIndex)
            || orderedSamePriority[0];
        return fallbackCandidate.index;
    }

    return orderedSamePriority[Math.floor(Math.random() * orderedSamePriority.length)].index;
}

// Get current pairs_set for the current topic
// @return: object with "title" and "pairs" or null if not applicable
function getCurrentPairsSet() {
    const currentScreenId = settings.getCurrentScreenId();
    const currentTopic = topics[settings.getCurrentTopic()];
    const inputTypes = getGameInputTypes(currentScreenId);

    if (! inputTypes.includes('pairs_set') || !currentTopic || !Array.isArray(currentTopic.pairs_set)) {
        return null;
    }

    if (currentPairsSetIndex === null || currentPairsSetIndex >= currentTopic.pairs_set.length) {
        currentPairsSetIndex = pickSetByStats(currentTopic.pairs_set, 'pairs_set', lastPos);
        if (currentPairsSetIndex === null || currentPairsSetIndex >= currentTopic.pairs_set.length) {
           currentPairsSetIndex = Math.floor(Math.random() * currentTopic.pairs_set.length);
            if (lastPos !== null && lastPos == currentPairsSetIndex) {
                currentPairsSetIndex = (lastPos + 1) % currentTopic.pairs_set.length;
            }
        }
        lastPos = currentPairsSetIndex;
    }

    return currentTopic.pairs_set[currentPairsSetIndex];
}

// Build and show the screen title
function showScreenTitle(screenName = "Screen") {
    const currentScreenId = settings.getCurrentScreenId();
    const currentTopic = topics[settings.getCurrentTopic()];

    if (screenName === 'Screen') {
        const record = getScreenRecord(currentScreenId);
        // replace UTF-8 icons with SVG
        screenName = record ? window.replaceSmiliesWithImages(i18n.t(`screens|${record.id}`)) : "Screen";
    }

    let topicTitle = i18n_ct(currentTopic.name);
    // update lesson progress percent
    const total = currentTopic.index === 0 ? 0 : topicScreens.length;
    const currGameIndex = getCurrGameIdex();
    displayScreenTitleData(topicTitle, screenName, total, currGameIndex+1);
}

function displayScreenTitleData(mainTitle, subtitle, total, currIndex) {
    document.getElementById('title').innerHTML =
        `<div>${mainTitle}</div>
        <div class="nav-content-wrapper progress-header-wrapper">
          <span class="progress-header" id="progress-header"></span>
        </div>
        <div class="text-with-icon">${subtitle}</div>`;
    document.getElementById('progress-header').style.width = `${(currIndex / total) * 100}%`;
}

var finalProgress = 0;

// callback for game start
function initFinalProgress(screen_id) {
    const finalProgressElm = document.getElementById('finalProgress');
    if (screen_id == 'final') {
        finalProgressElm.classList.remove('hidden');
        if (finalProgress == 0) {
          // initialize progress display
          finalProgressElm.innerHTML = '';
          for (var i=0; i<gameSettings.finalGoal; i++) {
            const stageElm = document.createElement('span');
            stageElm.innerHTML = '&nbsp;';
            stageElm.className = 'final-progress-bar-stage';
            stageElm.id = `final-progress-stage-${i}`;
            finalProgressElm.appendChild(stageElm);
          }
        }
    } else {
        finalProgress = 0;
        // hide progress display
        if (! finalProgressElm.classList.contains('hidden') ){
          finalProgressElm.classList.add('hidden');
        }
    }
}

// callback for game completion
// @return: 1 when need to show this game summary
function updateFinalProgress(screen_id) {
    const finalProgressElm = document.getElementById('finalProgress');
    if (screen_id != 'final') {
      return 1;
    }
    // final round - move to next
    finalProgress += 1;
    if (finalProgress >= gameSettings.finalGoal) {
        finalProgress = 0;
        if (! finalProgressElm.classList.contains('hidden') ){
          finalProgressElm.classList.add('hidden');
        }
        // show final summary
        showTopicResults();
        return 0;
    }
    // show progress at new stage
    for (var i=0; i<finalProgress; i++) {
        document.getElementById(`final-progress-stage-${i}`).innerHTML = '✨';
    }
    // show next game
    renderCurrentScreen();
    // no need to show popup
    return 0;
}

function hideAllScreens() {
    // first of all, hide the toolbar if still open
    document.getElementById('nav-settings-lower-panel').classList.add('hidden');
    // hide all screen-related DOM elements
    const screen_elements = document.querySelectorAll('.game-screen');
    screen_elements.forEach(s => s.classList.add('hidden'));
    // hide summary elements
    hideNarrator();
    document.getElementById('progress-container').classList.add('hidden');
    document.getElementById('errors-panel').classList.add('hidden');
    document.getElementById('completion-screen').classList.add('hidden');
    // hide the search line
    showHideSearch(0);
    updateTranscriptionDisplay();
}

// Render screen/game
function renderScreen(screen_id) {
    showScreenTitle();
    // for screen 'final' get a random screen from screens with exercise==1
    finalGameForTopic = '';
    if (screen_id == 'final') {
        // build a set of candidates:
        // having 'exercise' flag on and excluding 'final' itself
        const candidates = topicScreens.filter(rec => rec.id != 'final' && rec.exercise == 1);
        const replacement = candidates[Math.floor(Math.random() * candidates.length)];
        const record = getScreenRecord(screen_id);
        record.screen_type = replacement.screen_type;
        record.inputs = replacement.inputs;
        // use data from other topics in "completed" state
        finalGameForTopic = settings.getCurrentTopic();
    }
    // 1. Hide/reset all screens and surrounding panels
    hideAllScreens();
    document.getElementById('recap-subtitle').textContent = '';
    roundRecap = [];
    gameErrorData = [];

    // 2. Show related screen only
    const screenType = getScreenType(screen_id);
    let screenId = screenType.startsWith('quiz') ? 'screen-quiz' : ('screen-'+screenType);
    if (screenType.startsWith('sent')) { screenId = 'screen-sent'; }
    if (screenType == 'flashcards') { screenId = 'flashcards-screen'; }
    if (screenType == 'sorting') { screenId = 'screen-sorting'; }
    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.classList.remove('hidden');
    }

    // 3. Initialize screen according to type
    if (screenType === 'text') {
        renderTextScreen(screen_id);
        return;
    }
    if (screenType === 'dictionary') {
        showTopicDictionary();
        return;
    } else {
        const container = document.getElementById('app-container');
        container.classList.add('hidden-anim');
        setTimeout(() => {
            // render content
            initGameEngine(screen_id);
            // animate
            container.classList.remove('hidden-anim');
        }, 300);
    }
}

// Initialize engine for game-type screen
function initGameEngine(screen_id) {
    // reset the ID of DOM element to be cleaned on round completion
    // and set this variable value in each rendering function
    gameScreenId = null;

    let screenType = getScreenType(screen_id);
    if (screenType == 'matching') {
        renderMatchingGame();
    } else if (screenType == 'flashcards') {
        initFlashcards();
    } else if (screenType == 'sorting') {
        renderSortingGame();
    } else if (screenType.startsWith('quiz')) {
        startNewQuizSet();
    } else {
        renderSent(screen_id);
    }
}

// extract fields from learning item:
//  - string in user language
//  - string in learned language
//  - transliteration
function decodeLearnItem(item) {
  const user_lang = i18n_ct(item[0]);
  const translit = item[2] || '';
  const decoded = [user_lang, item[1], translit];
  if (Object.hasOwn(item, '_origin')) decoded._origin = item._origin;
  return decoded;
}

// --------------------------------- flash-cards

let cardIndex = 0;
let flashcardsData = [];
let flashcardsMode = 't2u'; // Modes: 't2u' target-to-user / 'u2t' user-to-target

function initFlashcards() {
    const inputTypes = getGameInputTypes(settings.getCurrentScreenId());

    // Deep copy for dynamic changes
    flashcardsData = getTopicData(inputTypes, settings.getHideWellLearned(), true);

    if (flashcardsData.length === 0) {
        completeFlashcardsRound();
        return;
    }

    cardIndex = 0;

    updateCardContent();
    document.getElementById('flashcards-main').style.display = 'block';
    document.getElementById('card-anchor').style='';
}

window.speakFlashcard = function(slow=0) {
    const item = flashcardsData[cardIndex];
    if (slow)  speakTargetLangSlow(item[1]);
    else       speakTargetLang(item[1]);
}

window.toggleStudyMode = function() {
    flashcardsMode = (flashcardsMode === 't2u') ? 'u2t' : 't2u';
    // Cancel any flip and refresh the content
    document.getElementById('card-object').classList.remove('flipped');
    updateCardContent();
}

function updateCardContent() {
    const item = flashcardsData[cardIndex];
    const front = document.getElementById('card-front-content');
    const back = document.getElementById('card-back-content');
    const counter = document.getElementById('card-counter');
    const cardObject = document.getElementById('card-object');
    cardObject.classList.remove('flipped');

    speakTargetLang(item[1]);
    const trText = `[${item[2]}]`;
    const displayText = wordDisplayText(item[1]);
    // [0] - User, [1] - Target, [2] - Transcription
    const targetSide = `
            <div class="target-text" dir="${targetDir}" lang="${courseTargetLanguage}">${displayText}</div>
            <div class="transcr-text transcription">${trText}</div>`;
    const userSide = `
            <div class="user-text" dir="${userDir}" lang="${userLang}" style="color: var(--secondary-color);">${item[0]}</div>`;
    if (flashcardsMode === 't2u') {
        front.innerHTML = targetSide;
        back.innerHTML = userSide;
    } else {
        front.innerHTML = userSide;
        back.innerHTML = targetSide;
    }
    updateTranscriptionDisplay();

    counter.innerText = `${cardIndex + 1} / ${flashcardsData.length}`;
}

window.changeCard = function(step) {
    const cardAnchor = document.getElementById('card-anchor');

    // Animation of sliding
    cardAnchor.style.opacity = '0';
    cardAnchor.style.transform = `translateX(${step > 0 ? '30px' : '-30px'}) scale(0.95)`;

    setTimeout(() => {
        cardIndex = (cardIndex + step + flashcardsData.length) % flashcardsData.length;
        updateCardContent();

        // Animate next card appearance
        cardAnchor.style.opacity = '1';
        cardAnchor.style.transform = 'translateX(0) scale(1)';
    }, 200);
}

window.markAsLearned = function() {
    const cardAnchor = document.getElementById('card-anchor');

    // Animate learned card disappearing
    cardAnchor.style.transform = 'translateY(-100vh) rotate(10deg)';
    cardAnchor.style.opacity = '0';

    setTimeout(() => {
        // hide this card from current session
        flashcardsData.splice(cardIndex, 1);

        if (flashcardsData.length === 0) {
            completeFlashcardsRound();
        } else {
            // if removed card was the last in a list - return to the beginning
            if (cardIndex >= flashcardsData.length) {
                cardIndex = 0;
            }
            // Reset anchor position and refresh the card content
            cardAnchor.style.transform = 'translateY(0) rotate(0)';
            cardAnchor.style.opacity = '1';
            updateCardContent();
        }
    }, 400);
}

// Callback for flashcards round completion
function completeFlashcardsRound() {
    const success = i18n.t('main|flashcards_completed');

    document.getElementById('flashcards-main').style.display = 'none';

    showWin(success, true);
}

// --------------------------------- pairs

// status for pairs (matching) screen
let selectedLeft = null, selectedRight = null, errors = 0, matches = 0;

// settings for game according to difficilty
var gameSettings = {}

// initialize pairs (matching) screen
function renderMatchingGame() {
    gameScreenId = 'matching-grid';
    const board = document.getElementById('matching-grid');
    board.innerHTML = '';

    // Reset status variables
    selectedLeft = null;
    selectedRight = null;
    errors = 0;
    matches = 0;

    // Reset display elements
    document.getElementById('progress-container').classList.remove('hidden');
    document.getElementById('errors-panel').classList.remove('hidden');
    showErrorCount(0);
    updateProgress(0);

    // Get all data related to topic
    let currentData = [];
    const currentScreenId = settings.getCurrentScreenId();
    const inputTypes = getGameInputTypes(currentScreenId);
    currentData = getTopicData(inputTypes, settings.getHideWellLearned(), true);
    currentData = removeTargetVisualConflicts(currentData);

    // Take a random slice according to itemsPerRound
    const pool = shuffle([...currentData]).slice(0, gameSettings.itemsPerRound);

    gameErrorData = [];
    wordsMappingForSummary = [];
    // TODO: store each tile record
    pool.forEach((p, i) => {p.push(i); wordsMappingForSummary.push(p);} );

    // Solving the case when currentData is shorter than requested difficulty setting
    pairItemsInRound = pool.length;

    // Randomly shuffle pool on both sides
    const leftSide = shuffle(pool.map(p => ({ t: p[0], id: p[1], h: p[2], i: p[3] })));
    const rightSide = shuffle(pool.map(p => ({ t: p[1], id: p[1], h: p[2], i: p[3] })));
    roundRecap = pool;

    leftSide.forEach((item, i) => createTile(item, i, 'left', 'user', board));
    rightSide.forEach((item, i) => createTile(item, i, 'right', 'target', board));
}

// Create a single tile for pairs (matching) screen
function createTile(item, index, side, lang, container) {
    const div = document.createElement('div');
    div.className = 'card matching-card' + (lang === 'target' ? ' target-text' : ' user-text');
    div.lang = lang === 'target' ? courseTargetLanguage : userLang;
    div.dir = lang === 'target' ? targetDir : userDir;
    div.textContent = wordDisplayText(item.t);
    if (lang === 'target') {
        const transcription = document.createElement('span');
        transcription.className = 'matching-transcription transcription';
        transcription.classList.toggle('hidden', settings.getShowTranscription() == 0);
        transcription.textContent = `[${item.h}]`;
        div.appendChild(transcription);
    }
    div.dataset.col = side;
    div.dataset.target = (lang === 'target' ? item.t : '');
    div.dataset.id = item.id;
    div.dataset.index = item.i;
    div.style.gridColumn = side === 'left' ? '1' : '2';
    div.style.gridRow = (index + 1).toString();

    div.onclick = () => {
        if (lang === 'target') {
          speakTargetLang(item.t);
        }
        handleSelectTile(div, side);
    };
    container.appendChild(div);
}

// Reaction on tile click (any side)
function handleSelectTile(el, side) {
    if (el.classList.contains('correct')) return;

    const wasSelected = el.classList.contains('selected');
    document.querySelectorAll(`.card[data-col="${side}"]`).forEach(t => t.classList.remove('selected'));
    if (wasSelected) {
        if (side === 'left') selectedLeft = null;
        else selectedRight = null;
        return;
    }
    el.classList.add('selected');

    if (side === 'left') selectedLeft = el;
    else selectedRight = el;

    if (selectedLeft && selectedRight) checkPairMatch();
}

// Verify did we got a match
function checkPairMatch() {
    const l = selectedLeft, r = selectedRight;
    const targetStr = l.dataset.target || r.dataset.target || l.textContent;
    if (l.dataset.id === r.dataset.id) {
        scrollToTop('app-container');
        updateStats(targetStr, true);
        triggerSuccessEffect(r, true);
        triggerSuccessEffect(l, true);

        l.classList.remove('selected'); r.classList.remove('selected');
        l.classList.add('correct'); r.classList.add('correct');
        matches++;
        updateProgress(matches / pairItemsInRound * 100);
        selectedLeft = null; selectedRight = null;
        if (matches === pairItemsInRound) {
            if (pairsSetId) {
                // Special case: register pass/fail for whole set
                updateStats(`pairs_set|${pairsSetId}`, errors ? false : true);
            }
            setTimeout(() => {
              const acc = Math.round((pairItemsInRound / (pairItemsInRound + errors)) * 100);
              showWin(acc);
            }, 400);
        }
    } else {
        updateStats(l.dataset.id, false);
        updateStats(r.dataset.id, false);
        errors++;
        const index = r.dataset.index;
        // save associated record
        gameErrorData = wordsMappingForSummary[index];
        showErrorCount(errors);
        l.classList.add('wrong'); r.classList.add('wrong');
        setTimeout(() => {
            l.classList.remove('wrong', 'selected');
            r.classList.remove('wrong', 'selected');
            selectedLeft = null; selectedRight = null;
            // Do we need it here?
            // (* removed irrelevant? *) scrollToTop('app-container');
        }, 400);
    }
}

// Update progress-bar according to matches count
function updateProgress(percents) {
    const progressBar = document.getElementById('progressBar');
    if (progressBar) progressBar.style.width = percents + "%";
}

function showErrorCount(errors) {
    const errorDisplay = document.getElementById('errorCount');
    if (errorDisplay) errorDisplay.textContent = errors;
}

// ------------------------------------------- sorting game

// Sorting is based on some definition presented to user and mixed sets of words/letters
// each element in set belongs to right and wrong subsets
// user is clicking on remaining in bank elements
// on right match the element disappears, on wrong - highlighted with red for a moment
// errors are counted on top
// match is registered in statistics as "guess" and error as "mismatch"
// game ends automatically when all rigth elements are sorted-out

let expectedMatches = 0;
let wordsMappingForSummary = [];

function renderSortingGame() {
    gameScreenId = 'sorting-question-container';

    const questionContainer = document.getElementById('sorting-question-container');
    const bankContainer = document.getElementById('sort-bank');
    const topicId = settings.getCurrentTopic();
    let topicDict = getTopicDictionary(topics[topicId], ['words', 'abc']);
    wordsMappingForSummary = [];
    // get an input data set
    const currentData = getDataSetForSortingGame();
    // show the prompt message
    questionContainer.innerHTML = currentData.question;
    // fill the "bank" with the inputs, marking the "right" selections with metadata flag
    // assign click event to input elements in sent-words
    let bankWords = shuffle([...currentData.set_correct, ...currentData.set_wrong]);
    bankContainer.innerHTML = '';
    for (let i = 0; i < bankWords.length; i++) {
        const wordText = bankWords[i];
        // find matching records in topic abc/words
        let transcription = '';
        const matching_record = decodeLearnItem(getMatchingRecord(topicDict, wordText));
        wordsMappingForSummary.push(matching_record);
        // use a transcription in the created element
        if (matching_record) {
            transcription = `<div class="dictionary-transl transcription">[${matching_record[2]}]</div>`;
        }
        const bankWord = document.createElement('span');
        bankWord.onclick = () => useSortBankWord(i);
        bankWord.className = 'sent-word sorting-word';
        bankWord.dir = targetDir;
        bankWord.lang = courseTargetLanguage;
        const wordSpan = `<div class="target-text" >${wordDisplayText(wordText)}</div>`;
        bankWord.innerHTML = `${wordSpan}${transcription}`;
        bankWord.dataset.id = i;
        bankWord.dataset.correct = currentData.set_correct.includes(wordText) ? 1 : '';
        bankWord.id = "sort-bank-word-" + i;
        bankContainer.appendChild(bankWord);
    }
    // reset the errors count, set expected matches count
    errors = 0;
    matches = 0;
    expectedMatches = currentData.set_correct.length;
    // hide/show transcription data in words
    updateTranscriptionDisplay();
    // make counter element visible
    document.getElementById('errors-panel').classList.remove('hidden');
    showErrorCount(0);
}


// find a random record under the lesson's data "sort_set"
// if the "type" is not "pairs" - zip a list of random pairs
// and extract desired number of elements to "set_correct" and "set_wrong"
// if there are two possible questions (question 1 and question 2) - select randomly a direction
// return a record with elements: question, set_correct and set_wrong
function getDataSetForSortingGame() {
    const topicId = settings.getCurrentTopic();
    let direction = 0;
    let selectedSet = {};
    [direction, selectedSet] = getPairsListForSortingGame(topicId);
    const setId = selectedSet['id'];
    sortSetId = setId;
    const localesRec = locales[userLang]['sort_set'][setId];
    const question = direction ? localesRec['question2'] : localesRec['question1'];
    document.getElementById('recap-subtitle').textContent = question;
    // build a list of questioned words
    let pairsList = selectedSet['data'];
    if (selectedSet['type'] != 'pairs') {
        pairsList = [];
        const set0 = shuffle(selectedSet['data'][0]);
        const set1 = shuffle(selectedSet['data'][1]);
        for (var i=0; i<set0.length; i++) {
            pairsList.push([set0[i], set1[i]]);
        }
    }

    pairsList = removeSortVisualConflicts(pairsList);

    // randomize and slice a desired number
    const desiredNumber = gameSettings.itemsPerRound;
    roundRecap = []
    pairsList = shuffle(pairsList).slice(0, desiredNumber);
    let set_correct = [];
    let set_wrong = [];
    // use both 'abc' and 'words' for lookups
    let topicDict = getTopicDictionary(topics[topicId], ['words', 'abc']);
    for (let i=0; i<pairsList.length; i++) {
        const correct_word = pairsList[i][direction ? 1 : 0];
        const wrong_word = pairsList[i][direction ? 0 : 1];
        set_correct.push( correct_word );
        set_wrong.push( wrong_word );
        // push to roundRecap word from words matching correct_word
        const matching_record = getMatchingRecord(topicDict, correct_word);
        if (matching_record) { roundRecap.push(matching_record); }
    }
    roundRecap.forEach((item, index) => { roundRecap[index] = decodeLearnItem(item); });
    return {
        'question': question,
        'set_correct': set_correct,
        'set_wrong': set_wrong
    }
}

// get data for next sorting game round
// @return: direction and pairsList
function getPairsListForSortingGame(topicId) {
    const allSets = topics[topicId]['sort_set'];
    // prioritize sets using collected statistics
    let setIndex = 0;
    if (allSets.length > 1 ) {
       setIndex = pickSetByStats(allSets, 'sort_set', lastPos);
       if (setIndex === null || setIndex >= allSets.length) {
           setIndex = Math.floor(Math.random() * allSets.length);
           if (lastPos !== null && lastPos == setIndex) {
               setIndex = (lastPos + 1) % allSets.length;
           }
       }
    }
    lastPos = setIndex;
    const selectedSet = allSets[setIndex];
    // now determine direction - use first or second question
    let direction = 0;
    if ( 'question2' in selectedSet ) {
        direction = Math.floor(Math.random() * 2);
    }
    return [direction, selectedSet];
}

// for given keys extract records from topic
function getTopicDictionary(topic, keys) {
  let result = [];
  for (const key of keys) {
    let records = topic[key] || [];
    result = result.concat(records);
  }
  return result;
}

// in a list of records find one that have same visual/vocalized representation as target_string
function getMatchingRecord(records, target_string) {
    for (const r of records) {
        if (wordDisplayText(r[1]) == wordDisplayText(target_string) || wordVocalizedText(r[1]) == wordVocalizedText(target_string)) {
            return r;
        }
    }
    return {};
}

// callback for any sort-bank-word click
function useSortBankWord(index) {
  const bankWordId = "sort-bank-word-" + index;
  const bankWordElement = document.getElementById(bankWordId);
  if (bankWordElement.dataset.correct) {
    // increase matches count
    matches++;
    // show "correct" animation and hide this word
    triggerSuccessEffect(bankWordElement, true);
    setTimeout( () => {
            bankWordElement.classList.add('hidden')
            // if we reached expectedMatches - show "Win" screen
            if (matches == expectedMatches) {
                if (sortSetId) {
                    updateStats(`sort_set|${sortSetId}`, errors ? false : true);
                }
                setTimeout(() => {
                    const acc = Math.round((expectedMatches / (expectedMatches + errors)) * 100);
                    showWin(acc);
                }, 400)
            }
        }, 600 );
  } else {
    // increase errors count and show the count
    errors++;
    showErrorCount(errors);
    gameErrorData = wordsMappingForSummary[index];
    // show "incorrect" animation
    bankWordElement.classList.add('wrong');
    setTimeout(() => {
        bankWordElement.classList.remove('wrong');
    }, 400);
  }
}

window.giveupSorting = function() {
    // out of all bank words find one that is correct
    const hint_candidates = [...document.getElementsByClassName('sorting-word')].filter(
        e => e.dataset.correct && ! e.classList.contains('hidden') );
    if (! hint_candidates) {
        console.error("missing correct objects");
        return;
    }
    const hint_element = hint_candidates[0];
    // count it as an error and update errors display
    errors++;
    showErrorCount(errors);
    // show (temporary) special border around this word
    const saveBorder = hint_element.style.borderColor;
    hint_element.style.borderColor = "var(--primary)";
    setTimeout(() => {
        hint_element.style.borderColor = saveBorder;
    }, 500);
}

// ------------------------------------------- game completion popup

// decide whether topic is completed according to success percent
// @param data: dictionary with wordsCount, sentencesCount, wordsSuccess, sentencesSuccess 
// @return: true if all relevant percents are over the threshold (90%)
function checkTopicSuccess(data) {
    if (data.wordsCount && Math.round(data.wordsSuccess) < 90) { return 0; }
    if (data.sentencesCount && Math.round(data.sentencesSuccess) < 90) { return 0; }
    return 1;
}

function getTopicWinSummary(acc) {
    let suggestion = '';
    let extra_action = null;
    // Get topic statistics
    const topicId = settings.getCurrentTopic();
    const data = getTopicStats(topicId);
    const excerciseAccuracy = i18n.t('modal_results|excercise_accuracy');
    const wordsAccuracy = i18n.t('modal_results|words_accuracy');
    const sentAccuracy = i18n.t('modal_results|sent_accuracy');

    // suggest check/uncheck "completed" state in case it does not match the current state
    const currentTopicState = getTopicState(topicId);
    const topicSuccess = checkTopicSuccess(data);
    if (topicSuccess && ! currentTopicState) {
        suggestion = i18n.t('main|mark-completed');
        extra_action = function() {setTopicState(topicId, 1); setTimeout( () => {showWin(acc);}, 300) };
    }
    if (! topicSuccess && currentTopicState) {
        suggestion = i18n.t('main|mark-incompleted');
        extra_action = function() {setTopicState(topicId, 0); setTimeout( () => {showWin(acc);}, 300) };
    }
    console.log(`Suggested action for topic ${topicId} "${suggestion}"`);
    if (suggestion) {
        const recommended = i18n.t('main|recommended-action');
        suggestion = `\n### ##text-center## ${recommended}\n##bubble-buttons-no-margin## [${suggestion}](#suggestion)`;
    }

    // skip sentences info on zero sentencesCount
    // get graded class name 'stat-value ...' for words/sentences
    const wordsClasses = gradedStatDisplayClass(data.wordsSuccess);
    const sentsClasses = gradedStatDisplayClass(data.sentencesSuccess);
    const sent_info = data.sentencesCount ? `\n##text-center## ${sentAccuracy} ##${sentsClasses}## ${Math.round(data.sentencesSuccess)}%` : '';
    const topic_stats_info = `##text-center## ${wordsAccuracy} ##${wordsClasses}## ${Math.round(data.wordsSuccess)}% ${sent_info} ${suggestion}`;

    // Calculate the success rate
    let category = acc >= 90 ? 'perfect' : (acc >= 60 ? 'good' : 'tryAgain');

    // Text summary on completed round (according to reached grade)
    let quotes = manifest.feedback[category];
    // For a variety take random phrase
    let pick = quotes[Math.floor(Math.random() * quotes.length)];
    const user_lang_feedback = i18n_ct(pick[0]);
    // generate round recommendation message
    const tipText = getRoundRecommendation();

    const mainText = `##text-center## '''${pick[1]}'''
##text-center## ${pick[2]} — ${user_lang_feedback}

### ##text-center## ${excerciseAccuracy} ${acc}%
${topic_stats_info}

### ##text-center## 💡${tipText[0]}💡
##text-center## ${tipText[1]}`;
    return { mainText, suggestion, extra_action };
}

// Show completion summary per round
// @param acc: accuracy in this round
function showWin(acc, showFlashcardCompletion = false) {

    // for final rounds increment the counter and check did we completed it
    const showSummary = updateFinalProgress(settings.getCurrentScreenId());
    if (! showSummary) return;

    // hide all screens
    hideAllScreens();
    if (gameScreenId) {
        const elm = document.getElementById(gameScreenId);
        if (elm) elm.innerHTML = '';
    }
    if (showFlashcardCompletion) {
        document.getElementById('flashcards-screen').classList.remove('hidden');
        document.getElementById('completion-screen').classList.remove('hidden');
    }
    // if recap is not empty
    if (roundRecap.length) {
      // show "dictionary-style" recap list in 'screen-dictionary'
      showDictionary(dedupeDictionaryData(roundRecap), 'recap');
    }

    let mainText;
    let suggestion = '';
    let extra_action = null;
    if (typeof (acc) === 'string') {
        mainText = acc;
    } else {
        const summary = getTopicWinSummary(acc);
        mainText = summary.mainText;
        suggestion = summary.suggestion;
        extra_action = summary.extra_action;
    }

    // message in Markdown format, including two buttons
    const repeatPrompt = i18n.t('main|sum-repeat');
    const nextPrompt = i18n.t('main|sum-next');
    const markdownText = `
${mainText}
##bubble-buttons## [✔ ${repeatPrompt}](#repeat) &nbsp;|&nbsp; [${nextPrompt} ⏩](#next)`;

    // visualize the popup
    document.getElementById('narrator-container').classList.remove('hidden');

    const actions = {
        'repeat': () => {renderCurrentScreen();},
        'next':   () => {loadNextScreen(true);}
    };
    if (suggestion) {
        actions['suggestion'] = extra_action;
    }
    const markdownConf = buildMarkdownConf(
        courseTargetLanguage, targetDir, userLang, userDir);

    updateCharacterBubble(markdownText, markdownConf, actions);
}

// get either direct recommendation about most errors in last game or random tip of the day
// return: array(title, content)
function getRoundRecommendation() {
  const indx = Math.floor(Math.random() * 4);
  const tip = i18n.t(`tip_of_the_day|${indx}`);
  const title = i18n.t('tip_of_the_day|title');
  const tipOfTheDay = [title, tip];
  var hintData = null;

  // if defined a gameErrorData - use it always for hint
  if (gameErrorData) {
    hintData = gameErrorData;
  } else {
    // get all words/sentences from current topic
    const inputTypes = getGameInputTypes(settings.getCurrentScreenId());
    const allStrs = getTopicData(inputTypes, true, true);
    // the strings are already filtered by success rate and shuffled
    hintData = allStrs[0];
    // randomly choose either hint or recommended translation
    if ( hintData) {
        if ( Math.random() > 0.5 ) {
            hintData = null;
        }
    }
  }
  if (! hintData || !hintData.length) {
    return tipOfTheDay;
  }
  const transl = i18n.t('tip_of_the_day|remember_transl');
  const displayText = itemDisplayText(hintData);
  return [transl, `«${hintData[0]}»<BR>${displayText}<BR>[${hintData[2]}]`];
}

// ------------------------------------------ avoid repetitive questions

/*
 * Save the last chosen target string and keep quiz answer-position state
 * separate from set-selection positions.
 */

var lastStr = null;
var lastPos = -1;
let lastQuizAnswerPos = -1;

// from the range [0..maxval] return two different random values
function getTwoUniqueIndices(maxVal) {
    if (maxVal < 2) return [0, 0];

    const first = Math.floor(Math.random() * maxVal);
    let second = Math.floor(Math.random() * (maxVal - 1));

    // avoid collision by moving out of first range
    if (second >= first) {
        second++;
    }

    return [first, second];
}

// for regular mode - get random item not matching previous round
// for hideWellLearned mode - take first or second item
function trueRandomStr(allStrs, hideWellLearned) {
  let index0 = 0;
  let index1 = 1;
  if ( hideWellLearned == 0 ) {
    [index0, index1] = getTwoUniqueIndices(allStrs.length);
  }
  if (lastStr == allStrs[index0][1]) {
    lastStr = allStrs[index1][1];
    return allStrs[index1];
  } else {
    lastStr = allStrs[index0][1];
    return allStrs[index0];
  }
}

// ------------------------------------------ quiz (find the right one from many)

// status of quiz game
let quizCorrectStr = null;
let firstAttempt = true;

// Initialize quiz (of all possible types)
function renderQuizGame(screen_id) {
    const inputTypes = getGameInputTypes(screen_id);
    const allStrs = getTopicData(inputTypes, settings.getHideWellLearned(), false);
    const screenType = getScreenType(screen_id);
    // Take a random word from all words in topic
    quizCorrectStr = trueRandomStr(allStrs, settings.getHideWellLearned());
    roundRecap.push(quizCorrectStr);
    gameScreenId = 'quiz-question-container';

    const questionContainer = document.getElementById('quiz-question-container');
    const optionsGrid = document.getElementById('quiz-options-grid');

    questionContainer.innerHTML = '';
    optionsGrid.innerHTML = '';

    let mainHint = '';
    const targetTags = `class="target-text" dir="${targetDir}" lang="${courseTargetLanguage}"`;
    const userTags = `class="user-text" dir="${userDir}" lang="${userLang}"`;
    // 1. Fill the question card
    if (screenType === 'quiz_u2t') {
        questionContainer.innerHTML = `<span ${userTags}>${quizCorrectStr[0]}</span>`;
    } else if (screenType === 'quiz_t2u') {
        const displayText = itemDisplayText(quizCorrectStr);
        questionContainer.innerHTML = `<span ${targetTags}>${displayText}</span>`;
        mainHint = `[${quizCorrectStr[2]}]`;
    } else if (screenType === 'quiz_audio') {
        questionContainer.innerHTML = `
            <button class="audio-main-btn" onclick="speakTargetLang('${quizCorrectStr[1]}')">
                <span style="font-size: 50px;">
                  <svg class="emoji-icon"> <use href="#lucide-volume-2" /> </svg>
                </span>
            </button>
            <button class="audio-main-btn" onclick="speakTargetLangSlow('${quizCorrectStr[1]}')">
                <span style="font-size: 50px;">
                  <svg class="emoji-icon"> <use href="#lucide-slow" /> </svg>
                </span>
            </button>
            `;
        mainHint = `[${quizCorrectStr[2]}]`;
        speakTargetLang(quizCorrectStr[1]); // Immediately trigger the speak
    }
    document.getElementById('quiz-main-hint').innerHTML = mainHint;

    // 2. Generate options for selection (one correct and rest - random)
    const options = generateDistractors(quizCorrectStr, shuffle(allStrs), gameSettings.totalChoices);
    firstAttempt = true;

    wordsMappingForSummary = [quizCorrectStr];

    options.forEach(word => {
        const btn = document.createElement('div');
        btn.className = 'card quiz-card';
        btn.dataset.speak = '';
        // According to quiz type determine the cards content
        if (screenType === 'quiz_u2t') {
            const displayText = itemDisplayText(word);
            btn.innerHTML = `<span ${targetTags}>${displayText}</span>`;
            btn.classList.add('quiz-target-card');
            const transcription = document.createElement('span');
            transcription.className = 'matching-transcription quiz-transcription transcription';
            transcription.classList.toggle('hidden', settings.getShowTranscription() == 0);
            transcription.textContent = `[${word[2]}]`;
            btn.appendChild(transcription);
            btn.dataset.speak = word[1];
        } else {
            btn.innerHTML = `<span ${userTags}>${word[0]}</span>`;
        }
        btn.dataset.value = itemDisplayText(word);
        btn.dataset.translit = word[2];
        btn.onclick = () => handleQuizChoice(word, btn);
        optionsGrid.appendChild(btn);
    });

    const optionsScroll = document.querySelector('.quiz-options-scroll');
    if (optionsScroll) optionsScroll.scrollTop = 0;
}

// Generate a list of choices (including pre-selected correct one)
function generateDistractors(correct, all, totalChoices) {
    // initialize with the correct answer
    let choices = [correct];
    const targetLength = itemDisplayText(correct).length;
    // let filtered = all.filter(w => w[1] !== correct[1]); // Remove the correct one prior to shuffle

    let filtered = all
        .filter(item => itemDisplayText(item) !== itemDisplayText(correct)) // Exclude the answer itself
        .sort((a, b) => {
            const diffA = Math.abs(itemDisplayText(a).length - targetLength);
            const diffB = Math.abs(itemDisplayText(b).length - targetLength);
            return diffA - diffB;
        });
    filtered = filtered.slice(0, totalChoices-1);
    // shuffle and take out of them (totalChoices-1) answers

    choices = shuffle(choices.concat(filtered));
    let correctPosition = choices.indexOf(correct);
    if (choices.length > 1 && correctPosition === lastQuizAnswerPos) {
      const newPosition = (correctPosition + 1) % choices.length;
      [choices[correctPosition], choices[newPosition]] = [choices[newPosition], choices[correctPosition]];
      correctPosition = newPosition;
    }
    lastQuizAnswerPos = correctPosition;
    return choices;
}

let gameSet = {
    totalQuestions: gameSettings.totalQuestions,
    currentQuestionIndex: 0,
    errors: 0,
    isSetRunning: false
};

function resetTopicScopedState(preserveFinalProgress = false) {
    currentPairsSetIndex = null;
    pairsSetId = null;
    sortSetId = null;
    if (!preserveFinalProgress) {
        finalProgress = 0;
    }
    cardIndex = 0;
    flashcardsData = [];
    flashcardsMode = 't2u';
    lastStr = null;
    lastPos = -1;
    lastQuizAnswerPos = -1;
    quizCorrectStr = null;
    firstAttempt = true;
    selectedLeft = null;
    selectedRight = null;
    errors = 0;
    matches = 0;
    expectedMatches = 0;
    roundRecap = [];
    pairItemsInRound = 0;
    gameSet = {
        totalQuestions: 0,
        currentQuestionIndex: 0,
        errors: 0,
        isSetRunning: false
    };
}

function startNewQuizSet() {
    gameSet.totalQuestions = gameSettings.totalQuestions;
    gameSet.currentQuestionIndex = 0;
    gameSet.errors = 0;
    gameSet.isSetRunning = true;
    firstAttempt = true;

    document.getElementById('progress-container').classList.remove('hidden');
    document.getElementById('errors-panel').classList.remove('hidden');
    showErrorCount(0);
    updateProgress(0);
    gameErrorData = [];

    renderQuizGame(settings.getCurrentScreenId());
}

function finishSet() {
    // show summary
    const acc = Math.round((gameSet.totalQuestions / (gameSet.totalQuestions + gameSet.errors)) * 100);
    showWin(acc);
}

// user decided to give up:
//  - show the right card with a highlighted border
//  - mark this attempt as failed
window.quizGiveup = function() {
  const displayText = itemDisplayText(quizCorrectStr);
  [...document.getElementsByClassName('quiz-card')].forEach(e => {
    if (e.dataset.value === displayText) {
      e.classList.add('quiz-card-giveup');
    }
  });
  updateStats(displayText, false);
  gameErrorData = wordsMappingForSummary[0];
  if (firstAttempt) {
    gameSet.errors++;
    showErrorCount(gameSet.errors);
  }
  firstAttempt = false;
}

// Callback for click on quiz button
function handleQuizChoice(selectedStr, btn) {
    document.querySelectorAll('.quiz-card.wrong').forEach(card => {
        card.classList.remove('wrong');
        card.classList.remove('selected');
    });
    document.querySelectorAll('.quiz-target-card').forEach(card => {
        card.classList.remove('selected');
    });

    if (btn.classList.contains('wrong') || btn.classList.contains('correct')) return;

    if (btn.classList.contains('quiz-target-card') && settings.getShowTranscription() == 1) {
        btn.classList.add('selected');
    }
    if (btn.dataset.speak) speakTargetLang(btn.dataset.speak);
    if (itemDisplayText(selectedStr) === itemDisplayText(quizCorrectStr)) {
        // Correct!
        btn.style.borderColor = "var(--primary)";
        scrollToTop('app-container');

        updateStats(quizCorrectStr[1], firstAttempt);
        triggerSuccessEffect(btn, true);
        gameSet.currentQuestionIndex++;
        const percent = (gameSet.currentQuestionIndex / gameSet.totalQuestions) * 100;
        updateProgress(percent);

        if (gameSet.currentQuestionIndex < gameSet.totalQuestions) {
            // Next mini-game
            setTimeout(() => {
                renderQuizGame(settings.getCurrentScreenId());
            }, 1000);
        } else {
            finishSet(); // success
        }
    } else {
        // Mistake
        if (firstAttempt) {
          gameSet.errors++;
          showErrorCount(gameSet.errors);
        }
        firstAttempt = false;
        gameErrorData = wordsMappingForSummary[0];
        updateStats(quizCorrectStr[1], firstAttempt);
        btn.classList.add('wrong');
        btn.disabled = true; // Disable as already taken
        scrollToTop('app-container');

        const screenType = getScreenType(settings.getCurrentScreenId());
        // For audio-based quiz re-run speaking routine
        if (screenType === 'quiz_audio') speakTargetLang(quizCorrectStr[1]);
    }
}

// ---------------------------------------------- build-a-sentence

/*
    { id: 'sent_u2t', name: 'Sentence: user → target' },
    { id: 'sent_t2u', name: 'Sentence: target → user' },
    { id: 'sent_audio', name: 'Audio-Sentence' },
*/
function renderSent(screen_id) {
    const screenType = getScreenType(screen_id);
    document.getElementById('errors-panel').classList.remove('hidden');
    // 1. get topic data
    const inputTypes = ['sentences'];
    let allStrs = getTopicData(inputTypes, settings.getHideWellLearned(), false);
    allStrs = allStrs.filter(r => (r[0].includes(' ') && r[1].includes(' ') && !r[0].includes('.')));
    // for wrong topic without sentences - switch to a compatible screen type
    if ( ! allStrs.length ) {
        renderScreen('matching');
        return;
    }
    // var allWords;
    errors = 0;
    showErrorCount(errors);
    // 2. draw a random sentence from topic data (X user and Y target words)
    let gameSentence = trueRandomStr(allStrs, settings.getHideWellLearned());
    roundRecap.push(gameSentence);
    // 3. for user->target game show all X words in top card
    //    for target->user      show all Y words
    //    for aud->user         store in div.dataset.expected Y target words
    // 4. store the answer in div.dataset.expected
    const questionContainer = document.getElementById('sent-question-container');
    const bankContainer = document.getElementById('sent-bank');
    const resultContainer = document.getElementById('sent-result');
    let questionHtml;
    let expected = gameSentence[0];
    let extractPosition = 0;
    let speakEnable = 0;
    resultContainer.classList.remove('target-text');
    resultContainer.classList.remove('user-text');
    let mainHint = '';
    const target_display = itemDisplayText(gameSentence);
    if ( screenType == 'sent_u2t' ) {
        questionHtml = `<span lang="${userLang}" dir="${userDir}" class="user-text">${gameSentence[0]}</span>`;
        expected = target_display;
        extractPosition = 1;
        speakEnable = 1;
        resultContainer.classList.add('target-text');
        resultContainer.dir = targetDir;
    } else if (screenType == 'sent_t2u') {
        questionHtml = `<span lang="${courseTargetLanguage}" dir="${targetDir}" class="target-text">${target_display}</span>`;
        mainHint = `[${gameSentence[2]}]`;
        resultContainer.classList.add('user-text');
        resultContainer.dir = userDir;
    } else {
        questionHtml = `
            <button class="audio-main-btn" onclick="speakTargetLang('${gameSentence[1]}')">
                <span style="font-size: 50px;">
                  <svg class="emoji-icon">
                    <use href="#lucide-volume-2"/>
                  </svg>
                </span>
            </button>
            <button class="audio-main-btn" onclick="speakTargetLangSlow('${gameSentence[1]}')">
                <span style="font-size: 50px;">
                  <svg class="emoji-icon">
                    <use href="#lucide-slow"/>
                  </svg>
                </span>
            </button>`;
        mainHint = `[${gameSentence[2]}]`;
        resultContainer.classList.add('user-text');
        resultContainer.dir = userDir;
        speakTargetLang(gameSentence[1]);
    }
    questionContainer.innerHTML = questionHtml;
    document.getElementById('sent-main-hint').innerHTML = mainHint;
    // TODO: for sent_u2t extract vocalization and visual per word
    let bankWords = (wordDisplayText(expected).split(/\s+/))
        .map(word => word.replace(/\p{P}/gu, punctuation => punctuation === '-' ? punctuation : ''))
        .filter(word => word.length > 0);
    questionContainer.dataset.expected = bankWords.join(' ');
    questionContainer.dataset.target = gameSentence[1];
    // 5. add to expected sentence more words (avoid already contaning words)
    // add 50/70/90% to bank, but total not bigger than 10
    let factor = gameSettings.sentenceFactor;
    let maxWords = Math.max(bankWords.length, 10);
    let extraWordsCount = Math.min(Math.round(bankWords.length * factor), maxWords);
    // TODO: for sent_u2t consider vocalization factor in extracted words
    const subset = extractUniqueWordsFromData(shuffle(allStrs), extractPosition).filter(w => !bankWords.includes(w)).slice(0, extraWordsCount);
    bankWords.push(...subset);
    bankWords = shuffle(bankWords);
    // 6. create word-buttons in bottom card
    bankContainer.innerText = '';
    let bankWordClass = 'sent-word';
    let bankWordLang;
    let bankWordDir;
    if ( screenType == 'sent_u2t' ) {
      bankWordClass += ' target-text';
      bankWordLang = courseTargetLanguage;
      bankWordDir = targetDir;
    } else {
      bankWordClass += ' user-text';
      bankWordLang = userLang;
      bankWordDir = userDir;
    }
    for (let i = 0; i < bankWords.length; i++) {
      const bankWord = document.createElement('span');
      bankWord.onclick = () => useBankWord(i);
      bankWord.className = bankWordClass;
      bankWord.dir = bankWordDir;
      bankWord.lang = bankWordLang;
      bankWord.textContent = wordDisplayText(bankWords[i]);
      bankWord.dataset.vocalization = bankWords[i]
      bankWord.dataset.id = i;
      bankWord.dataset.speakEnable = speakEnable;
      bankWord.id = "bank-word-" + i;
      bankContainer.appendChild(bankWord);
    }
    // init result with empty words list
    resultContainer.innerText = '';
    resultContainer.dataset.words = '';
}

// from a list of lists allData extract all unique words on position pos
// randomly shuffle the result
// @return: shuffled list of words that present in input sentences
function extractUniqueWordsFromData(allData, pos) {
    let realWords = allData.flatMap(row => wordDisplayText(row[pos]).split(/\s+/))
    .map(word => word.replace(/\p{P}/gu, punctuation => punctuation === '-' ? punctuation : ''))
    .filter(word => word.length > 0);
   realWords = realWords.filter(w => !w.includes(')')).filter(w => !w.includes('(')).filter(w => !w.includes('/'));
   let allWords = [...new Set( realWords )];
   return shuffle(allWords);
}

// sentence "give up" action:
//  - remove all elements of class "sent-word-result"
//  - build a sequence of words from questionContainer.dataset.expected
//  - update statistics as "failed"
//  - increment errors and show the updated errors count
window.giveupSent = function() {
    const questionContainer = document.getElementById('sent-question-container');
    [...document.getElementsByClassName('sent-word-result')].forEach(w => {
        w.click();
    });
    const wordMap = {};
    const bankElements = document.querySelectorAll('[id^="bank-word-"]');
    bankElements.forEach(el => {
        const text = el.innerText.trim();
        if (!wordMap[text]) wordMap[text] = [];
        wordMap[text].push(el.id);
    });
    const expectedWords = questionContainer.dataset.expected.trim().split(/\s+/);
    // disable Speak temporary
    const saveIsMuted = isMuted;
    isMuted = true;
    // TODO: add animation?
    expectedWords.forEach(word => {
        if (wordMap[word] && wordMap[word].length > 0) {
            const id = wordMap[word].shift();
            document.getElementById(id).click();
        }
    });
    isMuted = saveIsMuted;
    updateStats(questionContainer.dataset.target || questionContainer.dataset.expected, false);
    errors++;
    showErrorCount(errors);
}

// onClick for bottom card buttons: move word to the end of middle set
// take a word according to index from bank of words and append it to middle sentence
function useBankWord(index) {
  // find the DOM object by ID
  const bankWordId = "bank-word-" + index;
  const bankWordElement = document.getElementById(bankWordId);
  if (bankWordElement.classList.contains('sent-word-used')) return;
  const word = bankWordElement.textContent;
  // speak only the relevant content
  if ( bankWordElement.dataset.speakEnable == '1' ) {
    speakTargetLang(bankWordElement.dataset.vocalization);
  }
  bankWordElement.classList.add('sent-word-used');
  appendWordToResult(bankWordId, word);
}

// append word with given bankId to result display
function appendWordToResult(bankWordId, word) {
  const resultContainer = document.getElementById('sent-result');
  const screenType = getScreenType(settings.getCurrentScreenId());
  // append the word to dataset.words
  let wordsList = resultContainer.dataset.words ? resultContainer.dataset.words.split(' ') : [];
  const wordIndex = wordsList.length;
  wordsList.push(word);
  resultContainer.dataset.words = wordsList.join(' ');
  // create span element with reference to bankWordId
  const resultWord = document.createElement('span');
  resultWord.innerText = word;
  resultWord.dataset.bankWordId = bankWordId;
  resultWord.dataset.wordIndex = wordIndex;
  resultWord.id = 'result-' + bankWordId;
  let resultWordClass = 'sent-word sent-word-result';
  let resultWordLang;
  let resultWordDir;
  if ( screenType == 'sent_u2t' ) {
      resultWordClass += ' target-text';
      resultWordLang = courseTargetLanguage;
      resultWordDir = targetDir;
  } else {
      resultWordClass += ' user-text';
      resultWordLang = userLang;
      resultWordDir = userDir;
  }
  resultWord.className = resultWordClass;
  resultWord.dir = resultWordDir;
  resultWord.lang = resultWordLang;
  resultContainer.appendChild(resultWord);
  // set onclick
  resultWord.onclick = () => revokeBankWord(resultWord.id);
}

// onClick for middle card buttons: move it to the lower card set
function revokeBankWord(resultWordId) {
  const resultContainer = document.getElementById('sent-result');
  const resultWord = document.getElementById(resultWordId);
  // take the target bank word ID
  const bankWordId = resultWord.dataset.bankWordId;
  // restore bank word element (remove class)
  const bankWordElement = document.getElementById(bankWordId);
  bankWordElement.classList.remove('sent-word-used');
  // hide this element
  resultWord.remove();
  // recalculate indexes for the rest of elements
  [...document.getElementsByClassName('sent-word-result')].forEach(w => {
    if (w.dataset.wordIndex > resultWord.dataset.wordIndex) w.dataset.wordIndex --;
  });
  // rebuild the result data
  let wordsList = resultContainer.dataset.words ? resultContainer.dataset.words.split(' ') : [];
  wordsList.splice(resultWord.dataset.wordIndex, 1);
  resultContainer.dataset.words = wordsList.join(' ');
}

window.checkSent = function() {
  const resultContainer = document.getElementById('sent-result');
  const questionContainer = document.getElementById('sent-question-container');
  if ( resultContainer.dataset.words == questionContainer.dataset.expected) {
    // count as success
    updateStats(questionContainer.dataset.target, true);
    resultContainer.innerText = '';
    resultContainer.dataset.words = '';
    const acc = Math.round((2 / (2 + errors)) * 100);
    showWin(acc);
  } else {
    // increase errors count
    errors++;
    // count as failure
    updateStats(questionContainer.dataset.target, false);
    resultContainer.classList.add('wrong');
    setTimeout(() => {
        resultContainer.classList.remove('wrong');
            scrollToTop('app-container');
    }, 400);
  }
  showErrorCount(errors);
}

// ------------------------------------------ dictionary

// render dictionary according to selected topic
function showTopicDictionary() {
    showHideSearch(1);

    const inputTypes = getGameInputTypes(settings.getCurrentScreenId());
    // for dictionary do not apply neither filtering nor shuffling
    const currentData = getTopicData(inputTypes, false, false);

    showDictionary(currentData);
}

function showCourseDictionary(inputType, title) {
    /* Show global dictionary */
    let collectedData = getRawTopicData(GENERAL_TOPIC_ID, inputType);
    if (! collectedData) {
        console.error(`empty result for ${GENERAL_TOPIC_ID} collection ${inputType}`);
        return;
    }
    collectedData = dedupeByTargetVisual(collectedData);
    collectedData.forEach((item, index) => { collectedData[index] = decodeLearnItem(item); });
    hideAllScreens();
    const targetScreen = document.getElementById('screen-dictionary');
    targetScreen.classList.remove('hidden');
    const topicTitle = i18n.t(manifest.metadata.title);
    displayScreenTitleData(topicTitle, title, 0, 1);
    showHideSearch(1);
    showDictionary(collectedData, 'all');
}

// render dictionary using pre-generated data
function dedupeDictionaryData(currentData) {
    const seen = new Set();
    const uniqueData = [];

    currentData.forEach(item => {
        const key = item.map(value => String(value)).join('\u001f');
        if (!seen.has(key)) {
            seen.add(key);
            uniqueData.push(item);
        }
    });

    return uniqueData;
}

// get display/vocalized representation (target language)
// the text is either single string or visual@vocalized version
function itemDisplayText(item) {
    return wordDisplayText(item[1]);
}
function wordDisplayText(word) {
    const text_list = word.split('@');
    return text_list[0];
}

// get vocalized display (if any)
function wordVocalizedText(word) {
    const text_list = word.split('@');
    return text_list.at(-1);
}

function showDictionary(currentData, mode='') {
    const listContainer = document.getElementById('dictionary-list');
    listContainer.innerHTML = '';

    const stats = getStats();

    currentData.forEach(item => {
        // Create a card per item
        const card = document.createElement('div');
        card.className = "dictionary-card";

        const displayText = itemDisplayText(item);
        const wordStat = stats[displayText] || { attempts: 0, success: 0 };
        let accuracy = 0;
        if (wordStat.attempts > 0) {
          accuracy = Math.round((  wordStat.success / wordStat.attempts) * 100);
        }
        let statusColor = 'var(--primary-color)';
        if (accuracy < 50) statusColor = 'var(--error-color)';
        else if (accuracy < 85) statusColor = '#ce9b02';

        // Speak the content on click
        card.onclick = () => speakTargetLang(item[1]);
        const cardStat = wordStat.attempts > 0 ? `<span class="stat-badge" style="background: ${statusColor};">${accuracy}%</span>` : '';
        card.innerHTML = `
            <div class="dictionary-card-header" dir="${userDir}">
                <div class="dictionary-card-text">
                  <span style="color: var(--secondary-color);" class="user-text" dir="${userDir}" lang="${userLang}">${item[0]}</span>
                  <div class="dictionary-transl transcription">[${item[2]}]</div>
                </div>
                ${cardStat}
            </div>
            <div class="target-text" dir="${targetDir}" lang="${courseTargetLanguage}">
                ${displayText}
            </div>
        `;
        updateTranscriptionDisplay();
        listContainer.appendChild(card);
    });

    const targetScreen = document.getElementById('screen-dictionary');
    const recapSummary = document.getElementById('recap-summary');
    const recapActionsTop = recapSummary ? recapSummary.querySelector('.two-button-bar') : null;
    const recapActionsBottom = document.getElementById('recap-actions-bottom');
    const lastScreenBtn = document.getElementsByClassName('last-screen-btn');
    const nextScreenBtn = document.getElementsByClassName('next-screen-btn');
    const onScreenActions = document.getElementsByClassName('on-screen-actions');
    if (mode === 'recap') {
      if (targetScreen) { targetScreen.classList.remove('hidden'); }
      if (recapSummary) { recapSummary.classList.remove('hidden'); }
      if (recapActionsTop) { recapActionsTop.classList.remove('hidden'); }
      if (recapActionsBottom) { recapActionsBottom.classList.remove('hidden'); }
      [...lastScreenBtn].forEach(e => { e.classList.add('hidden'); });
      [...nextScreenBtn].forEach(e => { e.classList.add('hidden'); });
    } else {
      if (recapSummary) { recapSummary.classList.add('hidden'); }
      if (recapActionsTop) { recapActionsTop.classList.add('hidden'); }
      if (recapActionsBottom) { recapActionsBottom.classList.add('hidden'); }
      [...onScreenActions].forEach(e => { e.classList.remove('hidden'); });
      if (mode === 'all') {
        [...lastScreenBtn].forEach(e => { e.classList.remove('hidden'); });
        [...nextScreenBtn].forEach(e => { e.classList.add('hidden'); });
      } else {
        [...lastScreenBtn].forEach(e => { e.classList.add('hidden'); });
        [...nextScreenBtn].forEach(e => { e.classList.remove('hidden'); });
      }
    }
    scrollToTop('screen-dictionary');
}

// Show/hide the "search" bar
function showHideSearch(show) {
    const searchBar = document.getElementById('searchBar');
    searchBar.classList.toggle('hidden', !show);

    if (!show) {
        document.getElementById('dict-search').value = '';
    }
    filterDictionary();
}

// filtering by search pattern
function filterDictionary() {
    const input = document.getElementById('dict-search');
    const filter = input.value.toLowerCase();
    const cards = document.getElementsByClassName('dictionary-card');

    document.getElementById('clear-search').classList.toggle('hidden', !input.value);
    for (let i = 0; i < cards.length; i++) {
        const cardText = cards[i].textContent.toLowerCase();

        if (cardText.includes(filter)) {
            cards[i].style.display = "";
        } else {
            cards[i].style.display = "none";
        }
    }
}

window.clearInput = function() {
    const input = document.getElementById('dict-search');
    input.value = '';
    filterDictionary();
    document.getElementById('clear-search').classList.add('hidden');
}

// ---------------------------------------- application state setting

// Control the sound on/off state of the application (for speech synthesis)
let isMuted = false;

window.toggleMute = function() {
    isMuted = !isMuted;
    if (isMuted) {
      document.getElementById('sound-on').classList.add('hidden');
      document.getElementById('sound-off').classList.remove('hidden');
    } else {
      document.getElementById('sound-on').classList.remove('hidden');
      document.getElementById('sound-off').classList.add('hidden');
    }

    // Immediate cancel of current speech when selected "mute"
    if (isMuted && window.speechSynthesis) {
        window.speechSynthesis.cancel();
    }

    // Close the top settings panel shortly after mute toggle
    setTimeout(() => {
        const panel = document.getElementById('nav-settings-lower-panel');
        if (panel && !panel.classList.contains('hidden')) {
            toggleQuickSettings();
        }
    }, 400);
}

function speakTargetLangSlow(text) {
  speakTargetLang(text, 0.5);
}

function speakTargetLang(text, rate=1) {
    if (isMuted) return;
    if (! targetLangSpeakCode) return;
    // Check, whether broser supports this API
    if ('speechSynthesis' in window) {
        // Cancel any in-progress speech
        window.speechSynthesis.cancel();

        const msg = new SpeechSynthesisUtterance();
        msg.text = wordVocalizedText(text);
        msg.lang = targetLangSpeakCode; // Language code
        msg.rate = rate;    // Speed rate
        msg.pitch = 1;      // Pitch

        window.speechSynthesis.speak(msg);
    }
}

// control application zoom level (for better readability on different screens)
let currentZoom = 1.0;

window.changeZoom = function(delta) {
    currentZoom = Math.min(Math.max(0.8, currentZoom + delta), 1.8);
    document.documentElement.style.setProperty('--app-scale', currentZoom );
}

function toggleQuickSettings() {
    const panel = document.getElementById('nav-settings-lower-panel');
    const button = document.getElementById('settingsToggleBtn');
    if (!panel || !button) return;
    if (panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
        button.setAttribute('aria-expanded', 'true');
        window.changeBubbleState('minimize');
    } else {
        closeQuickSettings();
    }
}

function closeQuickSettings() {
    const panel = document.getElementById('nav-settings-lower-panel');
    const button = document.getElementById('settingsToggleBtn');
    if (!panel || !button || panel.classList.contains('hidden')) return;
    panel.classList.add('hidden');
    button.setAttribute('aria-expanded', 'false');
    const narratorContainer = document.getElementById('narrator-container');
    if (narratorContainer && !narratorContainer.classList.contains('hidden')) {
        window.changeBubbleState('wakeup');
    }
}

// Get list of input types for current screen
// @param screen_id: id of screen (e.g. 'matching', 'sent_u2t')
// @return list of input types (e.g. ['words', 'sentences'])
function getGameInputTypes(screen_id) {
  const record = getScreenRecord(screen_id);
  return record.inputs;
}

// Get raw topic data for given topicId and input types
// @param topicId: id of topic (e.g. 'topic1', 'all')
// @param inputTypes: list of input types (e.g. ['words', 'sentences'])
// @return: list of items of given input types for current topic
function getRawTopicData(topicId, inputTypes) {
  let collectedData = [];
  if (topicId == GENERAL_TOPIC_ID) {
    for (let topic in topics) {
        if (topic == GENERAL_TOPIC_ID) continue;
        let topicData = getRawTopicData(topic, inputTypes);
        if ( topicData ) {
          collectedData.push(...topicData);
        }
    }
  } else {
    inputTypes.forEach( inputType => {
      let topicData = topics[topicId][inputType];
      if ( topicData ) {
        collectedData.push(...topicData);
      }
    });
  }
  return collectedData.filter(row => {
    return row &&
           typeof row[0] === 'string' && row[0].trim() !== "" &&
           typeof row[1] === 'string' && row[1].trim() !== "";
  });
}

function dedupeByTargetVisual(items) {
  const seen = new Map();
  items.forEach(item => {
    if (!item || typeof item[1] !== 'string') return;
    const key = itemDisplayText(item);
    const previous = seen.get(key);
    if (!previous) {
      seen.set(key, item);
      return;
    }
    const origin = item._origin;
    const previousOrigin = previous._origin;
    const itemRank = origin ? origin.topicIndex : Number.MAX_SAFE_INTEGER;
    const previousRank = previousOrigin ? previousOrigin.topicIndex : Number.MAX_SAFE_INTEGER;
    if (itemRank < previousRank ||
        (itemRank === previousRank && origin && previousOrigin &&
         origin.isCurrentTopic && !previousOrigin.isCurrentTopic)) {
      seen.set(key, item);
    }
  });
  return [...seen.values()];
}

function removeTargetVisualConflicts(items) {
  const visualCounts = new Map();
  items.forEach(item => {
    const visual = itemDisplayText(item);
    visualCounts.set(visual, (visualCounts.get(visual) || 0) + 1);
  });
  return items.filter(item => visualCounts.get(itemDisplayText(item)) === 1);
}

function removeSortVisualConflicts(pairs) {
  const visualCounts = new Map();
  pairs.forEach(pair => {
    pair.forEach(word => {
      const visual = wordDisplayText(word);
      visualCounts.set(visual, (visualCounts.get(visual) || 0) + 1);
    });
  });
  return pairs.filter(pair =>
    pair.every(word => visualCounts.get(wordDisplayText(word)) === 1)
  );
}

function getOrderedTopicIds() {
  const topicIds = Object.keys(topics).filter(topicId => topicId != GENERAL_TOPIC_ID);
  const fallbackIndex = new Map(topicIds.map((topicId, index) => [topicId, index]));
  return topicIds.sort((a, b) => {
    const indexA = Number.isFinite(topics[a].index) ? topics[a].index : fallbackIndex.get(a);
    const indexB = Number.isFinite(topics[b].index) ? topics[b].index : fallbackIndex.get(b);
    return indexA - indexB;
  });
}

function tagTopicItems(topicId, inputTypes, isCurrentTopic) {
  const topicIndex = getOrderedTopicIds().indexOf(topicId);
  return getRawTopicData(topicId, inputTypes).map(item => {
    const taggedItem = item.slice();
    taggedItem._origin = { topicId, isCurrentTopic, topicIndex };
    return taggedItem;
  });
}

function getCompletedTopicStrata() {
  const completedTopicIds = getOrderedTopicIds().filter(topicId => getTopicState(topicId));
  const strataByTopic = new Map();
  const topicCount = completedTopicIds.length;
  if (topicCount === 0) return strataByTopic;

  if (topicCount <= 3) {
    completedTopicIds.forEach(topicId => strataByTopic.set(topicId, null));
    return strataByTopic;
  }

  const base = Math.floor(topicCount / 3);
  const remainder = topicCount % 3;
  const stratumSizes = [base, base, base];
  for (let i = 0; i < remainder; i++) stratumSizes[i]++;

  let topicOffset = 0;
  stratumSizes.forEach((size, stratum) => {
    for (let i = 0; i < size; i++) {
      strataByTopic.set(completedTopicIds[topicOffset + i], stratum);
    }
    topicOffset += size;
  });
  return strataByTopic;
}

// universal collector for topic data (including virtual "all")
// external parameter: finalGameForTopic
// @param inputTypes: list of input types relevant for current game (e.g. ['words', 'sentences'])
// @param hideWellLearned: whether to apply filtering of well-known items according to stats
// @param needShuffle: whether to shuffle the result list
// @return: list of items of given input types for current topic
function getTopicData(inputTypes, hideWellLearned, needShuffle) {
  // for inputTypes = 'pairs_set' use a different source
  let collectedData = [];
  pairsSetId = null;
  if (inputTypes.includes('pairs_set')) {
    // TODO: do not reset when user selected "repeat same set"
    currentPairsSetIndex = null;
    const pairsSet = getCurrentPairsSet();
    if (pairsSet && Array.isArray(pairsSet.words)) {
        pairsSetId = pairsSet.id;
        let collectedData = pairsSet.words
            .map(item => decodeLearnItem(item))
            .filter(item => item && item[0] && item[1]);
        // force main title refresh based on pairsSet title
        if (typeof pairsSet.title === 'string' && pairsSet.title.trim()) {
            showScreenTitle(i18n_ct(pairsSet.title));
        }
        // implied needShuffle
        return shuffle([...collectedData]);
    }
    console.error(`unexpected empty result for screen topic data 'pairs_set'`);
    return [];
  }
  const currentTopicId = settings.getCurrentTopic();
  if (currentTopicId == GENERAL_TOPIC_ID) {
    getOrderedTopicIds().forEach(topicId => {
      collectedData.push(...tagTopicItems(topicId, inputTypes, true));
    });
  } else {
    collectedData = tagTopicItems(currentTopicId, inputTypes, true);
  }

  // special case for 'final' round - try to get data from other completed topics:
  //   iterate over all topics with state != 0, excluding the current one
  //   append to currentData elements of each input type
  if (finalGameForTopic) {
    getOrderedTopicIds().forEach(topicId => {
      if (topicId != finalGameForTopic) {
        let state = getTopicState(topicId);
        if (state) collectedData.push(...tagTopicItems(topicId, inputTypes, false));
      }
    });
    collectedData = dedupeByTargetVisual(collectedData);
  }
  collectedData.forEach((item, index) => { collectedData[index] = decodeLearnItem(item); });

  if ( hideWellLearned != 0 ) {
    // Origin adjustment is applied before this downstream stratified batch selection.
    const candidates = orderByAccuracy(collectedData);
    collectedData = getStratifiedBatch(candidates);
  }

  if ( needShuffle ) return shuffle([...collectedData]);
  return collectedData;
}

// Order currentData list by accuracy rate, assuming entries without stats as most important
function orderByAccuracy(currentData) {
  const strataByTopic = getCompletedTopicStrata();
  const unseen = [];
  const scored = [];

  currentData.forEach(item => {
    const targetStr = itemDisplayText(item);
    const stats = wordStats[targetStr];
    if (!stats || stats.attempts <= 0) {
      unseen.push({ item, attempts: 0 });
      return;
    }

    const accuracy = (stats.success / stats.attempts) * 100;
    let originAdjustment = 0;
    const origin = item._origin;
    if (origin && !origin.isCurrentTopic && strataByTopic.has(origin.topicId)) {
      const stratum = strataByTopic.get(origin.topicId);
      if (stratum !== null && accuracy > 40) {
        const severeErrorFactor = Math.min(1, (accuracy - 40) / 60);
        const boosts = [8, 4, 0];
        originAdjustment = boosts[stratum] * severeErrorFactor;
      }
    }

    scored.push({
      item,
      accuracy,
      effectiveAccuracy: accuracy - originAdjustment,
      attempts: stats.attempts
    });
  });

  unseen.sort((a, b) => a.attempts - b.attempts);
  scored.sort((a, b) => {
    if (a.effectiveAccuracy !== b.effectiveAccuracy) {
      return a.effectiveAccuracy - b.effectiveAccuracy;
    }
    return a.attempts - b.attempts;
  });
  return [...unseen.map(entry => entry.item), ...scored.map(entry => entry.item)];
}

// Stratified random extract from candidates using strates of 60%..30%..10%
function getStratifiedBatch(candidates) {
    const total = candidates.length;
    if (total === 0) return [];

    // Never hide items that have not been attempted yet.
    const unseen = candidates.filter(item => {
        const stats = wordStats[itemDisplayText(item)];
        return !stats || stats.attempts <= 0;
    });
    const attempted = candidates.filter(item => !unseen.includes(item));
    if (attempted.length === 0) return unseen;

    // 1. Calculate index for each strate beginning
    const limit60 = Math.floor(attempted.length * 0.6);
    const limit90 = Math.floor(attempted.length * 0.9);

    // Extract strates according to indexes
    const strates = [
        attempted.slice(0, limit60),           // First 60%
        attempted.slice(limit60, limit90),     // Next  30%
        attempted.slice(limit90)               // Last  10%
    ];

    let finalBatch = [...unseen];

    // 2. Randomly take a half from each strate
    strates.forEach(strate => {
        if (strate.length > 0) {
            // shuffle the strate
            const shuffled = shuffle([...strate]);

            // Take half (round up to avoid small strate miscalculation)
            const halfSize = Math.ceil(shuffled.length / 2);
            finalBatch.push(...shuffled.slice(0, halfSize));
        }
    });

    return finalBatch;
}

// TODO: move this variable to generic 'settings' too
let wordStats = getStats(true);

// Stats manipulation: read words stats
// @param initial: whether to perform initial cleanup of stats (remove entries not in current course data)
// @return: object with word statistics
function getStats(initial = false) {
  let stats = settings.getWordStats() || {};
  if (initial) {
    // collect all words and sentences for topicId == "all"
    console.log('Initial state of stats: ' + Object.keys(stats).length);
    let changed = false;
    const validStatKeys = new Set(
      getRawTopicData(GENERAL_TOPIC_ID, ['words', 'sentences'])
        .map(item => wordDisplayText(item[1]))
    );
    // filter out any invalid entries
    Object.keys(stats).forEach(key => {
        if (!validStatKeys.has(key)) {
            delete stats[key];
            changed = true;
        }
    });
    if (changed) {
        console.log('Initial cleanup of wordStats performed. Updated stats: ' + Object.keys(stats).length);
        setStats(stats);
    }
  }
  return stats;
}

// Stats manipulation: save words stats
function setStats(stats) {
    settings.setWordStats(stats);
}

// Topics state manipulation (read/save)
function setTopicState(topic, state) {
  const topicStates = settings.getTopicsCompletion();
  topicStates[topic] = Number(state);

  settings.setTopicsCompletion(topicStates);
  settings.markAsChanged();
}

// Get topic completion state (0/1)
function getTopicState(topic) {
  const topicStates = settings.getTopicsCompletion();
  return Number(topicStates[topic]);
}

window.toggleTopicPassed = function() {
    const isChecked = document.getElementById('topic-passed-checkbox').checked;

    const titleContainer = document.querySelector('.drawer-title');
    if (isChecked) {
        titleContainer.classList.add('is-passed');
    } else {
        titleContainer.classList.remove('is-passed');
    }

    const cardCheckbox = document.querySelector(
        '#current-topic-card .card-completion-setting input[type="checkbox"]'
    );
    if (cardCheckbox) {
        cardCheckbox.checked = isChecked;
    }

    setTopicState(settings.getCurrentTopic(), Number(isChecked));
}

window.toggleTopicPassedFromCard = function(topicId) {
    const cardSettingItem = document.querySelector('.card-completion-setting');
    const cardCheckbox = cardSettingItem?.querySelector('input[type="checkbox"]');
    if (!cardCheckbox) return;

    const isChecked = cardCheckbox.checked;

    // Update sidebar checkbox if this is the current topic
    if (topicId === settings.getCurrentTopic()) {
        const sidebarCheckbox = document.getElementById('topic-passed-checkbox');
        if (sidebarCheckbox) {
            sidebarCheckbox.checked = isChecked;
        }
        const titleContainer = document.querySelector('.drawer-title');
        if (isChecked) {
            titleContainer.classList.add('is-passed');
        } else {
            titleContainer.classList.remove('is-passed');
        }
    }

    setTopicState(topicId, Number(isChecked));
}

function displayTopicCompletionState() {
    const state = getTopicState(settings.getCurrentTopic());
    document.getElementById('topic-passed-checkbox').checked = state;
    const titleContainer = document.querySelector('.drawer-title');
    if (state) {
        titleContainer.classList.add('is-passed');
    } else {
        titleContainer.classList.remove('is-passed');
    }
}

// callback for "Reset topic stats" button - show confirmation popup
window.confirmResetTopicStats = function() {
    const confirmRequest = i18n.t('main|confirm_request');
    const topicStatisticsReset = i18n.t('main|topic_statistics_reset');
    const dismissText = i18n.t('main|dismiss');
    const confirmText = i18n.t('main|confirm');
    const markdownText = `### ##text-center## ${confirmRequest}
##text-center## ${topicStatisticsReset}

##bubble-buttons## [ ${dismissText} ](#dismiss) &nbsp;|&nbsp; [ ${confirmText} ](#confirm)`;

const actions = {
        'dismiss': () => {},
        'confirm': () => { resetTopicStats(); }
    };

    const markdownConf = buildMarkdownConf(
        courseTargetLanguage, targetDir, userLang, userDir);
    // visualize the popup
    document.getElementById('narrator-container').classList.remove('hidden');
    updateCharacterBubble(markdownText, markdownConf, actions, true);
}

// reset statistics for current topic
function resetTopicStats() {
  let stats = getStats();
  const topicData = getRawTopicData(settings.getCurrentTopic(), ['words', 'sentences']);

  // erase it from stats
  topicData.forEach(item => {delete stats[itemDisplayText(item)]});
  // save stats back
  setStats(stats);
  wordStats = stats;
  updateDrawerStats();
  const courseMap = document.getElementById('course-map');
  if (!courseMap.classList.contains('hidden')) {
      showTopicsCards();
  }
  settings.setForceCloudSync(1);
  settings.markAsChanged();
  if (window.currentAccessToken) {
      syncManager.queueUpload(window.currentAccessToken);
  }
  // reload dictionary
  const screenType = getScreenType(settings.getCurrentScreenId());
  if (screenType === 'dictionary') {
     showTopicDictionary();
  }
}

// get a confirmation before reset all statistics (for all topics)
window.confirmResetStats = function() {
    const confirmRequest = i18n.t('main|confirm_request');
    const allStatisticsReset = i18n.t('main|all_statistics_reset');
    const dismissText = i18n.t('main|dismiss');
    const confirmText = i18n.t('main|confirm');
    const markdownText = `### ##text-center## ${confirmRequest}
##text-center## ${allStatisticsReset}

##bubble-buttons## [ ${dismissText} ](#dismiss) &nbsp;|&nbsp; [ ${confirmText} ](#confirm)`;

    const actions = {
        'dismiss': () => {},
        'confirm': () => { resetStats(); }
    };

    const markdownConf = buildMarkdownConf(
        courseTargetLanguage, targetDir, userLang, userDir);
    // visualize the popup
    document.getElementById('narrator-container').classList.remove('hidden');
    updateCharacterBubble(markdownText, markdownConf, actions, true);
}

// reset all statistics
function resetStats() {
  setStats({});
  settings.markAsChanged();
  wordStats = {};
  settings.setForceCloudSync(1);
  if (window.currentAccessToken) {
      syncManager.queueUpload(window.currentAccessToken);
  }
  // reload dictionary
  const screenType = getScreenType(settings.getCurrentScreenId());
  if (screenType === 'dictionary') {
     showTopicDictionary();
  }
}

// Str stats update
function updateStats(targetStr, isCorrect) {
  let stats = getStats();
  const displayText = wordDisplayText(targetStr);
  if (!stats[displayText]) {
      stats[displayText] = { attempts: 0, success: 0 };
  }
  stats[displayText].attempts += 1;
  if (isCorrect) {
      stats[displayText].success += 1;
  }
  setStats(stats);
  settings.markAsChanged();
  wordStats[displayText] = stats[displayText];

  if (window.currentAccessToken) {
      syncManager.queueUpload(window.currentAccessToken);
  } else {
      console.log("Vox Libera: Progress changed locally; cloud upload is waiting for login.");
  }
}

function getTopicStats(topicId) {
    let topicData = topics[topicId];

    const stats = {
        wordsCount: 0,
        sentencesCount: 0,
        wordsSuccess: 0,
        sentencesSuccess: 0
    };

    if (!topicData) return stats;

    let topicWords = topicData.words;
    let topicSentences = topicData.sentences;
    // collect all words and sentences for topicId == "all"
    if (topicId == GENERAL_TOPIC_ID) {
      topicWords = [];
      topicSentences = [];
      for (let key in topics) {
        topicData = topics[key];
        if ( topicData ) {
          if (Object.hasOwn(topicData, 'words'))     topicWords.push(...topicData.words);
          if (Object.hasOwn(topicData, 'sentences')) topicSentences.push(...topicData.sentences);
        }
      }
    }

    stats.wordsCount = topicWords.length;
    stats.sentencesCount = topicSentences.length;

    if (stats.wordsCount > 0) {
      let wordTotalRatio = 0;
      topicWords.forEach(w => {
          const s = wordStats[itemDisplayText(w)];
          if (s && s.attempts > 0) {
            wordTotalRatio += (s.success / s.attempts);
          }
      });
      stats.wordsSuccess =  (wordTotalRatio / stats.wordsCount) * 100;
    }

    if (stats.sentencesCount > 0) {
      let sentTotalRatio = 0;
      topicSentences.forEach(s => {
          const st = wordStats[itemDisplayText(s)];
          if (st && st.attempts > 0) {
            sentTotalRatio += (st.success / st.attempts);
          }
      });
      stats.sentencesSuccess = (sentTotalRatio / stats.sentencesCount) * 100;
    }

    return stats;
}

// For statistics percent:
//   under 70%       return 'stat-value low'
//   from 70% to 85% return 'stat-value med'
//   higher 85%      return 'stat-value high'
function gradedStatDisplayClass(stat_value) {
    const base_class_name = 'stat-value';
    if (Math.round(stat_value) < 70) return `${base_class_name} low`;
    if (Math.round(stat_value) < 85) return `${base_class_name} med`;
    return `${base_class_name} high`;
}

function updateDrawerStats() {
    const data = getTopicStats(settings.getCurrentTopic());
    if (!data) return;

    // get graded class name for words/sentences
    const wordsClasses = gradedStatDisplayClass(data.wordsSuccess);
    document.getElementById('statWords').textContent =
        `${data.wordsCount} / ${Math.round(data.wordsSuccess)}%`;
    document.getElementById('statWords').classList.value = wordsClasses;

    const sentsClasses = gradedStatDisplayClass(data.sentencesSuccess);
    document.getElementById('statSents').textContent =
        `${data.sentencesCount} / ${Math.round(data.sentencesSuccess)}%`;
    document.getElementById('statSents').classList.value = sentsClasses;
}

// callback for toggle "Well-learned" checkbox
window.toggleWellLearned = function() {
  settings.setHideWellLearned(hideWellLearnedElm.checked ? 1 : 0);
  settings.markAsChanged();
  renderCurrentScreen();
}

// callback for toggle "transcription" checkbox
window.toggleTranscription = function() {
  settings.setShowTranscription(showTransToggleElm.checked ? 1 : 0);
  settings.markAsChanged();
  updateTranscriptionDisplay();
}

// show or hide transcription according to global setting
function updateTranscriptionDisplay() {
  // change visibility for "transcription" class
  [...document.getElementsByClassName('transcription')].forEach(e => {
    e.classList.toggle('hidden', settings.getShowTranscription()==0);
  });
}

// callback for GUI change
window.changeDifficulty = function(level) {
    lastPos = 0;
    // 1. Store for future
    settings.setGameDifficulty(level);
    settings.markAsChanged();
    // 2. Change the games parameters
    setGamesDifficulty(level);
    // 3. Restart the game (exclude dictionary)
    const screenType = getScreenType(settings.getCurrentScreenId());
    if (screenType === 'dictionary') {
      renderCurrentScreen();
    }
}

// set games difficulty
function setGamesDifficulty(level) {
    gameSettings = difficultySettings[level];
}

const successCharacters = [
  '✨', '🌟', '🎊', '🎉', '🏆', '🎖️', '💎', '💡', '🚀', '⚡', '🎈', '🔥'];

function triggerSuccessEffect(element, animateBorder=false) {
    if (animateBorder)
        element.classList.add('correct-animation');

    // animate random success icons
    const sparkle = document.createElement('span');
    sparkle.innerText = shuffle(successCharacters)[0]+shuffle(successCharacters)[1]+shuffle(successCharacters)[2];
    sparkle.className = 'success-sparkle';
    element.appendChild(sparkle);

    setTimeout(() => {
        if (animateBorder)
            element.classList.remove('correct-animation');
        sparkle.remove();
    }, 700);
}

// Map keyboard shortcuts

document.addEventListener('keydown', (event) => {
    // avoid intervention for active inputs
    if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') return;

    let handled = false;
    switch (event.key) {
        case 'Escape':
            toggleDrawer();
            handled = true;
            break;
    }
    if (handled) {
        event.preventDefault();
        event.stopPropagation();
    }
});

// build Markdown configuration:
// dictionary mapping target and UI tags to be used in generated HTML
function buildMarkdownConf(targetLanguage, targetDirection, userLanguage, userDirection) {
  return {
    'targetTags': `class="target-text mixed-target-text" dir="${targetDirection}" lang="${targetLanguage}"`,
    'userTags': `class="user-text" dir="${userDirection}" lang="${userLanguage}"`
  };
}

// Show text-based screen
function renderTextScreen(screenId) {
  const wrapperElm = document.getElementById('explanationsScreen');
  const backButton = document.getElementById('text-screen-back');
  const hasPreviousScreen = getCurrGameIdex() > 0;
  if (backButton) {
    backButton.disabled = !hasPreviousScreen;
    backButton.onclick = hasPreviousScreen ? () => loadPrevNextScreen(-1) : null;
  }
  const topicId = settings.getCurrentTopic();
  const currTopic = topics[topicId]
  const screen = getScreenRecord(screenId);
  const textSource = screen.inputs[0];
  // for topic 'all' show element 'firstTime' (and hide in others)
  if (topicId == 'all') {
    document.getElementById('firstTime').classList.remove('hidden');
  } else {
    document.getElementById('firstTime').classList.add('hidden');
  }
  let topicText = currTopic[textSource];
  // try to find localized version (obsolete?)
  const i18nKey = `${textSource}|${topicId}`;
  const localizedText = i18n.t(i18nKey);
  if (localizedText && localizedText != i18nKey) {
    topicText = localizedText;
  }
  // Markdown to HTML
  const markdownConf = buildMarkdownConf(
    courseTargetLanguage, targetDir, userLang, userDir);
  document.getElementById('explanationsContent').innerHTML = parseMarkdown(
      topicText, markdownConf);
  wrapperElm.classList.remove('hidden');
  hydrateStory();
}

// Add to every "story-line" reaction for click (open/close accordion)
function hydrateStory() {
    const lines = document.querySelectorAll('.story-line');

    lines.forEach(line => {
        const targetElm = line.children[0];
        const visual = wordDisplayText(targetElm.textContent);
        const vocalized = wordVocalizedText(targetElm.textContent) || visual;
        targetElm.textContent = visual;
        targetElm.dataset.vocalization = vocalized;
        line.addEventListener('click', function(e) {
            console.log(e.type);
            const isOpen = this.classList.contains('is-open');

            // accordion: close all the rest
            lines.forEach(l => l.classList.remove('is-open'));

            // open the current content, if it was closed
            if (!isOpen) {
                // also, speak the text inside
                // take vocalization from element's dataset
                const textToSpeak = line.children[0].dataset.vocalization || line.children[0].textContent;
                speakTargetLang(textToSpeak);
                this.classList.add('is-open');
            }
        });
    });
}

// data backup (import/export)

// Export
function packProgressData() {
    const timestamp = new Date().toISOString().slice(0, 10);
    const currDir = location.pathname.split('/').pop().replace('.html', '');
    let courses_settings = {
    };
    courses.forEach( c => {
        if (c.ref == currDir) {
          courses_settings[c.title] = {
            "current_topic":      settings.getCurrentTopic(),
            "current_exercise":   settings.getCurrentScreenId(),
            "difficulty":         settings.getGameDifficulty(),
            "hide_well_learned":  settings.getHideWellLearned(),
            "show_transcription": settings.getShowTranscription(),
            "topics_completion":  settings.getTopicsCompletion(),
            "success_stats":      wordStats
          };
        }
    });
    const today = Date.now();
    const latestLocalUpdateTs = Math.max(
      Number(settings.getProgressUpdatedTime()) || 0,
      Number(settings.getLastChangedTime()) || 0
    );

    const data = {
        "engine_version": engine_ver,
        "created_timestamp": timestamp,
        "created_at": localStorage.getItem('vox_libera_created_at') || today,
        "updated_at": latestLocalUpdateTs || today,
        "user_settings": {
            "interface_lang": userLang,
            "night_theme": settings.getNightTheme()
        },
        "courses": courses_settings
    };

    if (!localStorage.getItem('vox_libera_created_at')) {
        localStorage.setItem('vox_libera_created_at', today);
    }

    return data;
}

window.exportUserData = function() {
    // build data
    const data = packProgressData();
    // export
    exportData(data, data.created_timestamp);
}

function exportData(data, timestamp) {
    const filename = `vox_libera_backup_${timestamp}.json`;
    const jsonStr = JSON.stringify(data, null, 2); // null, 2 for readability
    const blob = new Blob([jsonStr], { type: 'application/json' });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();

    // cleanup
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// Import
function importUserData(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);

            // validate version
            const savedVersion = data.engine_version ?? data.app_version;
            if (savedVersion !== engine_ver) {
                alert("incompatible version");
                return;
            }

            // apply settings and reload app
            unpackProgressData(data);
            // immediate upload to cloud
            if (window.currentAccessToken) {
                syncManager.queueUpload(window.currentAccessToken);
            } else {
                console.log("Vox Libera: Progress changed locally; cloud upload is waiting for login.");
            }
            // location.reload();
        } catch (err) {
            alert("Error reading file: " + err);
        }
    };
    reader.readAsText(file);
}

function unpackProgressData(data) {
    settings.disableChangedFlag();

    const previousTopic = settings.getCurrentTopic();
    const previousScreenId = settings.getCurrentScreenId();

    settings.setUserInterfaceLanguage(data["user_settings"]["interface_lang"]);
    const importedNightTheme = data["user_settings"]["night_theme"];
    if (importedNightTheme === 'system' || importedNightTheme === 'light' || importedNightTheme === 'dark') {
        settings.setNightTheme(importedNightTheme);
    }
    const course_data = data["courses"][manifest.metadata.title];
    settings.setCurrentTopic(     course_data["current_topic"]);
    settings.setCurrentScreenId(  course_data["current_exercise"]);
    settings.setGameDifficulty(   course_data["difficulty"]);
    settings.setHideWellLearned(  course_data["hide_well_learned"]);
    settings.setShowTranscription(course_data["show_transcription"]);
    settings.setTopicsCompletion( course_data["topics_completion"]);
    wordStats = course_data["success_stats"];
    settings.setWordStats(wordStats);
    settings.markAsChanged();
    settings.enableChangedFlag();
    syncNightThemeControls();

    const shouldRefresh = previousTopic !== settings.getCurrentTopic() || previousScreenId !== settings.getCurrentScreenId();
    if (shouldRefresh) {
        resetTopicScopedState();
        initTopic(settings.getCurrentTopic());
        const record = getScreenRecord(settings.getCurrentScreenId());
        if (!record) {
            settings.setCurrentScreenId(DEFAULT_SCREEN_ID);
        }
        renderCurrentScreen();
    }
}

// On page load:
//  - initialize the menu
//  - show current screen
document.addEventListener('DOMContentLoaded', () => {

    document.addEventListener('click', event => {
        const settingsWrapper = document.querySelector('.settings-toggle-wrapper');
        const panel = document.getElementById('nav-settings-lower-panel');
        if (panel && !panel.classList.contains('hidden')
            && settingsWrapper && !settingsWrapper.contains(event.target)) {
            closeQuickSettings();
        }
    });

    document.getElementById('current-course-name').innerText = i18n.t(manifest.metadata.title);
    window.initNarrator(getRandomNarrator(), 'narrator-wrapper');
    const bubble = document.getElementById('speech-bubble');
    const narrator = document.getElementById('narrator-wrapper');
    bubble.addEventListener('click', toggleBubble);
    narrator.addEventListener('click', toggleBubble);
    setNarratorEmotion('narrator-svg', narratorNeutralEmotion);

    const hiddenInput = document.getElementById('file-import-input');
    hiddenInput.addEventListener('change', function(event) {
        importUserData(event);
        // Important: clean the value to allow more import (?)
        this.value = '';
    });

    initTopic(settings.getCurrentTopic());
    // fix bug: if current screen ID is not legal - reset it to default
    const record = getScreenRecord(settings.getCurrentScreenId());
    if (! record) {
        settings.setCurrentScreenId(DEFAULT_SCREEN_ID);
    }
    renderCurrentScreen();
    updateFavicon(manifest.icon_code);

    setupCourseMapScroll();
    // Start Google authorization (moved to separate module)
    if (typeof startAppAuth === 'function') startAppAuth();

});
