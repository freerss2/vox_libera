/*
 *  Vox Libera
 *  Common service functions and definitions
 */

"use strict";

const engine_ver = '2.9.3';
const app_version = '3.4.14';

const courses = [
  {"ref": "course.ar1", "code": "ع", "title": "Arabic Basics"},
  {"ref": "course.he1", "code": "א", "title": "Hebrew Basics"}
];

void engine_ver;
void app_version;
void courses;

// Global variable to store current narrator bubble context
// Used for context switch during bubble content updates
var currentNarratorBubbleContext;
resetSavedBubbleContext();

// Stack-based bubble minimization state
var bubbleMinimized = false;
var bubbleStateStack = []; // Stack for storing bubble contexts before minimization
var currentBubbleState = {}; // Tracks the actual bubble displayed (permanent or temporary)

// Conver custom markdown to divs with class name
// usage:  html = parseCustomDivs('##text-center## some prompt: ##stat-value## 12%');
function parseCustomDivs(text) {
    // ##className## content
    const regex = /##([^#\n]+)##\s+(.*)$/gim;

    return text.replace(regex, (match, className, content) => {
        // call the function recursively for the rest of string (content)
        let parsedContent = parseCustomDivs(content);
        
        return `<div class="${className}">${parsedContent}</div>`;
    });
}

// Convert "Markdown" text to HTML using conf (optional)
// usage: markdownConf = buildMarkdownConf(courseTargetLanguage, targetDir, userLang, userDir);
// domElm.innerHTML = parseMarkdown(text, markdownConf);
function parseMarkdown(text, conf={}) {
    const nestedProcessed = parseCustomDivs(text)
      
      // Images ![alt-text](/path/to/picture.jpg)
      .replace(new RegExp('!\\[(.*?)\\]\\((.*?)\\)', 'gim'), '<img src="$2" alt="$1" class="guide-img">')

      // Links [display text](https://some.url/with/endpoint)
      .replace(new RegExp('\\[(.*?)\\]\\((.*?)\\)', 'gim'), '<a href="$2">$1</a>')

      // Headers (### Text)
      .replace(new RegExp('^### (.*$)', 'gim'), '<h3>$1</h3>')

      // Bold (**text**)
      .replace(new RegExp('\\*\\*([^*]+)\\*\\*', 'gim'), '<b>$1</b>')

      // Italic (__text__)
      .replace(new RegExp('__([^_]+)__', 'gim'), '<i>$1</i>')

      // Target language ('''text''')
      .replace(new RegExp("'''([^']+)'''", 'gim'), '<span ' + conf["targetTags"] +'>$1</span>')

      // Avoid newline after div
      .replaceAll(new RegExp('div>\\n+', 'gim'), 'div>')

      // Avoid newline around header
      .replaceAll(new RegExp('h3>\\n', 'gim'), 'h3>')
      .replaceAll(new RegExp('\\n<h3', 'gim'), '<h3')
      
      // Newlines
      .replace(new RegExp('\\n', 'gim'), '<br>');
    return window.replaceSmiliesWithImages(nestedProcessed);
}

// replace links like href="#repeat" with functions from actions dictionary
// usage: injectActionsToLinks(container, actions) 
// @param container - DOM element to search for links
// @param actions - dictionary of actionName: function pairs, e.g. {'repeat': () => {some code;}}
// @param preActionsCallback - optional callback to be called with action execution (e.g. to restore bubble context)
function injectActionsToLinks(container, actions, preActionsCallback=null) {
    const links = container.querySelectorAll('a[href^="#"]');

    links.forEach(link => {
        const action = link.getAttribute('href').substring(1);
        link.innerHTML = window.replaceSmiliesWithImages(link.innerHTML);
        link.classList.add('action-link');
        link.removeAttribute('href'); // avoid link-like behavior
        
        link.addEventListener('click', (e) => {
            e.preventDefault();
            if ( actions[action] ) {
                preActionsCallback && preActionsCallback();
                actions[action]();
            } else {
                console.log(`ERROR: unsupported action "${action}" in link`);
            }
        });
    });
}

// Generate SVG icon from character
function charToSvg(code, className='', id='') {

    return `
        <svg xmlns="http://www.w3.org/2000/svg" class="${className}" id="${id}" viewBox="0 0 100 100">
            <rect width="100" height="100" rx="20" fill="#0600f9" />
            <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" 
                  fill="white" font-family="Arial" font-size="60">
                ${code}
            </text>
        </svg>`;
}

// Set favicon by language letter
window.updateFavicon = function(langCode) {
    const link = document.querySelector("link[rel='icon']");
    
    /* // Alternative - hard-coded icons (?)
    link.href = `img/favicons/${langCode}.svg`;
    */

    // Generate SVG on the fly in Base64
    const svgIcon = charToSvg(langCode);

    const encoded = new TextEncoder().encode(svgIcon);
    const binString = Array.from(encoded, (byte) => String.fromCharCode(byte)).join("");
    link.href = 'data:image/svg+xml;base64,' + btoa(binString);
}

const smiliesMap = {
    '📚': 'lucide-book-check',
    '📖': 'lucide-book',
    '💬': 'lucide-message',
    '💡': 'lucide-lightbulb',
    '✔': 'lucide-check',
    '▶': 'lucide-play',
    '⏩': 'lucide-chevrons-right',
    '🔒': 'lucide-lock',
    '🌍': 'lucide-globe',
    '👤': 'lucide-user',
    '→': 'lucide-arrow-right',
    '➡': 'lucide-arrow-right',
    '☁': 'lucide-online',
    '💾': 'lucide-offline',
    '❌': 'lucide-close',
    '✘': 'lucide-close',
    '⏳': 'lucide-hourglass'
};

window.replaceSmiliesWithImages = function(text) {
   for (const [smiley, imageName] of Object.entries(smiliesMap)) {
      const imageTag = `<svg class="emoji-icon">
                            <use href="#${imageName}"></use>
                        </svg>`;
      text = text.replace(new RegExp(`\\${smiley}`, 'g'), imageTag);
   }
   return text;
}

const narratorNeutralEmotion = ['left-eye', 'right-eye', 'left-eyebrow', 'right-eyebrow', 'neutral-mouth'];
const narratorSmileEmotion = ['left-eye', 'right-eye', 'left-eyebrow', 'right-eyebrow', 'smile-mouth'];
const narratorClosedEyesEmotion = [
    'left-eye', 'right-eye',
    'left-eyebrow', 'right-eyebrow',
    'neutral-mouth',
    'left-upper-eyelid', 'right-upper-eyelid',
    'left-lower-eyelid', 'right-lower-eyelid'
];

// usage: initNarrator(JS_OBJECT, 'narrator-wrapper');
window.initNarrator = async function(imageCode, containerId) {
    const wrapper = document.getElementById(containerId);
    if (!wrapper) return;

    wrapper.innerHTML = imageCode;
}

// Usage: setNarratorEmotion('narrator-svg', ['right-eye', 'left-eye']);
function setNarratorEmotion(narratorId, emotionIds) {
    const narratorSvg = document.getElementById(narratorId);
    if (!narratorSvg) return;

    // 1. collect objects by class
    const allEmotions = narratorSvg.querySelectorAll('.emotion-layer');
    
    allEmotions.forEach(layer => {
        if (!layer.classList.contains('animation')) {
          layer.style.visibility = 'hidden'; // Or opacity = '0'
          layer.style.display = 'none';      // in case it should not be rendered at all
        }
    });

    // 2. enable only desired layer
    [...emotionIds].forEach(emotionId => {
      const target = narratorSvg.querySelector(`#emotion-${emotionId}`);
      if (target) {
        target.style.visibility = 'visible';
        target.style.display = 'inline'; // Or use 'block'
      }
    });
}

const allEyelids = [
  'left-lower-eyelid', 'right-lower-eyelid',
  'left-upper-eyelid', 'right-upper-eyelid'];

const getEyelidsByPattern = (pattern) => {
    return allEyelids.filter(id => id.includes(pattern));
};

// Usage:  blink('narrator-svg', 'left', 500);
function blink(narratorId, pattern, duration) {
    const narratorSvg = document.getElementById(narratorId);
    if (!narratorSvg) return;
    if (narratorSvg.dataset.animation) return;

    const targetIds = getEyelidsByPattern(pattern);
    narratorSvg.dataset.animation = true;
    targetIds.forEach(blinkId => {
      const target = narratorSvg.querySelector(`#emotion-${blinkId}`);
      if (target) {
        target.style.visibility = 'visible';
        target.style.display = 'inline';
        target.classList.add('animation');
        setTimeout(() => {
          target.style.visibility = 'hidden';
          target.style.display = 'none';
          target.classList.remove('animation');
          narratorSvg.dataset.animation = '';
        }, duration);
      }
    });
}

// usage: randomBlink('narrator-svg', 1500);
function randomBlink(narratorId, duration) {
    const blinkPatterns = [
      'left', 'right',
      'upper', 'lower',
      'left-lower', 'right-lower',
      'eyelid'
      ];
    const pattern = blinkPatterns[Math.floor(Math.random() * blinkPatterns.length)];
    blink(narratorId, pattern, duration);
}

// usage: setEyebrowExpression('narrator-svg', 'frown' / 'raised' / 'serious' / 'sad', 500);
function setEyebrowExpression(narratorId, type, duration) {
    const narratorSvg = document.getElementById(narratorId);
    const eyebrows = narratorSvg.querySelectorAll('.animation-eyebrow');
    
    const className = `eyebrow-${type}`;
    
    eyebrows.forEach(el => {
        el.classList.add('animation');
        el.classList.add(className);
        // Return back to normal
        setTimeout(() => {
          el.classList.remove(className);
          el.classList.remove('animation');
        }, duration);
    });
}

// usage: randomEyebrow('narrator-svg', 1200);
function randomEyebrow(narratorId, duration) {
  const eyebrowExprTypes = ['frown', 'raised', 'serious', 'sad'];
  const expr = eyebrowExprTypes[Math.floor(Math.random() * eyebrowExprTypes.length)];
  setEyebrowExpression(narratorId, expr, duration);
}

// actions for bubble: minimize or wakeup
window.changeBubbleState = function(desiredState) {
    const bubble = document.getElementById('speech-bubble');
    if ( bubble.classList.contains('hidden') ) {
        return;
    }
    if (bubbleMinimized && desiredState !== 'minimize') {
      window.toggleBubble(null);
      return;
    }
    if (! bubbleMinimized && desiredState !== 'wakeup') {
      window.toggleBubble(null);
      return;
    }
    console.warn(`Requested bubble state change to ${desiredState} while minimized=${bubbleMinimized}`);
}

// callback for bubble minimize/restore or hide/show
window.toggleBubble = function(event) {
    if (event) event.stopPropagation();
    const bubble = document.getElementById('speech-bubble');
    const textTarget = document.getElementById('bubble-text');
    const delay = Math.floor(Math.random()*1500);
    const duration = Math.floor(Math.random() * 500) + 200;
    if (bubbleMinimized) {
      setTimeout(() => {
        randomBlink('narrator-svg', duration);
        randomEyebrow('narrator-svg', duration);
      }, delay);
    }
    
    if ( bubble.classList.contains('hidden') ) {
        if (bubble.dataset.enabled) {
          bubble.classList.remove('hidden');
          setNarratorEmotion('narrator-svg', narratorSmileEmotion);
        }
    } else {
        // If bubble is visible, check if it's already minimized
        if (bubbleMinimized) {
            setNarratorEmotion('narrator-svg', narratorNeutralEmotion);
            // Restore original bubble after narrator wake animation
            animateNarratorWake(() => {
                // Pop state from stack and restore with proper context
                if (bubbleStateStack.length > 0) {
                    const savedState = bubbleStateStack.pop();
                    updateCharacterBubble(
                        savedState.mdRepresentation,
                        savedState.markdownConf,
                        savedState.actionsMappings,
                        savedState.isTemporary  // Restore with correct context type
                    );
                }
                bubble.classList.remove('bubble-minimized');
                bubbleMinimized = false;
                showHideBackgroundNavigationButtons(false);
            });
        } else {
            // Minimize bubble with animated ellipsis
            // Save current bubble state to stack before minimizing
            bubbleStateStack.push({
                mdRepresentation: currentBubbleState.mdRepresentation,
                markdownConf: currentBubbleState.markdownConf,
                actionsMappings: currentBubbleState.actionsMappings,
                isTemporary: currentBubbleState.isTemporary
            });
            textTarget.innerHTML = '<div class="bubble-ellipsis"><span>•</span><span>•</span><span>•</span></div>';
            bubble.classList.add('bubble-minimized');
            bubbleMinimized = true;
            showHideBackgroundNavigationButtons(true);
            setTimeout(
              () => { setNarratorEmotion('narrator-svg', narratorClosedEyesEmotion); },
              500
            );
        }
    }
}

// show/hide navigation buttons on background when bubble is minimized/restored
// @param show - boolean, true to show, false to hide
function showHideBackgroundNavigationButtons(show) {
    const navButtons = document.querySelectorAll('.on-screen-actions');
    navButtons.forEach(btn => {
        if (show) {
            btn.classList.remove('hidden');
        } else {
            btn.classList.add('hidden');
        }
    });
}

