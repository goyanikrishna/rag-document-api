/**
 * Returns the self-contained, Shadow DOM vanilla JavaScript chat widget.
 * Zero external dependencies — works in React, Next.js, Vue, PHP, WordPress, or plain HTML.
 */
export function getWidgetScript(): string {
  return `(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var scriptEl = document.currentScript;
  if (!scriptEl) {
    var scripts = document.querySelectorAll('script[data-widget-key]');
    scriptEl = scripts[scripts.length - 1];
  }
  if (!scriptEl) return;

  var widgetKey = scriptEl.getAttribute('data-widget-key');
  if (!widgetKey) {
    console.error('[DocIntelligence Widget] Missing data-widget-key attribute.');
    return;
  }

  var apiBase = scriptEl.getAttribute('data-api-base');
  if (!apiBase) {
    try {
      apiBase = new URL(scriptEl.src).origin;
    } catch (e) {
      apiBase = window.location.origin;
    }
  }
  apiBase = apiBase.replace(/\\/+$/, '');

  if (document.getElementById('doc-intel-widget-host')) return;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMarkdown(text) {
    var html = escapeHtml(text || '');
    html = html.replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>');
    html = html.replace(/\`([^\`]+)\`/g, '<code>$1</code>');
    html = html.replace(/\\n/g, '<br>');
    return html;
  }

  var state = {
    isOpen: false,
    isLoading: false,
    abortController: null,
    config: {
      widget_enabled: true,
      widget_title: 'Ask AI Assistant',
      welcome_message: 'Hi! Ask me anything about our documents.',
      primary_color: '#2563eb'
    },
    messages: []
  };

  var host = document.createElement('div');
  host.id = 'doc-intel-widget-host';
  host.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';

  function mountHost() {
    if (!document.body || document.getElementById('doc-intel-widget-host')) return;
    document.body.appendChild(host);
  }

  var shadow = host.attachShadow({ mode: 'open' });

  function renderShell() {
    var color = state.config.primary_color || '#2563eb';
    shadow.innerHTML = [
      '<style>',
      '  * { box-sizing: border-box; margin: 0; padding: 0; }',
      '  .di-launcher {',
      '    width: 56px; height: 56px; border-radius: 9999px; border: none; cursor: pointer;',
      '    background: ' + color + '; color: #ffffff; display: flex; align-items: center; justify-content: center;',
      '    box-shadow: 0 10px 25px rgba(15, 23, 42, 0.25); transition: transform 0.18s ease, box-shadow 0.18s ease;',
      '  }',
      '  .di-launcher:hover { transform: scale(1.06); box-shadow: 0 14px 30px rgba(15, 23, 42, 0.32); }',
      '  .di-modal {',
      '    position: fixed; bottom: 88px; right: 20px; width: 380px; max-width: calc(100vw - 24px);',
      '    height: 540px; max-height: calc(100vh - 110px); background: #ffffff; border-radius: 16px;',
      '    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.28); border: 1px solid #e2e8f0;',
      '    display: none; flex-direction: column; overflow: hidden;',
      '  }',
      '  .di-modal.open { display: flex; }',
      '  .di-header {',
      '    background: ' + color + '; color: #ffffff; padding: 14px 16px;',
      '    display: flex; align-items: center; justify-content: space-between; flex-shrink: 0;',
      '  }',
      '  .di-title { font-size: 15px; font-weight: 600; line-height: 1.3; }',
      '  .di-subtitle { font-size: 11px; opacity: 0.85; margin-top: 2px; }',
      '  .di-header-actions { display: flex; gap: 6px; }',
      '  .di-icon-btn {',
      '    background: rgba(255,255,255,0.16); border: none; color: #fff; width: 28px; height: 28px;',
      '    border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center;',
      '    font-size: 14px; transition: background 0.15s;',
      '  }',
      '  .di-icon-btn:hover { background: rgba(255,255,255,0.28); }',
      '  .di-messages {',
      '    flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px;',
      '    background: #f8fafc; scroll-behavior: smooth;',
      '  }',
      '  .di-messages::-webkit-scrollbar { width: 6px; }',
      '  .di-messages::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 9999px; }',
      '  .di-msg {',
      '    max-width: 85%; padding: 10px 13px; border-radius: 12px; font-size: 13.5px; line-height: 1.5;',
      '    word-break: break-word;',
      '  }',
      '  .di-msg.user {',
      '    align-self: flex-end; background: ' + color + '; color: #ffffff; border-bottom-right-radius: 4px;',
      '  }',
      '  .di-msg.assistant {',
      '    align-self: flex-start; background: #ffffff; color: #0f172a; border: 1px solid #e2e8f0;',
      '    border-bottom-left-radius: 4px;',
      '  }',
      '  .di-msg.assistant code { background: #f1f5f9; padding: 1px 5px; border-radius: 4px; font-size: 12px; }',
      '  .di-sources { margin-top: 8px; padding-top: 6px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; }',
      '  .di-form {',
      '    padding: 10px 12px; border-top: 1px solid #e2e8f0; background: #ffffff;',
      '    display: flex; gap: 8px; align-items: flex-end; flex-shrink: 0;',
      '  }',
      '  .di-input {',
      '    flex: 1; resize: none; border: 1px solid #cbd5e1; border-radius: 10px; padding: 9px 12px;',
      '    font-size: 13.5px; font-family: inherit; max-height: 96px; outline: none; color: #0f172a;',
      '  }',
      '  .di-input:focus { border-color: ' + color + '; }',
      '  .di-send {',
      '    background: ' + color + '; color: #ffffff; border: none; border-radius: 10px;',
      '    padding: 9px 14px; font-size: 13px; font-weight: 600; cursor: pointer; flex-shrink: 0;',
      '  }',
      '  .di-send:disabled { opacity: 0.5; cursor: not-allowed; }',
      '  .di-typing { font-size: 12px; color: #64748b; font-style: italic; }',
      '</style>',
      '<div class="di-modal" id="di-modal">',
      '  <div class="di-header">',
      '    <div>',
      '      <div class="di-title" id="di-title">' + escapeHtml(state.config.widget_title) + '</div>',
      '      <div class="di-subtitle">Powered by Document AI</div>',
      '    </div>',
      '    <div class="di-header-actions">',
      '      <button class="di-icon-btn" id="di-clear" title="Clear chat">&#x21bb;</button>',
      '      <button class="di-icon-btn" id="di-close" title="Close">&#x2715;</button>',
      '    </div>',
      '  </div>',
      '  <div class="di-messages" id="di-messages"></div>',
      '  <form class="di-form" id="di-form">',
      '    <textarea class="di-input" id="di-input" rows="1" placeholder="Ask a question..."></textarea>',
      '    <button class="di-send" id="di-send" type="submit">Send</button>',
      '  </form>',
      '</div>',
      '<button class="di-launcher" id="di-launcher" aria-label="Open chat">',
      '  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
      '    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>',
      '  </svg>',
      '</button>'
    ].join('\\n');

    bindEvents();
    renderMessages();
  }

  function renderMessages() {
    var list = shadow.getElementById('di-messages');
    if (!list) return;
    list.innerHTML = '';

    state.messages.forEach(function (msg) {
      var div = document.createElement('div');
      div.className = 'di-msg ' + msg.role;
      if (msg.role === 'user') {
        div.textContent = msg.content;
      } else {
        div.innerHTML = msg.content ? formatMarkdown(msg.content) : '<span class="di-typing">Thinking...</span>';
        if (msg.sources && msg.sources.length > 0) {
          var seen = {};
          var labels = [];
          msg.sources.forEach(function (s) {
            var label = s.document_name + (s.page_number ? ' (p.' + s.page_number + ')' : '');
            if (!seen[label]) {
              seen[label] = true;
              labels.push(escapeHtml(label));
            }
          });
          var srcDiv = document.createElement('div');
          srcDiv.className = 'di-sources';
          srcDiv.innerHTML = 'Sources: ' + labels.join(', ');
          div.appendChild(srcDiv);
        }
      }
      list.appendChild(div);
    });

    list.scrollTop = list.scrollHeight;
  }

  function toggleModal(forceState) {
    state.isOpen = typeof forceState === 'boolean' ? forceState : !state.isOpen;
    var modal = shadow.getElementById('di-modal');
    if (modal) {
      modal.classList.toggle('open', state.isOpen);
    }
    if (state.isOpen) {
      var input = shadow.getElementById('di-input');
      if (input) input.focus();
    }
  }

  async function sendQuestion(question) {
    if (!question || state.isLoading) return;
    if (state.abortController) {
      state.abortController.abort();
    }
    state.abortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    state.isLoading = true;
    var sendBtn = shadow.getElementById('di-send');
    if (sendBtn) sendBtn.disabled = true;

    state.messages.push({ role: 'user', content: question });
    var assistantMsg = { role: 'assistant', content: '', sources: [] };
    state.messages.push(assistantMsg);
    renderMessages();

    var listEl = shadow.getElementById('di-messages');
    var activeBubble = listEl ? listEl.lastElementChild : null;

    function updateStreamingBubble() {
      if (!activeBubble || !listEl) {
        renderMessages();
        return;
      }
      activeBubble.innerHTML = assistantMsg.content
        ? formatMarkdown(assistantMsg.content)
        : '<span class="di-typing">Thinking...</span>';
      listEl.scrollTop = listEl.scrollHeight;
    }

    try {
      var res = await fetch(apiBase + '/api/widget/' + encodeURIComponent(widgetKey) + '/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: question, stream: true }),
        signal: state.abortController ? state.abortController.signal : undefined
      });

      if (!res.ok) {
        var errJson = await res.json().catch(function () { return {}; });
        assistantMsg.content = errJson.message || 'Unable to process your question right now.';
        renderMessages();
        return;
      }

      var contentType = res.headers.get('content-type') || '';
      if (contentType.indexOf('text/event-stream') !== -1 && res.body) {
        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buffer = '';

        while (true) {
          var step = await reader.read();
          if (step.done) break;
          buffer += decoder.decode(step.value, { stream: true });
          var events = buffer.split('\\n\\n');
          buffer = events.pop() || '';

          events.forEach(function (rawEvent) {
            var lines = rawEvent.split('\\n');
            var eventType = 'message';
            var dataStr = '';
            lines.forEach(function (line) {
              if (line.indexOf('event:') === 0) eventType = line.slice(6).trim();
              if (line.indexOf('data:') === 0) dataStr += line.slice(5).trim();
            });
            if (!dataStr || dataStr === '[DONE]') return;
            try {
              var parsed = JSON.parse(dataStr);
              if (eventType === 'metadata' && parsed.sources) {
                assistantMsg.sources = parsed.sources;
              } else if (eventType === 'content' && parsed.text) {
                assistantMsg.content += parsed.text;
                updateStreamingBubble();
              } else if (eventType === 'error' && parsed.message) {
                assistantMsg.content = parsed.message;
                updateStreamingBubble();
              }
            } catch (e) {}
          });
        }
        renderMessages();
      } else {
        var json = await res.json();
        assistantMsg.content = (json.data && json.data.answer) || 'No response.';
        assistantMsg.sources = (json.data && json.data.sources) || [];
        renderMessages();
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      assistantMsg.content = 'Connection error. Please try again.';
      renderMessages();
    } finally {
      state.abortController = null;
      state.isLoading = false;
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function bindEvents() {
    var launcher = shadow.getElementById('di-launcher');
    var closeBtn = shadow.getElementById('di-close');
    var clearBtn = shadow.getElementById('di-clear');
    var form = shadow.getElementById('di-form');
    var input = shadow.getElementById('di-input');

    if (launcher) launcher.addEventListener('click', function () { toggleModal(); });
    if (closeBtn) closeBtn.addEventListener('click', function () { toggleModal(false); });
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (state.abortController) {
          state.abortController.abort();
          state.abortController = null;
        }
        state.isLoading = false;
        var sendBtn = shadow.getElementById('di-send');
        if (sendBtn) sendBtn.disabled = false;
        state.messages = [{ role: 'assistant', content: state.config.welcome_message }];
        renderMessages();
      });
    }
    if (input) {
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          var val = input.value.trim();
          if (val) {
            input.value = '';
            sendQuestion(val);
          }
        }
      });
    }
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!input) return;
        var val = input.value.trim();
        if (val) {
          input.value = '';
          sendQuestion(val);
        }
      });
    }
  }

  async function init() {
    try {
      var res = await fetch(apiBase + '/api/widget/' + encodeURIComponent(widgetKey) + '/config');
      if (!res.ok) {
        host.remove();
        return;
      }
      var json = await res.json();
      if (json && json.data) {
        state.config = Object.assign(state.config, json.data);
      }
      if (!state.config.widget_enabled) {
        host.remove();
        return;
      }
    } catch (e) {
      // Fall back to default shell if config fetch fails transiently
    }

    state.messages = [{ role: 'assistant', content: state.config.welcome_message }];
    if (document.body) {
      mountHost();
      renderShell();
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        mountHost();
        renderShell();
      });
    }
  }

  init();
})();`;
}
