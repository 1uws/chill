import { useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

// Spoken names for punctuation / special characters so the TTS voice
// actually says them instead of skipping over them.
const SPECIAL_NAMES = {
  '.': 'period',
  '...': 'ellipsis',
  '…': 'ellipsis',
  ',': 'comma',
  '!': 'exclamation mark',
  '?': 'question mark',
  ';': 'semicolon',
  ':': 'colon',
  '-': 'hyphen',
  '–': 'en dash',
  '—': 'em dash',
  '(': 'left parenthesis',
  ')': 'right parenthesis',
  '[': 'left bracket',
  ']': 'right bracket',
  '{': 'left brace',
  '}': 'right brace',
  '<': 'less than',
  '>': 'greater than',
  '"': 'quotation mark',
  "'": 'apostrophe',
  '`': 'backtick',
  '~': 'tilde',
  '@': 'at sign',
  '#': 'number sign',
  '$': 'dollar sign',
  '%': 'percent sign',
  '^': 'caret',
  '&': 'ampersand',
  '*': 'asterisk',
  '+': 'plus sign',
  '=': 'equals sign',
  '/': 'slash',
  '\\': 'backslash',
  '|': 'vertical bar',
  '_': 'underscore',
  '。': 'period',
  '，': 'comma',
  '！': 'exclamation mark',
  '？': 'question mark',
  '；': 'semicolon',
  '：': 'colon',
  '、': 'comma',
  '（': 'left parenthesis',
  '）': 'right parenthesis',
  '《': 'left angle bracket',
  '》': 'right angle bracket',
};

// Split text into tokens: words, whitespace, and non-word characters.
// Each token is shown one at a time.
function tokenize(text) {
  const regex = /(\r\n|\n|\s+)|([\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*)|([^\s\p{L}\p{N}]+)/gu;
  const tokens = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match[1] !== undefined) {
      // Keep newlines as visible breaks; skip ordinary spaces between words.
      if (/[\r\n]/.test(match[1])) {
        tokens.push({ type: 'newline', text: match[1] });
      }
    } else if (match[2] !== undefined) {
      tokens.push({ type: 'word', text: match[2] });
    } else if (match[3] !== undefined) {
      tokens.push({ type: 'punct', text: match[3] });
    }
  }
  return tokens;
}

function describeChar(char) {
  if (/\p{Extended_Pictographic}/u.test(char)) return 'emoji';
  return char;
}

// What the TTS voice should say for a token.
function tokenSpeechText(token) {
  if (token.type === 'word') return token.text;
  if (token.type === 'punct') {
    if (SPECIAL_NAMES[token.text]) return SPECIAL_NAMES[token.text];
    return [...token.text].map((c) => SPECIAL_NAMES[c] || describeChar(c)).join(' ');
  }
  return ''; // whitespace is a silent pause
}

// What to render on screen for a token.
function tokenDisplay(token) {
  if (token.type === 'newline') return '↵';
  return token.text;
}

// How long each token stays on screen, based on words-per-minute.
function tokenDuration(token, wpm) {
  const base = 60000 / wpm;
  switch (token.type) {
    case 'word':
      return base;
    case 'punct':
      return Math.max(120, base * 0.5);
    case 'space':
      return Math.max(50, base * 0.25);
    case 'newline':
      return Math.max(120, base * 0.5);
    default:
      return base;
  }
}

const DEFAULT_TEXT =
  'Slow reading is a technique that trains your brain to focus on one word at a time. ' +
  'Punctuation matters: commas, periods, question marks, and exclamation points! ' +
  'Even symbols like # $ % & * + = / < > @ are spoken aloud.';