function animateNarratorWake(callback) {
    const wrapper = document.getElementById('narrator-wrapper');
    if (!wrapper) {
        callback && callback();
        return;
    }
    wrapper.classList.add('narrator-wake');
    setTimeout(() => {
        wrapper.classList.remove('narrator-wake');
        callback && callback();
    }, 1000);
}


// usage: markdownConf = buildMarkdownConf(courseTargetLanguage, targetDir, userLang, userDir);
// updateCharacterBubble(newHint, markdownConf);
// optional: actions = {'repeat': () => {some code;}};
// injectActionsToLinks(document.getElementById('bubble-text'), actions);
function updateCharacterBubble(newHint, markdownConf={}, actions={}, temporaryContext=false) {
    const bubble = document.getElementById('speech-bubble');
    const textTarget = document.getElementById('bubble-text');

    // Hide before update
    bubble.classList.add('hidden');
    setNarratorEmotion('narrator-svg', narratorNeutralEmotion);

    // Reset minimized state when new content is pushed
    bubbleMinimized = false;
    showHideBackgroundNavigationButtons(false);
    bubble.classList.remove('bubble-minimized');
    bubbleStateStack = []; // Clear the stack when new content arrives

    if (!newHint || newHint.trim() === "") {
        bubble.dataset.enabled = "";
        return;
    }

    let preActionsCallback;
    if (temporaryContext) {
      preActionsCallback = restoreBubbleContext;
    } else {
      preActionsCallback = hideNarrator;
      // Save current bubble context for later context switch usage (only for permanent bubbles)
      currentNarratorBubbleContext.mdRepresentation = newHint;
      currentNarratorBubbleContext.markdownConf = markdownConf;
      currentNarratorBubbleContext.actionsMappings = actions;
    }
    // Always save to currentBubbleState for minimization support
    currentBubbleState.mdRepresentation = newHint;
    currentBubbleState.markdownConf = markdownConf;
    currentBubbleState.actionsMappings = actions;
    currentBubbleState.isTemporary = temporaryContext;

    setTimeout(() => {
        textTarget.innerHTML = parseMarkdown(newHint, markdownConf);
        if ( actions ) injectActionsToLinks(textTarget, actions, preActionsCallback);
        bubble.dataset.enabled = true;
        // Show up after update
        bubble.classList.remove('hidden');
    }, 300);
}

// Restore previous bubble context (if exists) or do nothing
function restoreBubbleContext() {
  // Check if there is a saved context to restore
  if (  ! currentNarratorBubbleContext.mdRepresentation ) {
    document.getElementById('narrator-container').classList.add('hidden');
    return;
  }
  // restore previous context
  updateCharacterBubble(
    currentNarratorBubbleContext.mdRepresentation,
    currentNarratorBubbleContext.markdownConf,
    currentNarratorBubbleContext.actionsMappings
  );
}

// Hide bubble and clear saved context to avoid restore in the future
function hideNarrator() {
  document.getElementById('narrator-container').classList.add('hidden');
  resetSavedBubbleContext();
  bubbleStateStack = [];
  currentBubbleState = {};
  bubbleMinimized = false;
  const bubble = document.getElementById('speech-bubble');
  if (bubble) bubble.classList.remove('bubble-minimized');
  showHideBackgroundNavigationButtons(false);
}

// clear context to avoid restore in the future
function resetSavedBubbleContext() {
  currentNarratorBubbleContext =  {
    mdRepresentation: '',
    markdownConf: {},
    actionsMappings: {}
  }
}

// Narrators lookup

/**
 * Get a list of IDs for narrators matching a given tags set
 * @param {string[]} searchTags - search tags set
 * @param {boolean} matchAll - when True - all search tags should match
 */
function narratorIdsByTags(searchTags = [], matchAll = true) {
  if (searchTags.length === 0) {
    return NARRATORS.map(n => n.id);
  }

  return NARRATORS
    .filter(narrator => {
      if (matchAll) {
        return searchTags.every(tag => narrator.tags.includes(tag));
      } else {
        return searchTags.some(tag => narrator.tags.includes(tag));
      }
    })
    .map(narrator => narrator.id);
}

// Get random narrator according to search tags
window.getRandomNarrator = function(searchTags = []) {
  let ids = narratorIdsByTags(searchTags);
  
  if (ids.length === 0) {
    // fallback to first as default
    ids = [NARRATORS[0].id];
  }
  
  const randomIndex = Math.floor(Math.random() * ids.length);
  return getNarratorById(ids[randomIndex]);
}

function getNarratorById(id) {
  return narratorsById.get(id).src || null;
}

// Narrators "database"

