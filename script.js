/**
 * Bhasachange - Multilingual Language Translator (English, Nepali & Hindi)
 * Uses MyMemory Translation API, client-side script/language detection,
 * localStorage for history & theme persistence, and Web SpeechSynthesis API.
 */

// ============================================================================
// DOM Element References
// ============================================================================
const sourceLangSelect = document.getElementById("sourceLang");
const targetLangSelect = document.getElementById("targetLang");
const swapBtn = document.getElementById("swapBtn");
const sourceText = document.getElementById("sourceText");
const targetText = document.getElementById("targetText");
const translateBtn = document.getElementById("translateBtn");
const clearBtn = document.getElementById("clearBtn");
const copyBtn = document.getElementById("copyBtn");
const speakSourceBtn = document.getElementById("speakSourceBtn");
const speakTargetBtn = document.getElementById("speakTargetBtn");
const charCount = document.getElementById("charCount");
const outputCharCount = document.getElementById("outputCharCount");
const detectedLangBadge = document.getElementById("detectedLangBadge");
const loadingOverlay = document.getElementById("loadingOverlay");
const statusMessage = document.getElementById("statusMessage");
const toastEl = document.getElementById("toast");

// Navigation, Theme & History Modal Elements
const themeToggleBtn = document.getElementById("themeToggleBtn");
const historyToggleBtn = document.getElementById("historyToggleBtn");
const historyCount = document.getElementById("historyCount");
const historyModal = document.getElementById("historyModal");
const historyBackdrop = document.getElementById("historyBackdrop");
const closeHistoryBtn = document.getElementById("closeHistoryBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const historyList = document.getElementById("historyList");

// ============================================================================
// Constants & State
// ============================================================================
const MAX_CHARS = 2500;
const CHUNK_LIMIT = 450; // Keeps each MyMemory API request safely under its 500-char limit
const HISTORY_STORAGE_KEY = "bhasachange_history_v1";
const THEME_STORAGE_KEY = "bhasachange_theme_v1";

const LANGUAGE_NAMES = {
  en: "English",
  ne: "Nepali (नेपाली)",
  hi: "Hindi (हिन्दी)",
};

const SPEECH_LANG_CODES = {
  en: "en-US",
  ne: "ne-NP",
  hi: "hi-IN",
};

let previousSourceLang = sourceLangSelect.value;
let lastDetectedLang = null;
let toastTimer = null;
let translationHistory = loadHistory();

// ============================================================================
// Initialization
// ============================================================================
function init() {
  applySavedTheme();
  updateCharCounters();
  renderHistoryBadge();
  bindEvents();
}

function bindEvents() {
  translateBtn.addEventListener("click", handleTranslate);
  clearBtn.addEventListener("click", handleClear);
  copyBtn.addEventListener("click", handleCopy);
  swapBtn.addEventListener("click", handleSwapLanguages);

  sourceLangSelect.addEventListener("change", handleSourceLangChange);
  targetLangSelect.addEventListener("change", handleTargetLangChange);

  sourceText.addEventListener("input", () => {
    updateCharCounters();
    hideError();
    if (sourceLangSelect.value === "auto") {
      updateLiveDetectionBadge();
    } else {
      detectedLangBadge.classList.add("hidden");
    }
  });

  // Ctrl + Enter (or Cmd + Enter on macOS) shortcut to translate
  sourceText.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      handleTranslate();
    }
  });

  // Text-to-Speech buttons
  speakSourceBtn.addEventListener("click", () => {
    const lang =
      sourceLangSelect.value === "auto"
        ? detectLanguage(sourceText.value, targetLangSelect.value)
        : sourceLangSelect.value;
    speakText(sourceText.value, lang, speakSourceBtn);
  });

  speakTargetBtn.addEventListener("click", () => {
    speakText(targetText.value, targetLangSelect.value, speakTargetBtn);
  });

  // Theme & History modal listeners
  themeToggleBtn.addEventListener("click", toggleTheme);
  historyToggleBtn.addEventListener("click", openHistoryModal);
  closeHistoryBtn.addEventListener("click", closeHistoryModal);
  historyBackdrop.addEventListener("click", closeHistoryModal);
  clearHistoryBtn.addEventListener("click", clearAllHistory);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !historyModal.classList.contains("hidden")) {
      closeHistoryModal();
    }
  });
}

