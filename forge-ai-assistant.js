(function () {
  'use strict';

  if (window.self !== window.top || document.getElementById('forge-ai-assistant')) return;
  if (new URLSearchParams(location.search).has('embed')) return;

  var KEY_NAME = 'forge:geminiKey';
  var MODEL = 'gemini-3.6-flash';
  var slug = location.pathname.split('/').pop().replace(/\.html?$/i, '').toLowerCase();
  var examples = {
    'arabic-letters': 'Create a short beginner lesson teaching the Arabic letter ب. Include its isolated, initial, medial, and final forms, three simple example words, transliteration, and short vowel marks. Keep the Arabic accurate.',
    autovideo: 'Write a 45-second beginner Arabic whiteboard lesson about greetings, with teacher narration, Arabic text with harakat, transliteration, and a short learner practice pause.',
    'avatar-narrator': 'Write a warm, natural 20-second welcome script for an educator introducing an online Arabic lesson.',
    'avatar-narrator-quick': 'Write a warm, natural 20-second welcome script for an educator introducing an online Arabic lesson.',
    'avatar-voice-clone': 'Write a warm, natural 20-second welcome script for an educator introducing an online Arabic lesson.',
    'video-studio': 'Create a 60-second educational explainer about how Arabic letters connect in words. Include narration, five visual scene prompts, and a short learner practice moment.',
    'prompt-video': 'Write one cohesive text-to-video prompt for a 30-second animated story. Specify the subject, action, setting, visual style, camera movement, consistent character details, and a clear ending. Avoid relying on legible on-screen text.',
    'chat-story': 'Create a short, respectful six-message chat story about friends arranging an Arabic study session. Make the dialogue sound natural and suitable for a vertical social video.',
    'quran-studio': 'Plan a reverent short video for Surah Al-Asr. Do not generate or alter Quranic wording; provide scene and visual guidance only, and leave the exact verse text to a trusted source.',
    'mujawwad-studio': 'Plan a calm, respectful visual treatment for a short Quran recitation. Do not invent Quran text, tajweed rules, or claims about a reciter; focus on visual pacing and mood.',
    'quiz-maker': 'Create five beginner-level multiple-choice questions about Islamic history, with one correct answer and a brief explanation. Avoid unverifiable religious quotations.',
    'hadith-card': 'Suggest an elegant hadith-card layout using exact wording and source details that I will supply. Do not invent or paraphrase hadith text.',
    'dua-card': 'Suggest a peaceful dua-card design using Arabic text and translation that I will supply. Do not invent or alter the dua.',
    'poem-follow': 'Create a clear bilingual layout plan for an Arabic poem recording using lyrics and translation that I will supply. Do not invent poem lines.',
    'map-journey': 'Write a concise narrated journey linking three places, with a clear transition and one accurate, checkable fact for each stop.',
    timeline: 'Draft a five-event timeline about the history of printing. Include dates and brief descriptions, and mark any date that should be verified before publishing.',
    'timeline-v2': 'Draft a five-event timeline about the history of printing. Include dates and brief descriptions, and mark any date that should be verified before publishing.',
    'time-line': 'Draft a five-event timeline about the history of printing. Include dates and brief descriptions, and mark any date that should be verified before publishing.',
    calendar: 'Create a clean monthly study-planner concept with a clear title, readable date labels, and space for weekly goals.',
    calligraphy: 'Suggest an animation and visual style for a short Arabic calligraphy piece using exact text that I will supply. Do not invent or modify sacred text.',
    chart: 'Suggest a simple chart-ready example comparing weekly study minutes across four subjects. Return clearly labeled values and a chart title.',
    maker: 'Write a 30-second travel-photo video narration with a short opening, three concise scene captions, and a gentle closing.',
    captions: 'Write a short, clearly spoken 15-second sample narration that I can record to test caption timing and punctuation.',
    broll: 'Write a 30-second explainer script with three distinct topics that would each be easy to illustrate with relevant b-roll.',
    thumbs: 'Create three accurate YouTube title options, a concise description, and a thumbnail concept for a beginner Arabic lesson.',
    bg: 'Describe a clean, simple replacement background for a friendly educator portrait, with colors and composition that keep the subject easy to see.',
    bgvideo: 'Describe a subtle video background for a talking-head Arabic lesson that keeps the speaker clear and avoids distracting motion.',
    'clip-assembler': 'Describe how to identify three self-contained, engaging short-video moments from a longer educational talk; prioritize complete thoughts and clean cut points.',
    audiogram: 'Write a short, expressive 15-second sample narration about learning a new skill that I can record for an audiogram test.',
    teleprompter: 'Write a natural 30-second spoken introduction to an online beginner Arabic lesson, with short sentences and comfortable pauses.',
    'screen-demo': 'Write a concise screen-recording talk track with an opening, three visible demonstration steps, and a closing.',
    upscale: 'Give me a short checklist for deciding whether this image needs enlargement or sharpening, and suggest what to inspect in the result.',
    'watermark-remover': 'Give me a short, careful test workflow for removing a mark from my own sample video while checking that important details are not damaged.',
    toolkit: 'Recommend a test export plan for a short vertical social video: target dimensions, a reasonable quality setting, and what to check after export.',
    'top-countdown': 'Write a lively 45-second top-five countdown script about beginner-friendly Arabic learning habits. State the ranking criterion and avoid unsupported claims.'
  };

  var title = (document.querySelector('h1') && document.querySelector('h1').innerText.trim()) ||
    (document.title || slug.replace(/[-_]/g, ' '));

  function node(tag, attrs, text) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'className') el.className = attrs[key];
      else if (key === 'style') el.style.cssText = attrs[key];
      else el.setAttribute(key, attrs[key]);
    });
    if (text) el.textContent = text;
    return el;
  }

  var style = node('style', {}, '');
  style.textContent = [
    '#forge-ai-assistant{position:fixed;right:16px;bottom:16px;z-index:2147483000;font:14px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#18202a}',
    '#forge-ai-assistant *{box-sizing:border-box}',
    '#forge-ai-assistant .forge-ai-open{border:0;border-radius:999px;background:#273a8a;color:#fff;padding:12px 17px;font-weight:700;box-shadow:0 6px 24px #0004;cursor:pointer}',
    '#forge-ai-assistant .forge-ai-panel{display:none;width:min(390px,calc(100vw - 24px));max-height:min(78vh,720px);overflow:auto;margin-bottom:10px;padding:16px;border:1px solid #cbd3e1;border-radius:14px;background:#fff;box-shadow:0 12px 36px #0004}',
    '#forge-ai-assistant .forge-ai-panel[aria-hidden="false"]{display:block}',
    '#forge-ai-assistant h2{font-size:17px;margin:0 0 6px}',
    '#forge-ai-assistant p{margin:4px 0 10px;color:#526174;font-size:12px}',
    '#forge-ai-assistant label{display:block;font-weight:650;margin:10px 0 4px}',
    '#forge-ai-assistant textarea,#forge-ai-assistant input{display:block;width:100%;font:inherit;border:1px solid #aeb8c7;border-radius:8px;padding:9px;background:#fff;color:#18202a}',
    '#forge-ai-assistant textarea{min-height:84px;resize:vertical}',
    '#forge-ai-assistant .forge-ai-row{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}',
    '#forge-ai-assistant .forge-ai-row button{border:1px solid #aeb8c7;border-radius:8px;background:#f4f6fb;padding:8px 11px;font:inherit;cursor:pointer}',
    '#forge-ai-assistant .forge-ai-row .forge-ai-primary{background:#273a8a;color:#fff;border-color:#273a8a}',
    '#forge-ai-assistant button:disabled{opacity:.55;cursor:wait}',
    '#forge-ai-assistant .forge-ai-status{min-height:18px;margin-top:8px;color:#344154;font-size:12px}',
    '#forge-ai-assistant .forge-ai-result{min-height:120px;max-height:34vh;overflow:auto;white-space:pre-wrap;background:#f7f8fb}',
    '@media(max-width:520px){#forge-ai-assistant{right:10px;bottom:10px}#forge-ai-assistant .forge-ai-panel{width:calc(100vw - 20px)}}'
  ].join('');
  document.head.appendChild(style);

  var root = node('div', { id: 'forge-ai-assistant' });
  var panel = node('section', { className: 'forge-ai-panel', 'aria-hidden': 'true', 'aria-label': 'Gemini tool assistant' });
  panel.appendChild(node('h2', {}, 'Gemini Tool Assistant'));
  panel.appendChild(node('p', {}, 'Describe the result you want. Gemini drafts content for this tool; review it before using it. Only tool labels and your request are sent, not your entered fields or uploaded media.'));

  var keyLabel = node('label', { for: 'forge-ai-key' }, 'Gemini API key (BYOK)');
  panel.appendChild(keyLabel);
  var keyHelp = node('a', {
    href: 'https://aistudio.google.com/apikey',
    target: '_blank',
    rel: 'noopener noreferrer'
  }, 'Get a Gemini API key from Google AI Studio');
  panel.appendChild(keyHelp);
  var key = node('input', { id: 'forge-ai-key', type: 'password', autocomplete: 'off', placeholder: 'Paste your Google AI Studio API key' });
  panel.appendChild(key);
  var keyRow = node('div', { className: 'forge-ai-row' });
  var saveKey = node('button', { type: 'button' }, 'Save key on this site');
  var clearKey = node('button', { type: 'button' }, 'Forget key');
  keyRow.appendChild(saveKey);
  keyRow.appendChild(clearKey);
  panel.appendChild(keyRow);

  panel.appendChild(node('label', { for: 'forge-ai-brief' }, 'What do you want to make?'));
  var brief = node('textarea', { id: 'forge-ai-brief', placeholder: 'Describe your audience, topic, style, and length.' });
  panel.appendChild(brief);
  var actionRow = node('div', { className: 'forge-ai-row' });
  var example = node('button', { type: 'button' }, 'Load a test example');
  var generate = node('button', { type: 'button', className: 'forge-ai-primary' }, 'Draft with Gemini');
  actionRow.appendChild(example);
  actionRow.appendChild(generate);
  panel.appendChild(actionRow);

  panel.appendChild(node('label', { for: 'forge-ai-result' }, 'Draft to review'));
  var result = node('textarea', { id: 'forge-ai-result', className: 'forge-ai-result', readonly: 'readonly', placeholder: 'Your draft will appear here.' });
  panel.appendChild(result);
  var resultRow = node('div', { className: 'forge-ai-row' });
  var copy = node('button', { type: 'button' }, 'Copy draft');
  var insert = node('button', { type: 'button' }, 'Put in a tool text field');
  var apply = node('button', { type: 'button', className: 'forge-ai-primary', style: 'display:none' }, '✨ Apply to Project');
  resultRow.appendChild(copy);
  resultRow.appendChild(insert);
  resultRow.appendChild(apply);
  panel.appendChild(resultRow);
  var status = node('div', { className: 'forge-ai-status', role: 'status', 'aria-live': 'polite' });
  panel.appendChild(status);

  var toggle = node('button', { className: 'forge-ai-open', type: 'button', 'aria-expanded': 'false' }, 'Gemini Assistant');
  root.appendChild(panel);
  root.appendChild(toggle);
  document.body.appendChild(root);

  function setStatus(message) {
    status.textContent = message;
  }

  function storedKey() {
    try { return localStorage.getItem(KEY_NAME) || ''; }
    catch (e) { return ''; }
  }

  toggle.addEventListener('click', function () {
    var open = panel.getAttribute('aria-hidden') === 'true';
    panel.setAttribute('aria-hidden', open ? 'false' : 'true');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && !key.value) key.value = storedKey();
    if (open) brief.focus();
  });

  saveKey.addEventListener('click', function () {
    var value = key.value.trim();
    if (!value) return setStatus('Paste an API key first.');
    try {
      localStorage.setItem(KEY_NAME, value);
      setStatus('Key saved in this browser for this site only.');
    } catch (e) {
      setStatus('Could not save the key in this browser. Check storage permissions.');
    }
  });

  clearKey.addEventListener('click', function () {
    key.value = '';
    try { localStorage.removeItem(KEY_NAME); }
    catch (e) { return setStatus('Could not clear the saved key. Check storage permissions.'); }
    setStatus('Saved key removed from this browser.');
  });

  example.addEventListener('click', function () {
    brief.value = examples[slug] || ('Create a small, testable example for ' + title +
      '. Return ready-to-use text or a prompt that fits this tool, and briefly state where I should use it.');
    setStatus('Example loaded. Add your own details or draft it as-is.');
    brief.focus();
  });

  function pageContext() {
    var headings = Array.prototype.slice.call(document.querySelectorAll('h1,h2,h3'))
      .filter(function (el) { return !root.contains(el); })
      .map(function (el) { return el.innerText.trim(); }).filter(Boolean).slice(0, 12);
    var labels = Array.prototype.slice.call(document.querySelectorAll('label'))
      .filter(function (el) { return !root.contains(el); })
      .map(function (el) { return el.innerText.trim(); }).filter(Boolean).slice(0, 18);
    var hints = Array.prototype.slice.call(document.querySelectorAll('textarea,input[placeholder],select'))
      .filter(function (el) { return !root.contains(el) && el.type !== 'password' && el.type !== 'file'; })
      .map(function (el) {
        return el.getAttribute('aria-label') || el.getAttribute('placeholder') ||
          (el.tagName === 'SELECT' ? Array.prototype.slice.call(el.options).map(function (o) { return o.text; }).join(', ') : '');
      }).filter(Boolean).slice(0, 18);
    return 'Tool: ' + title + '\nPage: ' + location.pathname + '\nSections: ' + headings.join(' | ') +
      '\nField labels: ' + labels.join(' | ') + '\nField hints/options: ' + hints.join(' | ');
  }

  generate.addEventListener('click', async function () {
    var apiKey = key.value.trim() || storedKey();
    var request = brief.value.trim();
    if (!apiKey) return setStatus('Add your Gemini API key. It is sent directly to Google and is not included in this site’s source code.');
    if (!request) return setStatus('Describe what you want to create, or load the test example.');
    generate.disabled = true;
    setStatus('Asking Gemini to draft tool-ready content…');
    var controller = new AbortController();
    var requestTimeout = setTimeout(function () { controller.abort(); }, 60000);
    try {
      var response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + MODEL + ':generateContent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: 'You are the content assistant for a creative tool. Use the supplied tool name, page sections, and form labels to understand what the tool can do. Produce ready-to-use text, a script, prompt, or data for this exact tool, not vague advice. Respect any output format implied by the visible fields. Do not claim to execute the tool. Keep the response concise and clearly usable.\n\nFor "StoryForge" or "Video Studio", you are an AI Video Agent. If the user wants a full project, you MUST return a valid JSON object wrapped in ```json blocks. The JSON should have: "topic", "vtype" (explainer, list, story, motivation, promo), "vlen" (30, 60, 90, 180), "format" (9:16, 16:9, 1:1), "voice" (e.g. am_michael, af_heart, bm_george, etc.), and "scenes" (an array of objects with "text" and optional "search" keywords and "voice").\n\nFor Quran, hadith, dua, or other sacred text, never invent or alter source wording; use only exact text supplied by the user and otherwise return visual/layout guidance with a clear reminder to verify.' }]
          },
          contents: [{ role: 'user', parts: [{ text: pageContext() + '\n\nUser request:\n' + request }] }],
          generationConfig: { temperature: 0.65, maxOutputTokens: 1400 }
        })
      });
      var data = await response.json();
      if (!response.ok) {
        var message = data && data.error && data.error.message;
        throw new Error(message || ('Gemini API returned HTTP ' + response.status));
      }
      var parts = data && data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts || [];
      var text = parts.map(function (part) { return part.text || ''; }).join('').trim();
      if (!text) {
        var blocked = data && data.promptFeedback && data.promptFeedback.blockReason;
        throw new Error(blocked ? 'Gemini blocked this request (' + blocked + '). Rephrase it.' : 'Gemini returned no draft.');
      }
      result.value = text;
      apply.style.display = (window.applyForgePlan && /```json|{.*"scenes":/s.test(text)) ? 'inline-block' : 'none';
      setStatus('Draft ready. Review it, then copy or place it in a tool text field.');
    } catch (error) {
      setStatus(error && error.name === 'AbortError' ? 'Draft failed: Gemini did not answer within 60 seconds.' :
        'Draft failed: ' + (error && error.message ? error.message : String(error)));
    } finally {
      clearTimeout(requestTimeout);
      generate.disabled = false;
    }
  });

  copy.addEventListener('click', async function () {
    if (!result.value) return setStatus('Generate or load a draft first.');
    try {
      await navigator.clipboard.writeText(result.value);
      setStatus('Draft copied.');
    } catch (e) {
      result.focus();
      result.select();
      setStatus('Clipboard access is unavailable; the draft is selected so you can copy it.');
    }
  });

  insert.addEventListener('click', function () {
    if (!result.value) return setStatus('Generate a draft first.');
    var fields = Array.prototype.slice.call(document.querySelectorAll('textarea,input[type="text"],[contenteditable="true"]'))
      .filter(function (el) {
        return !root.contains(el) && el.getClientRects().length && !el.disabled && !el.readOnly;
      });
    var score = function (el) {
      var text = [el.id, el.name, el.placeholder, el.getAttribute('aria-label')].join(' ').toLowerCase();
      return (/script|prompt|caption|story|narrat|content|text|topic|title|word|idea/.test(text) ? 2 : 0) +
        (el.tagName === 'TEXTAREA' ? 1 : 0);
    };
    fields.sort(function (a, b) { return score(b) - score(a); });
    if (!fields.length) return setStatus('No visible text field was found. Copy the draft and paste it where appropriate.');
    var target = fields[0];
    target.focus();
    if (target.isContentEditable) target.textContent = result.value;
    else target.value = result.value;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    setStatus('Draft placed in ' + (target.getAttribute('aria-label') || target.placeholder || target.id || 'the first matching text field') + '. Review before running the tool.');
  });

  apply.addEventListener('click', function () {
    if (!result.value || !window.applyForgePlan) return;
    try {
      var jsonStr = result.value;
      var match = jsonStr.match(/```json\s*([\s\S]*?)\s*```/) || [null, jsonStr];
      var plan = JSON.parse(match[1]);
      window.applyForgePlan(plan);
      setStatus('AI plan applied to the tool!');
    } catch (e) {
      setStatus('Could not parse the AI plan. Check the draft for valid JSON.');
    }
  });
})();