// BEGIN GENERATED NARRATORS
const NARRATORS = [
  {
    id: "Book",
    tags: ["Book", "object", "classic"],
    src: "\n<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg id=\"narrator-svg\" xmlns=\"http://www.w3.org/2000/svg\" version=\"1.1\" xmlns:i=\"http://ns.adobe.com/AdobeIllustrator/10.0/\" xmlns:inkscape=\"http://www.inkscape.org/namespaces/inkscape\" xmlns:sodipodi=\"http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd\" xmlns:svg=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 352.34 392.17\">\n  <!-- Generator: Adobe Illustrator 30.1.0, SVG Export Plug-In . SVG Version: 2.1.1 Build 136)  -->\n  <defs>\n    <style>\n      .st0 {\n        fill: #fff;\n      }\n\n      .st1 {\n        fill: #c3555d;\n      }\n\n      .st2 {\n        fill: #ffce18;\n      }\n\n      .st3 {\n        fill: #030202;\n      }\n    </style>\n  </defs>\n  <g id=\"head\">\n    <path\n       d=\"M 307.5894,57.043839 V 323.37922 l -72.54134,0.0942 -145.350245,-0.0211 c -4.173964,-0.98417 -11.398132,-3.16192 -13.998833,-5.72707 -2.183303,-2.15681 -4.68768,-3.81108 -6.432183,-6.4495 -2.461568,-3.73778 -5.929169,-8.83668 -5.929169,-13.84132 l -0.07492,-260.440706 1.369917,-4.2194 c 0.963222,-2.963008 3.992021,-4.837134 5.993383,-7.13006 1.51975,-1.748486 3.178635,-2.596555 5.329829,-3.444622 1.102355,-0.429268 2.611404,-1.738018 4.184667,-1.738018 l 35.029174,-0.115169 h 40.73361 c 0,0 135.12941,0.157051 135.12941,0.157051 3.11441,0 6.93518,3.622611 6.94587,6.323867 l 0.14985,29.179839 C 289.69488,51.735499 286.7196,40.34416 287.13699,31.779717 L 92.437646,31.82159 c -6.678339,0 -11.451641,6.177288 -11.569368,11.925308 -0.128431,6.240108 4.430821,12.501157 11.173379,12.543036 l 24.958143,0.188459 40.145,-0.04187 140.60903,0.08376 9.81416,0.502558 z\"\n       id=\"background1\"\n       style=\"fill:#ffffff;fill-opacity:1;stroke-width:1.05854;stroke-opacity:0.5;opacity:0.5\" />\n    <path class=\"st0\" d=\"M291.47,61.21l-.35.5-131.38-.08-37.51.04-23.32-.18c-6.3-.05-10.56-6.02-10.44-11.98.11-5.48,4.57-11.39,10.81-11.39l181.92-.04c-.39,8.18,2.39,19.06,10.27,23.14Z\"/>\n    <path class=\"st1\" d=\"M300.3,62.2v254.38l-67.78.09-135.81-.02c-3.9-.94-10.65-3.02-13.08-5.47-2.04-2.06-4.38-3.64-6.01-6.16-2.3-3.57-5.54-8.44-5.54-13.22l-.07-248.75,1.28-4.03c.9-2.83,3.73-4.62,5.6-6.81,1.42-1.67,2.97-2.48,4.98-3.29,1.03-.41,2.44-1.66,3.91-1.66l32.73-.11h38.06s126.26.15,126.26.15c2.91,0,6.48,3.46,6.49,6.04l.14,27.87c-7.88-4.08-10.66-14.96-10.27-23.14l-181.92.04c-6.24,0-10.7,5.9-10.81,11.39-.12,5.96,4.14,11.94,10.44,11.98l23.32.18,37.51-.04,131.38.08,9.17.48Z\"/>\n    <path class=\"st2\" d=\"M227.85,184c-4.41,1.23-6.7,1.35-7.65.41-1.33-1.33-.62-4.29,1.27-5.3,1.07-.57,3.54-1.04,5.5-1.04,3.15,0,3.57-.29,3.57-2.54,0-1.39-.81-3.76-1.79-5.25-8.7-13.15-12.15-23.35-8.83-26.12,2.24-1.86,4.61.24,4.61,4.09,0,3.38,2.52,9.28,7.51,17.54,5.83,9.66,4.42,15.83-4.18,18.21h0Z\"/>\n    <path class=\"st2\" d=\"M160.7,69.51l-.06,58.84-18.47-18.4-18.91,18.54-.83-56.89c-.02-1.34-.32-2.67-.87-3.89l-4.93-10.82,39.95.15c3.78,8.17,4.12,12.46,4.12,12.46Z\"/>\n  </g>\n  <g>\n    <g id=\"emotion-neutral-mouth\" class=\"emotion-layer\">\n      <path class=\"st2\" d=\"M244.08,206.92l-1.08-.08c-.44.3-.94.63-1.28,1.09-2.16,3-6.54,5.02-10.88,6.36-7.3,2.27-15.62.8-21.11-3.69-.05-.03-.08-.06-.13-.09-3.32-2.74-5.46-4.96-6.43-6.69h.31c-.42-1.49.34-2.5,2.28-3.02,1.86-.5,16.59,1.33,24.43,1.33.36,0,.72,0,1.05-.02,13.92-.36,16-.11,12.84,4.8h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-smile-mouth\" class=\"emotion-layer\">\n      <path class=\"st2\" d=\"M247.03,205.8l-1.22-.09c-.5.34-1.06.71-1.45,1.24-2.45,3.4-6.67,6.88-11.59,8.4-8.27,2.57-18.44-.29-24.66-5.37-.05-.04-.09-.07-.14-.11-3.76-3.1-6.18-5.62-7.28-7.58h.35c-.48-1.68.39-2.84,2.59-3.42,2.11-.57,18.8,1.51,27.68,1.51.41,0,.81,0,1.19-.02,15.77-.41,18.13-.12,14.55,5.44h0Z\"/>\n      <path class=\"st0\" d=\"M238.08,209.06c2.39-2.41,4.34-5.07,4.34-5.92s-5.28-1.36-11.75-1.15-15.61.5-18.98-.43c-8.17-2.23-7,1.26,1.2,7.16,8.19,5.9,19.51,6.04,25.18.34h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-eye\" class=\"emotion-layer\">\n      <path class=\"st0\" d=\"M249.85,143.51c-3.12-3.12-3.81-3.08-7.75.44-4.19,3.74-4.56,9.6-.84,13.55,3.02,3.21,5.47,3.24,8.6.1,1.9-1.89,2.46-3.5,2.46-7.05s-.56-5.15-2.46-7.04h-.01Z\"/>\n      <path class=\"st3\" d=\"M245.81,158.05c-1.34,0-3.08-.98-3.95-2.22-2.14-3.06-1.94-7.01.52-10.14,2.48-3.15,4.25-3.32,6.93-.64,3.97,3.98,1.55,13-3.49,13h-.01Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-eye\" class=\"emotion-layer\">\n      <path class=\"st0\" d=\"M195.41,145.98c-3.46-5.44-7.33-5.81-10.28-.97-2.43,3.98-2.5,6.62-.3,11.22,1.49,3.13,2.12,3.53,5.48,3.53,3.18,0,4.03-.47,5.31-2.95,2-3.86,1.93-7.48-.2-10.83h0Z\"/>\n      <path class=\"st3\" d=\"M194.74,155.19c-1.79,4.28-5.54,4.91-8.04,1.35-3.19-4.56-1.39-12.78,2.82-12.78,4.76,0,7.49,5.99,5.22,11.43Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-eyebrow\" class=\"emotion-layer animation-eyebrow\">\n      <path class=\"st2\" d=\"M261,129.44c.09.42-.29,1.13-1.25,1.89-1.28,1.02-21.27,1.52-24.65.62-4.81-1.28-2.56-8.1,3.62-11.07,6.08-2.9,18.28-1.72,21.42,2.1.92,1.12,1.83,5.26.85,6.46h.01Z\"/>\n      <path class=\"st3\" d=\"M261.01,126.38c0,1.24-.89,2.79-1.99,3.45-1.97,1.19-21.02,1.55-23.47.44-2.36-1.06-1.33-4.83,2.05-7.55,6.29-5.06,23.41-2.39,23.41,3.66h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-eyebrow\" class=\"emotion-layer animation-eyebrow\">\n      <path class=\"st2\" d=\"M207.38,129.06c-.73-2.88-7.04-6.51-11.3-6.48-4.94.03-14.17,3.52-17.78,6.72-3.29,2.91-4.6,6.86-2.85,8.61,1.19,1.18,5.76.69,8.84-.94,2.31-1.23,4.66-1.46,10.22-1.01,10.63.86,14.32-1.12,12.87-6.89h0Z\"/>\n      <path class=\"st3\" d=\"M205.61,132.91c-.75,1.34-2.69,1.65-10.62,1.68-6.52.02-10.52.5-12.2,1.47-2.72,1.56-5.28,1.89-6.34.84-1.58-1.59-.41-4.43,2.86-6.92,1.94-1.48,6.15-2.88,8.48-3.83,9.67-3.96,21.34.47,17.82,6.76h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-lower-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M239.05,150.59c-.17,2.45.67,4.92,2.54,6.91,3.02,3.21,5.47,3.24,8.6.1,1.9-1.89,2.46-3.5,2.46-7.05\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 239.4287,150.96238 11.92386,0.0216\"\n         id=\"path20\" />\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-upper-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M252.65,150.55c0-3.55-.56-5.15-2.46-7.04h-.01c-3.12-3.12-3.81-3.08-7.75.44-2.08,1.85-3.22,4.23-3.38,6.64\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 239.44867,150.34339 11.92386,0.0216\"\n         id=\"path18-lashes\" />\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-lower-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M195.85,156.81c-1.28,2.48-2.13,2.95-5.31,2.95-3.36,0-3.99-.4-5.48-3.53-1.04-2.16-1.57-3.9-1.59-5.54h13.8c.15,1.97-.33,4.01-1.42,6.12Z\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 183.91896,150.93899 11.92386,0.0216\"\n         id=\"path20-4\" />\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-upper-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M197.21,150.69h-13.8c-.02-1.84.6-3.57,1.89-5.68,2.95-4.84,6.82-4.47,10.28.97h.01c.96,1.52,1.51,3.09,1.62,4.71h0Z\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 183.9595,150.4033 11.92386,0.0216\"\n         id=\"path20-1\" />\n    </g>\n  </g>\n\n</svg>\n",
  },
  {
    id: "Globe",
    tags: ["Globe", "object", "classic"],
    src: "\n<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<svg id=\"narrator-svg\" xmlns=\"http://www.w3.org/2000/svg\" version=\"1.1\" xmlns:i=\"http://ns.adobe.com/AdobeIllustrator/10.0/\" xmlns:inkscape=\"http://www.inkscape.org/namespaces/inkscape\" xmlns:sodipodi=\"http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd\" xmlns:svg=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 352.34 392.17\">\n  <!-- Generator: Adobe Illustrator 30.1.0, SVG Export Plug-In . SVG Version: 2.1.1 Build 136)  -->\n  <defs>\n    <style>\n      .st0, .st1 {\n        isolation: isolate;\n      }\n\n      .st0, .st2 {\n        fill: #1abbab;\n      }\n\n      .st3 {\n        fill: #7d7d7d;\n      }\n\n      .st4 {\n        fill: #fff;\n      }\n\n      .st5 {\n        fill: #9b9b9b;\n      }\n\n      .st6, .st7 {\n        fill: none;\n      }\n\n      .st8 {\n        display: none;\n      }\n\n      .st1 {\n        fill: #74bff1;\n      }\n\n      .st9 {\n        fill: #a3a3a3;\n      }\n\n      .st10 {\n        fill: #aaa;\n      }\n\n      .st7 {\n        stroke: #7d7d7d;\n        stroke-linecap: round;\n        stroke-linejoin: round;\n        stroke-width: 16px;\n      }\n\n      .st11 {\n        fill: #030202;\n      }\n    </style>\n  </defs>\n  <g id=\"head\">\n    <g id=\"stand\">\n      <path\n         d=\"m 189.18536,298.53166 h -0.043 c 0,0 0.043,-2.33615 0.043,-2.33615 v -40.05349 c 0,-2.32448 -3.54923,-4.19341 -7.82983,-4.11165 l -13.8958,0.2453 c -4.08701,0.0701 -7.3351,1.89229 -7.3351,4.11164 v 51.81606 c 0,1.34329 1.18308,2.60482 3.20508,3.37575 v 0 c 0,0 1.26911,0.4906 1.26911,0.4906 1.26913,0.47891 2.79637,0.74756 4.34513,0.74756 h 11.98137 c 1.87142,0 3.69981,-0.37379 5.0765,-1.06295 l 0.66681,-0.32706 c 1.59178,-0.78262 2.49522,-1.89229 2.49522,-3.0487 v -8.48025 0 -0.52565 0 -0.81765 z\"\n         id=\"background3\"\n         style=\"fill:#ffffff;fill-opacity:1;stroke-width:1.58512;stroke-opacity:0.5;opacity:0.5\" />\n      <path\n         d=\"m 211.37424,17.59404 c 37.03,14.68 67.08576,46.78596 76.78576,84.32596 0.47,1.36 1.09,4.16 1.69,7.5 0.04,0.23 0.09,0.46 0.13,0.7 0.32,1.71 0.61,3.44 0.84,5.17 0.03,0.25 0.07,0.51 0.11,0.76 0.04,0.28 0.08,0.56 0.12,0.83 0.44,3.09 0.79,6.12 0.96,8.56 0.32,4.62 0.4,8.59 0.22,12.63 l -0.15,-5.46 c 0,-0.16 0,-0.31 -0.02,-0.47 0.03,7.69 -0.66,15.5 -2.13,23.34 -9.23,49.29 -46.58,86.21 -92.34,97.27 -0.82,0.2 -1.63,0.39 -2.45,0.57 -12.06,2.66 -24.68,3.52 -37.5,2.35 l -0.93,-0.09 c -3.56,-0.35 -7.14,-0.86 -10.73,-1.53 -1,-0.19 -1.99,-0.38 -2.98,-0.6 l -0.96,-0.21 h -0.01 c -15.99,-3.53 -30.6,-10.05 -43.35,-18.86 -0.19,-0.13 -0.39,-0.26 -0.58,-0.4 -2.44,-1.69 -4.81,-3.45 -7.09,-5.27 -0.2,-0.17 -0.41,-0.33 -0.62,-0.5 -0.4,-0.33 -0.8,-0.66 -1.2,-1 -2.28,-1.91 -7.385762,-8.26365 -9.505762,-10.33365\"\n         id=\"background2\"\n         style=\"stroke:#ffffff;stroke-width:32;stroke-dasharray:none;stroke-linecap:round;stroke-opacity:0.5;opacity:0.5\" />\n      <path class=\"st10\" d=\"M216.78,312.25v-11.35s-.11.79-.11.79l-3.65,3.07c-4.21,2.06-10.73,3.45-21.91,4.63l-8.49.9-9.09-.07c-5-.04-12.74-.45-17.2-.91h0c-13.78-1.43-23.16-4.23-24.58-7.23l-.21,4.85v11.87c.08,1.73.02,3.75,0,4.44-.02,1.57.58,2.34,5.32,4.64l3.76,1.83,5.96,1.22c3.27.67,8.75,1.53,12.16,1.91l6.21.69,13.53-.28,13.53-.29,7.78-1.59,7.78-1.59,4.76-2.37,4.76-2.36.18-5.18.18-5.16h-.68v-.31h0v-1.21l-.04-.05.04-.88Z\"/>\n      <path class=\"st3\" d=\"M141.07,192.61v-.05s5-8.01,5-8.01l44.43-71.59,41.31-66.56c4.98-8.02,7.57-15.31,5.71-16.1l-6.01-2.56c-1.77-.75-6.94,4.73-11.7,12.39l-110.92,178.71c-2.87,4.63-5.09,9.27-5.94,12.42h0s-.53,1.98-.53,1.98c-.53,1.98-.49,3.25.12,3.63l4.74,2.94c.74.46,2.27-.4,4.29-2.42l.95-.96c2.3-2.3,5.03-5.9,7.52-9.91l18.16-29.26h0s1.13-1.82,1.13-1.82h0s1.75-2.82,1.75-2.82Z\"/>\n      <path class=\"st5\" d=\"M217.1,325.04l-4.76,2.36-4.76,2.37-7.78,1.59-7.78,1.59-13.53.29-13.53.28-6.21-.69c-3.41-.38-8.89-1.24-12.16-1.91l-5.96-1.22-3.76-1.83c-4.73-2.3-5.34-3.07-5.32-4.64.01-.69,0-8.71,0-8.71h0s-4.86,1.28-4.86,1.28c-15.11,3.93-30.01,11.65-42.03,21.29-.13.11-.26.21-.39.32-.21.17-.42.34-.63.52-7.2,6.01-13.4,12.78-18.02,19.89-.26.41-.52.82-.76,1.23l-.08.14c-.07.31-.04.57.09.8l1.35.69,2.76,1.26c13.5,6.15,32.53,11.51,52.65,15.07.4.07.8.14,1.19.21.46.08.92.16,1.38.24.59.1,1.18.2,1.77.29.49.08.99.16,1.49.24.54.09,1.08.17,1.63.25,1.54.24,3.08.46,4.62.68.18.02.35.05.53.07,6.77.92,13.55,1.63,20.19,2.08h0c3.55.24,7.14.4,10.75.5l12.13-.1,9.34-.08c13.19-.58,26.41-2,39.11-4.17,6.67-1.21,13.41-2.62,19.82-4.11,11.78-2.9,22.76-6.48,32.4-10.66,2.16-.97,3.94-1.84,4.4-2.19l-.13-1.2c-.09-.78-4.52-7.07-5.84-8.85-1.55-2.08-4.99-5.66-9.04-9.45-2.18-1.92-4.48-3.82-6.84-5.64-.08-.06-.16-.13-.25-.19-3.23-2.49-6.56-4.82-9.84-6.87-5-2.92-10.55-5.64-16.16-7.94-2.43-.95-4.97-1.9-7.32-2.73-1.68-.56-3.35-1.08-4.99-1.54l-4.06-1.14s-.01,0-.02,0h-.42l-.18,5.16-.18,5.18Z\"/>\n      <path class=\"st9\" d=\"M156.33,309.32h0c4.46.47,12.2.87,17.2.91l9.09.07,8.49-.9c11.18-1.18,17.7-2.57,21.91-4.63l3.65-3.07.11-.79v-.53s-.8-.63-.8-.63l-2.03-1.29-1.6-1.01c-1.16-.53-2.52-1.03-4.09-1.5l-2.66-.64c-2.99-.71-9.87-1.78-15.3-2.36l-7.47-.81-2.41-.23v8.19l-2.29,2.07h-7.46l-1.39-.98-1.39-.98v-46s12.53-.41,12.53-.41v-.22l-3.43.11c-1.34.12-3.17.2-4.8.2h-1.68l-2.63.08v38.02l-5.8.44s-.08,0-.11,0l-2.39.21c-7.44.66-13.71,1.72-18.33,3.04-1.84.54-3.35,1.1-4.59,1.63l-2.96,1.52s0,0,0,0l-1.24,1s-.01.02-.02.03l-.65.93-.05,1.27c1.42,3,10.81,5.8,24.58,7.23Z\"/>\n      <path class=\"st7\" d=\"M214.29,18.08c37.03,14.68,64.17,46.3,73.87,83.84.47,1.36,1.09,4.16,1.69,7.5.04.23.09.46.13.7.32,1.71.61,3.44.84,5.17.03.25.07.51.11.76.04.28.08.56.12.83.44,3.09.79,6.12.96,8.56.32,4.62.4,8.59.22,12.63l-.15-5.46c0-.16,0-.31-.02-.47.03,7.69-.66,15.5-2.13,23.34-9.23,49.29-46.58,86.21-92.34,97.27-.82.2-1.63.39-2.45.57-12.06,2.66-24.68,3.52-37.5,2.35-.31-.03-.62-.06-.93-.09-3.56-.35-7.14-.86-10.73-1.53-1-.19-1.99-.38-2.98-.6-.32-.07-.64-.14-.96-.21h-.01c-15.99-3.53-30.6-10.05-43.35-18.86-.19-.13-.39-.26-.58-.4-2.44-1.69-4.81-3.45-7.09-5.27-.2-.17-.41-.33-.62-.5-.4-.33-.8-.66-1.2-1-2.28-1.91-4.47-3.89-6.59-5.96\"/>\n      <path class=\"st3\" d=\"M181.41,291.84h-.02s.02-2,.02-2v-34.29c0-1.99-1.65-3.59-3.64-3.52l-6.46.21c-1.9.06-3.41,1.62-3.41,3.52v44.36c0,1.15.55,2.23,1.49,2.89h0s.59.42.59.42c.59.41,1.3.64,2.02.64h5.57c.87,0,1.72-.32,2.36-.91l.31-.28c.74-.67,1.16-1.62,1.16-2.61v-7.26h0v-.45h0v-.7Z\"/>\n    </g>\n    <g>\n      <path\n         d=\"m 52.32744,156.69227 c 9.499716,46.12234 45.407996,80.20109 88.88789,89.89184 0.7799,0.18265 1.54898,0.34379 2.32889,0.4942 11.46034,2.30988 23.41892,2.92228 35.52916,1.63304 0.29246,-0.0322 0.58493,-0.0645 0.87741,-0.0966 3.36876,-0.38676 6.74837,-0.9132 10.12795,-1.60079 0.9424,-0.19338 1.87396,-0.38678 2.81634,-0.60165 0.30332,-0.0645 0.6066,-0.13966 0.9099,-0.21487 v 0 c 15.07823,-3.55614 28.80245,-9.89487 40.73939,-18.36085 0.18414,-0.1289 0.36829,-0.25783 0.5416,-0.38675 2.28556,-1.62229 4.4953,-3.30904 6.62921,-5.04951 0.19499,-0.16116 0.38996,-0.31156 0.58493,-0.48346 0.37913,-0.31157 0.74741,-0.63387 1.12654,-0.95618 10.82122,-9.29323 19.74685,-20.55254 26.4194,-33.12257 0.12998,-0.24711 0.25996,-0.49422 0.38995,-0.74132 0.15164,-0.30082 0.31415,-0.60163 0.46579,-0.90245 0.24913,-0.47272 0.47661,-0.94545 0.71491,-1.41816 0.1733,-0.35455 0.34663,-0.71982 0.53076,-1.07437 7.10584,-14.62206 11.14619,-30.79119 11.51447,-47.56198 0,-0.12893 0.0109,-0.25786 0.0217,-0.37603 l 0.33581,-7.06931 -0.95323,-8.65935 -0.19496,-1.82641 -0.9749,-4.83463 v -0.0644 c -0.19497,-0.97766 -0.37911,-1.95534 -0.58494,-2.93301 -0.12998,-0.65536 -0.27079,-1.31072 -0.42244,-1.95533 l -0.97489,-4.85613 c -0.8124,-2.78259 -1.73312,-5.532957 -2.77301,-8.272577 -0.0109,-0.03223 -0.0217,-0.06446 -0.0326,-0.08594 C 257.94161,41.32732 201.2791,8.3121851 143.36008,20.044214 97.518795,29.3267 63.484462,64.093044 53.194004,106.41215 c -0.42245,1.27849 -0.964055,3.92143 -1.483992,7.06931 -0.04333,0.21486 -0.07582,0.42973 -0.108322,0.65534 -0.281634,1.61156 -0.519937,3.23385 -0.714916,4.86687 -0.03249,0.23637 -0.065,0.47271 -0.08666,0.71983 -0.03251,0.25783 -0.065,0.52642 -0.09749,0.78429 -0.36829,2.90076 -0.649922,5.75857 -0.779909,8.04696 -0.227473,4.34042 -0.249137,8.06845 -0.01084,11.85022 l 0.05416,-5.12472 c 0,-0.15041 0,-0.29008 0,-0.44048 0.09749,7.21971 0.866564,14.5361 2.383053,21.874 z\"\n         id=\"background1\"\n         style=\"fill:#ffffff;fill-opacity:1;stroke-width:1.07879;stroke-opacity:0.5;opacity:0.5\" />\n      <path class=\"st1\" d=\"M62.82,154.36c8.77,42.93,41.92,74.65,82.06,83.67.72.17,1.43.32,2.15.46,10.58,2.15,21.62,2.72,32.8,1.52.27-.03.54-.06.81-.09,3.11-.36,6.23-.85,9.35-1.49.87-.18,1.73-.36,2.6-.56.28-.06.56-.13.84-.2h0c13.92-3.31,26.59-9.21,37.61-17.09.17-.12.34-.24.5-.36,2.11-1.51,4.15-3.08,6.12-4.7.18-.15.36-.29.54-.45.35-.29.69-.59,1.04-.89,9.99-8.65,18.23-19.13,24.39-30.83.12-.23.24-.46.36-.69.14-.28.29-.56.43-.84.23-.44.44-.88.66-1.32.16-.33.32-.67.49-1,6.56-13.61,10.29-28.66,10.63-44.27,0-.12.01-.24.02-.35l.31-6.58-.88-8.06-.18-1.7-.9-4.5v-.06c-.18-.91-.35-1.82-.54-2.73-.12-.61-.25-1.22-.39-1.82l-.9-4.52c-.75-2.59-1.6-5.15-2.56-7.7-.01-.03-.02-.06-.03-.08-17.51-50.15-69.82-80.88-123.29-69.96-42.32,8.64-73.74,41-83.24,80.39-.39,1.19-.89,3.65-1.37,6.58-.04.2-.07.4-.1.61-.26,1.5-.48,3.01-.66,4.53-.03.22-.06.44-.08.67-.03.24-.06.49-.09.73-.34,2.7-.6,5.36-.72,7.49-.21,4.04-.23,7.51-.01,11.03l.05-4.77c0-.14,0-.27,0-.41.09,6.72.8,13.53,2.2,20.36Z\"/>\n      <g>\n        <path class=\"st0\" d=\"M127.01,232.78c-6.97-3.24-14.55-7.49-21.23-12.03-1.12-.85-2.23-1.72-3.33-2.62-2.81-2.09-5.39-4.18-7.45-6.09l-.9-.83c-2.53-2.41-5.81-5.76-5.81-5.76-1.32-1.45-2.6-2.94-3.85-4.46-.34-.42-.68-.84-1.02-1.27-.32-.4-.63-.81-.95-1.22-5.58-7.24-10.34-15.25-14.1-23.91l-1.57-3.61-1.08-2.68-1.28-5.11-.08-.33-.12-.5.21,1.04-1.1-4.46-.83-3.36-.78-4.48-1.1-6.31-.02-.29-.04-.19-.14-.66-.04-.22c-.17-1.46-.3-2.88-.39-4.29l.05-4.77c.06-5.69.45-11.29,1.1-16.18.01-.07.02-.15.03-.22.01-.12.03-.24.04-.36.02-.19.05-.38.07-.57.02-.19.04-.38.07-.57.05-.37.1-.74.15-1.09.22-1.63.48-3.1.75-4.34.06-.26,1.1-3.2,1.24-3.55.1-.04.2-.07.3-.11.42.07.86.08,1.32.02.3.1.61.18.94.22l2.24.95c2.48,1.06,6,2.81,7.82,3.9,1.03.61,1.77,1.05,2.4,1.34.08.04.15.07.22.11.55.32,1.19.43,1.82.3l2.33-.48c.44-.09.93-.17,1.45-.23.09,0,.19-.02.28-.03,1.42-.15,5.3-.04,5.3-.04.16-.02.32-.02.48-.02.24.01.49.03.73.05.79.05,1.33-.02,1.33-.02,1.8.16,3.49.43,4.8.79l2.12.59c.34.1.69.12,1.04.07l3.49-.47c2.08-.28,5.08-.05,5.14-.04l.08.03c1.38.42,3.2,1.3,6.64,2.95,14.54,6.96,27.25,19.68,33.12,33.15l1.11,3.43.04.2.68,3.42.8,4c.05.23.06.47.04.7l-.25,3.46-.09,1.25c-.01.13-.03.25-.05.37-.34,1.55-.96,3.58-1.65,5.35-.16.42-.33.82-.49,1.2l-1.84,4.2.21-.17.03-.03-.07.15c-.17.35-.42.66-.72.9l-3.63,2.87-2.53,2.01-1.25.99.22-.38-.17.13-.2.37-.16.13-.26.61c-.03.08-.07.16-.12.24l-.61,1.12c-1,1.84-1.76,3.85-2.22,5.82,0,0,0,0,0,.01-.03.12-.06.25-.09.37l-.74,3.1c-.09.36-.09.74-.02,1.11l.38,1.9.1.49v.03s.07,1.07.07,1.07l.23.4.67,1.15s.05.08.07.11c.31.47,2.53,3.86,4.62,7.44l4.08,7c.14.24.24.51.3.78l1,4.86,1.01,4.94c.05.22.06.45.05.68l-.25,4.17c-.07,1.04-.81,4.85-.94,5.47,0,.05-.03.1-.04.13-.06.03-.12.05-.2.07l-1.08-.09s-.03,0-.04,0c-.06,0-.13-.02-.2-.02-.25-.02-.5-.04-.76-.07,0,0,0,0,0,0-.49-.1-1.08-.24-1.77-.41.65.17,1.2.3,1.68.4-1.16-.13-2.34-.31-3.53-.53l-4.82-1.51c-2.32-.73-5.53-1.91-8.54-3.13Z\"/>\n        <path class=\"st0\" d=\"M273.99,113.93c-.17-.91-.34-1.82-.52-2.73-.12-.61-.25-1.22-.39-1.82l-.9-4.52c-.75-2.59-1.6-5.15-2.56-7.7-.01-.03-.02-.06-.03-.08-2.22-6.35-9.75-20.09-9.86-20.76-9.09-14.8-21.55-27.03-36.12-35.84-.27.81-.5,1.57-.64,2.13-.19.75-.34,1.3-.49,1.73-.02.05-.04.1-.05.15-.11.4-.36.77-.71,1.04l-1.31,1.01c-.25.19-.51.41-.78.65-.05.04-.1.09-.14.13-.73.67-2.49,2.68-2.49,2.68-.08.08-.16.15-.23.24-.11.13-.21.26-.32.39-.34.42-.63.67-.63.67-.76.97-1.42,1.93-1.87,2.74l-.71,1.3c-.11.21-.27.4-.45.56l-1.84,1.6c-1.1.95-2.39,2.56-2.41,2.6l-.03.05c-.45.86-.88,2.12-1.72,4.49-3.54,10.02-3.53,21.28,0,29.35l1.08,1.86.08.1,1.28,1.64,1.49,1.92c.1.1.2.19.31.29l1.72,1.17.62.43c.06.04.13.08.2.11.88.41,2.11.86,3.26,1.18.27.08.54.15.79.2l2.81.65-.18.04h-.03s.1.02.1.02c.24.04.5.04.76-.03l3.02-.76,2.11-.53,1.04-.26-.28-.03.14-.04.26.04.14-.03.4.1c.06.01.11.02.17.03l.8.11c1.33.19,2.61.56,3.74,1.07,0,0,0,0,0,0,.02.01,1.55.42,3.62.97,7.14,1.91,12.77,6.64,15.6,13.12l.89,2.04c.53-1.04,13.67-2.82,21.47-4.48l-.19-.95v-.06Z\"/>\n        <path class=\"st0\" d=\"M130.23,31.82s0,0,0,0l5.76-2.06-.07-.37.12-.03.05.26,13.7-3.06-.03-.14,7.63-.76c.99-.1,1.95-.19,2.88-.26.27-.02.54-.04.81-.05.89-.04,1.81-.07,2.77-.09.04,0,.09,0,.13,0,.61-.02,1.24-.04,1.88-.05.07,0,.14,0,.22,0,5.57-.13,10.32.13,14.98.78.06,0,.11.01.16.02.88.13,1.74.27,2.62.42.07.01.13.02.2.04h.05s1.1.2,1.1.2l1.6.28c.44.09.88.19,1.33.29l.76,4.54c.13.81.25,1.66.33,2.48.01.12.02.24.03.36v.02c.04.43.07.85.09,1.24.01.32.02.61.03.9v.02c0,.14,0,.28,0,.41,0,.48-.04.89-.09,1.17l-.39,2.01-.18.18-.1.1-.06.32-1.2.9-.56.55-.96.93-1.71,1.66c-.27.33-.53.66-.76.98-.01.01-.02.02-.03.04-.18.25-.33.5-.46.73l-.38.67v-.05s-.2.4-.2.4c0,0,0,0,0,0l-.12.22.12-.2.21-.37-.35,1.41-.17.68c-.1,1.19.01,2.45.34,3.78l1.01,2.48.44,1.09,1.12,2.07-.05.54.3.72-.51,3.11c-.27,1.63-.72,3.01-1.53,4.35l-.26.41c-.28.43-.4.89-.4.89l-.2.42-2.36,2.08c-.8.74-1.73,1.53-2.8,2.39h0c-2.22,1.78-3.48,2.78-5.14,3.29l-.81.21c-2.07.42-4.95.27-10.65-.02-5.16-.27-10.62-.24-12.12.06-2.14.43-6.64-.05-8.07-.15-1.13-.08-2.31-.22-3.53-.41l-2.4-.46-1.01-.19c-.43-.1-.85-.2-1.28-.3l-2.51-.63c-.4-.14-.72-.18-.72-.18l-1.57-.39-.78-.2-.1-.03-.21-.05-.98-.82-.12-.1-1.25-1.05c.23.15.47.31.71.45l-.79-.52-.07-.06c-.27-.23-.58-.5-.9-.8-.52-.49-1.1-1.05-1.66-1.63l-1.83-2.21-2.54-3.08c-.15-.3-.32-.27-.32-.27-.02-.03-.04-.07-.06-.1l-1.03-1.94-.17-.32-.19-.36.02-1.55c-.13-1.44-.19-3.37-.13-4.99.08-2.28-.07-5.28-.34-6.66l-.49-2.5-1.71-2.14-1.71-2.14c4.47-3.13,11-6.49,17.45-8.99.73-.28,1.46-.56,2.19-.82Z\"/>\n        <g>\n          <path class=\"st6\" d=\"M267.98,174.39c-.05.21-.11.42-.17.64.14-.48.26-.92.35-1.33-.06.21-.12.44-.18.69Z\"/>\n          <path class=\"st0\" d=\"M267.98,174.39c.06-.25.12-.48.18-.69-.09.4-.21.85-.35,1.33.06-.21.12-.42.17-.64Z\"/>\n          <path class=\"st0\" d=\"M268.53,171.65c-.04-.32-.31-.74-.31-.74-.49-.63-1.54-1.18-3.42-2.19-7.51-4.05-11.07-8.88-19.5-8.12,0,0-3.1.29-3.81.38l-3.66-.11c-.28.06-6,2.23-7.33,4.37-1.77,2.86-1.03,9.65-1.39,12.84l-.1,4.02c-.02.75.5,1.4,1.29,1.61.67.28,1.29.61,1.88,1.01l1.16,1.03,1.71,1.52.25.23.03.07.27.29s.86,1.07,1.16,2.16l.19.37v.04s-.02.28-.02.28l-.07.65c.02.2-1.08,4.32-1.08,4.32-.58,2.27-1.15,5.13-1.26,6.37l-.21,2.26.09.25.84,2.28c.03.08.06.16.09.24.35.94.77,2.04,1.09,2.84.03.08.06.15.09.21.43,1.01.79,1.72.93,1.8l.63,2.92c.26-.22.52-.44.77-.67,9.99-8.65,18.23-19.13,24.39-30.83.12-.23.24-.46.36-.69.14-.28.29-.56.43-.84.23-.44.44-.88.66-1.32.16-.33.32-.67.49-1,1.22-2.54,2.35-5.13,3.37-7.76,0-.03,0-.06,0-.1h0Z\"/>\n        </g>\n      </g>\n      <path class=\"st2\" d=\"M214.23,173.28c-4.41,1.23-6.7,1.35-7.65.41-1.33-1.33-.62-4.29,1.27-5.3,1.07-.57,3.54-1.04,5.5-1.04,3.15,0,3.57-.29,3.57-2.54,0-1.39-.81-3.76-1.79-5.25-8.7-13.15-12.15-23.35-8.83-26.12,2.24-1.86,4.61.24,4.61,4.09,0,3.38,2.52,9.28,7.51,17.54,5.83,9.66,4.42,15.83-4.18,18.21h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-neutral-mouth\" class=\"emotion-layer\">\n      <path id=\"neutral_mouth\" class=\"st0\" d=\"M215.78,192.67l-.71-.05c-.29.2-.62.41-.85.72-1.43,1.98-4.32,3.32-7.19,4.2-4.82,1.5-10.32.53-13.94-2.44-.03-.02-.05-.04-.08-.06-2.19-1.81-3.6-3.27-4.24-4.42h.21c-.28-.98.23-1.65,1.51-1.99,1.23-.33,10.96.88,16.13.88.24,0,.48,0,.69-.01,9.19-.24,10.57-.07,8.48,3.17h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-smile-mouth\" class=\"emotion-layer\">\n      <path id=\"neutral_mouth1\" class=\"st0\" d=\"M220.53,190.92l-.96-.07c-.39.26-.83.56-1.14.97-1.92,2.67-5.6,4.83-9.47,6.03-6.5,2.02-14.11.34-18.99-3.65-.04-.03-.07-.06-.11-.08-2.95-2.43-4.85-4.41-5.72-5.95h.28c-.38-1.32.31-2.23,2.03-2.68,1.66-.45,14.76,1.18,21.73,1.18.32,0,.64,0,.93-.01,12.38-.32,14.23-.1,11.42,4.27h0Z\"/>\n      <path class=\"st4\" d=\"M213.5,194.3c1.88-1.89,3.41-3.98,3.41-4.65s-4.14-1.07-9.22-.9-12.25.39-14.9-.33c-6.41-1.75-5.49.99.95,5.62,6.43,4.63,15.31,4.74,19.77.26h0Z\"/>\n      <path class=\"st1\" d=\"M211.33,182.11c-9.17.28-28.82-2.66-31.2-1.91-5.33,1.7-3.45,6.93,5.7,15.87,2.82,2.77,8.64,5.17,12.82,6.66,3.42,1.21,7.12,1.34,10.61.32,5.05-1.46,12.14-4.53,15.9-10.75,6.19-10.27,5.48-10.79-13.83-10.21h-.01ZM204.39,199c-6.78,0-15.23-5.52-17.86-10.42-.47-.87.28-1.91,1.27-1.81,6.44.67,16.29,1.1,20.35,1.1,8.22,0,9.47.33,9.47,2.52,0,3.77-7.43,8.61-13.23,8.61Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-eye\" class=\"emotion-layer\">\n      <path class=\"st0\" d=\"M232.24,132.79c-3.12-3.12-3.81-3.08-7.75.44-4.19,3.74-4.56,9.6-.84,13.55,3.02,3.21,5.47,3.24,8.6.1,1.9-1.89,2.46-3.5,2.46-7.05s-.56-5.15-2.46-7.04h-.01Z\"/>\n      <path class=\"st11\" d=\"M228.2,147.33c-1.34,0-3.08-.98-3.95-2.22-2.14-3.06-1.94-7.01.52-10.14,2.48-3.15,4.25-3.32,6.93-.64,3.97,3.98,1.55,13-3.49,13h-.01Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-eye\" class=\"emotion-layer\">\n      <path class=\"st0\" d=\"M177.8,135.26c-3.46-5.44-7.33-5.81-10.28-.97-2.43,3.98-2.5,6.62-.3,11.22,1.49,3.13,2.12,3.53,5.48,3.53,3.18,0,4.03-.47,5.31-2.95,2-3.86,1.93-7.48-.2-10.83h0Z\"/>\n      <path class=\"st11\" d=\"M177.13,144.47c-1.79,4.28-5.54,4.91-8.04,1.35-3.19-4.56-1.39-12.78,2.82-12.78,4.76,0,7.49,5.99,5.22,11.43Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-eyebrow\" class=\"emotion-layer animation-eyebrow\">\n      <path class=\"st0\" d=\"M243.39,118.72c.09.42-.29,1.13-1.25,1.89-1.28,1.02-21.27,1.52-24.65.62-4.81-1.28-2.56-8.1,3.62-11.07,6.08-2.9,18.28-1.72,21.42,2.1.92,1.12,1.83,5.26.85,6.46h.01Z\"/>\n      <path class=\"st11\" d=\"M243.4,115.66c0,1.24-.89,2.79-1.99,3.45-1.97,1.19-21.02,1.55-23.47.44-2.36-1.06-1.33-4.83,2.05-7.55,6.29-5.06,23.41-2.39,23.41,3.66h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-eyebrow\" class=\"emotion-layer animation-eyebrow\">\n      <path class=\"st0\" d=\"M189.77,118.34c-.73-2.88-7.04-6.51-11.3-6.48-4.94.03-14.17,3.52-17.78,6.72-3.29,2.91-4.6,6.86-2.85,8.61,1.19,1.18,5.76.69,8.84-.94,2.31-1.23,4.66-1.46,10.22-1.01,10.63.86,14.32-1.12,12.87-6.89h0Z\"/>\n      <path class=\"st11\" d=\"M188,122.19c-.75,1.34-2.69,1.65-10.62,1.68-6.52.02-10.52.5-12.2,1.47-2.72,1.56-5.28,1.89-6.34.84-1.58-1.59-.41-4.43,2.86-6.92,1.94-1.48,6.15-2.88,8.48-3.83,9.67-3.96,21.34.47,17.82,6.76h0Z\"/>\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-lower-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M221.44,139.87c-.17,2.45.67,4.92,2.54,6.91,3.02,3.21,5.47,3.24,8.6.1,1.9-1.89,2.46-3.5,2.46-7.05\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 222.33532,140.26771 11.92386,0.0216\"\n         id=\"path20-2\" />\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-left-upper-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M235.04,139.83c0-3.55-.56-5.15-2.46-7.04h-.01c-3.12-3.12-3.81-3.08-7.75.44-2.08,1.85-3.22,4.23-3.38,6.64\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 222.32343,139.64717 11.92386,0.0216\"\n         id=\"path20-4\" />\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-lower-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M178.24,146.09c-1.28,2.48-2.13,2.95-5.31,2.95-3.36,0-3.99-.4-5.48-3.53-1.04-2.16-1.57-3.9-1.59-5.54h13.8c.15,1.97-.33,4.01-1.42,6.12Z\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 167.62304,140.26982 11.92386,0.0216\"\n         id=\"path20-7\" />\n    </g>\n  </g>\n  <g>\n    <g id=\"emotion-right-upper-eyelid\" class=\"emotion-layer\">\n      <path class=\"st1\" d=\"M179.6,139.97h-13.8c-.02-1.84.6-3.57,1.89-5.68,2.95-4.84,6.82-4.47,10.28.97h.01c.96,1.52,1.51,3.09,1.62,4.71h0Z\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 167.59111,139.66716 11.92386,0.0216\"\n         id=\"path20-1\" />\n    </g>\n  </g>\n\n</svg>\n",
  },
  {
    id: "Alice",
    tags: ["Alice", "human", "classic", "female"],
    src: "\n<svg id=\"narrator-svg\" xmlns=\"http://www.w3.org/2000/svg\" version=\"1.1\" xmlns:i=\"http://ns.adobe.com/AdobeIllustrator/10.0/\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" viewBox=\"365 88 347 378\">\n  <!-- Generator: Adobe Illustrator 30.1.0, SVG Export Plug-In . SVG Version: 2.1.1 Build 136)  -->\n  <defs>\n    <style>\n      .st0 {\n        fill: #fff;\n      }\n\n      .st1 {\n        fill: url(#linear-gradient1);\n      }\n\n      .st2 {\n        fill: #cc2f33;\n      }\n\n      .st3 {\n        fill: #b5614c;\n      }\n\n      .st4 {\n        fill: #f9d84b;\n      }\n\n      .st5 {\n        fill: #f8a279;\n      }\n\n      .st6 {\n        fill: url(#linear-gradient);\n      }\n\n      .st7 {\n        fill: #030202;\n      }\n    </style>\n    <linearGradient id=\"linear-gradient\" x1=\"474.26\" y1=\"329.97\" x2=\"474.26\" y2=\"294.91\" gradientTransform=\"translate(0 -54)\" gradientUnits=\"userSpaceOnUse\">\n      <stop offset=\"0\" stop-color=\"#fff\"/>\n      <stop offset=\"1\" stop-color=\"#000\"/>\n    </linearGradient>\n    <linearGradient id=\"linear-gradient1\" x1=\"612.97\" y1=\"312.44\" x2=\"612.97\" y2=\"277.38\" gradientTransform=\"translate(0 -54)\" gradientUnits=\"userSpaceOnUse\">\n      <stop offset=\"0\" stop-color=\"#fff\"/>\n      <stop offset=\"1\" stop-color=\"#000\"/>\n    </linearGradient>\n  </defs>\n  <g id=\"Layer_15\">\n    <g id=\"head\">\n      <path\n         d=\"m 663.34878,276.50466 c -1.8041,0.81717 -3.52071,1.80191 -3.82686,2.20003 -1.14805,1.49809 -19.47325,9.1981 -26.78802,11.25145 -14.96848,4.20095 -19.73566,5.39524 -24.05455,6.0343 -2.40545,0.35619 -7.56624,1.30953 -11.48057,2.12666 -6.71341,1.40382 -22.17392,0.14668 -28.60305,-0.7019 0.14215,-0.77523 0.30616,-1.51905 0.52483,-2.18953 0.73257,-1.11047 2.27425,-1.40381 3.69565,-2.90192 0.77632,-0.49238 0.91846,-0.5238 0.94032,-0.5238 1.18085,-0.6181 2.26331,-1.21523 3.25829,-1.80191 0.15309,-0.0524 0.29523,-0.11524 0.39363,-0.16761 0.92938,-0.50287 2.0993,-1.18383 3.28016,-2.14764 4.11115,-2.80763 5.88243,-4.77714 6.02457,-4.77714 0.62323,0 12.02727,-15.92386 13.38308,-19.38102 1.50887,-3.84476 3.41136,-10.25621 5.19359,-17.54766 0.41549,-1.73905 17.57075,-23.40387 17.59262,-33.9639 0.0109,-8.07717 -0.33895,-10.06765 -2.24145,-12.50861 -2.96308,-3.81334 -3.95805,-4.02285 -7.05235,-1.44571 -4.82185,4.00191 -5.9699,2.5562 -6.27605,-7.87811 -0.37175,-12.78099 -0.7107,-13.82861 -4.74531,-14.67719 -0.66696,-0.14666 -2.85373,-0.93237 -5.51068,-1.87524 -0.0656,-0.0209 -0.12027,-0.0419 -0.18586,-0.0628 -3.43325,0.0524 -5.28108,0.0419 -6.33073,-0.2619 h -0.0328 c -1.09339,-0.33525 -1.31206,-1.01621 -1.60727,-2.34668 v 0 c -0.34989,-1.51905 -1.50889,-4.88192 -2.58041,-7.46954 -1.08245,-2.59811 -2.28518,-6.04479 -2.68973,-7.66859 -0.40456,-1.64478 -1.31207,-2.7762 -2.04465,-2.53525 -0.88563,0.27238 -1.43232,3.6562 -1.64007,10.01526 -0.29522,8.91526 -0.49202,9.63811 -2.73346,10.15147 -4.00181,0.91141 -43.3966,-0.0943 -44.48999,-1.14192 -0.8419,-0.7962 -1.98997,-10.04669 -2.17585,-17.46386 -0.0546,-2.4619 -2.96308,-2.33619 -4.37355,0.18857 -0.62322,1.11048 -1.77128,5.67812 -2.55852,10.14098 l -1.43235,8.12956 -5.49974,1.1838 c -0.14213,0.0315 -0.29521,0.0629 -0.45922,0.0943 -0.4811,0.0733 -0.98405,0.11524 -1.53075,0.13619 -2.44919,0.11523 -4.86556,0.44001 -7.22728,1.01619 -0.24055,0.0209 -0.48109,0.0419 -0.71071,0.0629 -0.022,0 -0.0437,0.0628 -0.0546,0.14667 -1.25739,0.33522 -2.49291,0.73333 -3.69564,1.21524 -2.86468,1.15238 -6.30885,2.40952 -7.45691,3.58286 l -2.40545,2.45143 c 0,0 -16.81633,24.24198 -19.94341,42.10393 -0.96217,5.46858 -5.98084,20.4391 -5.29199,21.09911 0.8091,0.77522 16.8163,18.02955 18.74067,19.40194 0.96217,0.69143 7.12889,2.21049 8.11293,16.30099 0.39363,5.62574 0.61231,10.54956 0.68884,15.11718 -1.20272,0.20953 -2.48198,0.39811 -3.85966,0.58668 -0.97311,0.12571 -21.68189,0.71238 -46.37061,-3.01715 -3.97993,-0.59715 -9.07511,-2.06382 -11.48057,-2.51429 -5.66375,-1.05811 -17.12247,-4.92382 -18.50013,-6.23335 -0.59043,-0.56572 -1.82596,-1.03715 -2.76627,-1.03715 -0.92938,-0.0105 -4.39543,-1.40382 -7.7084,-3.10096 -3.30203,-1.69714 -7.3585,-3.67715 -9.02044,-4.41048 -3.87059,-1.69715 -3.78312,-2.95431 0.61228,-8.9886 2.00091,-2.73429 3.93621,-5.75145 4.30795,-6.72572 0.3827,-0.96382 2.05558,-3.7924 3.72847,-6.28574 4.50476,-6.71526 15.67919,-28.23341 15.67919,-30.18198 0,-0.92191 0.50296,-2.16859 1.11524,-2.75525 1.24648,-1.19429 4.72346,-9.69051 7.23824,-17.68385 3.07242,-9.78479 6.06831,-19.88387 7.58813,-25.66675 3.70657,-14.08003 9.04231,-29.09245 10.1685,-31.21911 1.12619,-2.13716 3.22549,-6.2124 4.6469,-9.07242 9.49061,-19.00386 25.22447,-32.82199 46.32687,-40.668676 8.24416,-3.059051 12.28968,-3.865719 24.86366,-4.94477 8.26601,-0.701907 24.0108,0.618097 27.61899,1.079051 9.07513,1.141905 25.53061,6.757165 27.8814,9.512405 0.30613,0.34571 2.05558,1.37238 3.88153,2.27334 7.63185,3.74 25.03859,22.40862 29.05133,31.13531 0.65603,1.43525 1.66194,3.47812 2.23051,4.52573 1.92437,3.53048 6.25418,19.11911 6.92115,24.87054 1.13712,9.81622 7.51158,31.8477 13.94071,48.12775 6.1011,15.48385 19.40763,37.91343 30.593,51.57441 3.94713,4.82954 3.69565,8.09811 -0.78724,10.12002 v 0 z\"\n         id=\"head_backg\"\n         style=\"fill:#ffffff;fill-opacity:1;stroke:none;stroke-width:1.07025;stroke-opacity:1;opacity:0.5\" />\n      <path class=\"st5\" d=\"M614.01,199.87c-2.71-3.64-3.62-3.84-6.45-1.38-4.41,3.82-5.46,2.44-5.74-7.52-.34-12.2-.65-13.2-4.34-14.01-.62-.14-2.7-.93-5.21-1.85-6.53.1-6.76-.03-7.29-2.5h0c-.32-1.45-1.38-4.66-2.36-7.13-.99-2.48-2.09-5.77-2.46-7.32-.37-1.57-1.2-2.65-1.87-2.42-.81.26-1.31,3.49-1.5,9.56-.27,8.51-.45,9.2-2.5,9.69-3.66.87-39.69-.09-40.69-1.09-.77-.76-1.82-9.59-1.99-16.67-.05-2.35-2.71-2.23-4,.18-.57,1.06-1.62,5.42-2.34,9.68l-1.31,7.76-5.03,1.13c-.55.12-1.16.19-1.82.22-3.67.17-7.29.91-10.68,2.33-2.62,1.1-5.77,2.3-6.82,3.42l-2.2,2.34s-15.38,23.14-18.24,40.19c-.88,5.22-5.47,19.51-4.84,20.14.74.74,15.39,17.2,17.14,18.52.88.66,6.52,2.11,7.42,15.56,1.03,15.36.82,25.26-.42,37.43-1.04,10.12-2.02,12.31-7.49,16.61-1.82,1.43-4.58,2.27-8.38,2.54l-5.67.41,2.07,2.61c7.64,9.56,22.06,19.82,31.8,22.62,2.9.84,8.88,2.17,13.28,2.95,4.4.79,8.23,1.46,8.5,1.5.28.04,4.78-.37,10-.92,23.91-2.5,40.02-13,42.46-27.66.54-3.22-.03-7.29-.03-7.29-4.44-.47-7.72-1.15-9.48-2.05-4.77-2.43-6.42-4.89-7.83-11.67-.33-1.61-.71-3.03-1.19-4.27.06-1.63-.21-3.8-.86-6.61.39-.47-.07-6.76.77-11.57.13-.74.28-1.45.48-2.09.67-1.06,2.08-1.34,3.38-2.77.71-.47.84-.5.86-.5,1.08-.59,2.07-1.16,2.98-1.72,1.27-.78,2.39-1.52,3.36-2.21,3.76-2.68,5.38-4.56,5.51-4.56.57,0,11-15.2,12.24-18.5,1.38-3.67,3.12-9.79,4.75-16.75.38-1.66,16.07-22.34,16.09-32.42.01-7.71-.31-9.61-2.05-11.94h0ZM595.95,177.91c.21-.06.35-.09.39-.09-.02.02-.15.05-.39.09Z\"/>\n      <path class=\"st7\" d=\"M652.89,273.31c-1.65.78-3.22,1.72-3.5,2.1-1.05,1.43-17.81,8.78-24.5,10.74-13.69,4.01-18.05,5.15-22,5.76-2.2.34-6.92,1.25-10.5,2.03-6.14,1.34-20.28.14-26.16-.67.13-.74.28-1.45.48-2.09.67-1.06,2.08-1.34,3.38-2.77.71-.47.84-.5.86-.5,1.08-.59,2.07-1.16,2.98-1.72.14-.05.27-.11.36-.16.85-.48,1.92-1.13,3-2.05,3.76-2.68,5.38-4.56,5.51-4.56.57,0,11-15.2,12.24-18.5,1.38-3.67,3.12-9.79,4.75-16.75.38-1.66,16.07-22.34,16.09-32.42.01-7.71-.31-9.61-2.05-11.94-2.71-3.64-3.62-3.84-6.45-1.38-4.41,3.82-5.46,2.44-5.74-7.52-.34-12.2-.65-13.2-4.34-14.01-.61-.14-2.61-.89-5.04-1.79-.06-.02-.11-.04-.17-.06-3.14.05-4.83.04-5.79-.25h-.03c-1-.32-1.2-.97-1.47-2.24h0c-.32-1.45-1.38-4.66-2.36-7.13-.99-2.48-2.09-5.77-2.46-7.32-.37-1.57-1.2-2.65-1.87-2.42-.81.26-1.31,3.49-1.5,9.56-.27,8.51-.45,9.2-2.5,9.69-3.66.87-39.69-.09-40.69-1.09-.77-.76-1.82-9.59-1.99-16.67-.05-2.35-2.71-2.23-4,.18-.57,1.06-1.62,5.42-2.34,9.68l-1.31,7.76-5.03,1.13c-.13.03-.27.06-.42.09-.44.07-.9.11-1.4.13-2.24.11-4.45.42-6.61.97-.22.02-.44.04-.65.06-.02,0-.04.06-.05.14-1.15.32-2.28.7-3.38,1.16-2.62,1.1-5.77,2.3-6.82,3.42l-2.2,2.34s-15.38,23.14-18.24,40.19c-.88,5.22-5.47,19.51-4.84,20.14.74.74,15.38,17.21,17.14,18.52.88.66,6.52,2.11,7.42,15.56.36,5.37.56,10.07.63,14.43-1.1.2-2.27.38-3.53.56-.89.12-19.83.68-42.41-2.88-3.64-.57-8.3-1.97-10.5-2.4-5.18-1.01-15.66-4.7-16.92-5.95-.54-.54-1.67-.99-2.53-.99-.85-.01-4.02-1.34-7.05-2.96-3.02-1.62-6.73-3.51-8.25-4.21-3.54-1.62-3.46-2.82.56-8.58,1.83-2.61,3.6-5.49,3.94-6.42.35-.92,1.88-3.62,3.41-6,4.12-6.41,14.34-26.95,14.34-28.81,0-.88.46-2.07,1.02-2.63,1.14-1.14,4.32-9.25,6.62-16.88,2.81-9.34,5.55-18.98,6.94-24.5,3.39-13.44,8.27-27.77,9.3-29.8,1.03-2.04,2.95-5.93,4.25-8.66,8.68-18.14,23.07-31.33,42.37-38.82,7.54-2.92,11.24-3.69,22.74-4.72,7.56-.67,21.96.59,25.26,1.03,8.3,1.09,23.35,6.45,25.5,9.08.28.33,1.88,1.31,3.55,2.17,6.98,3.57,22.9,21.39,26.57,29.72.6,1.37,1.52,3.32,2.04,4.32,1.76,3.37,5.72,18.25,6.33,23.74,1.04,9.37,6.87,30.4,12.75,45.94,5.58,14.78,17.75,36.19,27.98,49.23,3.61,4.61,3.38,7.73-.72,9.66h0Z\"/>\n      <path class=\"st3\" d=\"M603.82,222.81c-1.51-.61-1.7-10.03-.27-13.77,1.89-4.98,6.02-2.01,6.02,4.34,0,2.98-2.83,10.18-3.94,10.02-.31-.04-1.13-.31-1.81-.58h0Z\"/>\n      <path class=\"st4\" d=\"M551.41,430.11c45.14-5.58,89.04-30.43,120.97-68.45,10.54-12.55,24-33.63,24-37.59,0-1.25-20.16-.58-36.95,1.22-13.94,1.49-57.59,3.8-73.22,3.87-1.18,0-1.87,1.25-2.37,4.26-2.45,14.71-18.57,25.25-42.36,27.69-9.81,1.01-20.06-.12-31.9-3.51-9.8-2.8-26.62-14.81-31.36-22.38l-40.91,10.14c-10.24,2.54-20.22,6.04-29.79,10.46l-22.78,10.51c2.2,2.68,5.34,6.16,9.18,10.14,3.57,3.71,7.18,7.24,10.83,10.59,26.33,22.14,59.5,37.72,91.62,42.57,10.58,1.6,43.68,1.89,55.03.49h.01Z\"/>\n      <path class=\"st3\" d=\"M558.2,292.53c-11.21.05-20.44-2.74-24.46-3.84-4.41-1.21-7.74-1.08-7.6.28.32,3.17,19.74,10.32,31.29,11.52,7.99.83,8.88.54,8.92-2.87.06-6.38-.87-5.12-8.15-5.09h0Z\"/>\n      <path class=\"st3\" d=\"M570.41,234.48c-3.88,1.13-5.9,1.24-6.73.38-1.17-1.22-.55-3.94,1.12-4.86.94-.52,3.11-.95,4.84-.95,2.77,0,3.14-.27,3.14-2.33,0-1.28-.71-3.45-1.58-4.82-7.65-12.06-10.68-21.43-7.76-23.96,1.97-1.71,4.06.22,4.06,3.75,0,3.1,2.22,8.51,6.6,16.09,5.13,8.86,3.88,14.52-3.69,16.71h0Z\"/>\n      <path class=\"st6\" d=\"M474.26,240.91c-5.74,0-10.39,7.85-10.39,17.53s4.65,17.53,10.39,17.53,10.39-7.85,10.39-17.53-4.65-17.53-10.39-17.53ZM474.26,269.19c-3.52,0-6.37-4.81-6.37-10.74s2.85-10.74,6.37-10.74,6.37,4.81,6.37,10.74-2.85,10.74-6.37,10.74Z\"/>\n      <path class=\"st1\" d=\"M612.97,223.38c-5.74,0-10.39,7.85-10.39,17.53s4.65,17.53,10.39,17.53,10.39-7.85,10.39-17.53-4.65-17.53-10.39-17.53ZM612.97,251.65c-3.52,0-6.37-4.81-6.37-10.74s2.85-10.74,6.37-10.74,6.37,4.81,6.37,10.74-2.85,10.74-6.37,10.74Z\"/>\n    </g>\n  </g>\n  <g id=\"Layer_14\">\n    <g id=\"emotion-neutral-mouth\" class=\"emotion-layer\">\n      <path class=\"st2\" d=\"M574.06,250.13l-.69-.05c-.28.19-.6.4-.82.7-1.38,1.92-4.18,3.21-6.96,4.07-4.67,1.45-9.99.51-13.5-2.36-.03-.02-.05-.04-.08-.06-2.12-1.75-3.49-3.17-4.11-4.28h.2c-.27-.95.22-1.6,1.46-1.93,1.19-.32,10.61.85,15.62.85.23,0,.46,0,.67,0,8.9-.23,10.23-.07,8.21,3.07h0Z\"/>\n    </g>\n  </g>\n  <g id=\"Layer_13\">\n    <g id=\"emotion-smile-mouth\" class=\"emotion-layer\">\n      <path class=\"st0\" d=\"M566.89,252.38c1.19-1.25,2.16-2.63,2.16-3.06s-2.62-.71-5.83-.6-7.75.25-9.42-.22c-4.05-1.16-3.48.65.59,3.71,4.07,3.05,9.69,3.13,12.5.18h0Z\"/>\n      <path class=\"st2\" d=\"M565.37,244.6c-5.8.18-18.23-1.76-19.74-1.27-3.37,1.12-2.18,4.57,3.6,10.47.03.03.06.06.09.09,4.26,4.3,10.71,5.71,16.37,3.54,3.37-1.29,6.76-3.23,8.43-6.1,3.92-6.77,3.47-7.12-8.75-6.73h0ZM560.98,255.74c-4.9,0-11.17-4.76-11.77-8.23,3.92.53,11.3.89,14.15.89,5.2,0,5.99.22,5.99,1.66,0,2.49-4.7,5.68-8.37,5.68Z\"/>\n    </g>\n  </g>\n  <g id=\"Layer_12\">\n    <g id=\"emotion-right-eye\" class=\"emotion-layer\">\n      <path class=\"st3\" d=\"M537.97,199.62c-3.04-4.99-6.45-5.33-9.05-.89-2.14,3.65-2.2,6.07-.27,10.29,1.31,2.87,1.87,3.24,4.82,3.24s3.55-.43,4.67-2.71c1.76-3.54,1.7-6.86-.18-9.94h.01Z\"/>\n      <path class=\"st7\" d=\"M537.37,208.07c-1.58,3.93-4.87,4.5-7.07,1.24-2.81-4.18-1.21-11.72,2.49-11.72,4.19,0,6.59,5.5,4.58,10.49h0Z\"/>\n    </g>\n  </g>\n  <g id=\"Layer_11\">\n    <g id=\"emotion-left-eye\" class=\"emotion-layer\">\n      <path class=\"st3\" d=\"M585.86,197.37c-2.75-2.86-3.35-2.83-6.82.4-3.69,3.43-4.01,8.81-.75,12.43,2.66,2.94,4.81,2.97,7.57.09,1.67-1.73,2.16-3.21,2.16-6.47s-.49-4.72-2.16-6.46h0Z\"/>\n      <path class=\"st7\" d=\"M582.31,210.71c-1.18,0-2.71-.9-3.48-2.04-1.88-2.81-1.71-6.43.46-9.3,2.18-2.89,3.74-3.05,6.1-.59,3.49,3.65,1.36,11.93-3.08,11.93h0Z\"/>\n    </g>\n  </g>\n  <g id=\"Layer_10\">\n    <g id=\"emotion-left-eyebrow\"  class=\"emotion-layer animation-eyebrow\">\n      <path class=\"st3\" d=\"M595.68,184.47c.08.39-.26,1.04-1.1,1.73-1.13.94-18.72,1.39-21.69.56-4.23-1.17-2.25-7.43,3.19-10.16,5.35-2.66,16.08-1.57,18.85,1.94.81,1.03,1.61,4.83.75,5.93h0Z\"/>\n      <path class=\"st7\" d=\"M595.7,181.66c0,1.14-.79,2.56-1.76,3.17-1.74,1.09-18.5,1.41-20.65.39-2.07-.98-1.17-4.43,1.81-6.93,5.54-4.64,20.6-2.18,20.6,3.37h0Z\"/>\n    </g>\n  </g>\n  <g id=\"Layer_9\">\n    <g id=\"emotion-right-eyebrow\" class=\"emotion-layer animation-eyebrow\">\n      <path class=\"st3\" d=\"M548.5,184.1c-.64-2.64-6.19-5.97-9.94-5.95-4.35.03-12.47,3.22-15.64,6.16-2.89,2.67-4.05,6.29-2.51,7.9,1.05,1.08,5.07.63,7.78-.86,2.03-1.13,4.1-1.34,8.99-.93,9.35.79,12.6-1.02,11.32-6.31h0Z\"/>\n      <path class=\"st7\" d=\"M546.95,187.64c-.66,1.23-2.37,1.51-9.34,1.54-5.74.02-9.26.46-10.73,1.34-2.39,1.43-4.65,1.73-5.58.77-1.39-1.46-.36-4.06,2.52-6.35,1.71-1.36,5.41-2.64,7.46-3.51,8.51-3.63,18.78.44,15.68,6.21h-.01Z\"/>\n    </g>\n  </g>\n  <g id=\"Layer_8\">\n    <g id=\"emotion-right-lower-eyelid\" class=\"emotion-layer\">\n      <path class=\"st5\" d=\"M576.38,203.9c-.15,2.21.58,4.45,2.23,6.25,2.65,2.9,4.8,2.93,7.54.09,1.67-1.71,2.16-3.17,2.16-6.38\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.797252;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 576.44425,204.14363 11.7513,0.019\"\n         id=\"path23-lashes\" />\n    </g>\n  </g>\n  <g id=\"Layer_7\">\n    <g id=\"emotion-right-upper-eyelid\" class=\"emotion-layer\">\n      <path class=\"st5\" d=\"M588.3,203.84c0-3.21-.49-4.66-2.16-6.37h0c-2.74-2.82-3.34-2.79-6.8.4-1.82,1.68-2.82,3.83-2.97,6\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.831478;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 576.44654,203.64511 11.74672,0.0207\"\n         id=\"path24-lashes\" />\n    </g>\n  </g>\n  <g id=\"Layer_6\">\n    <g id=\"emotion-left-lower-eyelid\" class=\"emotion-layer\">\n      <path class=\"st5\" d=\"M538.73,209.71c-1.15,2.34-1.92,2.78-4.78,2.78-3.03,0-3.59-.38-4.93-3.33-.94-2.04-1.41-3.68-1.43-5.22h12.43c.14,1.86-.3,3.78-1.28,5.77h0Z\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.831478;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 527.61944,204.19713 11.74672,0.0207\"\n         id=\"path25-lashes\" />\n    </g>\n  </g>\n  <g id=\"Layer_5\">\n    <g id=\"emotion-left-upper-eyelid\" class=\"emotion-layer\">\n      <path class=\"st5\" d=\"M539.95,203.94h-12.43c-.02-1.73.54-3.36,1.7-5.35,2.66-4.56,6.14-4.21,9.26.91h0c.86,1.43,1.36,2.91,1.46,4.44h0Z\"/>\n      <path\n         style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.831478;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n         d=\"m 527.56089,203.758 11.74672,0.0207\"\n         id=\"path26-lashes\" />\n    </g>\n  </g>\n</svg>",
  },
  {
    id: "Bob",
    tags: ["Bob", "human", "classic", "male"],
    src: "\n<svg id=\"narrator-svg\" xmlns=\"http://www.w3.org/2000/svg\" version=\"1.1\" xmlns:i=\"http://ns.adobe.com/AdobeIllustrator/10.0/\" xmlns:inkscape=\"http://www.inkscape.org/namespaces/inkscape\" xmlns:sodipodi=\"http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd\" xmlns:svg=\"http://www.w3.org/2000/svg\" viewBox=\"15 0 350 480\">\n  <!-- Generator: Adobe Illustrator 30.1.0, SVG Export Plug-In . SVG Version: 2.1.1 Build 136)  -->\n  <defs>\n    <style>\n      .st0, .st1 {\n        fill: #fff;\n      }\n\n      .st2 {\n        fill: #b5614c;\n      }\n\n      .st3 {\n        fill: #fbaa84;\n      }\n\n      .st1 {\n        stroke: #27a992;\n        stroke-miterlimit: 10;\n        stroke-width: .25px;\n      }\n\n      .st4 {\n        fill: #27a992;\n      }\n\n      .st5 {\n        fill: #030202;\n      }\n    </style>\n  </defs>\n  <g id=\"head\">\n    <path\n       d=\"m 121.33218,150.60749 c -7.46459,-8.58008 -12.42675,-11.49708 -19.59318,-11.48568 -3.801502,0 -10.350305,0.70647 -13.289281,0 -0.81993,-0.19371 -1.863481,-3.06515 -2.470442,-5.41241 -0.617611,-2.34728 -2.662117,-8.88773 -4.557541,-14.52802 -3.311673,-9.85628 -3.439454,-10.89319 -3.418157,-26.777157 0.0213,-15.633296 0.181023,-16.886694 2.938973,-23.358789 1.597271,-3.760194 4.035769,-8.466137 5.420069,-10.448785 2.843139,-4.079242 12.650367,-10.631098 15.940739,-10.642492 2.68342,0 5.19645,-3.760195 6.08029,-9.081441 0.94771,-5.708663 5.12189,-13.080922 9.97759,-17.604552 4.51497,-4.215975 16.54771,-10.927355 19.58255,-10.927355 1.03289,0 3.48203,-0.8659844 5.44135,-1.9370704 5.19644,-2.8258439 36.24735,-2.848633 42.15724,-0.022789 2.22554,1.0596913 5.76082,1.9370704 7.84793,1.9256754 2.08709,0 6.27194,1.025507 9.30675,2.278906 3.02417,1.253399 6.55947,2.278909 7.84792,2.278909 1.28846,0 3.7589,0.831798 5.48396,1.857306 2.04452,1.207822 6.80436,2.039622 13.68327,2.404246 9.17897,0.489965 11.19152,0.239286 15.56805,-1.868704 2.78989,-1.344551 7.19838,-2.427033 9.92436,-2.427033 6.92149,0 9.76464,3.520909 14.237,17.650128 4.877,15.43959 1.83153,29.010477 -9.11508,40.735449 -3.36493,3.600672 -6.58076,6.551856 -7.14513,6.551856 -0.59631,0 -1.02224,4.728731 -1.01159,11.326164 0,6.232809 -2.38526,11.838908 -2.93899,12.203538 -0.97966,0.6609 -1.19261,-4.022268 -2.55561,-12.260512 -1.15005,-6.973451 -1.91673,-8.443344 -7.7521,-7.816646 -8.74239,0.934351 -40.24053,0.125338 -43.69063,-1.116664 -1.81025,-0.649489 -7.91181,-1.652209 -13.53419,-2.23333 -5.62239,-0.581121 -10.90402,-1.652207 -11.72397,-2.392851 -1.89541,-1.709179 -24.34236,-1.754756 -25.89706,-0.05698 -0.76668,0.843195 -0.73473,3.384176 0.13844,8.477532 2.97091,17.524781 1.39495,26.936691 -6.6127,39.493461 -2.36395,3.70321 -3.78019,7.95337 -5.11125,15.26866 -2.21488,12.26053 -3.29038,15.51936 -5.03672,15.43959 -0.73474,-0.0342 -3.47139,-2.51818 -6.08028,-5.52633 v 0 z\"\n       id=\"head_backg\"\n       style=\"fill:#ffffff;fill-opacity:1;stroke:none;stroke-width:1.10152;stroke-opacity:1;opacity:0.5\" />\n\n    <path class=\"st3\" d=\"M248.94,188.65c-5.75,19.58-18.14,33.48-32.52,36.48-2.06.42-3.14,1.36-3.56,3.08-.14.6-.25,1.05-.35,1.33.04.8-.33,1.88-.3,3.31.03,1.31-.32,1.49-.29,6.73.03,4.45,2.57,9.82,3.61,13.09,1.17,3.72,1.45,6.08.82,6.94-4.54,6.23-15.81,18.61-19.9,21.83-2.77,2.18-13.61,3.58-15.38,2.96-1.57-.55-5.95-2.91-9.75-5.25s-8.26-4.94-9.91-5.79c-7.21-3.69-25.53-17.76-25.49-19.58,0-.59-.16-13.45-.36-28.58l-.39-27.5-3.72-8.5c-2.04-4.67-5.11-9.95-6.83-11.72-2.69-2.8-3.74-3.22-7.87-3.12-5.68.12-11.95-3.15-18.07-9.46-5.05-5.2-7.31-9.65-8.84-17.36-1.32-6.72-.38-11.67,3.1-16.14,1.02-1.31,6.77-5.21,6.77-5.21,2.39-1.09,5.37-1.98,6.62-1.98,6.38,0,18.6,7.46,20.54,12.54,1.04,2.71,13.37-19.64,14.44-20.52.8-.67,1.76-2.16,2.13-3.32.36-1.16-8.27-7.28-6.49-9.83,4.31-6.12,4.33-9.98,2.93-20.49-.54-4.12,3.97-10.64,3.95-11.24-.02-.71,10.08-.93,15.56-1.03,4.73-.09,8.32.23,8.02.72-.3.48,2.7,1.2,6.66,1.59,3.96.39,7.88,1.08,8.73,1.53,2.12,1.13,26.82,3.32,36.53,3.23,4.4-.04,11.21-.37,15.14-.74,4.73-.43,7.37-.29,7.82.43.22.36.15-1.32,2.15,8.28,1.28,6.14,5.07,24.59,4.84,25.96-.34,2.02.15,9.85,1.1,17.39,2.37,18.76,1.63,49.55-1.42,59.93h-.02,0Z\"/>\n    <path id=\"path5\" class=\"st2\" d=\"M120.09,151.8c-1.33-6.44-3.86-10.76-7.38-12.63-3.52-1.88-11,.08-10.45,2.72.26,1.24,1.22,1.63,3.61,1.43,5.2-.41,6.82,1.05,7.59,6.88.38,2.86,1.35,6.48,2.16,8.04,3.26,6.31,6.22,2.04,4.46-6.44h.01ZM204.34,226.63c-11.36-1.07-20.57-2.64-24.53-4.14-4.34-1.65-7.73-1.86-7.73-.49,0,3.19,18.94,12.25,30.51,14.61,8.01,1.63,8.94,1.43,9.33-1.95.72-6.34-.2-7.32-7.57-8.03h-.01,0Z\"/>\n    <path class=\"st2\" d=\"M220.36,163.96c-4.41,1.23-6.7,1.35-7.65.41-1.33-1.33-.62-4.29,1.27-5.3,1.07-.57,3.54-1.04,5.5-1.04,3.15,0,3.57-.29,3.57-2.54,0-1.39-.81-3.76-1.79-5.25-8.7-13.15-12.15-23.35-8.83-26.12,2.24-1.86,4.61.24,4.61,4.09,0,3.38,2.52,9.28,7.51,17.54,5.83,9.66,4.42,15.83-4.18,18.21h0Z\"/>\n    <path class=\"st5\" d=\"M126.97,138.84c-7.01-7.53-11.67-10.09-18.4-10.08-3.57,0-9.72.62-12.48,0-.77-.17-1.75-2.69-2.32-4.75-.58-2.06-2.5-7.8-4.28-12.75-3.11-8.65-3.23-9.56-3.21-23.5.02-13.72.17-14.82,2.76-20.5,1.5-3.3,3.79-7.43,5.09-9.17,2.67-3.58,11.88-9.33,14.97-9.34,2.52,0,4.88-3.3,5.71-7.97.89-5.01,4.81-11.48,9.37-15.45,4.24-3.7,15.54-9.59,18.39-9.59.97,0,3.27-.76,5.11-1.7,4.88-2.48,34.04-2.5,39.59-.02,2.09.93,5.41,1.7,7.37,1.69,1.96,0,5.89.9,8.74,2,2.84,1.1,6.16,2,7.37,2s3.53.73,5.15,1.63c1.92,1.06,6.39,1.79,12.85,2.11,8.62.43,10.51.21,14.62-1.64,2.62-1.18,6.76-2.13,9.32-2.13,6.5,0,9.17,3.09,13.37,15.49,4.58,13.55,1.72,25.46-8.56,35.75-3.16,3.16-6.18,5.75-6.71,5.75-.56,0-.96,4.15-.95,9.94,0,5.47-2.24,10.39-2.76,10.71-.92.58-1.12-3.53-2.4-10.76-1.08-6.12-1.8-7.41-7.28-6.86-8.21.82-37.79.11-41.03-.98-1.7-.57-7.43-1.45-12.71-1.96s-10.24-1.45-11.01-2.1c-1.78-1.5-22.86-1.54-24.32-.05-.72.74-.69,2.97.13,7.44,2.79,15.38,1.31,23.64-6.21,34.66-2.22,3.25-3.55,6.98-4.8,13.4-2.08,10.76-3.09,13.62-4.73,13.55-.69-.03-3.26-2.21-5.71-4.85h0l-.04.03h0Z\"/>\n    <g>\n      <polygon class=\"st1\" points=\"218.09 253.65 241.29 263.78 226.85 321.71 157.87 337.02 110.48 265.22 134.15 247.97 187.34 284.52 218.09 253.65\"/>\n      <path id=\"path4\" class=\"st4\" d=\"M135.16,374.97c-39.03-8.05-70.86-26.01-100.31-56.61-7.77-8.07-12.72-14.09-12.72-15.48,0-1.04,19.13-11.84,27.99-15.81,6.74-3.02,22.29-9.73,52.81-19.48l9.18-3.57,3.41,4.13c1.15,1.39,4,4.98,6.33,7.96,7.78,9.95,35.96,36.82,38.61,36.82.89,0,2.4-1.24,3.36-2.75,1.66-2.64,13.79-17.77,18.84-23.5,1.42-1.61,3.64-2.85,5.37-3,2.57-.23,4.63,1.39,16.03,12.59,13.08,12.86,15.23,14.12,16.77,9.91.36-.98,2.06-4.02,3.78-6.77,3.74-5.96,10.05-20.64,12.92-30.56l1.74-6,19.45.94c10.94-.33,25.3-1.09,31.9-1.68s20.44-1.36,30.75-1.7c16.21-.55,18.75-.43,18.75.86,0,1.83-6.38,14.06-12.13,23.25-16.58,26.49-38.75,49.05-64.73,65.88-14.43,9.34-37.93,19.16-55.08,23.01-4.12.93-10.23,2.32-13.56,3.1-4.2.98-12.51,1.42-27.08,1.42-11.56,0-26.58-1.77-32.35-2.96h-.03Z\"/>\n    </g>\n  </g>\n  <g id=\"emotion-neutral-mouth\" class=\"emotion-layer\">\n    <path class=\"st2\" d=\"M220.61,181.73l-.69-.05c-.28.19-.6.4-.82.7-1.38,1.92-4.18,3.21-6.96,4.07-4.67,1.45-9.99.51-13.5-2.36-.03-.02-.05-.04-.08-.06-2.12-1.75-3.49-3.17-4.11-4.28h.2c-.27-.95.22-1.6,1.46-1.93,1.19-.32,10.61.85,15.62.85.23,0,.46,0,.67,0,8.9-.23,10.23-.07,8.21,3.07h0Z\"/>\n  </g>\n  <g id=\"emotion-smile-mouth\" class=\"emotion-layer\">\n    <g>\n      <path class=\"st0\" d=\"M215.56,184.16c1.35-1.36,2.45-2.86,2.45-3.34s-2.98-.77-6.63-.65-8.81.28-10.71-.24c-4.61-1.26-3.95.71.68,4.04,4.62,3.33,11.01,3.41,14.21.19h0Z\"/>\n      <path class=\"st2\" d=\"M214,175.4c-6.59.2-20.72-1.91-22.43-1.37-3.83,1.22-2.48,4.98,4.1,11.41,2.03,1.99,6.21,3.72,9.22,4.79,2.46.87,5.12.96,7.63.23,3.63-1.05,8.73-3.26,11.43-7.73,4.45-7.38,3.94-7.76-9.94-7.34h-.01ZM209.01,187.54c-5.57,0-12.7-5.18-13.38-8.96,4.45.58,12.84.96,16.08.96,5.91,0,6.81.24,6.81,1.81,0,2.71-5.34,6.19-9.51,6.19Z\"/>\n    </g>\n  </g>\n  <g id=\"emotion-left-eye\" class=\"emotion-layer\">\n    <g>\n      <path class=\"st2\" d=\"M237.27,123.91c-3.12-3.12-3.81-3.08-7.75.44-4.19,3.74-4.56,9.6-.84,13.55,3.02,3.21,5.47,3.24,8.6.1,1.9-1.89,2.46-3.5,2.46-7.05s-.56-5.15-2.46-7.04h-.01Z\"/>\n      <path class=\"st5\" d=\"M233.23,138.45c-1.34,0-3.08-.98-3.95-2.22-2.14-3.06-1.94-7.01.52-10.14,2.48-3.15,4.25-3.32,6.93-.64,3.97,3.98,1.55,13-3.49,13h-.01Z\"/>\n    </g>\n  </g>\n  <g id=\"emotion-right-eye\" class=\"emotion-layer\">\n    <g>\n      <path class=\"st2\" d=\"M182.83,126.38c-3.46-5.44-7.33-5.81-10.28-.97-2.43,3.98-2.5,6.62-.3,11.22,1.49,3.13,2.12,3.53,5.48,3.53,3.18,0,4.03-.47,5.31-2.95,2-3.86,1.93-7.48-.2-10.83h0Z\"/>\n      <path class=\"st5\" d=\"M182.16,135.59c-1.79,4.28-5.54,4.91-8.04,1.35-3.19-4.56-1.39-12.78,2.82-12.78,4.76,0,7.49,5.99,5.22,11.43Z\"/>\n    </g>\n  </g>\n  <g id=\"emotion-left-eyebrow\" class=\"emotion-layer animation-eyebrow\">\n    <g>\n      <path class=\"st2\" d=\"M248.42,109.84c.09.42-.29,1.13-1.25,1.89-1.28,1.02-21.27,1.52-24.65.62-4.81-1.28-2.56-8.1,3.62-11.07,6.08-2.9,18.28-1.72,21.42,2.1.92,1.12,1.83,5.26.85,6.46h.01Z\"/>\n      <path class=\"st5\" d=\"M248.43,106.78c0,1.24-.89,2.79-1.99,3.45-1.97,1.19-21.02,1.55-23.47.44-2.36-1.06-1.33-4.83,2.05-7.55,6.29-5.06,23.41-2.39,23.41,3.66h0Z\"/>\n    </g>\n  </g>\n  <g id=\"emotion-right-eyebrow\" class=\"emotion-layer animation-eyebrow\">\n    <g>\n      <path class=\"st2\" d=\"M194.8,109.46c-.73-2.88-7.04-6.51-11.3-6.48-4.94.03-14.17,3.52-17.78,6.72-3.29,2.91-4.6,6.86-2.85,8.61,1.19,1.18,5.76.69,8.84-.94,2.31-1.23,4.66-1.46,10.22-1.01,10.63.86,14.32-1.12,12.87-6.89h0Z\"/>\n      <path class=\"st5\" d=\"M193.03,113.31c-.75,1.34-2.69,1.65-10.62,1.68-6.52.02-10.52.5-12.2,1.47-2.72,1.56-5.28,1.89-6.34.84-1.58-1.59-.41-4.43,2.86-6.92,1.94-1.48,6.15-2.88,8.48-3.83,9.67-3.96,21.34.47,17.82,6.76h0Z\"/>\n    </g>\n  </g>\n  <g id=\"emotion-left-lower-eyelid\" class=\"emotion-layer\">\n    <path class=\"st3\" d=\"M226.47,130.99c-.17,2.45.67,4.92,2.54,6.91,3.02,3.21,5.47,3.24,8.6.1,1.9-1.89,2.46-3.5,2.46-7.05\"/>\n    <path\n       style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n       d=\"m 226.95159,131.3404 11.92386,0.0216\"\n       id=\"path17-lashes\" />\n  </g>\n  <g id=\"emotion-left-upper-eyelid\" class=\"emotion-layer\">\n    <path class=\"st3\" d=\"M240.07,130.95c0-3.55-.56-5.15-2.46-7.04h-.01c-3.12-3.12-3.81-3.08-7.75.44-2.08,1.85-3.22,4.23-3.38,6.64\"/>\n    <path\n       style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.855833;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n       d=\"m 226.98876,130.7456 11.92386,0.0216\"\n       id=\"path18-lashes\" />\n  </g>\n  <g id=\"emotion-right-lower-eyelid\" class=\"emotion-layer\">\n    <path class=\"st3\" d=\"M183.27,137.21c-1.28,2.48-2.13,2.95-5.31,2.95-3.36,0-3.99-.4-5.48-3.53-1.04-2.16-1.57-3.9-1.59-5.54h13.8c.15,1.97-.33,4.01-1.42,6.12Z\"/>\n    <path\n       style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.848597;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n       d=\"m 171.27693,131.2475 11.749,0.0216\"\n       id=\"path19-lashes\" />\n  </g>\n  <g id=\"emotion-right-upper-eyelid\" class=\"emotion-layer\">\n    <path class=\"st3\" d=\"M184.63,131.09h-13.8c-.02-1.84.6-3.57,1.89-5.68,2.95-4.84,6.82-4.47,10.28.97h.01c.96,1.52,1.51,3.09,1.62,4.71h0Z\"/>\n    <path\n       style=\"opacity:0.5;fill:none;fill-opacity:1;stroke:#000000;stroke-width:0.831478;stroke-linecap:butt;stroke-dasharray:none;stroke-opacity:1\"\n       d=\"m 171.27807,130.74848 11.74672,0.0207\"\n       id=\"path20-lashes\" />\n  </g>\n\n</svg>",
  },
];
// END GENERATED NARRATORS

// dictionary for direct access to narrator by ID
const narratorsById = new Map(NARRATORS.map(n => [n.id, n]));