// ============================================================================
// Language Detection (English vs Nepali vs Hindi)
// ============================================================================
/**
 * Detects whether the input text is English, Nepali, or Hindi.
 * Uses Unicode block analysis (Latin vs Devanagari) and common grammar markers
 * to distinguish Nepali from Hindi.
 */
function detectLanguage(text, currentTargetLang = "en") {
  const trimmed = text.trim();
  if (!trimmed) return "en";

  const devanagariMatches = trimmed.match(/[\u0900-\u097F]/g) || [];
  const latinMatches = trimmed.match(/[A-Za-z]/g) || [];

  // If Latin characters dominate, treat as English
  if (latinMatches.length > devanagariMatches.length) {
    return "en";
  }

  // If Devanagari script is present, differentiate Nepali vs Hindi
  if (devanagariMatches.length > 0) {
    const tokens = trimmed.split(/[\s,।.!?;"'()\-]+/).filter(Boolean);

    // High-confidence Nepali lexical/grammatical markers
    const nepaliMarkers = new Set([
      "छ", "छन्", "छु", "छौ", "छैन", "छैनन्", "होस्", "होइन", "थियो", "थिए",
      "भएको", "गरेको", "गर्छ", "गर्छन्", "गर्न", "गर्नुहोस्", "तपाईं", "मेरो",
      "हाम्रो", "हामी", "तिमी", "लाई", "बाट", "पनि", "अनि", "तर", "कस्तो",
      "कहाँ", "कसरी", "धेरै", "राम्रो", "नेपाल", "नेपाली", "सक्छ", "हुन",
      "भने", "यहाँ", "त्यहाँ", "किनकि", "त", "र"
    ]);

    // High-confidence Hindi lexical/grammatical markers
    const hindiMarkers = new Set([
      "है", "हैं", "हूँ", "था", "थी", "थे", "नहीं", "मैं", "हम", "आप",
      "मेरा", "मेरी", "हमारा", "में", "से", "और", "लेकिन", "क्योंकि", "क्या",
      "कैसे", "कैसा", "बहुत", "अच्छा", "भारत", "हिन्दी", "हिंदी", "करता",
      "करती", "करते", "रहा", "रही", "रहे", "लिए", "गया", "गई", "गए",
      "सकता", "सकती", "यह", "वह", "कहाँ", "हूँ"
    ]);

    let nepaliScore = 0;
    let hindiScore = 0;

    for (const token of tokens) {
      if (nepaliMarkers.has(token)) nepaliScore += 2;
      if (hindiMarkers.has(token)) hindiScore += 2;
    }

    // Substring checks for common Nepali/Hindi endings
    if (/(गर्नु|हुन्छ|भएको|छैन|छु|छन्)/.test(trimmed)) nepaliScore += 1;
    if (/(हूँ|नहीं|हैं|करना|सकता)/.test(trimmed)) hindiScore += 1;

    if (nepaliScore > hindiScore) return "ne";
    if (hindiScore > nepaliScore) return "hi";

    // Tie-breaker: if target is Hindi, assume user is translating from Nepali (and vice versa)
    return currentTargetLang === "hi" ? "ne" : "hi";
  }

  return "en";
}

function updateLiveDetectionBadge() {
  const text = sourceText.value.trim();
  if (!text) {
    detectedLangBadge.classList.add("hidden");
    return;
  }
  const detected = detectLanguage(text, targetLangSelect.value);
  lastDetectedLang = detected;
  detectedLangBadge.textContent = `Detected: ${LANGUAGE_NAMES[detected]}`;
  detectedLangBadge.classList.remove("hidden");
}

// ============================================================================
// Language Dropdown Synchronization & Swap
// ============================================================================
function handleSourceLangChange() {
  const newSource = sourceLangSelect.value;

  if (newSource !== "auto" && newSource === targetLangSelect.value) {
    // Prevent identical source and target by shifting target language
    const fallback = previousSourceLang !== "auto" && previousSourceLang !== newSource
      ? previousSourceLang
      : getAlternateLanguage(newSource);
    targetLangSelect.value = fallback;
  }

  if (newSource === "auto") {
    updateLiveDetectionBadge();
  } else {
    detectedLangBadge.classList.add("hidden");
  }

  previousSourceLang = newSource;
  hideError();
}

function handleTargetLangChange() {
  const newTarget = targetLangSelect.value;
  if (sourceLangSelect.value === newTarget) {
    sourceLangSelect.value = getAlternateLanguage(newTarget);
    previousSourceLang = sourceLangSelect.value;
    detectedLangBadge.classList.add("hidden");
  }
  hideError();
}

function getAlternateLanguage(excludeLang) {
  const options = ["en", "ne", "hi"];
  return options.find((code) => code !== excludeLang) || "en";
}

function handleSwapLanguages() {
  let currentSource = sourceLangSelect.value;
  const currentTarget = targetLangSelect.value;

  // If Auto Detect is active, resolve the detected language before swapping
  if (currentSource === "auto") {
    if (sourceText.value.trim()) {
      currentSource = detectLanguage(sourceText.value, currentTarget);
    } else if (lastDetectedLang) {
      currentSource = lastDetectedLang;
    } else {
      showError("Please select a source language or enter text before swapping.");
      return;
    }
  }

  if (currentSource === currentTarget) {
    return;
  }

  sourceLangSelect.value = currentTarget;
  targetLangSelect.value = currentSource;
  previousSourceLang = currentTarget;
  detectedLangBadge.classList.add("hidden");

  // Swap text values if translated output exists
  if (targetText.value.trim()) {
    const temp = sourceText.value;
    sourceText.value = targetText.value;
    targetText.value = temp;
    updateCharCounters();
  }

  hideError();
}

// ============================================================================
// Translation Logic (MyMemory Translation API)
// ============================================================================
async function handleTranslate() {
  hideError();

  const text = sourceText.value.trim();
  if (!text) {
    showError("Please enter some text to translate.");
    sourceText.focus();
    return;
  }

  if (!navigator.onLine) {
    showError("You appear to be offline. Please check your internet connection and try again.");
    return;
  }

  const targetLang = targetLangSelect.value;
  let sourceLang = sourceLangSelect.value;

  if (sourceLang === "auto") {
    sourceLang = detectLanguage(text, targetLang);
    lastDetectedLang = sourceLang;
    detectedLangBadge.textContent = `Detected: ${LANGUAGE_NAMES[sourceLang]}`;
    detectedLangBadge.classList.remove("hidden");
  }

  if (sourceLang === targetLang) {
    // If auto-detected language matches target, switch target or notify user
    if (sourceLangSelect.value === "auto") {
      targetLangSelect.value = getAlternateLanguage(sourceLang);
    } else {
      showError("Source and target languages cannot be the same.");
      return;
    }
  }

  const finalTargetLang = targetLangSelect.value;
  setLoadingState(true);

  try {
    const translated = await translateWithMyMemory(text, sourceLang, finalTargetLang);
    targetText.value = translated;
    updateCharCounters();

    saveToHistory({
      sourceLang,
      targetLang: finalTargetLang,
      sourceText: text,
      translatedText: translated,
    });
  } catch (error) {
    showError(error.message || "Translation failed. Please try again in a moment.");
  } finally {
    setLoadingState(false);
  }
}

/**
 * Splits long text into safe chunks under CHUNK_LIMIT characters while preserving
 * paragraphs and sentence boundaries, then translates each chunk via MyMemory API.
 */
async function translateWithMyMemory(text, sourceLang, targetLang) {
  const paragraphs = text.split(/\n/);
  const translatedParagraphs = [];

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) {
      translatedParagraphs.push("");
      continue;
    }

    const chunks = splitTextIntoChunks(paragraph, CHUNK_LIMIT);
    const translatedChunks = [];

    for (const chunk of chunks) {
      const result = await fetchMyMemoryChunk(chunk, sourceLang, targetLang);
      translatedChunks.push(result);
    }

    translatedParagraphs.push(translatedChunks.join(" "));
  }

  return translatedParagraphs.join("\n");
}