export default function App() {
  const [text, setText] = useState(DEFAULT_TEXT);
  const [draftText, setDraftText] = useState(DEFAULT_TEXT);
  const [showTextDialog, setShowTextDialog] = useState(false);
  const [showWpmDialog, setShowWpmDialog] = useState(false);
  const [wpm, setWpm] = useState(15);
  const [draftWpm, setDraftWpm] = useState(15);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [running, setRunning] = useState(false);
  const [runId, setRunId] = useState(0);

  const tokens = useMemo(() => tokenize(text), [text]);

  // Keep TTS + speed in refs so toggling them mid-run doesn't re-trigger speech.
  const ttsRef = useRef(ttsEnabled);
  const wpmRef = useRef(wpm);
  useEffect(() => { ttsRef.current = ttsEnabled; }, [ttsEnabled]);
  useEffect(() => { wpmRef.current = wpm; }, [wpm]);

  function speakToken(token) {
    if (!ttsRef.current) return;
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const speechText = tokenSpeechText(token);
    if (!speechText) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }

  // Advance one token at a time; speak it as it appears.
  useEffect(() => {
    if (!running) return;
    if (tokens.length === 0) {
      setRunning(false);
      return;
    }
    const token = tokens[currentIndex];
    speakToken(token);
    const duration = tokenDuration(token, wpmRef.current);
    const timer = setTimeout(() => {
      if (currentIndex >= tokens.length - 1) {
        setRunning(false);
      } else {
        setCurrentIndex(currentIndex + 1);
      }
    }, duration);
    return () => clearTimeout(timer);
  }, [running, currentIndex, tokens, runId]);

  function cancelSpeech() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  function stop() {
    setRunning(false);
    cancelSpeech();
  }

  function start() {
    if (tokens.length === 0) return;
    if (currentIndex >= tokens.length - 1) setCurrentIndex(0);
    setRunId((n) => n + 1);
    setRunning(true);
  }

  function restart() {
    stop();
    setCurrentIndex(0);
  }

  function prev() {
    stop();
    setCurrentIndex((i) => Math.max(0, i - 1));
  }

  function next() {
    stop();
    setCurrentIndex((i) => Math.min(tokens.length - 1, i + 1));
  }

  function openTextDialog() {
    setDraftText(text);
    setShowTextDialog(true);
  }

  function saveText() {
    stop();
    setText(draftText);
    setCurrentIndex(0);
    setShowTextDialog(false);
  }

  function openWpmDialog() {
    setDraftWpm(wpm);
    setShowWpmDialog(true);
  }

  function saveWpm() {
    const value = Math.min(1000, Math.max(30, Math.round(Number(draftWpm) || wpm)));
    setWpm(value);
    setShowWpmDialog(false);
  }

  const current = tokens[currentIndex];

  return (
    <div className="app">
      <header className="toolbar">
        <button onClick={openTextDialog}>📝 Text</button>
        <button onClick={restart}>⏮ Restart</button>
        {running ? (
          <button onClick={stop}>⏹ Stop</button>
        ) : (
          <button onClick={start}>▶ Run</button>
        )}
        <button onClick={prev} disabled={currentIndex <= 0}>⏪ Prev</button>
        <button onClick={next} disabled={currentIndex >= tokens.length - 1}>⏩ Next</button>
        <button onClick={openWpmDialog}>⚙️ {wpm} WPM</button>
        <button onClick={() => setTtsEnabled((v) => !v)}>
          {ttsEnabled ? '🔊 TTS On' : '🔇 TTS Off'}
        </button>
      </header>

      <main className="stage">
        {current ? (
          <div className={`word ${current.type}`}>{tokenDisplay(current)}</div>
        ) : (
          <div className="word empty">(no text)</div>
        )}
        <div className="progress">
          {tokens.length > 0 ? `${currentIndex + 1} / ${tokens.length}` : '0 / 0'}
        </div>
      </main>

      {showTextDialog && (
        <div className="overlay" onClick={() => setShowTextDialog(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>Enter your text</h2>
            <textarea
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              rows={12}
              placeholder="Paste or type long text here…"
            />
            <div className="dialog-actions">
              <button onClick={() => setShowTextDialog(false)}>Cancel</button>
              <button onClick={saveText}>Save</button>
            </div>
          </div>
        </div>
      )}

      {showWpmDialog && (
        <div className="overlay" onClick={() => setShowWpmDialog(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h2>Reading speed</h2>
            <label>
              Words per minute
              <input
                type="number"
                min="5"
                max="30"
                value={draftWpm}
                onChange={(e) => setDraftWpm(e.target.value)}
              />
            </label>
            <div className="dialog-actions">
              <button onClick={() => setShowWpmDialog(false)}>Cancel</button>
              <button onClick={saveWpm}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
