/* ==========================================================================
   ENERGY QUEST: THE JOURNEY TO POWER CITY
   Web Speech API Voice Recognition Controller & Strict Phrase Matcher

   Key Guarantees:
   - Exact word / phrase token matching (no broad fuzzy matching).
   - Special two-stage recognition for COAL and OIL:
       Stage 1: listens for the exact word ("coal" / "oil").
       Stage 2: prompts "Try saying it in a sentence!" ("This is coal!" / "This is oil!")
                and checks whether the target word appears as a separate word.
     Never accepts "cold" as COAL or "I'll" / "all" as OIL.
   - Checks all available speech-recognition alternatives (maxAlternatives = 5).
   - Session generation ID prevents stale callbacks from triggering movement
     or accepting multiple simultaneous attempts.
   ========================================================================== */
(function (global) {
  'use strict';

  const SpeechRecognitionCtor = global.SpeechRecognition || global.webkitSpeechRecognition || null;

  /**
   * Only strictly equivalent ASR compound-word tokenization forms of the exact
   * same English vocabulary word (NOT synonyms or alternative vocabulary).
   */
  const ASR_COMPOUND_NORMALIZATION = [
    [/\bnonrenewable\b/g, 'non renewable'],
    [/\bhydro power\b/g, 'hydropower'],
    [/\boff shore\b/g, 'offshore'],
    [/\bon shore\b/g, 'onshore']
  ];

  /**
   * Normalizes speech text:
   * - Lowercase
   * - Convert curly apostrophes to straight apostrophe (so "I'll" stays "i'll"!)
   * - Convert hyphens / dashes to spaces (so "non-renewable" == "non renewable")
   * - Remove punctuation except apostrophes and letters/digits/spaces
   * - Collapse multiple spaces & trim
   */
  function normalizeText(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.toLowerCase();
    s = s.replace(/[\u2018\u2019\u2032]/g, "'");
    s = s.replace(/[-\u2010\u2011\u2012\u2013\u2014\u2015]/g, ' ');
    s = s.replace(/[^a-z0-9'\s]/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    ASR_COMPOUND_NORMALIZATION.forEach(function (pair) {
      s = s.replace(pair[0], pair[1]);
    });
    // Clean stray standalone apostrophes while preserving contractions like "i'll"
    s = s.replace(/(^|\s)'+|'+(\s|$)/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function tokenize(normalized) {
    if (!normalized) return [];
    return normalized.split(' ').filter(Boolean);
  }

  /**
   * Returns true if targetTokens appear as an exact contiguous sequence inside
   * candidateTokens.
   */
  function containsExactTokenSequence(candidateTokens, targetTokens) {
    if (targetTokens.length === 0 || candidateTokens.length < targetTokens.length) {
      return false;
    }
    for (let i = 0; i <= candidateTokens.length - targetTokens.length; i++) {
      let ok = true;
      for (let j = 0; j < targetTokens.length; j++) {
        if (candidateTokens[i + j] !== targetTokens[j]) {
          ok = false;
          break;
        }
      }
      if (ok) return true;
    }
    return false;
  }

  /**
   * Evaluates one or more speech transcripts against a vocabulary entry.
   * Pure function so it can be unit-tested thoroughly in Google Chrome.
   *
   * @param {Object} vocabEntry - Entry from VOCABULARY_DB
   * @param {string[]} transcripts - Main + alternative transcripts from Web Speech API
   * @param {Object} options - { stage: 1 | 2 }
   * @returns {Object} { matched, matchedTranscript, bestHeard, feedbackCode, hintMessage }
   */
  function matchTranscripts(vocabEntry, transcripts, options) {
    const opts = options || {};
    const stage = opts.stage || 1;
    const rawList = Array.isArray(transcripts) ? transcripts : [String(transcripts || '')];
    const cleanList = rawList.map(function (t) { return String(t || '').trim(); }).filter(Boolean);
    const bestHeard = cleanList[0] || '';

    if (!vocabEntry || cleanList.length === 0) {
      return {
        matched: false,
        matchedTranscript: '',
        bestHeard: '',
        feedbackCode: 'no_speech',
        hintMessage: null
      };
    }

    const targetNorm = normalizeText(vocabEntry.spokenTarget || vocabEntry.term);
    const targetTokens = tokenize(targetNorm);

    // Special two-stage matcher for short tricky words: COAL and OIL
    if (vocabEntry.requiresSentenceFallback) {
      // Check every alternative returned by Web Speech API
      for (let i = 0; i < cleanList.length; i++) {
        const norm = normalizeText(cleanList[i]);
        const tokens = tokenize(norm);

        // Exact standalone word ("coal" / "oil") OR exact separate word in a sentence
        // ("This is coal.", "I see oil.").
        // NOTE: "cold", "i'll", "all", "coil", "boil", "soil", "call", "goal" are all
        // distinct tokens and will NEVER match targetTokens[0].
        if (stage === 1) {
          if (tokens.length === 1 && tokens[0] === targetTokens[0]) {
            return {
              matched: true,
              matchedTranscript: cleanList[i],
              bestHeard: bestHeard,
              feedbackCode: 'exact_word',
              hintMessage: null
            };
          }
          // If a student already spoke a clear complete sentence on attempt 1 containing
          // the exact standalone word (e.g., "This is coal"), accept it rather than
          // confusing the student by rejecting the exact sentence prompt.
          if (tokens.length > 1 && tokens.includes(targetTokens[0])) {
            return {
              matched: true,
              matchedTranscript: cleanList[i],
              bestHeard: bestHeard,
              feedbackCode: 'exact_in_sentence',
              hintMessage: null
            };
          }
        } else {
          // Stage 2+: Student repeats sentence such as "This is coal!" / "I see oil!"
          if (tokens.includes(targetTokens[0])) {
            return {
              matched: true,
              matchedTranscript: cleanList[i],
              bestHeard: bestHeard,
              feedbackCode: 'exact_in_sentence',
              hintMessage: null
            };
          }
        }
      }

      // Not recognized: stage 1 -> prompt sentence mode; stage 2+ -> encouraging close retry
      return {
        matched: false,
        matchedTranscript: '',
        bestHeard: bestHeard,
        feedbackCode: stage === 1 ? 'sentence_prompt' : 'close_retry',
        hintMessage: null
      };
    }

    // Standard strict exact-phrase matcher for all other vocabulary items
    let singularFossilFuelHeard = false;
    for (let i = 0; i < cleanList.length; i++) {
      const norm = normalizeText(cleanList[i]);
      const tokens = tokenize(norm);

      if (containsExactTokenSequence(tokens, targetTokens)) {
        return {
          matched: true,
          matchedTranscript: cleanList[i],
          bestHeard: bestHeard,
          feedbackCode: norm === targetNorm ? 'exact_phrase' : 'exact_in_sentence',
          hintMessage: null
        };
      }

      if (vocabEntry.id === 'fossil-fuels' && containsExactTokenSequence(tokens, ['fossil', 'fuel'])) {
        singularFossilFuelHeard = true;
      }
    }

    return {
      matched: false,
      matchedTranscript: '',
      bestHeard: bestHeard,
      feedbackCode: 'retry',
      hintMessage: singularFossilFuelHeard
        ? 'Almost! Remember the plural "s": try saying the whole phrase with "fuels"!'
        : null
    };
  }

  /**
   * SpeechController wraps the browser Web Speech API with strict lifecycle
   * and concurrency guards so overlapping attempts cannot happen.
   */
  class SpeechController {
    constructor(callbacks) {
      this.supported = Boolean(SpeechRecognitionCtor);
      this.callbacks = callbacks || {};
      this.recognition = null;
      this.listening = false;
      this.locked = false; // True during character movement / pause / transition
      this.sessionId = 0;
      this.activeSessionId = 0;
      this.currentVocab = null;
      this.currentStage = 1;
      this.gotResultForSession = false;
      this.lastError = null;
      this.permissionState = 'unknown'; // 'unknown' | 'granted' | 'denied'
    }

    isSupported() {
      return this.supported;
    }

    setLocked(isLocked) {
      this.locked = Boolean(isLocked);
      if (this.locked) {
        this.stop();
      }
    }

    /**
     * Stops any active recognition cleanly and invalidates its session ID
     * so stale browser events are safely ignored.
     */
    stop() {
      this.sessionId += 1;
      this.listening = false;
      this.currentVocab = null;
      const rec = this.recognition;
      this.recognition = null;
      if (rec) {
        try {
          rec.onstart = null;
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          rec.abort();
        } catch (e) {}
      }
      if (typeof this.callbacks.onStateChange === 'function') {
        this.callbacks.onStateChange('idle');
      }
    }

    /**
     * Starts listening for a single encounter attempt.
     * Prevents simultaneous overlapping sessions.
     */
    start(vocabEntry, options) {
      if (this.locked || !vocabEntry) return false;
      if (!this.supported) {
        this.lastError = 'unsupported';
        if (typeof this.callbacks.onError === 'function') {
          this.callbacks.onError({
            code: 'unsupported',
            message: 'Voice recognition requires Google Chrome or Edge. Use Teacher Accept anytime!'
          });
        }
        return false;
      }

      // Cleanly cancel any previous recognition first
      this.stop();

      const opts = options || {};
      const mySessionId = ++this.sessionId;
      this.activeSessionId = mySessionId;
      this.currentVocab = vocabEntry;
      this.currentStage = opts.stage || 1;
      this.gotResultForSession = false;
      this.lastError = null;

      let rec;
      try {
        rec = new SpeechRecognitionCtor();
      } catch (e) {
        this.lastError = 'init-error';
        if (typeof this.callbacks.onError === 'function') {
          this.callbacks.onError({
            code: 'init-error',
            message: 'Could not start the microphone. Try clicking the Mic button or Teacher Accept.'
          });
        }
        return false;
      }

      rec.lang = 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 5;

      const self = this;

      rec.onstart = function () {
        if (mySessionId !== self.sessionId) return;
        self.listening = true;
        self.permissionState = 'granted';
        if (typeof self.callbacks.onStateChange === 'function') {
          self.callbacks.onStateChange('listening');
        }
      };

      rec.onresult = function (event) {
        if (mySessionId !== self.sessionId || self.locked) return;

        let interimTranscript = '';
        let finalAlternatives = [];
        let hasFinal = false;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result.isFinal) {
            hasFinal = true;
            for (let j = 0; j < result.length; j++) {
              const alt = result[j];
              if (alt && alt.transcript) {
                finalAlternatives.push(alt.transcript);
              }
            }
          } else {
            if (result[0] && result[0].transcript) {
              interimTranscript += result[0].transcript + ' ';
            }
          }
        }

        if (!hasFinal) {
          const cleanInterim = interimTranscript.trim();
          if (cleanInterim && typeof self.callbacks.onInterim === 'function') {
            self.callbacks.onInterim(cleanInterim);
          }
          return;
        }

        // Prevent processing multiple final results for the same session
        if (self.gotResultForSession) return;
        self.gotResultForSession = true;
        self.listening = false;
        self.sessionId += 1; // Invalidate further events from this session

        const vocab = self.currentVocab;
        const stage = self.currentStage;
        self.currentVocab = null;
        self.recognition = null;

        try { rec.abort(); } catch (e) {}

        const outcome = matchTranscripts(vocab, finalAlternatives, { stage: stage });
        outcome.alternatives = finalAlternatives;
        outcome.vocabId = vocab.id;
        outcome.stage = stage;

        if (typeof self.callbacks.onStateChange === 'function') {
          self.callbacks.onStateChange('idle');
        }
        if (typeof self.callbacks.onResult === 'function') {
          self.callbacks.onResult(outcome);
        }
      };

      rec.onerror = function (event) {
        if (mySessionId !== self.sessionId) return;
        const err = (event && event.error) || 'unknown';
        self.lastError = err;
        self.listening = false;
        self.recognition = null;
        self.sessionId += 1;

        if (err === 'not-allowed' || err === 'service-not-allowed') {
          self.permissionState = 'denied';
        }

        if (typeof self.callbacks.onStateChange === 'function') {
          self.callbacks.onStateChange('idle');
        }

        // Map browser errors to friendly, non-disruptive classroom messages
        let message = '';
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          message = 'Microphone permission was blocked. Allow mic access in Chrome, or use Teacher Accept.';
        } else if (err === 'audio-capture') {
          message = 'No microphone detected. Check your mic connection, or use Teacher Accept.';
        } else if (err === 'no-speech') {
          message = 'No speech heard. Press the microphone and speak clearly!';
        } else if (err === 'network') {
          message = 'Speech service needs internet in Chrome. Try again or use Teacher Accept.';
        } else if (err === 'aborted') {
          return; // Expected when we cancel/pause
        } else {
          message = 'Microphone paused briefly. Press Try Speaking again!';
        }

        if (typeof self.callbacks.onError === 'function') {
          self.callbacks.onError({ code: err, message: message });
        }
      };

      rec.onend = function () {
        if (mySessionId !== self.sessionId) return;
        const hadResult = self.gotResultForSession;
        self.listening = false;
        self.recognition = null;
        self.sessionId += 1;
        if (typeof self.callbacks.onStateChange === 'function') {
          self.callbacks.onStateChange('idle');
        }
        if (!hadResult && typeof self.callbacks.onNoSpeech === 'function') {
          self.callbacks.onNoSpeech();
        }
      };

      this.recognition = rec;
      try {
        rec.start();
        return true;
      } catch (e) {
        this.recognition = null;
        this.listening = false;
        this.sessionId += 1;
        if (typeof this.callbacks.onError === 'function') {
          this.callbacks.onError({
            code: 'start-error',
            message: 'Click the microphone button to start listening.'
          });
        }
        return false;
      }
    }

    /**
     * Quick diagnostic probe info for the classroom setup/diagnostics panel.
     */
    getDiagnostics() {
      return {
        supported: this.supported,
        apiName: global.SpeechRecognition
          ? 'SpeechRecognition'
          : (global.webkitSpeechRecognition ? 'webkitSpeechRecognition' : 'None'),
        permissionState: this.permissionState,
        lastError: this.lastError,
        protocol: global.location ? global.location.protocol : 'unknown',
        userAgent: navigator.userAgent || ''
      };
    }
  }

  global.EnergyQuest = global.EnergyQuest || {};
  global.EnergyQuest.normalizeSpeechText = normalizeText;
  global.EnergyQuest.matchSpeechTranscripts = matchTranscripts;
  global.EnergyQuest.SpeechController = SpeechController;
})(window);