/**
 * Splits a single paragraph into chunks <= maxLen characters.
 */
function splitTextIntoChunks(text, maxLen) {
  if (text.length <= maxLen) return [text];

  const sentences = text.split(/(?<=[.!?।])\s+/);
  const chunks = [];
  let current = "";

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      // Fallback: split very long sentences by words
      if (current) {
        chunks.push(current.trim());
        current = "";
      }
      const words = sentence.split(/\s+/);
      for (const word of words) {
        if ((current + " " + word).trim().length > maxLen) {
          if (current) chunks.push(current.trim());
          current = word;
        } else {
          current = current ? `${current} ${word}` : word;
        }
      }
    } else if ((current + " " + sentence).trim().length > maxLen) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

/**
 * Performs a single GET request to MyMemory Translation API.
 */
async function fetchMyMemoryChunk(chunk, sourceLang, targetLang) {
  const langPair = `${sourceLang}|${targetLang}`;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    chunk
  )}&langpair=${encodeURIComponent(langPair)}`;

  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error("Network error: Unable to reach the translation service. Check your connection.");
  }

  if (!response.ok) {
    throw new Error(`Translation service returned HTTP error (${response.status}).`);
  }

  const data = await response.json();

  if (data.responseStatus !== 200) {
    throw new Error(data.responseDetails || "Unable to translate the provided text.");
  }

  const rawTranslated = data?.responseData?.translatedText || "";
  if (rawTranslated.toUpperCase().includes("MYMEMORY WARNING")) {
    throw new Error("Daily free API translation limit reached. Please try again later.");
  }

  return decodeHtmlEntities(rawTranslated);
}

/**
 * Safely decodes HTML entities that APIs occasionally return (e.g., &#39; -> ').
 */
function decodeHtmlEntities(str) {
  const helper = document.createElement("textarea");
  helper.innerHTML = str;
  return helper.value;
}

// ============================================================================
// UI Utilities (Loading, Clear, Copy, Counters, Errors, Toast)
// ============================================================================
function setLoadingState(isLoading) {
  translateBtn.disabled = isLoading;
  const btnSpinner = translateBtn.querySelector(".btn-spinner");
  const btnLabel = translateBtn.querySelector(".btn-label");
  const btnArrow = translateBtn.querySelector(".btn-arrow");

  if (isLoading) {
    loadingOverlay.classList.remove("hidden");
    btnSpinner.classList.remove("hidden");
    btnArrow.classList.add("hidden");
    btnLabel.textContent = "Translating...";
  } else {
    loadingOverlay.classList.add("hidden");
    btnSpinner.classList.add("hidden");
    btnArrow.classList.remove("hidden");
    btnLabel.textContent = "Translate";
  }
}

function handleClear() {
  sourceText.value = "";
  targetText.value = "";
  detectedLangBadge.classList.add("hidden");
  lastDetectedLang = null;
  hideError();
  updateCharCounters();
  stopSpeech();
  sourceText.focus();
}

async function handleCopy() {
  const textToCopy = targetText.value.trim();
  if (!textToCopy) {
    showToast("Nothing to copy yet.");
    return;
  }

  try {
    await navigator.clipboard.writeText(textToCopy);
    showToast("Copied translation to clipboard!");
  } catch {
    // Fallback for restricted clipboard contexts
    targetText.select();
    document.execCommand("copy");
    showToast("Copied translation to clipboard!");
  }
}

function updateCharCounters() {
  const srcLen = sourceText.value.length;
  const outLen = targetText.value.length;

  charCount.textContent = `${srcLen} / ${MAX_CHARS}`;
  charCount.classList.toggle("near-limit", srcLen >= MAX_CHARS * 0.9);
  outputCharCount.textContent = `${outLen} ${outLen === 1 ? "char" : "chars"}`;
}

function showError(message) {
  statusMessage.textContent = message;
  statusMessage.classList.remove("hidden");
}

function hideError() {
  statusMessage.textContent = "";
  statusMessage.classList.add("hidden");
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add("hidden");
  }, 2600);
}

// ============================================================================
// Text-to-Speech (Browser SpeechSynthesis API)
// ============================================================================
function speakText(text, langCode, buttonEl) {
  const cleanText = text.trim();
  if (!cleanText) {
    showToast("No text available to pronounce.");
    return;
  }

  if (!("speechSynthesis" in window)) {
    showToast("Text-to-speech is not supported in this browser.");
    return;
  }

  // Toggle off if already speaking
  if (window.speechSynthesis.speaking) {
    stopSpeech();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(cleanText);
  const targetLocale = SPEECH_LANG_CODES[langCode] || "en-US";
  const voices = window.speechSynthesis.getVoices();

  if (voices.length > 0) {
    const exactVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(langCode.toLowerCase())
    );
    if (exactVoice) {
      utterance.voice = exactVoice;
      utterance.lang = exactVoice.lang;
    } else if (langCode === "ne") {
      // Many devices lack a dedicated Nepali voice; Hindi Devanagari voice is a helpful fallback
      const hindiVoice = voices.find((v) => v.lang.toLowerCase().startsWith("hi"));
      if (hindiVoice) {
        utterance.voice = hindiVoice;
        utterance.lang = hindiVoice.lang;
      } else {
        utterance.lang = targetLocale;
      }
    } else {
      utterance.lang = targetLocale;
    }
  } else {
    utterance.lang = targetLocale;
  }

  utterance.rate = 0.95;

  utterance.onstart = () => {
    buttonEl.classList.add("speaking");
  };

  utterance.onend = () => {
    buttonEl.classList.remove("speaking");
  };

  utterance.onerror = () => {
    buttonEl.classList.remove("speaking");
    showToast("Unable to play voice for this language on your device.");
  };

  window.speechSynthesis.speak(utterance);
}

function stopSpeech() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  speakSourceBtn.classList.remove("speaking");
  speakTargetBtn.classList.remove("speaking");
}

// ============================================================================
// Translation History (localStorage)
// ============================================================================
function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveToHistory(entry) {
  // Avoid duplicate consecutive entries
  const latest = translationHistory[0];
  if (
    latest &&
    latest.sourceLang === entry.sourceLang &&
    latest.targetLang === entry.targetLang &&
    latest.sourceText === entry.sourceText &&
    latest.translatedText === entry.translatedText
  ) {
    return;
  }

  const record = {
    id: Date.now(),
    timestamp: new Date().toLocaleString(),
    ...entry,
  };

  translationHistory.unshift(record);
  if (translationHistory.length > 25) {
    translationHistory = translationHistory.slice(0, 25);
  }

  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(translationHistory));
  } catch {
    // Ignore storage quota errors gracefully
  }

  renderHistoryBadge();
}

function renderHistoryBadge() {
  historyCount.textContent = translationHistory.length;
}

function openHistoryModal() {
  renderHistoryList();
  historyModal.classList.remove("hidden");
}

function closeHistoryModal() {
  historyModal.classList.add("hidden");
}

function clearAllHistory() {
  translationHistory = [];
  localStorage.removeItem(HISTORY_STORAGE_KEY);
  renderHistoryBadge();
  renderHistoryList();
  showToast("Translation history cleared.");
}

function renderHistoryList() {
  historyList.innerHTML = "";

  if (translationHistory.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-empty";
    empty.textContent = "No translations saved yet. Your recent translations will appear here.";
    historyList.appendChild(empty);
    return;
  }

  translationHistory.forEach((item) => {
    const card = document.createElement("div");
    card.className = "history-item";

    const meta = document.createElement("div");
    meta.className = "history-meta";

    const pair = document.createElement("span");
    pair.className = "history-pair";
    pair.textContent = `${LANGUAGE_NAMES[item.sourceLang]} → ${LANGUAGE_NAMES[item.targetLang]}`;

    const time = document.createElement("span");
    time.textContent = item.timestamp;

    meta.append(pair, time);

    const texts = document.createElement("div");
    texts.className = "history-texts";

    const src = document.createElement("p");
    src.className = "history-source";
    src.textContent = item.sourceText;

    const tgt = document.createElement("p");
    tgt.className = "history-target";
    tgt.textContent = item.translatedText;

    texts.append(src, tgt);

    const actions = document.createElement("div");
    actions.className = "history-actions";

    const loadBtn = document.createElement("button");
    loadBtn.type = "button";
    loadBtn.className = "history-action-btn";
    loadBtn.textContent = "Load";
    loadBtn.addEventListener("click", () => {
      sourceLangSelect.value = item.sourceLang;
      targetLangSelect.value = item.targetLang;
      previousSourceLang = item.sourceLang;
      sourceText.value = item.sourceText;
      targetText.value = item.translatedText;
      detectedLangBadge.classList.add("hidden");
      updateCharCounters();
      closeHistoryModal();
    });

    const copyItemBtn = document.createElement("button");
    copyItemBtn.type = "button";
    copyItemBtn.className = "history-action-btn";
    copyItemBtn.textContent = "Copy";
    copyItemBtn.addEventListener("click", async () => {
      await navigator.clipboard.writeText(item.translatedText);
      showToast("Copied translation to clipboard!");
    });

    actions.append(loadBtn, copyItemBtn);
    card.append(meta, texts, actions);
    historyList.appendChild(card);
  });
}

// ============================================================================
// Dark / Light Mode Toggle
// ============================================================================
function applySavedTheme() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute("data-theme");
  const nextTheme = currentTheme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", nextTheme);
  localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
}

// Start the application
init();