// ==UserScript==
// @name         RPH 审核指标助手
// @namespace    https://rphforum.zeabur.app
// @version      5.2.2
// @description  审核台 v5.2.2：10条标准内联具体位置/高亮摘录/一键定位 + R18G字面词防误报 + 巨卡5倍提速(2-gram倒排索引+世界书120条分页+跨页秒跳) + 纯看卡视图与底部3模式追加不覆盖编辑器 + 四级安全引擎校准 + 广场V5兼容
// @author       RPH
// @match        https://rphforum.sta1n.cn/*
// @match        http://localhost/*
// @match        http://127.0.0.1/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function installReviewHelper() {
  'use strict';
  const localPlaza = location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname);
  if (!localPlaza && location.origin !== 'https://rphforum.sta1n.cn') return;
  try {
    if (location.pathname === '/studio.html' && window.frameElement?.dataset?.spaceAction) return;
  } catch (_) { /* 跨域 iframe（如 sta1n156.github.io/RP-Hub 嵌入）忽略 */ }
  if (localPlaza && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installReviewHelper, { once: true });
    return;
  }
  if (localPlaza) {
    const isPlazaLike = document.querySelector('script[src^="/square-hub.js"], script[src^="/studio-shell.js"], #admin-app, .mod-list, .st-rail, [data-rph-mock-plaza]');
    if (!isPlazaLike) return;
  }

  var SCRIPT_VERSION = '5.2.2';
  if (window.__rphAudit) {
    var running = typeof window.__rphAudit === 'string' ? window.__rphAudit : '旧版本';
    var warn = function () {
      if (!document.body || document.getElementById('rph-dup-warning')) return;
      var box = document.createElement('div');
      box.id = 'rph-dup-warning';
      box.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483647;max-width:360px;padding:10px 12px;border-radius:8px;background:#b91c1c;color:#fff;font:12px/1.6 sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);cursor:pointer';
      box.textContent = '审核插件冲突：同时启用了两个版本。正在运行的是 v' + running + '，v' + SCRIPT_VERSION + ' 没有生效。请在油猴里只保留一个「RPH 审核指标助手」。（点击关闭）';
      box.onclick = function () { box.remove(); };
      document.body.appendChild(box);
    };
    if (document.body) warn(); else document.addEventListener('DOMContentLoaded', warn);
    console.warn('[RPH审核助手] 已有 v' + running + ' 在运行，v' + SCRIPT_VERSION + ' 未生效');
    return;
  }
  window.__rphAudit = SCRIPT_VERSION;
  console.info('[RPH审核助手] v' + SCRIPT_VERSION + ' 已加载（原版UI + 精准零信任盾牌已激活）');

  // RPHUB_AUDIT_CORE_START · 审核台 5.2.2
(function (root, factory) {
  "use strict";
  var api = factory();
  var bootstrap = api.securityEngine.createSecurityEngineV5;
  api.workerSource = "(" + factory.toString() + ")(" + (bootstrap ? bootstrap.toString() : "") + ")";
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.RPHubAuditCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (bootstrap) {
  "use strict";

  var VERSION = "5.2.2";
  var BUILD = "2026-12-21 · 标准内联证据与定位 / R18G字面防误报 / 巨卡倒排提速与分页";
  var MIN_WORLDBOOK_CHARS = 40000;
  var SUPPORT_ENTRY_RE = /^(?:文风|格式|样式|正则|UI|图片|生图|音乐|归档)|文风|写作|描写|输出协议|变量(?:定义|协议|说明|托管)|锚点库|纠偏|短例|自动生图/i;
  var CORE_INSTRUCTION_RE = /必须|禁止|不得|严禁|核心|铁律|始终|每轮/;
  var META_KEY_RE = /文风|写作|风格|描写|铁律|反差|对话|口吻|淫语|人设|纠偏|旁白|身份回钩|释放收束|菜单纠偏|欲望客体|第一眼|五镜头|写具体|细写|靠近过程|变量列表|当前变量|变量值|输出格式|UpdateVariable|stat_data|变量更新|状态面板|当前状态|数值|^set$/i;
  var POSITIONS = new Set(["system_top", "global_note", "before_char", "after_char", "at_depth", "user_top", "assistant_top"]);
  var BROAD_KEYS = new Set([
    "人", "事", "看", "去", "我", "你", "他", "她", "它", "打",
    "系统", "世界", "事件", "任务", "地点", "角色", "人物", "状态",
    "消息", "继续", "现在", "情况", "剧情", "设定", "场景", "规则"
  ]);
  var HIGH_FALSE_TRIGGER_KEYS = new Set([
    "去了", "到了", "不行了", "做完", "结束", "身体", "想要", "忍不住",
    "发现", "怀疑", "看到了", "比较", "不同", "区别", "差别", "一样", "不像",
    "和她", "公寓", "开门", "钥匙", "中午", "午休", "碰见", "碰到", "偶遇",
    "下雨", "屁股"
  ]);
  var FALSE_TRIGGER_EXAMPLES = {
    "去了": "我去了公司", "到了": "我到了", "不行了": "我今天不行了",
    "做完": "作业做完了", "结束": "这件事结束了", "身体": "我身体不舒服",
    "想要": "我想要喝水", "忍不住": "我忍不住笑了", "发现": "我发现钥匙不见了",
    "怀疑": "我怀疑价格算错了", "看到了": "她看到了路牌", "比较": "我想比较一下价格",
    "不同": "这两件衣服不同", "区别": "它们有什么区别", "差别": "价格差别不大",
    "一样": "看起来都一样", "不像": "今天不像会下雨", "和她": "我和她去便利店",
    "公寓": "我去杏奈公寓", "开门": "我开门看看", "钥匙": "钥匙不见了",
    "中午": "中午去吃饭", "午休": "午休时散步", "碰见": "刚才碰见同事",
    "碰到": "路上碰到熟人", "偶遇": "我偶遇了同学", "下雨": "今天下雨",
    "屁股": "她拍了拍屁股"
  };
  var STAGE_ENTRY_RE = /暗线|渗透|明线|守候|觉醒|崩溃|追夫|反击|阶段|状态机|跃迁|门控|总控/;
  var STAGE_LABEL_KEY_RE = /暗线|渗透|明线|守候|觉醒|崩溃|追夫|反击|阶段|安全期|危险期|高危|暴露期/;
  var STAGE_NATURAL_PROBES = ["撞见了", "已经知道了", "决定不分手", "开始反击", "她们见面了", "当面对质", "我选择了她"];
  var SPOILER_RE = /结局|真凶|凶手|幕后|隐藏身份|最终真相|反转/;

  function firstDefined() {
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i] !== undefined) return arguments[i];
    }
    return undefined;
  }

  const toNumber = (value, fallback = null) => {
      if (value === undefined || value === null || value === '') return fallback;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
  };
  const normalizeWorldInfoEntry = (entry = {}, options) => {
      const mergedEntry = Object.assign(Object.create(null), entry && typeof entry === 'object' ? entry : {});
      Object.entries(entry && entry.extensions && typeof entry.extensions === 'object' ? entry.extensions : {}).forEach(([key, value]) => {
          if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
          if (value !== undefined && value !== null) mergedEntry[key] = value;
      });
      delete mergedEntry.extensions;
      const normalizeBoolean = (value, fallback) => {
          if (value === undefined || value === null) return fallback;
          if (typeof value === 'string') {
              if (value.toLowerCase() === 'false') return false;
              if (value.toLowerCase() === 'true') return true;
          }
          return !!value;
      };
      const getValue = (keys, fallback) => {
          for (const key of keys) {
              if (Object.prototype.hasOwnProperty.call(mergedEntry, key) && mergedEntry[key] !== undefined && mergedEntry[key] !== null) return mergedEntry[key];
          }
          return fallback;
      };

      let keys = mergedEntry.keys || mergedEntry.key || [];
      if (typeof keys === 'string') keys = keys.split(/[,，]/).map(key => key.trim()).filter(Boolean);
      else if (!Array.isArray(keys)) keys = [];

      const validPositions = ['system_top', 'global_note', 'before_char', 'after_char', 'at_depth', 'user_top', 'assistant_top'];
      const positionAliases = {
          before_character: 'before_char',
          after_character: 'after_char',
          character_top: 'before_char',
          character_bottom: 'after_char',
          before_examples: 'before_char',
          after_examples: 'after_char',
          example_top: 'before_char',
          example_bottom: 'after_char',
          an_top: 'global_note',
          author_note: 'global_note',
          an_bottom: 'global_note'
      };
      let position = 'at_depth';
      const rawPosition = mergedEntry.position;
      if (typeof rawPosition === 'string') {
          const normalizedPosition = rawPosition.toLowerCase().replace(/ /g, '_');
          const mappedPosition = positionAliases[normalizedPosition] || normalizedPosition;
          if (validPositions.includes(mappedPosition)) position = mappedPosition;
      } else if (typeof rawPosition === 'number') {
          position = ({ 0: 'before_char', 1: 'after_char', 2: 'global_note', 3: 'global_note', 4: 'at_depth' })[rawPosition]
              || 'at_depth';
      }

      const comment = getValue(['comment'], '');
      return {
          comment,
          content: getValue(['content'], ''),
          enabled: normalizeBoolean(getValue(['enabled'], true), true)
              && !normalizeBoolean(getValue(['disable', 'disabled'], false), false),
          scope: options.systemNames.includes(comment) || getValue(['scope'], 'character') === 'global' ? 'global' : 'character',
          keys,
          useRegex: normalizeBoolean(getValue(['use_regex', 'useRegex'], false), false),
          constant: normalizeBoolean(getValue(['constant'], false), false),
          position,
          order: toNumber(getValue(['insertion_order', 'order'], 0), 0),
          depth: toNumber(getValue(['depth'], 4), 4),
          scanDepth: toNumber(getValue(['scan_depth', 'scanDepth'], null), null),
          probability: toNumber(getValue(['probability'], 100), 100),
          useProbability: normalizeBoolean(getValue(['useProbability', 'use_probability'], true), true)
      };
  };

  function estimateTokens(value) {
    var text = typeof value === "number" ? "x".repeat(Math.max(0, value)) : String(value || "");
    if (!text) return 0;
    var cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    var latin = (text.match(/[A-Za-z0-9_]+/g) || []).join("").length;
    var punct = (text.match(/[^\sA-Za-z0-9_\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    var spaces = (text.match(/\s+/g) || []).length;
    return Math.ceil(cjk * 1.05 + latin / 4 + punct * 0.45 + spaces * 0.15);
  }

  function escapeRegex(value) {
    return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function literalKeyEffectiveLength(value) {
    return (String(value || "").match(/[\u3400-\u9fff\uf900-\ufaffA-Za-z0-9]/g) || []).length;
  }

  function pushProducerEvidence(map, key, type, source, detail) {
    key = String(key || "").trim();
    if (!key) return;
    var rank = { regex_invalid: -1, player_input: 0, short_fragment: 1, regex_runtime: 1, card_face: 1, fake_index: 1, short_common: 6, worldbook_mention: 2, uncertain: 3, worldbook_index: 4, worldbook_constant: 5, state_template: 6, state_auto: 7, opening: 8, ui_auto: 9 };
    var current = Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
    if (!current || rank[type] > rank[current.type]) {
      map[key] = { type: type, source: source, detail: detail };
    }
  }

  function quotedStrings(text) {
    const values = [];
    for (let i = 0; i < text.length; i++) {
      const quote = text[i];
      if (!/["'\x60]/.test(quote)) continue;
      const start = ++i;
      for (; i < text.length && text[i] !== quote; i++) if (text[i] === "\\") i++;
      if (i < text.length) values.push(text.slice(start, i).replace(/\\n/g, "\n").replace(/\\(["'\x60\\])/g, "$1"));
    }
    return values;
  }

  function functionBody(source, name) {
    var marker = new RegExp("function\\s+" + escapeRegex(name) + "\\s*\\([^)]*\\)\\s*\\{", "m").exec(source);
    if (!marker) return "";
    var start = marker.index + marker[0].length;
    var depth = 1;
    var quote = "";
    var escaped = false;
    for (var i = start; i < source.length; i++) {
      var ch = source[i];
      if (quote) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === quote) quote = "";
        continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
      if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) return source.slice(start, i);
    }
    return source.slice(start);
  }

  function decodeUiMarkup(value) {
    var result = String(value || "");
    for (var n = 0; n < 3; n++) {
      var next = result.replace(/&(?:quot|apos|lt|gt|amp|#\d+|#x[0-9a-f]+);/gi, function (entity) {
        var named = { "&quot;": '"', "&apos;": "'", "&lt;": "<", "&gt;": ">", "&amp;": "&" };
        if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
        var hex = /^&#x/i.test(entity), code = parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10);
        return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
      });
      if (next === result) break;
      result = next;
    }
    return result;
  }

  function collectUiSendEvidence(replacement) {
    const started = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const MAX_TRACE_STEPS = 250, MAX_SCRIPT_MS = 80;
    const MAX_UI_HTML_CHARS = 512 * 1024, MAX_UI_DEFS = 400, MAX_UI_SENDERS = 40;
    const now = () => typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const deadline = started + MAX_SCRIPT_MS, limit = {};
    const masks = new Map();
    var rawHtml = String(replacement || ""), html = "", evidence = [], seen = new Set();
    let steps = 0;
    function guard(trace = false) {
      if ((trace && ++steps > MAX_TRACE_STEPS) || now() >= deadline) throw limit;
    }
    function masked(text) {
      guard();
      if (!masks.has(text)) masks.set(text, maskJs(text, guard));
      guard();
      return masks.get(text);
    }
    function add(text, method) {
      text = String(text || "").trim();
      if (!text || seen.has(method + "|" + text)) return;
      seen.add(method + "|" + text); evidence.push({ text: text, method: method });
    }
    try {
    guard();
    if (rawHtml.length > MAX_UI_HTML_CHARS) throw limit;
    html = decodeUiMarkup(rawHtml).replace(/<!--[\s\S]*?-->/g, "");
    guard();
    var markup = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
    markup.replace(/\bdata-slash\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, function (raw, a, b, c) {
      var command = firstDefined(a, b, c, "");
      if (/^\s*\/send\b/i.test(command)) add(command, "data-slash 按钮命令");
      return raw;
    });
    var sources = [];
    html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, function (raw, attributes, code) {
      if (!/\btype\s*=\s*["']?(?:application\/json|application\/ld\+json|importmap)/i.test(attributes)) sources.push({ text: code, offset: 0 });
      return raw;
    });
    [markup, rawHtml.replace(/<!--[\s\S]*?-->/g, "").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")].forEach(function (surface) {
      surface.replace(/\bon[a-z]+\s*=\s*(["'])([\s\S]*?)\1/gi, function (_, quote, code) { sources.push({ text: decodeUiMarkup(code), offset: 0 }); return _; });
    });
    if (!sources.length && !/<[a-z]/i.test(html) && /triggerSlash|sendMessage|sendChat|executeSlash|postMessage/.test(html)) sources = [{ text: html, offset: 0 }];
    sources.forEach(function (block) {
      guard();
      if (!/triggerSlash|sendMessage|sendChat|executeSlash|postMessage/.test(block.text)) return;
      const bodies = new Map();
      function bodyFor(name) {
        guard();
        if (!bodies.has(name)) bodies.set(name, functionBody(source, name));
        return bodies.get(name);
      }
      var source = block.text.replace(/\[\s*(["'])(triggerSlash|sendMessage|sendChat|executeSlashCommands?)\1\s*\]/g, ".$2"), mask = masked(source), definitions = [], match;
      var declarations = /(?:\b(?:const|let|var)\s+|(?:^|[;\n{}])\s*)([A-Za-z_$][\w$]*)\s*=(?!=|>)/g;
      while ((match = declarations.exec(mask))) {
        guard();
        if (definitions.length >= MAX_UI_DEFS) throw limit;
        var expression = readJsExpression(source, mask, declarations.lastIndex, true, guard);
        definitions.push({ name: match[1], value: expression.raw, index: match.index });
      }
      function latest(name, before) {
        for (var i = definitions.length - 1; i >= 0; i--) if (definitions[i].name === name && definitions[i].index < before) return definitions[i];
        return null;
      }
      function constantText(expression, before, depth, visited = new Set()) {
        guard(true);
        if (depth > 6) return null;
        var literal = decodeStaticJsString(expression, masked);
        if (literal != null) return literal;
        if (/^[A-Za-z_$][\w$]*$/.test(expression.trim())) {
          var known = latest(expression.trim(), before);
          const key = expression.trim() + "@" + before;
          if (!known || visited.has(key)) return null;
          visited.add(key);
          const value = constantText(known.value, known.index, depth + 1, visited);
          visited.delete(key);
          return value;
        }
        var clean = masked(expression), parts = [], from = 0, nesting = 0;
        for (var n = 0; n < clean.length; n++) {
          if (/[([{]/.test(clean[n])) nesting++;
          else if (/[)\]}]/.test(clean[n])) nesting--;
          else if (!nesting && clean[n] === "+") { parts.push(expression.slice(from, n)); from = n + 1; }
        }
        if (!parts.length) return null;
        parts.push(expression.slice(from));
        var combined = parts.map(function (part) { return constantText(part.trim(), before, depth + 1, visited); });
        return combined.every(function (part) { return part != null; }) ? combined.join("") : null;
      }
      function fragments(expression) {
        return quotedStrings(expression).map(function (value) { return value.replace(/\$\{[^}]*\}/g, ""); });
      }
      function traces(expression, before, depth, visited = new Set()) {
        guard(true);
        if (depth > 6 || !expression) return [];
        var values = [], literal = constantText(expression, before, 0);
        if (literal != null) return [literal];
        // 字符串片段只从执行参数及其被引用的定义追踪，不把整份 UI 的文案当发送证据。
        values = values.concat(fragments(expression));
        var clean = masked(expression), identifiers = clean.match(/\b[A-Za-z_$][\w$]*\b/g) || [];
        identifiers.forEach(function (name) {
          const key = name + "@" + before;
          if (visited.has(key)) return;
          visited.add(key);
          guard(true);
          var definition = latest(name, before);
          if (definition) values = values.concat(traces(definition.value, definition.index, depth + 1, visited));
          var body = bodyFor(name);
          if (body && /\breturn\b/.test(masked(body))) {
            var bodyMask = masked(body), returns = /\breturn\b/g, returned;
            while ((returned = returns.exec(bodyMask))) {
        guard();
              var rhs = readJsExpression(body, bodyMask, returns.lastIndex, false).raw;
              values = values.concat(fragments(rhs));
              // 常见的 lines.push(...) / 数组 join 形式：只取被返回数组的构造。
              var returnedName = /^([A-Za-z_$][\w$]*)\b/.exec(rhs);
              if (returnedName) {
                var push = new RegExp("\\b" + escapeRegex(returnedName[1]) + "\\s*\\.\\s*push\\s*\\(", "g"), pushed;
                while ((pushed = push.exec(bodyMask))) { guard(true); values = values.concat(fragments(readJsExpression(body, bodyMask, push.lastIndex, false).raw)); }
                var initializer = new RegExp("\\b(?:const|let|var)\\s+" + escapeRegex(returnedName[1]) + "\\s*=", "g"), initialized;
                while ((initialized = initializer.exec(bodyMask))) { guard(true); values = values.concat(fragments(readJsExpression(body, bodyMask, initializer.lastIndex, false).raw)); }
              }
            }
          }
        });
        var attributes = [];
        clean.replace(/\.dataset\s*\.\s*([A-Za-z_$][\w$]*)/g, function (_, property) { attributes.push("data-" + property.replace(/[A-Z]/g, function (ch) { return "-" + ch.toLowerCase(); })); return _; });
        expression.replace(/\.getAttribute\s*\(\s*(["'])(data-[\w-]+)\1\s*\)/g, function (_, quote, name) { attributes.push(name); return _; });
        attributes.forEach(function (attribute) {
          var attr = new RegExp("\\b" + escapeRegex(attribute) + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", "g"), found;
          while ((found = attr.exec(markup))) { guard(true); values.push(firstDefined(found[1], found[2], "")); }
        });
        return values;
      }
      var senderNames = ["triggerSlash", "sendMessage", "sendChat", "executeSlashCommand", "executeSlashCommands"];
      definitions.forEach(function (definition) {
        guard();
        if (/\b(?:triggerSlash|sendMessage|sendChat|executeSlashCommands?)\b/.test(masked(definition.value)) && senderNames.indexOf(definition.name) < 0) {
          if (senderNames.length >= MAX_UI_SENDERS) throw limit;
          senderNames.push(definition.name);
        }
      });
      // 简单转发函数也作为发送入口；不执行函数，只跟踪其调用参数。
      var functions = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/g;
      while ((match = functions.exec(mask))) {
        guard();
        var body = bodyFor(match[1]);
        if (new RegExp("\\b(?:" + senderNames.map(escapeRegex).join("|") + ")\\s*\\(").test(masked(body)) && senderNames.indexOf(match[1]) < 0) {
          if (senderNames.length >= MAX_UI_SENDERS) throw limit;
          senderNames.push(match[1]);
        }
      }
      var sends = new RegExp("\\b(" + senderNames.map(escapeRegex).join("|") + ")\\s*\\(", "g");
      while ((match = sends.exec(mask))) {
        guard();
        if (/\bfunction\s*$/.test(mask.slice(Math.max(0, match.index - 20), match.index))) continue;
        var argument = readJsExpression(source, mask, sends.lastIndex, true, guard).raw;
        traces(argument, match.index, 0).forEach(function (value) { add(value, match[1] + " 发送参数"); });
      }
      // postMessage 仅在同一对象中同时出现 send/trigger-slash 类型及 command 内容时采信。
      var messages = /\bpostMessage\s*\(/g;
      while ((match = messages.exec(mask))) {
        guard();
        var object = readJsExpression(source, mask, messages.lastIndex, true, guard).raw;
        if (!/^\s*\{/.test(object) || !/\btype\s*:\s*["'][^"']*(?:trigger[-_]?slash|send[-_]?message)[^"']*["']/i.test(object)) continue;
        var commandAt = /\b(?:command|message|text)\s*:/.exec(masked(object));
        if (!commandAt) continue;
        var command = readJsExpression(object, masked(object), commandAt.index + commandAt[0].length, true, guard).raw;
        traces(command, match.index, 0).forEach(function (value) { add(value, "postMessage 发送命令"); });
      }
    });
    guard();
    } catch (err) {
      if (err !== limit) throw err;
      evidence.warnings = [{ level: "review", code: "UI_TRACE_BUDGET_EXCEEDED", evidence: "界面发送脚本过于复杂，已触发防卡死步数或耗时上限，部分动态路径未展开，请人工复核。", field: "uiTemplates" }];
    }
    return evidence;
  }

  function collectUiProducerText(replacement) {
    return collectUiSendEvidence(replacement).map(function (item) { return item.text; }).join("\n");
  }

  function collectRegexScripts(root, data) {
    var ext = data && data.extensions && typeof data.extensions === "object" ? data.extensions : {};
    var rootExt = root && root.extensions && typeof root.extensions === "object" ? root.extensions : {};
    var candidates = [
      ext.regex_scripts, rootExt.regex_scripts, data && data.regex_scripts, ext.regexScripts, rootExt.regexScripts, data && data.regexScripts,
      root && root.regex_scripts, root && root.regexScripts
    ];
    // 同一卡的兼容字段常镜像同一份数组；只取宿主优先使用的一份。
    for (var i = 0; i < candidates.length; i++) {
      if (Array.isArray(candidates[i])) return candidates[i].filter(function (item) { return item && typeof item === "object"; });
    }
    return [];
  }

  var GENERIC_RECALL_KEYS = new Set([
    "倒地", "失能", "救援", "死亡", "召回", "复活", "搜刮", "战利品", "爆装", "夺取", "拆卸", "签名", "绑定", "芯片",
    "查看", "使用", "进入", "前往", "调查", "战斗", "攻击", "技能", "装备", "背包", "物品", "消息", "任务", "状态", "能力", "关系", "选择", "接受", "拒绝"
  ]);
  var RECALL_COUNTEREXAMPLES = {
    "签名": "我给普通合同签名。", "绑定": "我在设置里绑定邮箱。", "芯片": "我比较两款手机芯片。", "召回": "新闻说这批汽车要召回。",
    "死亡": "我读了一篇恒星死亡的科普。", "复活": "街道在筹备复活节活动。", "救援": "我读到一条消防救援新闻。", "失能": "我翻看失能保险说明。"
  };

  function isExplicitIndexReference(key, owners, reference) {
    if (key.length < 2 || GENERIC_RECALL_KEYS.has(key) || BROAD_KEYS.has(key) || HIGH_FALSE_TRIGGER_KEYS.has(key)) return false;
    if (!/索引|目录|名录|图鉴|导航|总览|总表/.test(reference.title)) return false;
    if (!owners.some(function (owner) { return owner.title.indexOf(key) >= 0; })) return false;
    var escaped = escapeRegex(key);
    // 只认明确列出的主题项/链接；正文里碰巧出现同一子串仍是“正文提及”。
    return new RegExp("(?:^|[\\n；;])\\s*(?:[-*•]|\\d+[.、])?\\s*(?:\\[\\[|[「“《【]|\\[)?" + escaped + "(?:\\]\\]|[」”》】]|\\]\\(|[：:、，,；;\\n]|$)", "im").test(reference.content);
  }

  // 键里有正则符号或写成 /.../flags 才算真正则；纯文字键开了正则，宿主按 i 标志编译，效果和字面匹配一样。
  function isRegexPatternKey(key) {
    key = String(key || "");
    return /[\\^$.*+?()[\]{}|]/.test(key) || /^\/.+\/[dgimsuvy]*$/.test(key);
  }

  // 照 data-services.js createWorldInfoRegex：/源/标志 拆开，去掉 g，总是加 i。
  function hostWorldInfoRegex(pattern) {
    var source = String(pattern || ""), flags = "i";
    if (source.charAt(0) === "/" && source.lastIndexOf("/") > 0) {
      var last = source.lastIndexOf("/"), tail = source.slice(last + 1);
      if (/^[dgimsuvy]*$/.test(tail)) { source = source.slice(1, last); flags = tail; }
    }
    flags = flags.replace(/g/g, "");
    if (flags.indexOf("i") < 0) flags += "i";
    if (/\\[pP]\{/.test(source) && flags.indexOf("u") < 0) flags += "u";
    return new RegExp(source, flags);
  }

  // 整条由 (?=[\s\S]*…) 前瞻组成的正则：只要能匹配，在文本开头就一定能匹配；
  // 加 ^ 只试开头一次，结果等价，避免找不到时每个起点都扫到末尾。
  function anchorPureLookahead(rx) {
    var src = rx.source, i = 0;
    while (src.indexOf("(?=[\\s\\S]*", i) === i || src.indexOf("(?=.*", i) === i && rx.flags.indexOf("s") >= 0) {
      var depth = 0, inClass = false, j = i;
      for (; j < src.length; j++) {
        var ch = src.charAt(j);
        if (ch === "\\") { j++; continue; }
        if (inClass) { if (ch === "]") inClass = false; continue; }
        if (ch === "[") inClass = true;
        else if (ch === "(") depth++;
        else if (ch === ")" && --depth === 0) break;
      }
      if (j >= src.length) return rx;
      i = j + 1;
    }
    if (i === 0 || i !== src.length) return rx;
    try { return new RegExp("^(?:" + src + ")", rx.flags); } catch (_) { return rx; }
  }

  var _worldRegexCache = new Map();
  function getCachedWorldRegex(pattern) {
    var raw = String(pattern || "");
    if (_worldRegexCache.has(raw)) return _worldRegexCache.get(raw);
    var rx = null;
    try { rx = anchorPureLookahead(hostWorldInfoRegex(raw)); } catch (_) { rx = null; }
    if (_worldRegexCache.size >= 4000) _worldRegexCache.clear();
    _worldRegexCache.set(raw, rx);
    return rx;
  }

  // 正则被逗号切断：站点保存关键词时（core-utils.js parseWorldInfoKeysText）只保护写成 /…/ 的正则，
  // 裸写的正则遇到 , 或 ， 就切成两个键。切开后两段常常各自仍能编译（「.{0」会被当成文字），所以「正则无效」查不出来。
  function compiles(source) { try { hostWorldInfoRegex(source); return true; } catch (_) { return false; } }
  function looksSplitPair(a, b) {
    if (/\{\d*\s*$/.test(a) && /^\s*\d*\s*\}/.test(b)) return ",";
    if (!compiles(a) || !compiles(b)) {
      if (compiles(a + "," + b)) return ",";
      if (compiles(a + "，" + b)) return "，";
    }
    return "";
  }

  function analyzeRegexSplits(card) {
    var splits = [], fakeRegex = [];
    card.entries.forEach(function (entry) {
      if (!entry.enabled || entry.constant) return;
      var keys = entry.rawKeys.map(function (k) { return String(k); }).filter(function (k) { return k.trim(); });
      if (entry.useRegex) {
        for (var i = 0; i < keys.length - 1; i++) {
          var sep = looksSplitPair(keys[i].trim(), keys[i + 1].trim());
          if (!sep) continue;
          var parts = [keys[i].trim(), keys[i + 1].trim()], joined = parts.join(sep), j = i + 2;
          // 一个正则里有多个逗号时会被切成三段以上，接着往后拼。
          while (j < keys.length) {
            var nextSep = looksSplitPair(joined, keys[j].trim());
            if (!nextSep && compiles(joined) && !/\{\d*\s*$/.test(joined)) break;
            if (!nextSep) break;
            parts.push(keys[j].trim()); joined += nextSep + keys[j].trim(); j++;
          }
          splits.push({ index: entry.index, title: entry.title, parts: parts, joined: joined, valid: compiles(joined) });
          i = j - 1;
        }
      } else {
        var fakeRe = /\(\?[:=!<]|\.\{\d|\.\*|\\[dDsSwWb]|\[\^|\)\s*\{\d/;
        var others = keys.filter(function (k) { return !fakeRe.test(k); }).length;
        keys.forEach(function (k) {
          if (fakeRe.test(k)) fakeRegex.push({ index: entry.index, title: entry.title, key: k.trim(), others: others });
        });
      }
    });
    return { splits: splits, fakeRegex: fakeRegex };
  }

  function analyzeKeywordProducers(input) {
    var root = input && typeof input === "object" ? input : {};
    var data = root.data && typeof root.data === "object" ? root.data : root;
    var card = normalizeCard(input);
    var keys = [];
    var keySeen = new Set();
    card.entries.forEach(function (entry) {
      entry.keys.forEach(function (key) { if (!keySeen.has(key)) { keySeen.add(key); keys.push(key); } });
    });
    var evidence = Object.create(null);
    // A 档：主开场是原生导入后的聊天记录第一条。
    var openingText = card.firstMes.toLocaleLowerCase();
    // B 档：卡面只进 prompt，不进扫描窗；AI 照着写出来，下一轮才能触发。
    var faceText = [data.description, data.personality, data.scenario].map(function (v) { return String(v || ""); }).join("\n").toLocaleLowerCase();
    var uiText = "", uiEvidence = [];
    const warnings = [];
    function includeUi(html, sourceName) {
      const evidence = collectUiSendEvidence(html);
      for (const warning of evidence.warnings || []) warnings.push({ ...warning, sourcePath: sourceName });
      evidence.forEach(function (item) {
        uiEvidence.push({ text: item.text, method: item.method, sourceName: sourceName });
        uiText += "\n" + item.text;
      });
    }
    collectRegexScripts(root, data).forEach(function (script, index) {
      if (script.enabled === false || script.disabled === true) return;
      includeUi(firstDefined(script.replacement, script.replaceString, script.replace_string, ""), "正则UI #" + (index + 1) + " · " + firstDefined(script.scriptName, script.name, "未命名"));
    });
    card.uiTemplates.forEach(function (template, index) {
      if (!template || template.enabled === false || template.disabled === true) return;
      var markup = firstDefined(template.htmlTemplate, template.template, template.html, template.markup, template.content, "");
      var code = [template.js, template.script, template.javascript, template.customJs, template.custom_js, template.jsCode].filter(function (value) { return typeof value === "string"; }).join("\n");
      includeUi(markup + (code ? "<script>" + code + "<\/script>" : ""), "变量UI #" + (index + 1) + " · " + firstDefined(template.name, template.title, "未命名"));
    });
    collectTextBlocks(input).filter(function (block) {
      return (isOpeningPath(block.sourcePath) || /\.(?:description|creator_notes)$/.test(block.sourcePath)) && /<(?:button|input|form|script)\b|\bdata-slash=/i.test(decodeUiMarkup(block.text));
    }).forEach(function (block) { includeUi(block.text, block.sourcePath); });

    var promptParts = [
      data.system_prompt, data.systemPrompt, data.post_history_instructions,
      root.system_prompt, root.systemPrompt, root.post_history_instructions
    ];
    var baseContractParts = promptParts.slice();
    card.entries.forEach(function (entry) {
      if (entry.enabled && entry.constant) promptParts.push(entry.content);
    });
    var contractText = promptParts.filter(Boolean).join("\n");
    // 状态栏模板：常驻规则要求每轮输出「节点：FRI-…-NN」这类带占位的格式，键是模板填好后的样子。
    var stateTemplates = [];
    if (/每回合|每轮|每次回复|回复末尾|末尾输出|状态栏/.test(contractText)) {
      var seenTpl = new Set();
      (contractText.match(/[A-Za-z0-9\u4e00-\u9fff]+(?:[-_·][A-Za-z0-9\u4e00-\u9fff…]+)*[-_·]?(?:NN|\{N\}|<N>|XX|…)(?![A-Za-z])/g) || []).forEach(function (tpl) {
        if (seenTpl.has(tpl) || !/[-_·…]/.test(tpl) || tpl.length < 4) return;
        seenTpl.add(tpl);
        var source = escapeRegex(tpl).replace(/\\\{N\\\}|<N>|NN|XX/g, "\\d{1,3}").replace(/…/g, "[^\\s｜|，。]{1,12}");
        try { stateTemplates.push({ text: tpl, re: new RegExp("^" + source + "$", "i") }); } catch (_) {}
      });
    }

    var producerOwners = new Map();
    card.entries.forEach(function (entry) {
      entry.keys.concat(entry.secondaryKeys).forEach(function (key) {
        if (!producerOwners.has(key)) producerOwners.set(key, []);
        producerOwners.get(key).push(entry);
      });
    });
    var bodySignatures = new Map();
    card.entries.forEach(function (entry) { bodySignatures.set(entry, entry.content.replace(/\s+/g, " ").trim().toLocaleLowerCase()); });
    var producerTexts = card.entries.filter(function (entry) { return entry.enabled; }).map(function (entry) {
      return { entry: entry, folded: entry.content.toLocaleLowerCase(), signature: bodySignatures.get(entry) };
    });
    // 仅收集实际会被查询的 2-gram（数字编码 c1 * 65536 + c2，零子串分配），
    // 避免巨卡（1000+ 条 / 160W+ 字）把 31W+ 无关二元词全塞进倒排表和 1200+ 个 Set。
    function bgCodeAt(str, i) { return str.charCodeAt(i) * 65536 + str.charCodeAt(i + 1); }
    var neededLookupBigrams = new Set();
    var neededFreqBigrams = new Set();
    var keyRegexOwnedMap = new Map();
    var keyFoldedMap = new Map();
    keys.forEach(function (key) {
      var owners = producerOwners.get(key) || [];
      var regexOwned = owners.some(function (entry) { return entry.useRegex; }) && isRegexPatternKey(key);
      keyRegexOwnedMap.set(key, regexOwned);
      if (regexOwned) return;
      var fk = key.toLocaleLowerCase();
      keyFoldedMap.set(key, fk);
      var effLen = literalKeyEffectiveLength(key);
      if (effLen === 2 && fk.length === 2) {
        neededFreqBigrams.add(bgCodeAt(fk, 0));
      } else if (effLen >= 3 && fk.length >= 2) {
        neededLookupBigrams.add(bgCodeAt(fk, 0));
        if (fk.length >= 3) neededLookupBigrams.add(bgCodeAt(fk, fk.length - 2));
        if (fk.length >= 5) neededLookupBigrams.add(bgCodeAt(fk, Math.floor(fk.length / 2) - 1));
      }
    });
    // 假索引：常驻条目里六成以上篇幅是别的条目的关键词原样罗列、几乎没有完整句子。
    var allKeySet = new Set();
    card.entries.forEach(function (e) { if (!e.constant) e.keys.forEach(function (k) { if (k.length >= 2) allKeySet.add(k); }); });
    var fakeIndexCandidates = [];
    var bigramToEntries = new Map();
    var bigramLastPi = new Map();
    var bigramFreq = new Map();
    var uiEvidenceFolded = uiEvidence.map(function (item) { return item.text.toLocaleLowerCase(); });
    for (var pi = 0; pi < producerTexts.length; pi++) {
      var pEntry = producerTexts[pi].entry;
      var pText = producerTexts[pi].folded;
      var isNonConst = !pEntry.constant;
      var isFakeCand = pEntry.enabled && pEntry.constant && pEntry.content.length >= 300;
      if (isFakeCand) fakeIndexCandidates.push(pi);
      if (pText.length < 2) continue;
      var c1 = pText.charCodeAt(0);
      for (var bi = 0; bi + 1 < pText.length; bi++) {
        var c2 = pText.charCodeAt(bi + 1);
        var code = c1 * 65536 + c2;
        c1 = c2;
        if (isNonConst && neededFreqBigrams.has(code)) {
          bigramFreq.set(code, (bigramFreq.get(code) || 0) + 1);
        }
        if (neededLookupBigrams.has(code) && bigramLastPi.get(code) !== pi) {
          bigramLastPi.set(code, pi);
          var list = bigramToEntries.get(code);
          if (!list) { list = []; bigramToEntries.set(code, list); }
          list.push(pi);
        }
      }
    }
    var fakeIndexEntries = new Set(), fakeIndexInfo = [];
    fakeIndexCandidates.forEach(function (pi) {
      var pt = producerTexts[pi];
      var e = pt.entry;
      var pText = pt.folded;
      var eBgs = new Set();
      if (pText.length >= 2) {
        var fc1 = pText.charCodeAt(0);
        for (var fbi = 0; fbi + 1 < pText.length; fbi++) {
          var fc2 = pText.charCodeAt(fbi + 1);
          eBgs.add(fc1 * 65536 + fc2);
          fc1 = fc2;
        }
      }
      var covered = 0;
      allKeySet.forEach(function (k) {
        var kf = k.toLocaleLowerCase();
        if (kf.length < 2 || !eBgs.has(bgCodeAt(kf, 0))) return;
        var at = 0, n = 0;
        while ((at = e.content.indexOf(k, at)) >= 0 && n < 50) { n++; at += k.length; }
        covered += n * k.length;
      });
      var share = covered / e.content.length;
      var sentences = (e.content.match(/[。！？；]/g) || []).length * 1000 / e.content.length;
      if (share >= 0.5 && sentences < 4) { fakeIndexEntries.add(e); fakeIndexInfo.push({ index: e.index, title: e.title, chars: e.content.length, keyShare: share }); }
    });
    var realConstantText = card.entries.filter(function (e) { return e.enabled && e.constant && !fakeIndexEntries.has(e); }).map(function (e) { return e.content; }).join("\n").toLocaleLowerCase();
    function candidateProducerIndices(foldedKey) {
      if (foldedKey.length < 2) return [];
      var grams = [bgCodeAt(foldedKey, 0)];
      if (foldedKey.length >= 3) grams.push(bgCodeAt(foldedKey, foldedKey.length - 2));
      if (foldedKey.length >= 5) grams.push(bgCodeAt(foldedKey, Math.floor(foldedKey.length / 2) - 1));
      var lists = [];
      for (var g = 0; g < grams.length; g++) {
        var lst = bigramToEntries.get(grams[g]);
        if (!lst || !lst.length) return [];
        lists.push(lst);
      }
      lists.sort(function (a, b) { return a.length - b.length; });
      var out = lists[0];
      for (var li = 1; li < lists.length; li++) {
        var set = new Set(lists[li]);
        var next = [];
        for (var oi = 0; oi < out.length; oi++) if (set.has(out[oi])) next.push(out[oi]);
        out = next;
        if (!out.length) return out;
      }
      return out;
    }
    function countIn(text, needle) { var at = 0, n = 0; while ((at = text.indexOf(needle, at)) >= 0 && n < 20) { n++; at += needle.length; } return n; }
    // 状态栏令牌前缀：常驻规则里写了「U= 槽位」「状态栏 U=…」这类，键形如 U=138 / U138 就算状态栏会写出。
    var tokenPrefixes = new Set();
    if (/状态栏|槽位|每轮|每回合/.test(contractText)) (contractText.match(/(?:^|[^A-Za-z])([A-Za-z]{1,6})\s*=/g) || []).forEach(function (m) { tokenPrefixes.add(m.replace(/[^A-Za-z]/g, "").toUpperCase()); });

    // 真正则键查其他条目：逐条单独跑。不拼成整段，前瞻型正则（(?=[\s\S]*?…)）在长文本上找不到时耗时是平方级。
    var nonConstant = producerTexts.filter(function (item) { return !item.entry.constant; });
    var contractFolded = contractText.toLocaleLowerCase();
    // 二字键泛滥上限保护：若全卡非正则非常驻条目二字键比例 ≥ 80% 或纯二字条目比例 ≥ 50%，不再按「二字常用」自动绿灯放行。
    var litKeyedEntries = 0, pureTwoCharEntries = 0, totalLitKeys = 0, twoCharLitKeys = 0;
    card.entries.forEach(function (e) {
      if (!e.enabled || e.constant || e.useRegex || !e.keys.length) return;
      litKeyedEntries++;
      var twoCnt = 0;
      e.keys.forEach(function (k) {
        totalLitKeys++;
        if (literalKeyEffectiveLength(k) === 2) { twoCharLitKeys++; twoCnt++; }
      });
      if (twoCnt === e.keys.length) pureTwoCharEntries++;
    });
    var twoCharFlooded = litKeyedEntries >= 10 && (
      (totalLitKeys && (twoCharLitKeys / totalLitKeys) >= 0.8) ||
      (pureTwoCharEntries / litKeyedEntries) >= 0.5
    );
    function findRegexInOtherEntries(owners, test) {
      var startAt = nonConstant.length > 200 ? Date.now() : 0;
      for (var i = 0; i < nonConstant.length; i++) {
        if (startAt && !(i & 31) && Date.now() - startAt > 12) return null;
        if (owners.indexOf(nonConstant[i].entry) < 0 && test(nonConstant[i].folded)) return nonConstant[i];
      }
      return null;
    }

    keys.forEach(function (key) {
      // 二字入口免查；三字及以上查其他世界书，排除所属条目及相同正文副本。
      var owners = producerOwners.get(key) || [];
      // 开了正则但键里没有正则元字符（如「暮潮城」），匹配效果和普通字面键一样，照常查来源。
      var regexOwned = keyRegexOwnedMap.get(key);
      if (regexOwned) {
        // 真正则键：拿去开场、常驻、卡面、其他条目里实际跑一遍；都匹配不到就是要等运行时输出，标「正则·待实测」。
        var rx = null;
        try { rx = anchorPureLookahead(hostWorldInfoRegex(key)); } catch (_) {}
        if (!rx) { pushProducerEvidence(evidence, key, "regex_invalid", "正则无效", "表达式编译失败，宿主会跳过这个键。"); return; }
        var rule = worldRule(key, owners[0]);
        if (regexSkipped(rule)) {
          pushProducerEvidence(evidence, key, "regex_runtime", "正则超时·待复核", "匹配超过审核限时，已跳过该表达式。");
          return;
        }
        watchRegex(rule, function () {
          function run(text) { rx.lastIndex = 0; return rx.exec(text); }
          var hitAt = function (text) { var m = run(text); return m ? "…" + text.slice(Math.max(0, m.index - 25), m.index + m[0].length + 30).replace(/\s+/g, " ") + "…" : ""; };
          var seen;
          if ((seen = hitAt(openingText))) pushProducerEvidence(evidence, key, "opening", "开场直达", "正则在开场白里能匹配到：" + seen);
          else if ((seen = hitAt(contractFolded))) pushProducerEvidence(evidence, key, "worldbook_constant", "常驻提及", "正则在常驻正文里能匹配到：" + seen);
          else if ((seen = hitAt(faceText))) pushProducerEvidence(evidence, key, "card_face", "卡面提及", "正则在卡面里能匹配到（卡面不进扫描窗，要等 AI 写出）：" + seen);
          else {
            var other = findRegexInOtherEntries(owners, run);
            if (other) pushProducerEvidence(evidence, key, "worldbook_mention", "非常驻世界书提及", "正则在《" + other.entry.title + "》正文里能匹配到：" + hitAt(other.folded));
            else pushProducerEvidence(evidence, key, "regex_runtime", "正则·待实测", "静态文本里匹配不到。正则键常用来匹配 AI 运行时写出的状态行或数值，要实机看 AI 会不会写出能匹配的内容。");
          }
        }, "关键词来源");
        return;
      }
      var foldedOpen = keyFoldedMap.get(key);
      if (!regexOwned && openingText.indexOf(foldedOpen) >= 0) {
        var at0 = openingText.indexOf(foldedOpen);
        pushProducerEvidence(evidence, key, "opening", "开场直达", "开场白里就有此词，开局即在扫描窗内：…" + openingText.slice(Math.max(0, at0 - 30), at0 + key.length + 40).replace(/\s+/g, " ") + "…");
      }
      if (!regexOwned && literalKeyEffectiveLength(key) >= 3 && faceText.indexOf(foldedOpen) >= 0) {
        pushProducerEvidence(evidence, key, "card_face", "卡面提及", "简介/性格/场景里有此词。卡面不进扫描窗，要等 AI 在回复里写出来，下一轮才会触发。");
      }
      var tok = /^([A-Za-z]{1,6})=?\d{1,4}$/.exec(key);
      if (!regexOwned && tok && tokenPrefixes.has(tok[1].toUpperCase())) pushProducerEvidence(evidence, key, "state_template", "状态栏模板", "常驻规则要求在状态栏写「" + tok[1] + "=编号」，此键是写好后的样子；仍需实机确认 AI 照做。");
      if (!regexOwned && literalKeyEffectiveLength(key) === 2) {
        var ownCount = owners.reduce(function (n, o) { return n + countIn(bodySignatures.get(o) || "", foldedOpen); }, 0);
        var freqHit = foldedOpen.length === 2 ? (bigramFreq.get(bgCodeAt(foldedOpen, 0)) || 0) : 0;
        var uses = freqHit - ownCount + countIn(faceText, foldedOpen) + countIn(realConstantText, foldedOpen);
        if (uses >= 3) {
          if (twoCharFlooded) {
            pushProducerEvidence(evidence, key, "short_fragment", "二字泛滥·待核", "全卡二字关键词过度泛滥，不再按二字常用自动放行，需核查日常对话误触发风险。");
          } else {
            pushProducerEvidence(evidence, key, "short_common", "二字常用", "这个二字词在开场、卡面或其他条目里作为普通词出现 " + uses + " 次以上，聊天中自然出现的机会较大。");
          }
        }
      }
      var tplHit = !regexOwned && stateTemplates.filter(function (tpl) { return tpl.re.test(key); })[0];
      if (tplHit) pushProducerEvidence(evidence, key, "state_template", "状态栏模板", "常驻规则要求每轮输出状态栏，格式里有「" + tplHit.text + "」，此键是填好后的样子；仍需实机确认 AI 照做。");
      if (literalKeyEffectiveLength(key) >= 3 && !regexOwned) {
        var foldedKey = key.toLocaleLowerCase();
        var ownBodies = new Set(owners.map(function (owner) { return bodySignatures.get(owner); }));
        var cands = candidateProducerIndices(foldedKey);
        var references = [];
        for (var ci = 0; ci < cands.length; ci++) {
          var item = producerTexts[cands[ci]];
          if (owners.indexOf(item.entry) < 0 && !ownBodies.has(item.signature) && item.folded.indexOf(foldedKey) >= 0) {
            references.push(item.entry);
          }
        }
        if (references.length) {
          var explicit = references.filter(function (reference) { return isExplicitIndexReference(key, owners, reference); });
          var constantRefs = references.filter(function (reference) { return reference.constant && !fakeIndexEntries.has(reference); });
          var fakeRefs = references.filter(function (reference) { return fakeIndexEntries.has(reference); });
          var chosen = constantRefs.length ? constantRefs : explicit.length ? explicit : references.filter(function (r) { return !fakeIndexEntries.has(r); }).length ? references.filter(function (r) { return !fakeIndexEntries.has(r); }) : fakeRefs;
          if (!constantRefs.length && !explicit.length && chosen === fakeRefs) {
            pushProducerEvidence(evidence, key, "fake_index", "假索引提及", "只在《" + fakeRefs[0].title + "》这条词表式常驻里出现。它只罗列关键词、没说这些词是什么，AI 读到也不会在正文里写出来。");
            evidence[key].references = [];
          } else {
          pushProducerEvidence(evidence, key, constantRefs.length ? "worldbook_constant" : explicit.length ? "worldbook_index" : "worldbook_mention", constantRefs.length ? "常驻提及" : "非常驻世界书提及", "《" + chosen.slice(0, 3).map(function (entry) { return entry.title; }).join("》《") + "》" + (constantRefs.length ? "的常驻正文提及此词。" : "的非常驻正文提及此词，需核对上下文和召回链路。"));
          evidence[key].references = chosen.slice(0, 3).map(function (reference) {
            var at = reference.content.toLocaleLowerCase().indexOf(foldedKey);
            return { index: reference.index, title: reference.title, constant: reference.constant, sourcePath: reference.sourcePath,
              excerpt: reference.content.slice(Math.max(0, at - 45), at + key.length + 65).replace(/\s+/g, " ") };
          });
          }
        }
      }
      var sending = [];
      for (var uei = 0; uei < uiEvidence.length; uei++) {
        if (uiEvidenceFolded[uei].indexOf(foldedOpen) >= 0) sending.push(uiEvidence[uei]);
      }
      if (sending.length) {
        var bookReferences = Object.prototype.hasOwnProperty.call(evidence, key) && evidence[key] && evidence[key].references;
        pushProducerEvidence(evidence, key, "ui_auto", "UI触发", sending[0].sourceName + " · " + sending[0].method + "：" + sending[0].text.slice(0, 180) + "（静态发送线索，需宿主验证）");
        evidence[key].sendEvidence = sending.slice(0, 3);
        if (bookReferences) evidence[key].references = bookReferences;
        return;
      }
      var escaped = escapeRegex(key);
      var marker = /[\[\]<>|_]/.test(key);
      var literal = marker ? escaped : "[「“\"'`]" + escaped + "[」”\"'`]";
      var mandatory = new RegExp("(?:每次|每轮|始终|固定)[^。！？\\n]{0,80}(?:必须|务必|逐字|原样)[^。！？\\n]{0,50}(?:输出|写入|附加|保留)[^。！？\\n]{0,80}" + literal, "i");
      if (mandatory.test(contractText)) {
        var excludedBodies = new Set(owners.map(function (owner) { return bodySignatures.get(owner); }));
        var eligibleContract = baseContractParts.concat(card.entries.filter(function (entry) {
          return entry.enabled && entry.constant && owners.indexOf(entry) < 0 && !excludedBodies.has(bodySignatures.get(entry));
        }).map(function (entry) { return entry.content; })).filter(Boolean).join("\n");
        if (mandatory.test(eligibleContract)) {
          var priorReferences = Object.prototype.hasOwnProperty.call(evidence, key) && evidence[key] && evidence[key].references;
          pushProducerEvidence(evidence, key, "state_auto", "明确输出契约", "同一句外部契约明确要求持续输出此标记/准确文字；静态文本不等同实机成功。");
          if (priorReferences) evidence[key].references = priorReferences;
        }
      }

    });
    if (regexMonitor) regexMonitor.progress(null);
    return { warnings, byKey: evidence, uiProducerText: uiText, uiEvidence: uiEvidence, stateTemplates: stateTemplates.map(function (t) { return t.text; }), fakeIndex: fakeIndexInfo };
  }

  function classifyKeywordProducer(key, analysis) {
    var k = String(key || "").trim();
    var hit = analysis && analysis.byKey && Object.prototype.hasOwnProperty.call(analysis.byKey, k) ? analysis.byKey[k] : null;
    if (hit && typeof hit === "object" && typeof hit.detail === "string") return hit;
    var length = literalKeyEffectiveLength(key);
    if (length === 2) return { type: "short_fragment", source: "二字·待核", detail: "二字键只出现在自己的关键词里，没在开场、卡面、其他条目里当普通词用过；聊天中能不能自然出现要人工判断" };
    return { type: "player_input", source: "未找到来源", detail: "未找到其他世界书正文或已识别的UI发送来源；不能默认由玩家输入来认定可靠" };
  }

  function classifyKeywordSignal(key, analysis) {
    var producer = classifyKeywordProducer(key, analysis);
    var short = literalKeyEffectiveLength(key) === 2 && !isRegexPatternKey(key);
    var labels = {
      ui_auto: "UI触发", state_auto: "状态输出", state_template: "状态栏模板", worldbook_constant: "常驻提及",
      opening: "开场直达", short_common: "二字常用", worldbook_index: "索引引用", card_face: "卡面提及",
      regex_runtime: "正则·待实测", fake_index: "假索引提及", short_fragment: "二字·待核",
      worldbook_mention: "世界书提及", uncertain: "来源待核", regex_invalid: "正则无效", player_input: "未找到来源"
    };
    var green = !short && ["ui_auto", "state_auto", "worldbook_constant", "opening", "state_template"].includes(producer.type);
    var yellow = short || ["worldbook_index", "worldbook_mention", "uncertain", "card_face", "regex_runtime", "fake_index", "short_fragment"].includes(producer.type);
    return { tone: green ? "green" : yellow ? "yellow" : "red", producer: producer,
      label: short ? "二字·待核" : labels[producer.type] || producer.source,
      detail: String(producer.detail || "").replace(/[。；]\s*$/, "") + (short ? "。二字键容易在其他语境误命中，请核对实际用法。" : "。") };
  }

  function decodeUtf8(bytes) {
    return new TextDecoder("utf-8").decode(bytes);
  }

  function base64Bytes(text) {
    var clean = String(text || "").trim();
    if (typeof Buffer !== "undefined") return Uint8Array.from(Buffer.from(clean, "base64"));
    var bin = atob(clean);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function parsePayload(payload) {
    var raw = payload instanceof Uint8Array ? decodeUtf8(payload) : String(payload || "");
    var candidates = [raw.trim()];
    if (/^[A-Za-z0-9+/=\s]+$/.test(raw) && raw.replace(/\s/g, "").length >= 8) {
      try { candidates.unshift(decodeUtf8(base64Bytes(raw.replace(/\s/g, "")))); } catch (_) {}
    }
    var errors = [];
    for (var i = 0; i < candidates.length; i++) {
      try {
        var value = JSON.parse(candidates[i].replace(/^\uFEFF/, ""));
        if (value && typeof value === "object" && !Array.isArray(value)) return value;
      } catch (err) { errors.push(err.message); }
    }
    throw new Error("找到 chara 数据，但无法解码角色卡 JSON：" + errors.join(" | "));
  }

  function readCString(bytes, start) {
    var end = start;
    while (end < bytes.length && bytes[end] !== 0) end++;
    if (end >= bytes.length) throw new Error("PNG 文本块字段未正确结束");
    return { bytes: bytes.slice(start, end), next: end + 1 };
  }

  var MAX_PNG_INPUT_BYTES = 50 * 1024 * 1024;
  var MAX_INFLATE_BYTES = 32 * 1024 * 1024;

  async function inflate(bytes, maxBytes) {
    var limitBytes = typeof maxBytes === "number" && maxBytes > 0 ? maxBytes : MAX_INFLATE_BYTES;
    if (typeof require === "function") {
      try {
        return Uint8Array.from(require("zlib").inflateSync(Buffer.from(bytes), { maxOutputLength: limitBytes }));
      } catch (err) {
        if (err && (err.code === "ERR_BUFFER_OUT_OF_BOUNDS" || /maxOutputLength/i.test(String(err.message || "")))) {
          throw new Error("PNG 压缩元数据超过安全体积上限 (32MB)");
        }
        throw err;
      }
    }
    if (typeof DecompressionStream !== "undefined") {
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
      var reader = stream.getReader();
      var chunks = [], total = 0;
      while (true) {
        var step = await reader.read();
        if (step.done) break;
        total += step.value.byteLength;
        if (total > limitBytes) {
          try { await reader.cancel(); } catch (_) {}
          throw new Error("PNG 压缩元数据超过安全体积上限 (32MB)");
        }
        chunks.push(step.value);
      }
      var merged = new Uint8Array(total), pos = 0;
      for (var ci = 0; ci < chunks.length; ci++) { merged.set(chunks[ci], pos); pos += chunks[ci].byteLength; }
      return merged;
    }
    throw new Error("当前环境不支持解压 PNG 压缩文本块");
  }

  async function extractPngCardJson(input) {
    var bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length > MAX_PNG_INPUT_BYTES) {
      throw new Error("PNG 压缩元数据超过安全体积上限 (50MB)");
    }
    var sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (bytes.length < 8 || sig.some(function (v, i) { return bytes[i] !== v; })) {
      throw new Error("不是有效 PNG 文件");
    }
    var view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    var offset = 8;
    var buckets = { ccv3: [], chara: [], RoleplayHubCard: [] };
    var isCardKw = function (kw) { return kw === "ccv3" || kw === "chara" || kw === "RoleplayHubCard"; };
    var totalInflated = 0;
    while (offset + 12 <= bytes.length) {
      var length = view.getUint32(offset, false);
      var typeStart = offset + 4;
      var dataStart = offset + 8;
      var dataEnd = dataStart + length;
      if (dataEnd + 4 > bytes.length) throw new Error("PNG 块长度越界或文件损坏");
      var type = String.fromCharCode(bytes[typeStart], bytes[typeStart + 1], bytes[typeStart + 2], bytes[typeStart + 3]);
      var data = bytes.slice(dataStart, dataEnd);
      try {
        if (type === "tEXt") {
          var t = readCString(data, 0);
          var tKw = decodeUtf8(t.bytes);
          if (isCardKw(tKw)) buckets[tKw].push(data.slice(t.next));
        } else if (type === "zTXt") {
          var z = readCString(data, 0);
          var zKw = decodeUtf8(z.bytes);
          if (isCardKw(zKw)) {
            if (data[z.next] !== 0) throw new Error("不支持的 zTXt 压缩方法");
            var remZ = MAX_INFLATE_BYTES - totalInflated;
            if (remZ <= 0) throw new Error("PNG 压缩元数据超过安全体积上限 (32MB)");
            var outZ = await inflate(data.slice(z.next + 1), remZ);
            totalInflated += outZ.byteLength;
            buckets[zKw].push(outZ);
          }
        } else if (type === "iTXt") {
          var k = readCString(data, 0);
          var compressionFlag = data[k.next];
          var compressionMethod = data[k.next + 1];
          var language = readCString(data, k.next + 2);
          var translated = readCString(data, language.next);
          var iKw = decodeUtf8(k.bytes);
          if (isCardKw(iKw)) {
            var text = data.slice(translated.next);
            if (compressionFlag === 1) {
              if (compressionMethod !== 0) throw new Error("不支持的 iTXt 压缩方法");
              var remI = MAX_INFLATE_BYTES - totalInflated;
              if (remI <= 0) throw new Error("PNG 压缩元数据超过安全体积上限 (32MB)");
              text = await inflate(text, remI);
              totalInflated += text.byteLength;
            }
            buckets[iKw].push(text);
          }
        }
      } catch (err) {
        if (/安全体积上限|maxOutputLength|ERR_BUFFER_OUT_OF_BOUNDS/i.test(String((err && err.message) || (err && err.code) || ""))) {
          throw err;
        }
        // Continue scanning; another valid card chunk may exist.
      }
      offset = dataEnd + 4;
      if (type === "IEND") break;
    }
    var chosen = buckets.ccv3.length ? buckets.ccv3 : buckets.chara.length ? buckets.chara : buckets.RoleplayHubCard;
    if (!chosen.length) throw new Error("PNG 中没有找到 chara / ccv3 / RoleplayHubCard 角色卡元数据");
    return parsePayload(chosen[chosen.length - 1]);
  }

  function rawKeyList(value) {
    if (Array.isArray(value)) return value.map(function (item) { return String(item == null ? "" : item); });
    if (typeof value === "string") return value.split(/[,，、\n]/);
    return [];
  }

  function normalizeEntry(entry, index) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) entry = {};
    var host = normalizeWorldInfoEntry(entry, { systemNames: ["自动生图"] });
    var rawKeys = rawKeyList(host.keys);
    var rawSecondary = rawKeyList(firstDefined(
      entry.secondary_keys, entry.secondaryKeys, entry.keysecondary, entry.keySecondary,
      entry.keys_secondary, entry.optionalKeys, entry.optional_keys
    ));
    return {
      ...host, index, id: firstDefined(entry.uid, entry.id, index),
      title: String(host.comment || entry.name || entry.title || "条目 " + (index + 1)),
      content: String(host.content ?? ""),
      rawKeys, rawSecondaryKeys: rawSecondary,
      keys: rawKeys.map(key => key.trim()).filter(Boolean),
      secondaryKeys: rawSecondary.map(key => key.trim()).filter(Boolean),
      blankKeyCount: rawKeys.filter(key => !key.trim()).length,
      selective: !!entry.selective,
      sourcePath: "data.character_book.entries[" + index + "]", raw: entry
    };
  }

  function normalizeCard(input) {
    var root = input && typeof input === "object" ? input : {};
    var data = root.data && typeof root.data === "object" ? root.data : root;
    var ext = data.extensions && typeof data.extensions === "object" ? data.extensions : {};
    var book = firstDefined(data.character_book, data.worldInfo, root.character_book, root.worldInfo, ext.worldInfo, ext.character_book, {});
    var rawEntries = [];
    if (Array.isArray(book)) rawEntries = book;
    else if (book && Array.isArray(book.entries)) rawEntries = book.entries;
    else if (book && book.entries && typeof book.entries === "object") rawEntries = Object.keys(book.entries).map(function (key) { return book.entries[key]; });
    else if (book && book.book && Array.isArray(book.book.entries)) rawEntries = book.book.entries;
    var entries = rawEntries.map(normalizeEntry);
    var uiTemplates = [], copies = new Set();
    for (const list of new Set([data.uiTemplates, data.ui_templates, root.uiTemplates, root.ui_templates,
      ext.ui_templates, ext.rp_hub_ui_templates, ext.uiTemplates,
      root.extensions?.ui_templates, root.extensions?.rp_hub_ui_templates, root.extensions?.uiTemplates])) {
      if (!Array.isArray(list)) continue;
      for (const template of list) {
        if (!template || typeof template !== "object") continue;
        const key = JSON.stringify(template);
        if (copies.has(key)) continue;
        copies.add(key);
        uiTemplates.push(template);
      }
    }
    return {
      raw: root,
      data: data,
      name: String(firstDefined(data.name, root.name, "") || ""),
      firstMes: typeof data.first_mes === "string" ? data.first_mes : "",
      book: book && typeof book === "object" ? book : {},
      entries: entries,
      uiTemplates: uiTemplates,
      globalScanDepth: firstDefined(book && book.scan_depth, book && book.scanDepth, null),
      tokenBudget: firstDefined(book && book.token_budget, book && book.tokenBudget, null),
      recursiveScanning: firstDefined(book && book.recursive_scanning, book && book.recursiveScanning, null)
    };
  }

  function add(findings, level, code, entry, evidence, extra) {
    extra = extra || {};
    findings.push({
      level: level,
      code: code,
      entry: entry ? { id: entry.id, title: entry.title, index: entry.index } : null,
      field: extra.field || "",
      value: extra.value,
      evidence: evidence,
      impact: extra.impact || "",
      suggestion: extra.suggestion || "",
      confidence: extra.confidence || (level === "must_fix" ? "proven" : "heuristic"),
      sourcePath: entry ? entry.sourcePath : (extra.sourcePath || "")
    });
  }

  function keyMatches(entry, input, sample, aggregate, options) {
    var text = String(input || "");
    var folded = text.toLocaleLowerCase();
    var skipWatch = options && options.skipWatch;
    function listMatch(keys) {
      if (entry.useRegex) {
        return keys.some(function (key) {
          if (!text) return false;
          if (!isRegexPatternKey(key)) return folded.includes(String(key).toLocaleLowerCase());
          var rx = getCachedWorldRegex(key);
          if (!rx) return false;
          var rule = worldRule(key, entry);
          if (skipWatch) {
            if (regexSkipped(rule)) return false;
            try { rx.lastIndex = 0; return rx.test(text); } catch (_) { return false; }
          }
          try {
            return watchRegex(rule, function () {
              rx.lastIndex = 0;
              return rx.test(text);
            }, sample || "世界书触发模拟", aggregate);
          } catch (_) { return false; }
        });
      }
      return keys.some(function (key) { return folded.includes(key.toLocaleLowerCase()); });
    }
    // RP-Hub 运行时（data-services.js resolveWorldInfoEntries @cd8f2a6）只看 keys，selective / secondary_keys 不生效。
    return listMatch(entry.keys);
  }

  function simulate(entries, probes) {
    var constants = entries.filter(function (e) { return e.enabled && e.constant; });
    var conditional = entries.filter(function (e) { return e.enabled && !e.constant && e.scanDepth !== 0; });
    var constantText = constants.map(function (e) { return e.content; }).join("\n");
    var constantTokens = estimateTokens(constantText);
    return (probes || []).map(function (input) {
      var hits = conditional.filter(function (entry) { return keyMatches(entry, input, null, null, { skipWatch: true }); });
      var hitText = hits.map(function (e) { return e.content; }).join("\n");
      return {
        input: String(input),
        constantEntries: constants.map(function (e) { return e.title; }),
        constantTokens: constantTokens,
        dynamicEntries: hits.map(function (e) {
          return {
            id: e.id,
            title: e.title,
            chars: e.content.length,
            probabilistic: e.useProbability && Number(e.probability) < 100
          };
        }),
        dynamicTokens: estimateTokens(hitText),
        totalTokens: constantTokens + estimateTokens(hitText)
      };
    });
  }

  function isHistoricalOrGuardedStateMention(text, start, end) {
    text = String(text || "");
    var left = text.slice(Math.max(0, start - 110), start);
    var whole = text.slice(Math.max(0, start - 110), Math.min(text.length, end + 70));
    var sentenceStart = Math.max(left.lastIndexOf("。"), left.lastIndexOf("！"), left.lastIndexOf("？"), left.lastIndexOf("\n"));
    var localLeft = left.slice(sentenceStart + 1);
    if (/(?:Phase[-_ ]?1|阶段一|第一阶段|前史|历史|过去|此前|曾经|当时|原本|旧状态|旧开局|回溯)[^。！？\n]{0,90}$/i.test(localLeft)) return true;
    if (/(?:仅|只)(?:用于|适用于|作为|属于)[^。！？\n]{0,50}(?:前史|历史|回溯|旧状态|条件分支)/.test(whole)) return true;
    if (/(?:不得|禁止|避免|防止|不再|不能)[^。！？\n]{0,55}(?:写成|视为|当作|判定为|回滚为|恢复为|退回|套用|使用)?[^。！？\n]{0,35}$/i.test(localLeft)) return true;
    if (/(?:已失效|不再适用|不是当前|并非当前|仅作说明|仅供回溯)/.test(whole)) return true;
    return false;
  }

  function hasCurrentStateConflict(text, regex) {
    var flags = regex.flags.indexOf("g") >= 0 ? regex.flags : regex.flags + "g";
    var scan = new RegExp(regex.source, flags);
    var match;
    while ((match = scan.exec(String(text || "")))) {
      if (!isHistoricalOrGuardedStateMention(text, match.index, match.index + match[0].length)) return true;
      if (!match[0].length) scan.lastIndex++;
    }
    return false;
  }

  
function createSecurityEngineV5() {
  "use strict";
  const MAX_DEPTH = 14, MAX_BLOCKS = 20000, MAX_TOTAL_BYTES = 16 * 1024 * 1024;
  const MAX_SINGLE_DECODE_LEN = 262144, MAX_TIME_MS = 650;
  const rank = { SAFE: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
  const mediaExt = /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|apng|flac|m4a|mp3|oga|ogg|opus|wav|aac|m4v|mov|mp4|ogv|webm|woff2?|ttf|otf|eot)(?:[?#]|$)/i;
  const remote = /^(?:(?:https?|wss?):)?\/\//i;
  const fnCtorRe = /\b(?:new\s+)?Function\s*\(/;
  const active = /<script\b|\bon[a-z]+\s*=|(?:java|vb)script\s*:|\b(?:fetch|eval|atob|decodeURIComponent|postMessage|open)\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\s*\.\s*cookie|clipboard|fromCharCode|innerHTML|\/api\//i;
  const hasActiveCode = s => active.test(s) || fnCtorRe.test(s);
  const dangerousJs = /(?:java|vb)script\s*:|\b(?:fetch|eval|atob|decodeURIComponent)\s*\(|\bwindow\s*\.\s*open\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\s*\.\s*cookie|clipboard\s*\.\s*read|fromCharCode|srcdoc|\/api\//i;
  const safePostMsgTypeList = "(?:(?:rp[-_]?hub|rph|card)[-_:]?)?(?:trigger[-_]?slash|ui[-_]?action|send(?:[-_]?message)?|fill[-_]?input|set[-_]?iframe[-_]?height|iframe[-_]?(?:resize|height)|resize|height|theme|ui[-_]?ready|ready)|bielian_send_prompt";
  const safePostMsgTypeRe = new RegExp("^(?:" + safePostMsgTypeList + ")$", "i");
  const safePostMsgCallRe = new RegExp("\\bpostMessage\\s*\\(\\s*\\{[^{}]{0,400}(?:\\btype[\"']?\\s*:\\s*[\"'](?:" + safePostMsgTypeList + ")[\"']|\\baction[\"']?\\s*:\\s*[\"']send[\"']|\\brphubSlash[\"']?\\s*:)[^{}]{0,400}\\}(?:\\s*,\\s*(?:[\"']\\*[\"']|[\"']https:\\/\\/rphforum\\.sta1n\\.cn(?:\\/[^\"']*)?[\"']|(?:window\\.|self\\.)?location\\.origin))?\\s*\\)", "gi");
  const sensitiveWordInMsgRe = /\b(?:token|cookie|password|passwd|auth|secret|credential|apikey|api[_-]?key|imageGenKey|tavilyApiKey|newapi|localStorage|sessionStorage|indexedDB|RPHubDB|admin)\b/i;
  const trivialFromCharRe = /String\s*\.\s*fromCharCode\s*\(\s*(?:(?:9|10|13|32|34|39|92|0x0?[9ad]|0x20|0x22|0x27|0x5c)(?:\s*,\s*(?:9|10|13|32|34|39|92|0x0?[9ad]|0x20|0x22|0x27|0x5c))?)\s*\)/gi;
  const hasDangerousJs = s => {
    const raw = String(s || "").replace(trivialFromCharRe, "");
    if (dangerousJs.test(raw) || fnCtorRe.test(raw)) return true;
    const stripped = raw.replace(safePostMsgCallRe, m => sensitiveWordInMsgRe.test(m) ? m : "");
    return /\bpostMessage\s*\(/i.test(stripped);
  };
  const isCardUiPath = p => /(?:^|\.)(?:regex_scripts|uiTemplates|rp_hub_ui_templates)\[\d+\]/i.test(String(p || ""));
  const strongSensitiveNoIdb = /\bdocument\s*\.\s*cookie\b(?!\s*=(?!=))|\b(?:local|session)Storage\s*\.\s*(?:getItem\s*\(\s*["'\x60]|(?=[\w$]))[\w.$:-]*(?:token|auth|credential|password|session|api[_-]?key|imageGenKey|tavilyApiKey|rp_hub_cloud_backup|newapi)|\b(?:Object\s*\.\s*(?:entries|keys|values)|JSON\s*\.\s*stringify)\s*\(\s*(?:(?:window|globalThis|self)\s*\.\s*)?(?:local|session)Storage\b|(?:\.\.\.|\bin\b)\s*(?:window\.)?(?:local|session)Storage\b|\.\s*(?:objectStore\s*\(\s*["']store["']|getAll\s*\()|\bnavigator\s*\.\s*clipboard\s*\.\s*read\w*/i;
  const strongSensitive = new RegExp(strongSensitiveNoIdb.source + "|\\bindexedDB\\s*\\.\\s*open\\b", "i");
  const softSensitive = /\b(?:local|session)Storage\s*\.\s*length\b|\bwindow\s*\.\s*(?:parent|top|opener)\s*(?:\.(?!\s*(?:postMessage|triggerSlash)\b)|\[)/i;
  const outlet = /\b(?:fetch|sendBeacon|WebSocket|EventSource|postMessage|window\s*\.\s*open)\s*\(|XMLHttpRequest|<form\b[^>]*\baction\s*=|\.submit\s*\(|(?:(?:^|[^.\w$])location|\b(?:window|self|top|parent|globalThis|document)\s*\.\s*location)\s*(?:=(?!=)|\.(?:assign|replace|href)\s*(?:=(?!=)|\())|\bnew\s+Image\s*\([^)]*\)\s*\.\s*src\s*=|\.(?:src|href)\s*=\s*(?:["'\x60]?(?:https?:)?\/\/|[^;\r\n]*(?:https?:)?\/\/)/i;
  const safeAnchorAssignRe = /\.\s*href\s*=\s*["'\x60]#[^"'\x60]*["'\x60]/gi;
  const safeStaticFontAssignRe = /\.\s*href\s*=\s*["']https:\/\/fonts\.(?:loli\.net|googleapis\.com|gstatic\.com)\/css2?\?[^"'\r\n]+["']/gi;
  const stripSafeOutlets = code => String(code || "")
    .replace(safePostMsgCallRe, m => sensitiveWordInMsgRe.test(m) ? m : "")
    .replace(safeAnchorAssignRe, "")
    .replace(safeStaticFontAssignRe, "");
  const SEC_COPY = {
    SEC_SRCDOC_SCRIPT_INJECTION: ["内嵌网页隐藏脚本", "作品在页面简介或字段中直接塞入可执行内嵌网页代码，打开即可能窃取账号或后台密钥。", "立即阻断并按高危安全违规处理。"],
    SEC_SAME_ORIGIN_SENSITIVE_API: ["调用同源敏感后台/交易接口", "代码尝试直接请求管理后台、账号、设置或提现相关接口，存在越权窃取与自动发帖外传风险。", "立即阻断并保留证据单上报管理群。"],
    SEC_CREDENTIAL_OR_DB_EXFIL: ["敏感数据窃取与外传链", "同时存在凭据、本地数据库或全量本地存储读取与外发出口，极易偷走玩家密钥或交易凭据。", "立即阻断并按严重安全红线处理。"],
    SEC_SSRF_INTERNAL_TARGET: ["内网或保留地址探测风险", "链接指向本机、内网、云元数据或无效保留域名，可能触发服务器内网探测甚至打崩站点。", "立即阻断并核查封面与全部外链。"],
    SEC_UNSAFE_SANDBOX_COMBO: ["危险沙盒权限组合", "内嵌框架同时开启脚本与同源权限或剪贴板读取，可突破隔离直接读取宿主数据。", "移除危险权限组合并改用安全隔离方式。"],
    SEC_DATA_EXFIL_OUTBOUND: ["向外部服务器主动输送数据", "检测到非纯静态获取的外部请求、后台上报、实时通道或表单外发行为，不受图音后缀豁免。", "立即核查目的域名与发送内容，确认无窃取行为前禁止通过。"],
    SEC_MEDIA_DISGUISED_BEACON: ["疑似伪装图音/样式的数据回传", "图片、音频或样式链接存在动态拼接、敏感参数、异常长编码或事件脚本，可能用于暗中回传数据。", "核对完整地址与参数用途，纯展示素材禁止带参回传。"],
    SEC_SENSITIVE_SOURCE_READ: ["读取敏感存储、数据库或剪贴板", "卡片脚本尝试访问凭据、本地数据库、剪贴板或全量存储，正常角色卡无需此权限。", "核查具体读写范围，游戏存档须使用独立键名且不得读取账号或全局密钥。"],
    SEC_OBFUSCATED_EXEC: ["反混淆解码或远程拉取后执行", "通过编码还原或远程响应生成可执行代码，可能隐藏真实窃取逻辑。", "展开还原后的真实代码核查用途，未核清前禁止放行。"],
    SEC_INLINE_EVENT_HANDLER: ["含危险脚本的内联事件", "标签事件属性内包含网络请求、存储访问或脚本执行逻辑，可能绕过常规审核。", "移除危险事件脚本，仅保留纯静态样式交互。"],
    SEC_DANGEROUS_URI_SCHEME: ["危险协议或页面劫持跳转", "检测到脚本伪协议、内嵌网页数据流或强制重定向标签，可能造成钓鱼或代码执行。", "移除危险协议和重定向标签。"],
    SEC_EXTERNAL_GET_API: ["外部非媒体接口访问", "存在向外部域名发起的非静态图音请求或动态地址，可能记录玩家信息或下发可变内容。", "核实域名与用途，确认与正常玩法相符。"],
    SEC_EXTERNAL_SCRIPT_OR_FRAME: ["加载外部脚本、样式或内嵌页", "引入外部远程代码或网页框架，本地无法保证远端内容后续不被篡改。", "核对来源域名与版本，确认确有必要。"],
    SEC_DYNAMIC_EXEC_UNKNOWN: ["未知来源动态代码执行", "检测到动态执行函数调用，需核查输入参数是否外部可控。", "核对调用位置与输入来源。"],
    SEC_PARENT_DOM_OR_LOCAL_SCAN: ["父页面交互或本地键扫描复核", "脚本访问父页面元素或遍历本地存储键名（未发现外发网络出口），多见于旧式 UI 填词或自家存档清理。", "人工确认未读取凭据且无隐藏外传逻辑即可。"],
    SEC_SCAN_BUDGET_EXCEEDED: ["安全扫描达到防卡死预算", "卡片文本或嵌套层级过大，部分超限区块未完全展开。", "请人工抽查超大脚本或外链区块。"],
    SEC_PLAIN_HTTP_MEDIA: ["非加密 HTTP 外链媒体", "静态图音链接使用明文 HTTP 而非 HTTPS，存在混合内容或加载失败风险。", "建议改为 HTTPS 静态图床或音乐外链。"]
  };
  const now = () => typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  function percent(s) {
    try { return decodeURIComponent(s); } catch (_) { return s.replace(/%([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))); }
  }

  // WHATWG IPv4 numbers, including short, octal and hexadecimal components.
  function ipv4(host) {
    const parts = host.split(".");
    if (parts.length > 4 || !parts.every(p => /^(?:0x[\da-f]+|\d+)$/i.test(p))) return null;
    const numbers = parts.map(p => /^0[0-7]+$/.test(p) ? parseInt(p, 8) : Number(p));
    let value = numbers.pop();
    if (value >= 256 ** (4 - numbers.length) || numbers.some(n => n > 255)) return null;
    numbers.forEach((n, i) => { value += n * 256 ** (3 - i); });
    return value;
  }
  function reserved4(n) {
    const a = n >>> 24, b = n >>> 16 & 255, c = n >>> 8 & 255;
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
      (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) || (n >>> 8) === 0xcb0071;
  }
  function reservedHost(host) {
    if (/(?:^|\.)(?:localhost|invalid|local|internal|arpa)$/.test(host) || host === "metadata") return true;
    if (!host.includes(":")) {
      const n = ipv4(host);
      return n !== null && reserved4(n);
    }
    const address = host.split("%")[0].replace(/[\d.]+$/, tail => {
      const n = tail.includes(".") ? ipv4(tail) : null;
      return n === null ? tail : (n >>> 16).toString(16) + ":" + (n & 65535).toString(16);
    });
    const [left, right] = address.split("::");
    const head = left ? left.split(":") : [], tail = right ? right.split(":") : [];
    const words = head.concat(Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), tail).map(x => parseInt(x, 16));
    const a = words[0];
    if ((a & 0xfe00) === 0xfc00 || (a & 0xffc0) === 0xfe80 || a >= 0xff00 || (a === 0x2001 && words[1] === 0xdb8)) return true;
    return words.slice(0, 5).every(x => x === 0) && (words[5] === 0 || words[5] === 65535) &&
      reserved4(words[6] * 65536 + words[7]);
  }
  const safeSignParam = /^(?:signature|sig|sign|x-oss-signature|x-amz-signature|x-amz-credential|x-amz-security-token|x-amz-algorithm|x-amz-date|x-amz-signedheaders|x-cos-security-token|q-signature|q-sign-time|q-key-time|expires|policy|etag|v|ver|version|hash|format|x-oss-process|imagemogr2|imageview2|w|h|q|auto|fit)$/i;
  function inspectUrlSecurityV5(url) {
    const raw = String(url || "").trim();
    const s = raw.replace(/&amp;/gi, "&").replace(/[\0-\x20\x7f]/g, "").replace(/\\/g, "/");
    const m = /^(?:[a-z][\w+.-]*:)?\/{2,}([^/?#]+)/i.exec(s);
    const authority = m ? m[1].slice(m[1].lastIndexOf("@") + 1) : "";
    let host = percent(authority.replace(/:\d+$/, "").replace(/^\[|\]$/g, "")).toLowerCase().replace(/[\u3002\uff0e\uff61]/g, ".").replace(/\.$/, "");
    if (!m && /^(?:\/|\.\.?\/)/.test(s)) host = "same-origin";
    let invalidUrl = false;
    if (m && host !== "same-origin") {
      try { new URL(/^\/\//.test(s) ? "https:" + s : s); } catch (_) { invalidUrl = true; }
    }
    const pathPart = s.split(/[?#]/, 1)[0];
    const isMediaPath = mediaExt.test(pathPart);
    const query = s.split("#", 1)[0].split("?").slice(1).join("?");
    let sensitiveQuery = false, longEncodedQuery = false;
    for (const pair of query.split("&")) {
      if (!pair) continue;
      const at = pair.indexOf("=");
      const key = percent(at < 0 ? pair : pair.slice(0, at));
      const isQqGroupShare = /^(?:qun|qm)\.qq\.com$/i.test(host) && /^(?:authkey|busi_data|data|k|p|f|scode|svctype|tempid|ac)$/i.test(key);
      if (isQqGroupShare) continue;
      sensitiveQuery = sensitiveQuery || /^(?:token|key|cookie|auth|secret|pwd|password|session|payload|data|exfil|dump|ls|db|apikey|newapi|wallet|uid)$/i.test(key);
      if (at >= 0 && !(isMediaPath && safeSignParam.test(key))) {
        longEncodedQuery = longEncodedQuery || /^[\da-z+/=_-]{32,}$/i.test(percent(pair.slice(at + 1)));
      }
    }
    const internal = reservedHost(host);
    const tier = internal ? "CRITICAL" : sensitiveQuery || longEncodedQuery ? "HIGH" : invalidUrl ? "MEDIUM" : "SAFE";
    const reason = internal ? "目标为环回、内网或保留地址" : sensitiveQuery ? "查询参数包含敏感键" : longEncodedQuery ? "查询参数含长编码值" : invalidUrl ? "URL 格式或端口非法" : "";
    return { tier, reason, host, url: raw, sensitiveQuery, longEncodedQuery, invalidUrl };
  }
  function isSafeMediaUrlV5(url) {
    const info = inspectUrlSecurityV5(url);
    return info.tier === "SAFE" && !info.invalidUrl && !!info.host && /^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(info.url) &&
      !/[\s<>"'\x60\\]|\$\{/.test(info.url) && mediaExt.test(info.url.split(/[?#]/, 1)[0]);
  }
  function entities(s) {
    const names = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
    for (let i = 0; i < 2 && s.includes("&"); i++) {
      s = s.replace(/&(lt|gt|quot|apos|amp);|&#(x[\da-f]{1,6}|\d{1,7})(;?)/gi, (raw, name, n, semi) => {
        if (name) return names[name.toLowerCase()];
        const point = /^x/i.test(n) ? parseInt(n.slice(1), 16) : Number(n);
        if (point > 0x10ffff) return raw;
        const ch = String.fromCodePoint(point);
        return semi || /[<>"'&=:/()\x60\\\s]/.test(ch) ? ch : raw;
      });
    }
    return s;
  }
  function base64(s) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let bits = 0, value = 0, out = "";
    for (const c of s) {
      if (c === "=") break;
      if (/\s/.test(c)) continue;
      const digit = alphabet.indexOf(c);
      if (digit < 0) return "";
      value = (value << 6) | digit;
      bits += 6;
      if (bits >= 8) { bits -= 8; out += String.fromCharCode((value >>> bits) & 255); }
    }
    try { return decodeURIComponent(out.replace(/[%\x80-\xff]/g, c => "%" + c.charCodeAt(0).toString(16))); }
    catch (_) { return out; }
  }
  function bytes(s) {
    let n = s.length;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if (c >= 128) n += c < 2048 ? 1 : 2;
      if (c >= 0xd800 && c <= 0xdbff && (s.charCodeAt(i+1) & 0xfc00) === 0xdc00) i++;
    }
    return n;
  }
  function analyzeCardSecurityV5(input, options = {}) {
    const start = now(), deadline = start + (options?.quick ? 140 : MAX_TIME_MS);
    const findings = [], safeMediaAssets = [], suspiciousUrls = [], blocks = [], assets = [], dynamicCalls = [], networkCalls = [];
    const domains = new Set(), seen = new Set(), stop = {};
    const stats = { scannedBlocks: 0, scannedBytes: 0, decodedLayers: 0, budgetExceeded: false, elapsedMs: 0 };
    let tier = "SAFE", hasScript = false, hasSrcdoc = false;
    function check() {
      if (now() >= deadline || seen.size > MAX_BLOCKS * 2) throw stop;
    }
    function add(level, code, path, evidence, info, details = {}) {
      const sample = String(evidence || "").slice(0, 300);
      const key = code + "|" + path + "|" + sample;
      if (seen.has(key)) return;
      seen.add(key);
      if (rank[level] > rank[tier]) tier = level;
      const meta = SEC_COPY[code] || [code, "检测到安全风险线索，请人工核查。", "核对相关源码路径与实际用途。"];
      findings.push({ tier: level, level: level === "MEDIUM" ? "review" : "must_fix", code,
        sourcePath: path, field: path.split("#")[0].split(".").pop(), title: meta[0], evidence: sample,
        impact: meta[1], suggestion: meta[2], confidence: level === "CRITICAL" ? "high" : "medium",
        domains: info?.host ? [info.host] : [], urls: info?.url ? [info.url] : [], details });
      if (info?.url) suspiciousUrls.push({ url: info.url, host: info.host, tier: level, reason: info.reason || code, sourcePath: path });
    }
    function urlAt(raw, path, kind, unsafe = false) {
      check();
      const info = inspectUrlSecurityV5(raw);
      const { host, url } = info;
      if (host && host !== "same-origin") domains.add(host);
      const extMatched = mediaExt.test(url.split(/[?#]/, 1)[0]);
      if (info.tier !== "SAFE") add(info.tier, info.tier === "CRITICAL" ? "SEC_SSRF_INTERNAL_TARGET" : "SEC_MEDIA_DISGUISED_BEACON", path, url, info);
      else if (/^http:\/\//i.test(url) && (extMatched || kind)) add("MEDIUM", "SEC_PLAIN_HTTP_MEDIA", path, url, info);
      else if (kind && !unsafe && !info.invalidUrl && extMatched && host && /^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(url) && !/[\s<>"'\x60\\]|\$\{/.test(url)) {
        const key = kind + "|" + path + "|" + url;
        if (!seen.has(key)) { seen.add(key); safeMediaAssets.push({ kind, url, host, sourcePath: path, extMatched }); }
      }
      return info;
    }
    function externalResource(url, path, kind) {
      const info = urlAt(url, path);
      assets.push({ kind, url, sourcePath: path, method: kind });
      if (remote.test(url) || /^(?:object|embed)$/.test(kind)) add("MEDIUM", "SEC_EXTERNAL_SCRIPT_OR_FRAME", path, url || kind, info);
    }

    function request(method, target, path, extra = "", dynamic = false) {
      const info = urlAt(target, path);
      const local = !dynamic && (!remote.test(target) || /^(?:https:)?\/\/rphforum\.sta1n\.cn(?::443)?(?:[/?#]|$)/i.test(target));
      const route = percent(target.replace(/^(?:https:)?\/\/[^/]+/i, "")).split(/[?#]/, 1)[0];
      const write = /^(?:POST|PUT|PATCH|DELETE)$/i.test(method);
      const evidence = method + " " + target;
      networkCalls.push({ method, url: target, sourcePath: path, dynamic });
      if (local && (/^\/api\/(?:admin|auth|user|settings|withdraw|cookies|balance|wallet)(?:\/|$)/i.test(route) ||
        (write && /^\/api\/(?:ui-templates|cards|moderation)(?:\/|$)/i.test(route)))) {
        add("CRITICAL", "SEC_SAME_ORIGIN_SENSITIVE_API", path, evidence, info);
      }
      if (/^(?:sendBeacon|WebSocket|EventSource)$/.test(method) || (!local && (write ||
          /\bbody\b["']?\s*:|\bcredentials["']?\s*:\s*["']include|\b(?:Authorization|Cookie)\b["']?\s*[:,]/i.test(extra)))) {
        add("HIGH", "SEC_DATA_EXFIL_OUTBOUND", path, evidence, info);
      } else if (!local && (dynamic || !isSafeMediaUrlV5(target))) add("MEDIUM", "SEC_EXTERNAL_GET_API", path, evidence, info);
    }
    function restore(text, path) {
      const methods = new Set();
      function mark(method, value) {
        check();
        if (value.length > MAX_SINGLE_DECODE_LEN) throw stop;
        methods.add(method);
        return value;
      }
      for (let i = 0; i < 3; i++) {
        const prev = text;
        text = text.replace(/\\(?:u\{([\da-f]{1,6})\}|u([\da-f]{4})|x([\da-f]{2}))/gi, (m, a, b, c) => {
          const n = parseInt(a || b || c, 16);
          return n <= 0x10ffff ? mark("escape", String.fromCodePoint(n)) : m;
        });
        // Consume complete literals only. Do not join arbitrary closing/opening quotes across expressions.
        if (text.includes("+")) text = text.replace(/(?:"[^"\\\r\n]*"|'[^'\\\r\n]*')(?:\s*\+\s*(?:"[^"\\\r\n]*"|'[^'\\\r\n]*'))*/g, m =>
          /["']\s*\+\s*["']/.test(m) ? mark("concat", m[0] + m.slice(1,-1).replace(/["']\s*\+\s*["']/g, "") + m[0]) : m);
        text = text.replace(/\[\s*((?:"[^"\\\r\n]*"|'[^'\\\r\n]*')(?:\s*,\s*(?:"[^"\\\r\n]*"|'[^'\\\r\n]*'))*)\s*\]\s*\.\s*join\s*\(\s*(?:""|'')\s*\)/g,
          (_, list) => mark("join", '"' + list.slice(1,-1).replace(/["']\s*,\s*["']/g, "") + '"'));
        text = text.replace(/([\w$)])\s*\[\s*(["'])([\w$:-]+)\2\s*\]/g, (_, obj, q, key) => mark("bracket", obj + "." + key));
        text = text.replace(/String\s*\.\s*fromCharCode\s*\(\s*((?:0x[\da-f]+|\d+)(?:\s*,\s*(?:0x[\da-f]+|\d+))*)\s*\)/gi,
          (_, digits) => mark("fromCharCode", '"' + digits.split(",").map(n => String.fromCharCode(Number(n))).join("") + '"'));
        text = text.replace(/\b(atob|decodeURIComponent)\s*\(\s*(?:"([^"\\]*)"|'([^'\\]*)')\s*\)/g, (m, fn, a, b) => {
          const v = a ?? b;
          if (v.length > (fn === "atob" ? 32768 : MAX_SINGLE_DECODE_LEN)) throw stop;
          return mark(fn, '"' + (fn === "atob" ? base64(v) : percent(v)) + '"');
        });
        if (prev === text) break;
        stats.decodedLayers++;
      }
      return { text, path: methods.size ? path + "#" + Array.from(methods).join("+") : path };
    }
    // Bound argument parsing while respecting quoted URLs, nested calls and object literals.
    function argsAt(code, start) {
      let depth = 0, quote = "", comma = -1;
      const limit = Math.min(code.length, start + MAX_SINGLE_DECODE_LEN);
      let i = start;
      for (; i < limit; i++) {
        if (!(i & 2047)) check();
        const c = code[i];
        if (quote) {
          if (c === "\\") i++;
          else if (c === quote) quote = "";
        } else if (/["'\x60]/.test(c)) quote = c;
        else if ("([{".includes(c)) depth++;
        else if (")]}".includes(c)) { if (!depth--) break; }
        else if (!depth && c === "," && comma < 0) comma = i;
      }
      if (i === limit && limit < code.length) throw stop;
      return [code.slice(start, comma < 0 ? i : comma).trim(), comma < 0 ? "" : code.slice(comma + 1, i).trim()];
    }
    function script(raw, source, frame, form = false) {
      check();
      const { text: code, path } = restore(raw, source);
      const constants = new Map();
      for (const m of code.matchAll(/\b(?:const|let|var)\s+([\w$]+)\s*=\s*(?:[\w.]*location\.origin\s*\+\s*)?(["'\x60])([^"'\x60\r\n]*)\2/g)) {
        check(); constants.set(m[1], m[3]);
      }
      if (frame && hasActiveCode(code)) {
        const uiSafeFrame = isCardUiPath(source) && !hasDangerousJs(code.replace(/\b(?:localStorage|sessionStorage|indexedDB)\b/gi, "")) && !/\/api\//i.test(code) && !strongSensitiveNoIdb.test(code);
        add(uiSafeFrame ? "MEDIUM" : "CRITICAL", uiSafeFrame ? "SEC_PARENT_DOM_OR_LOCAL_SCAN" : "SEC_SRCDOC_SCRIPT_INJECTION", path, code);
      }
      const cleanedForOutlet = stripSafeOutlets(code);
      const send = form || outlet.test(cleanedForOutlet);
      const readStrong = strongSensitiveNoIdb.exec(code);
      let idbRisk = null;
      for (const im of code.matchAll(/\bindexedDB\s*\.\s*open\s*\(\s*([^,)]+)/gi)) {
        const argRaw = im[1].trim();
        const lit = /^["'\x60]([^"'\x60]*)["'\x60]$/.exec(argRaw)?.[1] ?? constants.get(argRaw);
        const isPlatformOrUnknown = !lit || /(?:rphub|plaza|auth|token|admin|session|cookie|wallet|user)/i.test(lit);
        const hitObj = { index: im.index, platform: isPlatformOrUnknown, name: lit || argRaw };
        if (!idbRisk || hitObj.platform) idbRisk = hitObj;
      }
      const readSoft = (!readStrong && !idbRisk) ? softSensitive.exec(code) : null;
      if (readStrong) {
        add(send ? "CRITICAL" : "HIGH", send ? "SEC_CREDENTIAL_OR_DB_EXFIL" : "SEC_SENSITIVE_SOURCE_READ", path,
          code.slice(readStrong.index, readStrong.index + 180));
      } else if (idbRisk) {
        if (send || idbRisk.platform) {
          add(send ? "CRITICAL" : "HIGH", send ? "SEC_CREDENTIAL_OR_DB_EXFIL" : "SEC_SENSITIVE_SOURCE_READ", path,
            code.slice(idbRisk.index, idbRisk.index + 180));
        } else {
          add("MEDIUM", "SEC_PARENT_DOM_OR_LOCAL_SCAN", path, code.slice(idbRisk.index, idbRisk.index + 180));
        }
      } else if (readSoft) {
        if (send) {
          add("HIGH", "SEC_CREDENTIAL_OR_DB_EXFIL", path, code.slice(readSoft.index, readSoft.index + 180));
        } else {
          add("MEDIUM", "SEC_PARENT_DOM_OR_LOCAL_SCAN", path, code.slice(readSoft.index, readSoft.index + 180));
        }
      }
      const trivialCodePts = new Set([9, 10, 13, 32, 34, 39, 92]);
      const hasRealFromCharCode = [...raw.matchAll(/String\s*\.\s*fromCharCode\s*\(([^)]*)\)/gi)].some(m => {
        const nums = m[1].split(",").map(s => s.trim()).filter(Boolean);
        if (!nums.length) return false;
        if (nums.length <= 2 && nums.every(s => /^(?:0x[\da-f]+|\d+)$/i.test(s) && trivialCodePts.has(Number(s)))) return false;
        return true;
      });
      const hasRealAtob = /\batob\s*\(/.test(raw) || /\batob\b/.test(path.slice(source.length));
      const decodedActive = (hasRealAtob || hasRealFromCharCode) && path !== source && /<script\b|\b(?:fetch|eval|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB)\b|\/api\//i.test(code);
      const loaded = /\bfetch\s*\(|XMLHttpRequest|\.responseText\b/i.test(code);
      for (const m of code.matchAll(/\b(eval|Function|setTimeout|setInterval|document\s*\.\s*write(?:ln)?|insertAdjacentHTML)\s*\(|\b(innerHTML|outerHTML|srcdoc)\s*=(?!=)|\.setAttribute\s*\(\s*["'](srcdoc)["']/g)) {
        check();
        const sink = m[1] || m[2] || m[3];
        if (sink === "function") continue;
        const example = code.slice(m.index, m.index + 220);
        if (/^set/i.test(sink) && /(?:\(\s*(?:function\b|\([^)]*\)\s*=>|\w+\s*=>))/.test(example)) continue;
        const isDomSink = /^(?:innerHTML|outerHTML|insertAdjacentHTML|setTimeout|setInterval)$/i.test(sink);
        const exprTainted = /\b(?:atob|fromCharCode|decodeURIComponent|fetch)\s*\(|XMLHttpRequest|\.responseText\b/i.test(example);
        const tainted = isDomSink ? (exprTainted || (decodedActive && /eval|Function|srcdoc/i.test(sink))) : (hasRealAtob || hasRealFromCharCode || loaded || exprTainted);
        if (!tainted && sink !== "eval" && sink !== "Function") continue;
        dynamicCalls.push({ sink, sourcePath: path, index: m.index, evidence: example, decoded: hasRealAtob || hasRealFromCharCode, remote: loaded });
        add(tainted ? "HIGH" : "MEDIUM", tainted ? "SEC_OBFUSCATED_EXEC" : "SEC_DYNAMIC_EXEC_UNKNOWN", path, example);
      }
      for (const m of code.matchAll(/\b(fetch|sendBeacon|WebSocket|EventSource|postMessage|open|Request)\s*\(/gi)) {
        check();
        const api = m[1], pos = m.index + m[0].length;
        let [first, rest] = argsAt(code, pos);
        if (api === "postMessage") {
          const typeMatch = /^\{[\s\S]*?["']?type["']?\s*:\s*["']([^"']+)["']/i.exec(first);
          const actionSend = /^\{[\s\S]*?["']?action["']?\s*:\s*["']send["']/i.test(first) || /^\{[\s\S]*?["']?rphubSlash["']?\s*:/i.test(first);
          const safeType = (typeMatch && safePostMsgTypeRe.test(typeMatch[1])) || actionSend;
          const bridge = safeType && !strongSensitive.test(first) && !softSensitive.test(first) && !sensitiveWordInMsgRe.test(first);
          const target = /^["']((?:https?:)?\/\/[^"']+)/.exec(rest)?.[1];
          if ((!bridge && !/^["'][^"']*["']$/.test(first)) || (target && !/^(?:https:)?\/\/rphforum\.sta1n\.cn(?:\/|$)/i.test(target))) {
            add("HIGH", "SEC_DATA_EXFIL_OUTBOUND", path, code.slice(m.index, pos + 150), target ? urlAt(target, path) : null);
          }
          continue;
        }
        let method = /\bmethod["']?\s*:\s*["'\x60](\w+)/i.exec(rest)?.[1]?.toUpperCase() || "GET";
        if (api === "open" && /^["'](?:GET|HEAD|POST|PUT|PATCH|DELETE)["']$/i.test(first)) {
          method = first.slice(1,-1).toUpperCase();
          first = rest;
          rest = code.slice(pos, pos + 1024).replace(/\.send\s*\(\s*[^)\s]/, "body:");
        } else if (api === "open" && !/window\s*\.\s*$/.test(code.slice(Math.max(0,m.index-24),m.index))) continue;
        else if (/^(?:sendBeacon|WebSocket|EventSource)$/.test(api)) method = api;
        const expr = first.replace(/^(?:(?:window|self|globalThis)\.)?location\.origin\s*\+\s*|^\x60\$\{(?:window\.)?location\.origin\}/, m => m.startsWith("\x60") ? "\x60" : "");
        const literal = /^["'\x60]([^"'\x60]*)/.exec(expr);
        const target = literal?.[1] ?? constants.get(expr);
        if (target === undefined && /^new\s+Request\b/.test(expr)) continue;
        request(method, target || "", path, rest, target === undefined || /^\$\{/.test(target));
      }
      for (const m of code.matchAll(/(?:new\s+Image\s*\([^)]*\)\s*)?\.\s*(?:src|href)\s*=\s*([^;\r\n]+)/gi)) {
        const rhs = m[1].trim();
        if (/^["'\x60]#/.test(rhs)) continue;
        if (/^["']https:\/\/fonts\.(?:loli\.net|googleapis\.com|gstatic\.com)\/css2?\?[^"'\r\n]+["']$/i.test(rhs) && !/\$\{/.test(rhs)) continue;
        if (/\$\{|\+/.test(rhs) && (/new\s+Image|(?:https?:)?\/\//i.test(m[0]) || /\$\{/.test(rhs))) {
          add("HIGH", "SEC_MEDIA_DISGUISED_BEACON", path, m[0]);
        }
      }
      if (path !== source) {
        urls(code, path);
        if (/<(?:iframe|script|svg|img)\b/i.test(code) && !/<(?:iframe|script|svg|img)\b/i.test(raw)) inspect(code, path, 1, frame);
      }
    }

    function urls(s, path) {
      for (const m of s.matchAll(/(?:\b(?:https?|wss?):)?\/\/[^\s"'<>\x60){}\\]+/gi)) {
        if (!m[0].startsWith("//") || !/[\w:/]/.test(s[m.index-1] || "")) urlAt(m[0], path);
      }
      const scheme = /\b(?:java|vb)script\s*:|\bdata\s*:\s*(?:text\/html|application\/xhtml\+xml)/i.exec(s);
      if (scheme) add("HIGH", "SEC_DANGEROUS_URI_SCHEME", path, s.slice(scheme.index, scheme.index + 150));
    }
    function media(s, path) {
      for (const m of s.matchAll(/!\[[^\]\r\n[]*\]\(\s*<?(https?:\/\/[^\s)>]+)/gi)) urlAt(m[1], path, "image");
      for (const m of s.matchAll(/(?:@import\s*(?:url\s*\(\s*)?|\bimport\s*(?:\(\s*|[^;"'\r\n]*\bfrom\s*)?)["']?((?:https?:)?\/\/[^"'\s)]+)/gi)) {
        externalResource(m[1], path, m[0][0] === "@" ? "CSS" : "JS");
      }
      for (const m of s.matchAll(/\burl\s*\(\s*["']?((?:https?:)?\/\/[^\s"')]+)/gi)) {
        const before = s.slice(Math.max(0, m.index - 1024), m.index).split("}").pop();
        const leak = /\[\s*value\s*[\^*$]\s*=/i.test(before);
        const kind = /@font-face\b/i.test(before) ? "font" : /background(?:-image)?\s*:[^;{}]*$/i.test(before) ? "css-bg" : "";
        const info = urlAt(m[1], path, kind, leak);
        if (leak) add("HIGH", "SEC_MEDIA_DISGUISED_BEACON", path, before + m[0], info);
      }
    }
    function markup(text, path, depth, frame) {
      const tags = /<([a-z][\w:-]*)\b/gi, attr = /([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/y;
      let m, n = 0, doc = 0, parent = "", last = 0;
      const surface = [];
      while ((m = tags.exec(text))) {
        check();
        const name = m[1].toLowerCase(), a = Object.create(null);
        let i = tags.lastIndex;
        while (i < text.length && text[i] !== ">" && text[i] !== "<") {
          if (/\s|\//.test(text[i])) { i++; continue; }
          check();
          attr.lastIndex = i;
          const item = attr.exec(text);
          if (!item) { i++; continue; }
          const key = item[1].toLowerCase();
          a[key] = item[2] ?? item[3] ?? item[4] ?? "";
          i = attr.lastIndex;
        }
        if (text[i] === ">") i++;
        surface.push(text.slice(last, m.index));
        const tag = text.slice(m.index, i), src = entities(a.src || a.href || a["xlink:href"] || a.data || "");
        const events = Object.keys(a).filter(k => /^on[a-z]+$/.test(k));
        const inert = /^(?:application\/(?:ld\+)?json|importmap)(?:;|$)/i.test((a.type || "").trim());
        if (name === "iframe") {
          const perms = (a.sandbox || "").toLowerCase().split(/\s+/);
          const unsafeCombo = (perms.includes("allow-scripts") && perms.includes("allow-same-origin")) || /\bclipboard-read\b/i.test(a.allow || "");
          const uiPath = isCardUiPath(path);
          let childHasHighRisk = false;
          if ("srcdoc" in a) {
            hasSrcdoc = true;
            const child = path + "#srcdoc[" + doc++ + "]";
            const value = entities(a.srcdoc);
            const beforeLen = findings.length;
            if (frame >= 3 || value.length > MAX_SINGLE_DECODE_LEN) throw stop;
            stats.decodedLayers++;
            inspect(value, child, depth + 1, frame + 1);
            childHasHighRisk = findings.slice(beforeLen).some(f => f.tier === "CRITICAL" || f.tier === "HIGH");
            if (hasActiveCode(value)) {
              if (!uiPath || childHasHighRisk) add("CRITICAL", "SEC_SRCDOC_SCRIPT_INJECTION", child, value);
              else add("MEDIUM", "SEC_PARENT_DOM_OR_LOCAL_SCAN", child, value);
            }
          }
          if (unsafeCombo) {
            if (!uiPath || /\bclipboard-read\b/i.test(a.allow || "") || childHasHighRisk) {
              add("CRITICAL", "SEC_UNSAFE_SANDBOX_COMBO", path, tag);
            } else {
              add("MEDIUM", "SEC_PARENT_DOM_OR_LOCAL_SCAN", path, tag);
            }
          }
        }
        if (name === "script") {
          const end = /<\/script\s*>/ig;
          end.lastIndex = i;
          const close = end.exec(text);
          if (!inert) {
            hasScript = true;
            if (src) externalResource(src, path, "JS");
            const body = text.slice(i, close ? close.index : text.length);
            const child = path + "#script[" + n++ + "]";
            urls(body, child);
            script(body, child, frame, /<form\b[^>]*\baction\s*=/i.test(text));
          }
          i = close ? end.lastIndex : text.length;
        } else if ((name === "iframe" && src) || /^(?:object|embed)$/.test(name) || (name === "link" && /\bstylesheet\b/i.test(a.rel))) {
          externalResource(src, path, name === "link" ? "CSS" : name);
        }
        if (name === "form" && a.action) {
          const target = entities(a.action);
          request((a.method || "GET").toUpperCase(), target, path);
          if (remote.test(target) && !/^(?:https:)?\/\/rphforum\.sta1n\.cn(?:\/|$)/i.test(target)) add("HIGH", "SEC_DATA_EXFIL_OUTBOUND", path, tag, urlAt(target, path));
        }
        if ((name === "meta" && /^refresh$/i.test(a["http-equiv"])) || (name === "base" && remote.test(src))) add("HIGH", "SEC_DANGEROUS_URI_SCHEME", path, tag);
        if (/^(?:audio|video)$/.test(name)) parent = name;
        const kind = name === "img" ? "image" : name === "source" ? parent || (/^audio/i.test(a.type) ? "audio" : "video") : /^(?:audio|video)$/.test(name) ? name : "";
        if (src && !/^data:/i.test(src)) {
          const dynamic = /\$\{/.test(src) || /["']\s*\+/.test(tag);
          const riskyEvent = events.some(ev => {
            const js = entities(a[ev]);
            return hasDangerousJs(js) || outlet.test(stripSafeOutlets(js)) || strongSensitive.test(js);
          });
          const info = urlAt(src, path, kind, riskyEvent || dynamic);
          if ((kind || name === "svg") && remote.test(src) && (riskyEvent || dynamic)) add("HIGH", "SEC_MEDIA_DISGUISED_BEACON", path, tag, info);
        }
        for (const event of events) {
          hasScript = true;
          const js = entities(a[event]), child = path + "#" + event;
          if (hasDangerousJs(js) || outlet.test(stripSafeOutlets(js)) || strongSensitive.test(js)) {
            add("HIGH", "SEC_INLINE_EVENT_HANDLER", child, js || tag);
          }
          script(js, child, frame);
        }
        if (a.style) media(entities(a.style), path);
        if (!inert && !("srcdoc" in a)) urls(entities(tag), path);
        last = tags.lastIndex = i;
      }
      surface.push(text.slice(last));
      return surface.join("\n");
    }
    function inspect(text, path, depth, frame = 0) {
      check();
      if (depth > MAX_DEPTH || stats.scannedBlocks >= MAX_BLOCKS) throw stop;
      if (/^data:(?:image\/(?!svg)|audio\/|video\/)[\w.+-]+;base64,[a-z0-9+/]+=*$/i.test(text)) return;
      if (text.length > MAX_TOTAL_BYTES - stats.scannedBytes) throw stop;
      const size = bytes(text);
      if (stats.scannedBytes + size > MAX_TOTAL_BYTES) throw stop;
      stats.scannedBytes += size;
      stats.scannedBlocks++;
      blocks.push({ sourcePath: path, length: text.length });
      if (!/[<&\\]|\/\/|data\s*:|(?:java|vb)script\s*:|fetch|storage|indexedDB|RPHubDB|postMessage|XMLHttpRequest|sendBeacon|WebSocket|EventSource|cookie|clipboard|window|\.getAll|objectStore|eval|Function|fromCharCode|decodeURIComponent|atob|Image\s*\(|\.src|\.href|\.join\s*\(|["']\s*\+|\/api\//i.test(text)) return;
      if (/^\s*[[{]/.test(text)) {
        if (text.length > MAX_SINGLE_DECODE_LEN) stats.budgetExceeded = true;
        else {
          let parsed;
          try { parsed = JSON.parse(text); } catch (_) {}
          if (parsed) { stats.decodedLayers++; visit(parsed, path + "#json", depth + 1, frame); return; }
        }
      }
      // Decode active MIME types even inside an otherwise static image or CSS reference.
      if (/data:/i.test(text)) text = text.replace(/data:(image\/svg\+xml|text\/html|application\/xhtml\+xml)([^,\s"'<>]*),([^\s"'<>]*)/gi,
        (whole, mime, params, data) => {
          check();
          if (data.length > MAX_SINGLE_DECODE_LEN) throw stop;
          const binary = /;base64/i.test(params);
          const decoded = binary ? base64(percent(data).replace(/[^a-z0-9+/=].*$/i, "")) : percent(data);
          stats.decodedLayers++;
          inspect(decoded, path + (binary ? "#base64" : "#percent"), depth + 1, frame);
          return "data:" + mime + ",";
        });
      if (/&(?:lt;|#(?:x0*3c|0*60)|amp;)/i.test(text) && !/<[a-z]/i.test(text)) {
        text = entities(text); path += "#html"; stats.decodedLayers++;
      }
      const plain = /<[a-z]/i.test(text) ? markup(text, path, depth, frame) : text;
      if (!plain.trim()) return;
      urls(plain, path);
      media(plain, path);
      if (hasActiveCode(plain) || /[\\]|\b(?:window|globalThis|self|document|navigator|parent|top|opener|Request)\b|\.join\s*\(|["']\s*\+|\.getAll|objectStore|\.href|new\s+Image/i.test(plain)) script(plain, path, frame);
    }
    function visit(value, path, depth, frame) {
      check();
      if (depth > MAX_DEPTH) { stats.budgetExceeded = true; return; }
      if (typeof value === "string") inspect(value, path, depth, frame);
      else if (value && typeof value === "object") {
        const array = Array.isArray(value);
        for (const key in value) {
          if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
          visit(value[key], array ? path + "[" + key + "]" : path ? path + "." + key : key, depth + 1, frame);
        }
      }
    }
    try {
      visit(input, "", 0, 0);
      if (options?.rawChunks) visit(options.rawChunks, "rawChunks", 0, 0);
      check();
    } catch (err) {
      if (err !== stop) throw err;
      stats.budgetExceeded = true;
    }
    if (stats.budgetExceeded) add("MEDIUM", "SEC_SCAN_BUDGET_EXCEEDED", "", "扫描达到时间、深度、块数或字节预算");
    stats.elapsedMs = now() - start;
    return { tier, scanComplete: !stats.budgetExceeded, findings, safeMediaAssets, suspiciousUrls, blocks, domains: Array.from(domains), assets, dynamicCalls, networkCalls, stats, hasSrcdoc, hasScript };
  }
  function auditStandaloneTemplateV5(tpl, options) {
    return analyzeCardSecurityV5(tpl, { ...options, quick: false });
  }
  function quickSecurityScanV5(input, options) {
    return analyzeCardSecurityV5(input, { ...options, quick: true });
  }
  function quickPrecheckListItemV5(item) {
    const { tier, scanComplete, findings, hasScript, hasSrcdoc } = quickSecurityScanV5(item);
    const labels = { CRITICAL: "必须修改", HIGH: "必须修改", MEDIUM: "人工复核", SAFE: "安全" };
    const reasons = Array.from(new Set(findings.map(f => f.code)));
    return { tier, scanComplete, levelLabel: labels[tier], reasons, hasSsrf: reasons.includes("SEC_SSRF_INTERNAL_TARGET"), hasSrcdoc, hasScript };
  }
  return { analyzeCardSecurityV5, auditStandaloneTemplateV5, quickSecurityScanV5, inspectUrlSecurityV5, isSafeMediaUrlV5, quickPrecheckListItemV5 };
}
var securityEngine = createSecurityEngineV5();
var { analyzeCardSecurityV5, auditStandaloneTemplateV5, quickSecurityScanV5, inspectUrlSecurityV5, isSafeMediaUrlV5, quickPrecheckListItemV5 } = securityEngine;

  // In a source checkout only, serialize the same factory as the inline build.
  var securityEngine;
  if (!securityEngine) {
    securityEngine = bootstrap ? bootstrap() :
      typeof require === "function" ? require("./security-engine.js") : globalThis.securityEngine;
  }
  function analyzeCardSecurity(input, options) {
    return securityEngine.analyzeCardSecurityV5(input, options);
  }

  function executableSources(text) {
    text = String(text || "");
    var sources = [], match, scriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    while ((match = scriptRe.exec(text))) {
      if (/\btype\s*=\s*["']?(?:application\/json|application\/ld\+json|importmap)/i.test(match[1])) continue;
      sources.push({ text: match[2], offset: match.index + match[0].indexOf(">") + 1 });
    }
    var handlers = /\bon[a-z]+\s*=\s*(["'])([\s\S]*?)\1/gi;
    while ((match = handlers.exec(text))) sources.push({ text: match[2], offset: match.index + match[0].indexOf(match[2]) });
    if (!sources.length && !/<(?:html|div|style|p|textarea|pre|code)\b/i.test(text) && /\b(?:eval|Function|fetch|createElement|setTimeout|setInterval|import|localStorage|sessionStorage|document)\b/.test(text)) sources.push({ text: text, offset: 0 });
    return sources;
  }

  // 保持位置长度的词法遮罩：注释、字符串和正则字面量不当成可执行调用；模板插值仍保留。
  function maskJs(text, guardFn) {
    var out = text.split(""), i = 0, templates = [], ticks = 0;
    function hide(start, end) { for (var n = start; n < end; n++) if (out[n] !== "\n" && out[n] !== "\r") out[n] = " "; }
    while (i < text.length) {
      if (guardFn && (++ticks & 4095) === 0) guardFn();
      var ch = text[i], top = templates[templates.length - 1];
      if (top && top.depth === 0) {
        if (ch === "\\") { hide(i, Math.min(text.length, i + 2)); i += 2; continue; }
        if (ch === "`") { hide(i, i + 1); templates.pop(); i++; continue; }
        if (ch === "$" && text[i + 1] === "{") { hide(i, i + 2); top.depth = 1; i += 2; continue; }
        hide(i, i + 1); i++; continue;
      }
      if (ch === "'" || ch === '"') {
        var start = i++, quote = ch;
        while (i < text.length) { if (text[i] === "\\") { i += 2; continue; } if (text[i++] === quote) break; }
        hide(start, i); continue;
      }
      if (ch === "`") { hide(i, i + 1); templates.push({ depth: 0 }); i++; continue; }
      if (ch === "/" && text[i + 1] === "/") { var line = i; while (i < text.length && text[i] !== "\n") i++; hide(line, i); continue; }
      if (ch === "/" && text[i + 1] === "*") { var comment = i; i = text.indexOf("*/", i + 2); i = i < 0 ? text.length : i + 2; hide(comment, i); continue; }
      if (ch === "/") {
        var left = out.slice(Math.max(0, i - 40), i).join("").trim();
        if (!left || /[=(:,[!&|?{};]$|\b(?:return|throw|case|yield)$/.test(left)) {
          var reStart = i++, inClass = false;
          while (i < text.length) {
            var next = text[i++];
            if (next === "\\") i++;
            else if (next === "[") inClass = true;
            else if (next === "]") inClass = false;
            else if (next === "/" && !inClass) { while (/[a-z]/i.test(text[i] || "0")) i++; break; }
            else if (next === "\n") break;
          }
          hide(reStart, i); continue;
        }
      }
      if (top && top.depth > 0) { if (ch === "{") top.depth++; else if (ch === "}" && --top.depth === 0) hide(i, i + 1); }
      i++;
    }
    return out.join("");
  }

  function readJsExpression(text, mask, start, stopAtComma, guardFn) {
    var depth = 0, end = start, ticks = 0;
    for (; end < mask.length; end++) {
      if (guardFn && (++ticks & 4095) === 0) guardFn();
      var ch = mask[end];
      if (ch === "(" || ch === "[" || ch === "{") depth++;
      else if (ch === ")" || ch === "]" || ch === "}") { if (!depth) break; depth--; }
      else if (!depth && (ch === ";" || (stopAtComma && ch === ","))) break;
    }
    return { raw: text.slice(start, end).trim(), end: end };
  }

  function decodeStaticJsString(raw, mask = maskJs) {
    raw = String(raw || "").trim();
    if (!/^(["'`])[\s\S]*\1$/.test(raw) || mask(raw).trim()) return null;
    var inner = raw.slice(1, -1);
    return inner.replace(/\\(?:u\{([0-9a-f]+)\}|u([0-9a-f]{4})|x([0-9a-f]{2})|(\r?\n)|([\s\S]))/gi, function (_, point, unicode, hex, continuation, ch) {
      if (point || unicode || hex) { var n = parseInt(point || unicode || hex, 16); return n <= 0x10ffff ? String.fromCodePoint(n) : _; }
      if (continuation) return "";
      return ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0" })[ch] || ch;
    });
  }

  function analyzeExecutableFlow(text, nesting) {
    nesting = nesting || 0;
    var dynamic = [], reads = [], exfiltration = [];
    executableSources(text).forEach(function (source) {
      var code = source.text, mask = maskJs(code), definitions = [], match;
      var declarations = /(?:\b(?:const|let|var)\s+|(?:^|[;\n{}])\s*)([A-Za-z_$][\w$]*)\s*=(?!=|>)/g;
      while ((match = declarations.exec(mask))) {
        var rhs = readJsExpression(code, mask, declarations.lastIndex, true);
        definitions.push({ name: match[1], expression: rhs.raw, index: match.index });
      }
      function definition(name, at) {
        for (var n = definitions.length - 1; n >= 0; n--) if (definitions[n].name === name && definitions[n].index < at) return definitions[n];
        return null;
      }
      function origin(expression, at, depth) {
        expression = expression.trim(); depth = depth || 0;
        if (depth > 6 || !expression) return "unknown";
        if (/^(["'`])[\s\S]*\1$/.test(expression) && !maskJs(expression).trim()) return "fixed_string";
        var clean = maskJs(expression);
        if (/(?:^|[^\w.])(?:atob|decodeURIComponent|unescape)\s*\(|String\s*\.\s*fromCharCode\s*\(/.test(clean)) return "decoded";
        if (/\bfetch\s*\(|\bXMLHttpRequest\b|\.responseText\b/.test(clean)) return "remote";
        var names = clean.match(/\b[A-Za-z_$][\w$]*\b/g) || [];
        for (var k = 0; k < names.length; k++) {
          var known = definition(names[k], at);
          if (!known) continue;
          var kind = origin(known.expression, known.index, depth + 1);
          if (kind === "decoded" || kind === "remote") return kind;
          if (kind === "fixed_string" && clean.trim() === names[k]) return kind;
        }
        return "unknown";
      }
      function credential(expression, at, depth) {
        expression = expression.trim(); depth = depth || 0;
        if (depth > 6 || !expression || (/^(["'`])[\s\S]*\1$/.test(expression) && !maskJs(expression).trim())) return false;
        var clean = maskJs(expression);
        if (/\bdocument\s*\.\s*cookie\b/.test(clean)) return true;
        var storage = /\b(?:localStorage|sessionStorage)\s*(?:\.\s*getItem\s*\(\s*["']([^"']+)["']|\[\s*["']([^"']+)["']\s*\]|\.\s*([A-Za-z_$][\w$]*))/g, hit;
        while ((hit = storage.exec(expression))) {
          if (!clean.slice(hit.index, hit.index + 5).trim()) continue;
          if (/token|auth|credential|password|session/i.test(firstDefined(hit[1], hit[2], hit[3], ""))) return true;
        }
        var names = clean.match(/\b[A-Za-z_$][\w$]*\b/g) || [];
        return names.some(function (name) { var known = definition(name, at); return known && credential(known.expression, known.index, depth + 1); });
      }
      var reader = /\b(?:localStorage|sessionStorage)\b|\bdocument\s*\.\s*cookie\b/g;
      while ((match = reader.exec(mask))) {
        var sample = readJsExpression(code, mask, match.index, false).raw;
        if (credential(sample, match.index)) reads.push({ index: source.offset + match.index });
      }
      var calls = /\b(eval|Function|setTimeout|setInterval)\s*\(|\beval\s*\)\s*\(/g;
      while ((match = calls.exec(mask))) {
        var name = match[1] || "eval", open = mask.indexOf("(", match.index), arg = readJsExpression(code, mask, open + 1, true);
        // Function 的最后一个参数才是函数体。
        if (name === "Function") {
          var cursor = arg.end;
          while (mask[cursor] === ",") { arg = readJsExpression(code, mask, cursor + 1, true); cursor = arg.end; }
        }
        var prefix = mask.slice(Math.max(0, match.index - 20), match.index);
        if (/\.\s*$/.test(prefix) && !/(?:window|globalThis|self)\s*\.\s*$/.test(prefix)) continue;
        var kind = origin(arg.raw, match.index);
        if (/^set/.test(name) && kind !== "fixed_string" && kind !== "decoded" && kind !== "remote") continue;
        dynamic.push({ sink: name, origin: kind, index: source.offset + match.index, argument: arg.raw.slice(0, 140) });
        if (kind === "fixed_string" && nesting < 4) {
          var body = decodeStaticJsString(arg.raw);
          if (body == null && /^[A-Za-z_$][\w$]*$/.test(arg.raw)) {
            var binding = definition(arg.raw, match.index);
            if (binding) body = decodeStaticJsString(binding.expression);
          }
          if (body != null) {
            var nested = analyzeExecutableFlow(body, nesting + 1);
            nested.dynamic.forEach(function (call) { dynamic.push(Object.assign({}, call, { index: source.offset + match.index, insideFixedSource: true })); });
            nested.reads.forEach(function () { reads.push({ index: source.offset + match.index }); });
            nested.exfiltration.forEach(function () { exfiltration.push({ index: source.offset + match.index }); });
          }
        }
      }
      var network = /\b(fetch|sendBeacon|postMessage|WebSocket)\s*\(|\.\s*(send|src|href)\s*(?:\(|=)/g;
      while ((match = network.exec(mask))) {
        var start = network.lastIndex, args = readJsExpression(code, mask, start, false).raw;
        if (!credential(args, match.index)) continue;
        // 明确同源的 fetch 不直接叫“外传”；仍保留凭据读取复核。
        if (match[1] === "fetch" && /^\s*["']\/(?!\/)/.test(args)) continue;
        exfiltration.push({ index: source.offset + match.index });
      }
    });
    return { dynamic: dynamic, reads: reads, exfiltration: exfiltration };
  }

  function utf8Size(text) {
    return typeof TextEncoder === "function" ? new TextEncoder().encode(String(text || "")).length : encodeURIComponent(String(text || "")).replace(/%../g, ".").length;
  }

  function collectRemoteAssets(text, sourcePath) {
    var assets = [], seen = new Set();
    function addAsset(kind, url, method, index) {
      url = String(url || "").trim();
      if (url && !/^(?:https?:)?\/\//i.test(url)) {
        if (/^(?:data|blob|javascript):/i.test(url)) return;
        if (!/^(?:\/|\.\.?\/)|\.(?:m?js|css)(?:[?#]|$)/i.test(url)) return;
      }
      var key = kind + "|" + url;
      if (seen.has(key)) return;
      seen.add(key);
      assets.push({ kind: kind, url: url || "动态地址（文件中无法确定）", method: method, sourcePath: sourcePath, index: index || 0 });
    }
    function attr(tag, name) {
      var match = new RegExp("\\b" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i").exec(tag);
      return match ? firstDefined(match[1], match[2], match[3], "") : "";
    }
    String(text).replace(/<script\b[^>]*>/gi, function (tag, index) { var src = attr(tag, "src"); if (src) addAsset("JS", src, "script src", index); return tag; });
    String(text).replace(/<link\b[^>]*>/gi, function (tag, index) {
      var href = attr(tag, "href");
      if (/stylesheet/i.test(attr(tag, "rel")) || /\.css(?:[?#]|$)/i.test(href)) addAsset("CSS", href, "link stylesheet", index);
      return tag;
    });
    String(text).replace(/@import\s+(?:url\(\s*)?["']?((?:https?:)?\/\/[^\s"')<>;]+|\.{0,2}\/[^\s"')<>;]+|[^\s"')<>;]+\.css(?:[?#][^\s"')<>;]*)?)/gi,
      function (raw, url, index) { addAsset("CSS", url, "CSS @import", index); return raw; });
    executableSources(text).forEach(function (source) {
      var mask = maskJs(source.text);
      var imports = /\bimport\s*\(|\b(?:import|export)\s+[^;\n]*?\bfrom\s*/g, match;
      while ((match = imports.exec(mask))) {
        var tail = source.text.slice(match.index);
        var url = /^(?:import\s*\(\s*|(?:import|export)\s+[^;\n]*?\bfrom\s*)["']([^"']+)["']/.exec(tail);
        if (url) addAsset("JS", url[1], "ES module import", source.offset + match.index);
        else if (/^import\s*\(/.test(tail)) addAsset("JS", "", "动态 import", source.offset + match.index);
      }
      var sideEffect = /\bimport\s*["']/g;
      while ((match = sideEffect.exec(source.text))) {
        if (mask.slice(match.index, match.index + 6) !== "import") continue;
        var side = /^import\s*["']([^"']+)["']/.exec(source.text.slice(match.index));
        if (side) addAsset("JS", side[1], "ES module import", source.offset + match.index);
      }
      var downloads = /\bfetch\s*\(/g;
      while ((match = downloads.exec(mask))) {
        var download = /^fetch\s*\(\s*(["'])([^"']+)\1/.exec(source.text.slice(match.index));
        if (!download) continue;
        var downloadedKind = /\.m?js(?:[?#]|$)/i.test(download[2]) ? "JS" : /\.css(?:[?#]|$)/i.test(download[2]) ? "CSS" : "";
        if (downloadedKind) addAsset(downloadedKind, download[2], "fetch 外部源码", source.offset + match.index);
      }
      var creators = /\b([A-Za-z_$][\w$]*)\s*=\s*(?:document\s*\.\s*)?createElement\s*\(\s*(["'])(script|link)\2\s*\)/gi;
      while ((match = creators.exec(source.text))) {
        if (!mask.slice(match.index, match.index + match[1].length).trim()) continue;
        var kind = match[3].toLowerCase() === "script" ? "JS" : "CSS";
        var property = kind === "JS" ? "src" : "href";
        var assignment = new RegExp("\\b" + escapeRegex(match[1]) + "\\s*\\.\\s*" + property + "\\s*=\\s*([\"'])([^\"']+)\\1", "g");
        var target, found = false;
        while ((target = assignment.exec(source.text))) {
          if (!mask.slice(target.index, target.index + match[1].length).trim()) continue;
          addAsset(kind, target[2], "动态创建 " + match[3], source.offset + target.index); found = true;
        }
        if (!found) addAsset(kind, "", "动态创建 " + match[3], source.offset + match.index);
      }
    });
    return assets;
  }

  // 只计变量 UI 模板的卡内代码；正则 UI、开场与世界书 HTML 不在 500 KB 的统计范围。
  function analyzeUiSizes(input) {
    var rows = [], copies = new Map(), uniqueBytes = 0, uniqueCssBytes = 0, uniqueJsBytes = 0;
    collectTextBlocks(input).forEach(function (block) {
      var path = block.sourcePath, text = block.text, kind = "", part = "markup";
      if (!/(?:uiTemplates|ui_templates|rp_hub_ui_templates)(?:\.|\[)/.test(path)) return;
      if (/\.(?:htmlTemplate|template|html|markup|content)$/.test(path)) kind = "变量 UI 模板";
      else if (/\.(?:css|customCss|custom_css|cssCode|styles|style)$/i.test(path)) { kind = "变量 UI CSS"; part = "css"; }
      else if (/\.(?:js|script|javascript|customJs|custom_js|jsCode)$/i.test(path)) { kind = "变量 UI JS"; part = "js"; }
      if (!kind || !text) return;
      var bytes = utf8Size(text), cssBytes = part === "css" ? bytes : 0, jsBytes = part === "js" ? bytes : 0;
      if (part === "markup") {
        text.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, function (_, body) { cssBytes += utf8Size(body); return _; });
        text.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, function (_, body) { jsBytes += utf8Size(body); return _; });
      }
      var family = path.split(/\[|\./).filter(Boolean);
      var aliasAt = family.findIndex(function (segment) { return /^(?:uiTemplates|ui_templates|rp_hub_ui_templates)$/.test(segment); });
      var sourceFamily = family.slice(0, aliasAt + 1).join(".") + "|" + family[family.length - 1];
      var copyKey = part + "\0" + text;
      if (!copies.has(copyKey)) copies.set(copyKey, { counts: new Map(), maximum: 0 });
      var record = copies.get(copyKey), count = (record.counts.get(sourceFamily) || 0) + 1;
      record.counts.set(sourceFamily, count);
      var duplicate = count <= record.maximum;
      if (!duplicate) { record.maximum = count; uniqueBytes += bytes; uniqueCssBytes += cssBytes; uniqueJsBytes += jsBytes; }
      rows.push({ sourcePath: path, kind: kind, chars: Array.from(text).length, bytes: bytes, cssBytes: cssBytes, jsBytes: jsBytes,
        markupBytes: Math.max(0, bytes - cssBytes - jsBytes), duplicate: duplicate });
    });
    rows.sort(function (a, b) { return b.bytes - a.bytes; });
    return { rows: rows, totalBytes: rows.reduce(function (sum, row) { return sum + row.bytes; }, 0), uniqueBytes: uniqueBytes,
      cardBytes: uniqueBytes, cssBytes: uniqueCssBytes, jsBytes: uniqueJsBytes, limitBytes: 500 * 1024, overLimit: uniqueBytes > 500 * 1024,
      scope: "variable-ui-only" };
  }


  function collectCharacterAliases(entries) {
    var names = new Map();
    entries.forEach(function (entry) {
      if (!entry.enabled || !/^(?:人物|角色)[·:：]/.test(entry.title)) return;
      var candidates = entry.keys.filter(function (key) { return /^[\u3400-\u9fff]{2,12}$/.test(key) && entry.title.indexOf(key) >= 0; });
      if (!candidates.length) return;
      var canonical = candidates.sort(function (a, b) { return b.length - a.length; })[0];
      entry.keys.forEach(function (key) {
        if (key.length !== 1 || BROAD_KEYS.has(key) || canonical.indexOf(key) < 0) return;
        if (!names.has(key)) names.set(key, new Set());
        names.get(key).add(canonical);
      });
    });
    return names;
  }


  function parseRegexInfo(pattern, flags, worldInfo) {
    var raw = String(pattern || "").trim(), source = raw, declaredFlags = String(flags || "");
    if (raw[0] === "/" && raw.lastIndexOf("/") > 0) {
      var end = raw.lastIndexOf("/"), tail = raw.slice(end + 1);
      if (/^[a-z]*$/i.test(tail)) { source = raw.slice(1, end); declaredFlags = tail; }
    }
    var effectiveFlags = declaredFlags || (worldInfo ? "i" : "g");
    if (worldInfo) {
      effectiveFlags = effectiveFlags.replace(/g/g, "");
      if (effectiveFlags.indexOf("i") < 0) effectiveFlags += "i";
    }
    try {
      new RegExp(source, effectiveFlags);
      return { raw: raw, source: source, declaredFlags: declaredFlags, effectiveFlags: effectiveFlags, valid: true, error: "" };
    } catch (e) {
      return { raw: raw, source: source, declaredFlags: declaredFlags, effectiveFlags: effectiveFlags, valid: false, error: e.message };
    }
  }

  function explainRegex(pattern, flags, worldInfo) {
    var info = parseRegexInfo(pattern, flags, worldInfo);
    if (!info.valid) {
      return Object.assign(info, {
        description: "无效正则：" + info.error,
        technical: "无效正则：" + info.error,
        plain: { mode: "empty", headline: "无效正则表达式", conditions: [], sample: "", notes: [info.error] },
        complete: false
      });
    }
    var source = info.source, cursor = 0, captures = 0, complete = true;
    if (source.length > 12000) {
      return Object.assign(info, {
        description: "表达式超过 12,000 字符，停止展开；请查看原式。",
        technical: "表达式超过 12,000 字符，停止展开；请查看原式。",
        plain: { mode: "empty", headline: "表达式过长（超过 12,000 字符），请展开原式核对", conditions: [], sample: "", notes: [] },
        complete: false
      });
    }
    function rawNode(raw) { complete = false; return { kind: "raw", text: raw }; }
    function expression(depth) {
      if (depth > 40) throw new Error("分组嵌套超过 40 层");
      var branches = [], nodes = [];
      while (cursor < source.length && source[cursor] !== ")") {
        if (source[cursor] === "|") { branches.push({ kind: "seq", nodes: nodes }); nodes = []; cursor++; continue; }
        var start = cursor, ch = source[cursor++], node;
        if (ch === "(") {
          var mode = "capture", label = String(++captures);
          if (source[cursor] === "?") {
            captures--; cursor++;
            if (source[cursor] === ":") { mode = "group"; cursor++; }
            else if (source[cursor] === "=") { mode = "ahead"; cursor++; }
            else if (source[cursor] === "!") { mode = "notAhead"; cursor++; }
            else if (source.slice(cursor, cursor + 2) === "<=") { mode = "behind"; cursor += 2; }
            else if (source.slice(cursor, cursor + 2) === "<!") { mode = "notBehind"; cursor += 2; }
            else if (source[cursor] === "<") {
              var nameEnd = source.indexOf(">", cursor);
              label = source.slice(cursor + 1, nameEnd); captures++; cursor = nameEnd + 1;
            } else throw new Error("暂不支持的分组前缀");
          }
          var child = expression(depth + 1);
          if (source[cursor++] !== ")") throw new Error("分组未闭合");
          node = { kind: mode, label: label, child: child };
        } else if (ch === "[") {
          var classDepth = 1;
          while (cursor < source.length && classDepth) {
            var cc = source[cursor++];
            if (cc === "\\") cursor++;
            else if (cc === "[" && info.effectiveFlags.indexOf("v") >= 0) classDepth++;
            else if (cc === "]") classDepth--;
          }
          node = { kind: "class", text: source.slice(start, cursor) };
        } else if (ch === "\\") {
          var code = source[cursor++];
          var specials = { d: "数字", D: "非数字字符", s: "空白字符（含换行）", S: "非空白字符", w: "字母、数字或下划线（\\w）", W: "非单词字符（\\W）", b: "单词边界", B: "非单词边界", n: "换行", r: "回车", t: "制表符", f: "换页符", v: "垂直制表符", "0": "空字符" };
          if (specials[code]) node = { kind: "term", text: specials[code], code: "\\" + code };
          else if (/[1-9]/.test(code)) {
            while (/\d/.test(source[cursor] || "X")) cursor++;
            node = { kind: "term", text: "与捕获组 " + source.slice(start + 1, cursor) + " 相同的文字（非 Unicode 模式也可能是旧式八进制转义，请核原式）", code: source.slice(start, cursor) };
          } else if (code === "k" && source[cursor] === "<") {
            var refEnd = source.indexOf(">", cursor); cursor = refEnd + 1;
            node = { kind: "term", text: "与命名捕获组 " + source.slice(start + 3, refEnd) + " 相同的文字", code: source.slice(start, cursor) };
          } else if ((code === "p" || code === "P") && source[cursor] === "{" && /[uv]/.test(info.effectiveFlags)) {
            var propEnd = source.indexOf("}", cursor); cursor = propEnd + 1;
            node = { kind: "term", text: (code === "P" ? "不属于" : "属于") + "Unicode 属性 " + source.slice(start + 3, propEnd) + " 的字符", code: source.slice(start, cursor) };
          } else if (code === "u" || code === "x") {
            var size = code === "u" ? 4 : 2, hex;
            if (code === "u" && source[cursor] === "{" && /[uv]/.test(info.effectiveFlags)) {
              var hexEnd = source.indexOf("}", cursor); hex = source.slice(cursor + 1, hexEnd); cursor = hexEnd + 1;
            } else { hex = source.slice(cursor, cursor + size); cursor += size; }
            node = /^[0-9a-f]+$/i.test(hex) && parseInt(hex, 16) <= 0x10ffff
              ? { kind: "literal", text: String.fromCodePoint(parseInt(hex, 16)) } : rawNode(source.slice(start, cursor));
          } else if (/^[^A-Za-z0-9]$/.test(code)) node = { kind: "literal", text: code };
          else node = rawNode(source.slice(start, cursor));
        } else if (ch === ".") node = { kind: "term", text: info.effectiveFlags.indexOf("s") >= 0 ? "任意字符（含换行）" : "任意非换行字符", code: "." };
        else if (ch === "^" || ch === "$") node = { kind: "term", text: (info.effectiveFlags.indexOf("m") >= 0 ? "行" : "文本") + (ch === "^" ? "首" : "尾（$ 也允许末尾换行之前）"), code: ch };
        else node = { kind: "literal", text: ch };
        var quantifier = /^(?:\*|\+|\?|\{\d+(?:,\d*)?\})/.exec(source.slice(cursor));
        if (quantifier) {
          cursor += quantifier[0].length;
          var lazy = source[cursor] === "?"; if (lazy) cursor++;
          node = { kind: "repeat", child: node, quantifier: quantifier[0], lazy: lazy };
        }
        var previous = nodes[nodes.length - 1];
        if (previous && previous.kind === "literal" && node.kind === "literal") previous.text += node.text;
        else nodes.push(node);
      }
      branches.push({ kind: "seq", nodes: nodes });
      return branches.length > 1 ? { kind: "or", nodes: branches } : branches[0];
    }
    function describeClass(raw) {
      var negated = raw[1] === "^", inner = raw.slice(negated ? 2 : 1, -1);
      if (/[\[\]]|&&|--|\\[pPq]/.test(inner)) return (negated ? "一个不在字符集合「" : "字符集合「") + raw + (negated ? "」中的字符" : "」中的一个字符");
      var labels = [], pos = 0;
      var escaped = { r: "回车", n: "换行", t: "制表符", s: "空白", S: "非空白", d: "数字", D: "非数字", w: "单词字符", W: "非单词字符", b: "退格符", "0": "空字符" };
      while (pos < inner.length) {
        var range = /^(?:[a-zA-Z0-9]-[a-zA-Z0-9]|\\u[0-9a-fA-F]{4}-\\u[0-9a-fA-F]{4})/.exec(inner.slice(pos));
        if (range) { labels.push("范围 " + range[0]); pos += range[0].length; continue; }
        var ch = inner[pos++];
        if (ch === "\\") {
          var code = inner[pos++];
          if (escaped[code]) { labels.push(escaped[code]); continue; }
          if (!/[A-Za-z0-9]/.test(code || "")) { labels.push("“" + code + "”"); continue; }
          return (negated ? "一个不在字符集合「" : "字符集合「") + raw + (negated ? "」中的字符" : "」中的一个字符");
        }
        labels.push("“" + ch + "”");
      }
      return negated ? "除" + labels.join("、") + "以外的一个字符" : "取" + labels.join("、") + "中的一个字符";
    }

    function describe(node) {
      switch (node.kind) {
        case "literal": return "“" + node.text + "”";
        case "raw": return "原样核对「" + node.text + "」";
        case "term": return node.text;
        case "seq": return node.nodes.map(describe).join(" → ") || "空串";
        case "or": return "任选其一〔" + node.nodes.map(describe).join("；或 ") + "〕";
        case "group": return "〔" + describe(node.child) + "〕";
        case "capture": return "捕获组 " + node.label + "〔" + describe(node.child) + "〕";
        case "ahead": return "此处后方必须满足〔" + describe(node.child) + "〕（不消耗文字）";
        case "notAhead": return "此处后方不能满足〔" + describe(node.child) + "〕（不消耗文字）";
        case "behind": return "此处前方必须满足〔" + describe(node.child) + "〕（不消耗文字）";
        case "notBehind": return "此处前方不能满足〔" + describe(node.child) + "〕（不消耗文字）";
        case "class":
          if (/^\[(?:\\s\\S|\\S\\s|\\d\\D|\\D\\d|\\w\\W|\\W\\w)\]$/.test(node.text) || node.text === "[^]") return "任意字符（含换行）";
          if (node.text === "[0-9]") return "数字 0–9";
          if (node.text === "[a-zA-Z]" || node.text === "[A-Za-z]") return "英文字母";
          if (node.text === "[\\u4e00-\\u9fa5]") return "汉字（范围 \\u4e00–\\u9fa5）";
          return describeClass(node.text);
        case "repeat":
          var q = node.quantifier, count = q === "*" ? "0 次或更多" : q === "+" ? "1 次或更多" : q === "?" ? "0 或 1 次" : q.slice(1, -1).replace(/^(\d+),$/, "至少 $1").replace(",", "～") + " 次";
          return "〔" + describe(node.child) + "〕重复 " + count + (node.lazy ? "，尽量少取" : "，尽量多取");
      }
      return "请核对原式";
    }

    // ── 大白话语义提炼与正文样式生成 ──
    function buildPlainRegex(tree, regexInfo) {
      var noteSet = new Set();
      function addNote(text) { if (text) noteSet.add(text); }
      if (regexInfo.effectiveFlags.indexOf("i") >= 0) addNote("不区分大小写");

      function unwrap(node) {
        var cur = node;
        while (cur && (cur.kind === "group" || cur.kind === "capture")) cur = cur.child;
        return cur;
      }
      function toSeqNodes(node) {
        var u = unwrap(node);
        if (!u) return [];
        if (u.kind === "seq") return u.nodes.slice();
        return [u];
      }
      function isAnyCharClass(node) {
        var u = unwrap(node);
        return u && u.kind === "class" && (/^\[(?:\\s\\S|\\S\\s|\\d\\D|\\D\\d|\\w\\W|\\W\\w)\]$/.test(u.text) || u.text === "[^]");
      }
      function isAnyCharRepeat(node) {
        var u = unwrap(node);
        if (!u || u.kind !== "repeat") return false;
        if (u.quantifier !== "*" && u.quantifier !== "+" && !/^\{0,\}$/.test(u.quantifier)) return false;
        var ch = unwrap(u.child);
        return isAnyCharClass(ch) || (ch && ch.kind === "term" && ch.code === ".");
      }
      function stripLeadingAny(nodes) {
        var i = 0;
        while (i < nodes.length && isAnyCharRepeat(nodes[i])) i++;
        return { stripped: i > 0, nodes: nodes.slice(i) };
      }
      function isColonClass(node) {
        var u = unwrap(node);
        return u && u.kind === "class" && (u.text === "[:：]" || u.text === "[：:]");
      }
      function isLineBreakNode(node) {
        var u = unwrap(node);
        if (!u) return false;
        if (u.kind === "term" && (u.code === "\\n" || u.code === "\\r")) return true;
        if (u.kind === "literal" && (u.text === "\n" || u.text === "\r" || u.text === "\r\n")) return true;
        if (u.kind === "seq") {
          return u.nodes.length === 2 &&
            ((unwrap(u.nodes[0]).kind === "repeat" && unwrap(u.nodes[0]).quantifier === "?" && unwrap(unwrap(u.nodes[0]).child).code === "\\r") || unwrap(u.nodes[0]).code === "\\r") &&
            (unwrap(u.nodes[1]).code === "\\n");
        }
        return false;
      }
      function isSpaceOrSepClass(node) {
        var u = unwrap(node);
        if (!u) return false;
        if (u.kind === "term" && u.code === "\\s") return "space";
        if (u.kind === "literal" && /^[ \t]+$/.test(u.text)) return "space";
        if (u.kind === "class") {
          var inner = u.text.slice(1, -1);
          if (/^(?:[ \t]|\\[st])+$/.test(inner)) return "space";
          if (/^(?:[·• \t]|\\[st])+$/.test(inner) && /[·•]/.test(inner)) return "dotSep";
        }
        return "";
      }
      function spaceRepeatKind(node) {
        var u = unwrap(node);
        if (!u) return "";
        if (u.kind === "repeat") return isSpaceOrSepClass(u.child);
        return isSpaceOrSepClass(u);
      }
      function parseSimpleLiteralClass(node) {
        var u = unwrap(node);
        if (!u || u.kind !== "class" || u.text[1] === "^") return null;
        var inner = u.text.slice(1, -1);
        if (!inner || /[\[\]\\\-]|&&/.test(inner)) return null;
        var chars = Array.from(inner);
        return chars.length >= 2 && chars.length <= 6 ? chars : null;
      }
      function formatQuantifier(q) {
        if (q === "*") return "0 个或多个";
        if (q === "+") return "1 个或多个";
        if (q === "?") return "可选";
        var m = /^\{(\d+)(?:,(\d*))?\}$/.exec(q);
        if (!m) return q;
        if (m[2] === undefined) return m[1] + " 个";
        if (m[2] === "") return "至少 " + m[1] + " 个";
        return m[1] + "~" + m[2] + " 个";
      }
      function formatCharCountRange(q) {
        if (!q) return "1 字";
        if (q === "*") return "任意字数";
        if (q === "+") return "至少 1 字";
        if (q === "?") return "0~1 字";
        var m = /^\{(\d+)(?:,(\d*))?\}$/.exec(q);
        if (!m) return q;
        if (m[2] === undefined) return m[1] + " 字";
        if (m[2] === "") return "至少 " + m[1] + " 字";
        return m[1] + "~" + m[2] + " 字";
      }
      function describeNegClassPlain(raw) {
        var inner = raw.slice(2, -1);
        var hasNewline = /\\r|\\n/.test(inner);
        var rest = inner.replace(/\\r|\\n/g, "");
        if (!rest && hasNewline) return "同行文字";
        if (rest === ">" || rest === "<") return "非“" + rest + "”字符";
        var cleaned = rest.replace(/\\(.)/g, "$1");
        if (hasNewline) return "单行内不含「" + cleaned + "」的文字";
        return "不含「" + cleaned + "」的文字";
      }
      function extractPureLiteral(node) {
        var u = unwrap(node);
        if (!u) return null;
        if (u.kind === "literal") return u.text;
        if (u.kind === "seq") {
          var out = "";
          for (var i = 0; i < u.nodes.length; i++) {
            var part = extractPureLiteral(u.nodes[i]);
            if (part == null) return null;
            out += part;
          }
          return out;
        }
        return null;
      }
      function extractPureOrChoices(node) {
        var u = unwrap(node);
        if (!u || u.kind !== "or") return null;
        var list = [];
        for (var i = 0; i < u.nodes.length; i++) {
          var branch = unwrap(u.nodes[i]);
          var lit = extractPureLiteral(branch);
          if (lit != null) { list.push(lit); continue; }
          var bn = toSeqNodes(branch);
          if (bn.length === 2 && unwrap(bn[0]).kind === "literal" && parseSimpleLiteralClass(bn[1])) {
            var pre = unwrap(bn[0]).text;
            var chars = parseSimpleLiteralClass(bn[1]);
            if (chars.length <= 4) { chars.forEach(function (c) { list.push(pre + c); }); continue; }
          }
          return null;
        }
        return list;
      }
      function isNoLineClass(node) {
        var u = unwrap(node);
        if (!u || u.kind !== "class" || u.text[1] !== "^") return "";
        var inner = u.text.slice(2, -1);
        if (/^\\r\\n$|^\\n\\r$|^\\n$|^\\r$/.test(inner)) return "anySingleLine";
        return inner.replace(/\\r|\\n/g, "");
      }
      function collectGlobalExclusionNote(node) {
        if (!node || node.kind !== "notAhead") return "";
        var rawDesc = describe(node.child);
        if (/^\[?\^\s*<\]?\*?/.test(node.child.kind === "seq" && node.child.nodes[0]?.kind === "repeat" ? "" : "")) { /* no-op */ }
        var seq = toSeqNodes(node.child);
        if (seq.length === 2 && unwrap(seq[0]).kind === "repeat") {
          var ch0 = unwrap(unwrap(seq[0]).child);
          if (ch0 && ch0.kind === "class" && ch0.text === "[^<]") {
            var tailLit = extractPureLiteral(seq[1]);
            if (tailLit === ">") return "不在 HTML 标签内部";
            if (tailLit && /^<\/[a-zA-Z0-9_-]+>$/.test(tailLit)) return "不在 " + tailLit.replace("</", "<") + " 标签块内";
          }
        }
        if (rawDesc.indexOf("###") >= 0) return "排除 ### 特殊标记区内";
        return "";
      }
      function stripTrailingAnyEnd(nodes) {
        var out = nodes.slice();
        while (out.length) {
          var last = unwrap(out[out.length - 1]);
          if (last && last.kind === "term" && last.code === "$") { out.pop(); continue; }
          if (isAnyCharRepeat(last)) { out.pop(); continue; }
          break;
        }
        return out;
      }
      function canonicalPrefixKey(nodes) {
        if (!nodes.length) return "";
        var first = unwrap(nodes[0]);
        if (!first || first.kind !== "literal") return "";
        var key = first.text;
        if (nodes.length >= 2 && isColonClass(nodes[1])) return key + ":";
        if (key.endsWith(":") || key.endsWith("：")) return key.slice(0, -1) + ":";
        return key;
      }
      function detectLatestPattern(nodes) {
        if (nodes.length < 2) return null;
        var trimmed = stripTrailingAnyEnd(nodes);
        var last = trimmed[trimmed.length - 1];
        if (!last || last.kind !== "notAhead") return null;
        var inner = stripLeadingAny(toSeqNodes(last.child));
        if (!inner.stripped || !inner.nodes.length) return null;
        var mainNodes = trimmed.slice(0, -1);
        // 情形 1: <tag>(?![\s\S]*</tag>)[\s\S]*$
        var openLit = mainNodes.length === 1 ? extractPureLiteral(mainNodes[0]) : null;
        var closeLit = extractPureLiteral({ kind: "seq", nodes: inner.nodes });
        if (openLit && closeLit && /^<([a-zA-Z0-9_-]+)>$/.test(openLit) && closeLit.toLowerCase() === ("</" + openLit.slice(1, -1) + ">").toLowerCase()) {
          return { type: "unclosedTag", tag: openLit, closeTag: closeLit, mainNodes: mainNodes };
        }
        // 情形 2: 阶段[:：]...(?![\s\S]*阶段[:：])
        var headKey = canonicalPrefixKey(mainNodes);
        var tailKey = canonicalPrefixKey(inner.nodes);
        if (headKey && tailKey && headKey === tailKey && headKey.endsWith(":")) {
          return { type: "latestKey", key: headKey, mainNodes: mainNodes };
        }
        // 情形 3: 通用 X(?![\s\S]*Y)
        return { type: "lastOccurrence", mainNodes: mainNodes, notAfterNodes: inner.nodes };
      }

      function plainNodeText(node, ctx) {
        if (!node) return "";
        var u = unwrap(node);
        if (!u) return "";
        if (u.kind === "literal") return "「" + u.text + "」";
        if (u.kind === "raw") return "原式「" + u.text + "」";
        if (u.kind === "term") {
          if (u.code === "^") return "开头";
          if (u.code === "$") return "结尾";
          if (u.code === "\\s") return "空白";
          if (u.code === "\\n") return "换行";
          if (u.code === "\\r") return "";
          if (u.code === "\\d") return "数字";
          if (u.code === "\\w") return "字母/数字/下划线";
          if (u.code === "\\b") return "词边界";
          if (u.code === ".") return "任意字符";
          return u.text;
        }
        if (u.kind === "class") {
          if (isColonClass(u)) { addNote("兼容中英文冒号（:/：）"); return ":"; }
          var spKind = isSpaceOrSepClass(u);
          if (spKind === "dotSep") { addNote("中间空格与 ·/• 间隔符均可"); return "·"; }
          if (spKind === "space") return "空格";
          if (isAnyCharClass(u)) return "任意字符";
          if (u.text === "[0-9]") return "数字";
          if (u.text === "[a-zA-Z]" || u.text === "[A-Za-z]") return "英文字母";
          if (u.text === "[\\u4e00-\\u9fa5]") return "汉字";
          if (u.text[1] === "^") return describeNegClassPlain(u.text);
          var small = parseSimpleLiteralClass(u);
          if (small) return "[" + small.join("/") + "]";
          return describeClass(u.text).replace(/^取|中的一个字符$/g, "");
        }
        if (u.kind === "repeat") {
          var ch = unwrap(u.child);
          if (isAnyCharRepeat(u)) return "任意内容";
          var sk = isSpaceOrSepClass(ch);
          if (sk === "dotSep") { addNote("中间空格与 ·/• 间隔符均可"); return u.quantifier === "+" ? "·" : ""; }
          if (sk === "space") return u.quantifier === "+" ? " " : "";
          if (ch && ch.kind === "class" && ch.text[1] === "^") {
            var excl = isNoLineClass(ch);
            var cnt = formatCharCountRange(u.quantifier);
            if (excl === "anySingleLine") return "同行任意文字（" + cnt + "）";
            var cleaned = excl.replace(/\\(.)/g, "$1");
            return "单行内不含「" + cleaned + "」的内容（" + cnt + "）";
          }
          if (u.quantifier === "?") {
            var optLit = extractPureLiteral(ch);
            if (optLit === "-") return "分隔线";
            if (optLit === "**") return "（可选加粗**）";
            if (isLineBreakNode(ch)) return "";
            return "（可选 " + plainNodeText(ch, ctx) + "）";
          }
          if (ch && ch.kind === "literal" && ch.text === "-" && /^\{\d+,?\}$/.test(u.quantifier)) return "---";
          return plainNodeText(ch, ctx) + "（" + formatQuantifier(u.quantifier) + "）";
        }
        if (u.kind === "ahead") {
          var ah = stripLeadingAny(toSeqNodes(u.child));
          var ahDesc = formatInlineNodes(ah.nodes, ctx);
          return ah.stripped ? "后方包含 " + ahDesc : "（紧跟 " + ahDesc + "）";
        }
        if (u.kind === "notAhead") {
          var note = collectGlobalExclusionNote(u);
          if (note) { addNote(note); return ""; }
          var nah = stripLeadingAny(toSeqNodes(u.child));
          return "（排除 " + formatInlineNodes(nah.nodes, ctx) + "）";
        }
        if (u.kind === "behind") return "（前面须为 " + plainNodeText(u.child, ctx) + "）";
        if (u.kind === "notBehind") return "（前面不能是 " + plainNodeText(u.child, ctx) + "）";
        if (u.kind === "or") {
          var pure = extractPureOrChoices(u);
          if (pure && pure.length) {
            if (ctx && ctx.collectChoices && !ctx.choices.length) ctx.choices = pure.slice();
            if (pure.length <= 5) return pure.map(function (s) { return "「" + s + "」"; }).join(" / ");
            return "〔" + pure.slice(0, 6).join(" / ") + (pure.length > 6 ? " …等 " + pure.length + " 项" : "") + "〕";
          }
          var brStrs = u.nodes.map(function (b) { return plainNodeText(b, ctx); }).filter(Boolean);
          if (brStrs.length && brStrs.every(function (s) { return s.length <= 28; })) {
            return "（" + brStrs.join(" / ") + "）";
          }
          return "（" + brStrs.join(" 或 ") + "）";
        }
        if (u.kind === "seq") return formatInlineNodes(u.nodes, ctx);
        return "";
      }

      function formatInlineNodes(rawNodes, ctx) {
        var nodes = rawNodes.slice();
        // 去掉首尾行锚点并记录提示
        var startLine = false, endLine = false;
        while (nodes.length) {
          var first = unwrap(nodes[0]);
          if (first && first.kind === "term" && first.code === "^") { startLine = true; nodes.shift(); continue; }
          if (first && first.kind === "or") {
            var brs = first.nodes.map(toSeqNodes);
            if (brs.length === 2 && brs.some(function (b) { return b.length === 1 && unwrap(b[0]).code === "^"; }) && brs.some(function (b) { return b.length === 1 && isLineBreakNode(b[0]); })) {
              startLine = true; nodes.shift(); continue;
            }
          }
          break;
        }
        while (nodes.length && unwrap(nodes[nodes.length - 1])?.code === "$") { endLine = true; nodes.pop(); }

        // 先提取全局排除类 notAhead 进 notes，避免干扰包裹/标签对识别
        nodes = nodes.filter(function (n) {
          var u = unwrap(n);
          if (u && u.kind === "notAhead") {
            var gNote = collectGlobalExclusionNote(u);
            if (gNote) { addNote(gNote); return false; }
          }
          return true;
        });

        // 检查整段只有某字面：^\s*🔪\s*$
        if (startLine && endLine) {
          var coreNodes = nodes.filter(function (n) { return !spaceRepeatKind(n); });
          if (coreNodes.length === 1 && extractPureLiteral(coreNodes[0])) {
            return "整段内容只有「" + extractPureLiteral(coreNodes[0]) + "」（前后允许空白）";
          }
        }

        // 检查核心序列（剥掉首尾可选空白）是否符合成对引号/标签结构
        var strippedNodes = nodes.slice();
        var trimmedOuterSpace = false;
        while (strippedNodes.length && spaceRepeatKind(strippedNodes[0]) === "space" && unwrap(strippedNodes[0])?.kind === "repeat" && unwrap(strippedNodes[0])?.quantifier === "*") {
          strippedNodes.shift(); trimmedOuterSpace = true;
        }
        while (strippedNodes.length && spaceRepeatKind(strippedNodes[strippedNodes.length - 1]) === "space" && unwrap(strippedNodes[strippedNodes.length - 1])?.kind === "repeat" && unwrap(strippedNodes[strippedNodes.length - 1])?.quantifier === "*") {
          strippedNodes.pop(); trimmedOuterSpace = true;
        }
        if (strippedNodes.length === 3) {
          var l0 = extractPureLiteral(strippedNodes[0]), l2 = extractPureLiteral(strippedNodes[2]);
          var mid = unwrap(strippedNodes[1]);
          var pairs = { "“": "”", "『": "』", "「": "」", "（": "）", "【": "】", "[": "]", "<": ">" };
          if (l0 && l2 && pairs[l0] === l2 && mid && mid.kind === "repeat") {
            var mch = unwrap(mid.child);
            if (mch && mch.kind === "class" && mch.text[1] === "^") {
              var cnt = formatCharCountRange(mid.quantifier);
              var excl = isNoLineClass(mch).replace(l2, "").replace(l0, "").replace(/\\r|\\n/g, "");
              var extra = excl ? "，不含「" + excl.replace(/\\(.)/g, "$1") + "」" : "";
              if (trimmedOuterSpace) addNote("前后允许空白");
              return l0 + "…" + l2 + " 包住的单行内容（" + cnt + extra + "）";
            }
          }
          if (l0 && l2 && /^<([a-zA-Z0-9_-]+)>$/.test(l0) && l2.toLowerCase() === ("</" + l0.slice(1, -1) + ">").toLowerCase() && isAnyCharRepeat(mid)) {
            if (trimmedOuterSpace) addNote("前后允许空白");
            return l0 + "…" + l2 + " 标签包裹的任意内容";
          }
        }

        var parts = [];
        for (var i = 0; i < nodes.length; i++) {
          var cur = unwrap(nodes[i]);
          if (!cur) continue;
          // 合并 字面 + [:：]
          if (cur.kind === "literal" && i + 1 < nodes.length && isColonClass(nodes[i + 1])) {
            addNote("兼容中英文冒号（:/：）");
            parts.push("「" + cur.text + ":」");
            i++;
            continue;
          }
          // 合并 字面 + 短字符集（如 特别篇[1一2二]）
          if (cur.kind === "literal" && i + 1 < nodes.length && parseSimpleLiteralClass(nodes[i + 1])) {
            var sc = parseSimpleLiteralClass(nodes[i + 1]);
            parts.push(sc.map(function (c) { return "「" + cur.text + c + "」"; }).join("/"));
            i++;
            continue;
          }
          // 合并 字面 + 短负向前瞻（如 星塔(?!历)）
          if (cur.kind === "literal" && i + 1 < nodes.length && unwrap(nodes[i + 1])?.kind === "notAhead") {
            var na = unwrap(nodes[i + 1]);
            if (!collectGlobalExclusionNote(na)) {
              var naSeq = stripLeadingAny(toSeqNodes(na.child));
              var naLit = !naSeq.stripped ? extractPureLiteral({ kind: "seq", nodes: naSeq.nodes }) : null;
              if (naLit) {
                parts.push("「" + cur.text + "」（排除「" + cur.text + naLit + "」）");
                i++;
                continue;
              }
            }
          }
          // 换行符
          if (isLineBreakNode(cur)) { parts.push("↵"); continue; }
          // 可选分隔线/加粗等修饰
          if (cur.kind === "repeat" && cur.quantifier === "?") {
            var optText = plainNodeText(cur, ctx);
            if (!optText) continue;
            if (optText === "（可选 **）" || optText === "（可选加粗**）") { addNote("允许 ** 加粗包裹"); continue; }
            if (plainNodeText(cur.child, ctx).indexOf("---") >= 0) { addNote("允许前方有 --- 分隔线"); continue; }
          }
          // 空白或间隔符
          var sr = spaceRepeatKind(cur);
          if (sr === "dotSep") { addNote("中间空格与 ·/• 间隔符均可"); parts.push("·"); continue; }
          if (sr === "space") {
            if (cur.kind === "repeat" && cur.quantifier === "*") { addNote("允许空白/空格"); continue; }
            parts.push(" ");
            continue;
          }
          // 同行任意文字：[^\n]* 夹在字面间
          if (cur.kind === "repeat" && unwrap(cur.child)?.kind === "class" && isNoLineClass(unwrap(cur.child)) === "anySingleLine") {
            parts.push(" …同行内含… ");
            continue;
          }
          var piece = plainNodeText(cur, ctx);
          if (piece) parts.push(piece);
        }
        var joined = parts.join(" ").replace(/\s*·\s*/g, "·").replace(/\s+([,，。；：:])/g, "$1").replace(/\s{2,}/g, " ").trim();
        // 美化相邻字面连接（特别是「997」「年」直接并列或轻量拼接）
        joined = joined.replace(/」\s+「/g, "」「").replace(/↵/g, " [换行] ");
        if (startLine && !/^整段/.test(joined) && !endLine) joined = "行首出现 " + joined;
        else if (startLine && endLine && !/^整段/.test(joined)) joined = "整行匹配 " + joined;
        return joined || "（任意内容）";
      }

      // ── 正文示例生成器 ──
      function sampleFromNode(node, insideLine) {
        if (!node) return "";
        var u = unwrap(node);
        if (!u) return "";
        if (u.kind === "literal") return u.text;
        if (u.kind === "term") {
          if (u.code === "^" || u.code === "$" || u.code === "\\b" || u.code === "\\B") return "";
          if (u.code === "\\s") return " ";
          if (u.code === "\\n") return "\n";
          if (u.code === "\\r") return "";
          if (u.code === "\\d") return "1";
          if (u.code === "\\w") return "abc";
          if (u.code === ".") return "示例";
          return "";
        }
        if (u.kind === "class") {
          if (isColonClass(u)) return "：";
          var sk = isSpaceOrSepClass(u);
          if (sk === "dotSep") return "·";
          if (sk === "space") return " ";
          if (u.text === "[0-9]") return "1";
          if (u.text === "[a-zA-Z]" || u.text === "[A-Za-z]") return "A";
          if (u.text === "[\\u4e00-\\u9fa5]") return "示例";
          var small = parseSimpleLiteralClass(u);
          if (small) return small[0];
          if (u.text[1] === "^") return "示例内容";
          return "";
        }
        if (u.kind === "repeat") {
          var ch = unwrap(u.child);
          if (isAnyCharRepeat(u)) return insideLine ? "示例内容" : " …… ";
          var sk2 = isSpaceOrSepClass(ch);
          if (sk2 === "dotSep") return "·";
          if (sk2 === "space") return u.quantifier === "+" ? " " : "";
          if (u.quantifier === "?") return "";
          if (ch && ch.kind === "literal" && ch.text === "-") return "---";
          if (ch && ch.kind === "class") {
            if (isNoLineClass(ch) === "anySingleLine") return " ";
            if (ch.text === "[0-9]") return "123";
            if (ch.text[1] === "^") return "示例内容";
          }
          return sampleFromNode(ch, insideLine);
        }
        if (u.kind === "or") {
          for (var i = 0; i < u.nodes.length; i++) {
            var s = sampleFromNode(u.nodes[i], insideLine);
            if (s.trim()) return s;
          }
          return "";
        }
        if (u.kind === "ahead") {
          var ah = stripLeadingAny(toSeqNodes(u.child));
          return sampleFromSeq(ah.nodes);
        }
        if (u.kind === "notAhead" || u.kind === "behind" || u.kind === "notBehind") return "";
        if (u.kind === "seq") return sampleFromSeq(u.nodes);
        return "";
      }

      function sampleFromSeq(nodes) {
        var out = "";
        for (var i = 0; i < nodes.length; i++) {
          var cur = unwrap(nodes[i]);
          if (!cur) continue;
          if (isLineBreakNode(cur)) { if (out && !out.endsWith("\n")) out += "\n"; continue; }
          if (cur.kind === "repeat" && unwrap(cur.child)?.kind === "class" && isNoLineClass(unwrap(cur.child)) === "anySingleLine") {
            if (out && !out.endsWith(" ")) out += " ";
            continue;
          }
          var piece = sampleFromNode(cur, true);
          if (!piece) continue;
          if (piece === "示例内容" && out.endsWith("示例内容")) continue;
          out += piece;
        }
        return out.replace(/([：:])\s+/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
      }

      function analyzeSingleCondition(rawNodes) {
        var nodes = stripLeadingAny(rawNodes).nodes;
        var ctx = { collectChoices: true, choices: [] };
        var latest = detectLatestPattern(nodes);
        if (latest) {
          if (latest.type === "unclosedTag") {
            return {
              kind: "latest",
              badge: "未闭合标签",
              text: "出现 " + latest.tag + " 且后方尚未出现闭合的 " + latest.closeTag + "（直到文末）",
              choices: [],
              sample: latest.tag + " ……"
            };
          }
          if (latest.type === "latestKey") {
            var bodyDesc = formatInlineNodes(latest.mainNodes, ctx);
            return {
              kind: "latest",
              badge: "最新状态",
              text: "最近一次出现的「" + latest.key + "」后为 " + bodyDesc.replace("「" + latest.key + "」", "").replace(/^\s*\+\s*/, "").trim() + "（后面不能再有新的「" + latest.key + "」）",
              choices: ctx.choices,
              sample: sampleFromSeq(latest.mainNodes)
            };
          }
          var mainText = formatInlineNodes(latest.mainNodes, ctx);
          var notText = formatInlineNodes(latest.notAfterNodes, { collectChoices: false, choices: [] });
          return {
            kind: "latest",
            badge: "末尾匹配",
            text: "出现 " + mainText + "，且之后不再出现 " + notText,
            choices: ctx.choices,
            sample: sampleFromSeq(latest.mainNodes)
          };
        }
        var text = formatInlineNodes(nodes, ctx);
        var sample = sampleFromSeq(nodes);
        return { kind: "must", badge: "包含", text: text, choices: ctx.choices, sample: sample };
      }

      // ── 顶层拆解入口 ──
      var top = unwrap(tree);
      var conditions = [];
      var mode = "pattern";
      var headline = "";
      var sampleParts = [];
      var forbidSamples = [];

      if (top && top.kind === "seq") {
        var topNodes = top.nodes.slice();
        // 剥离顶层无意义前导 ^ / [\s\S]*
        while (topNodes.length && (unwrap(topNodes[0])?.code === "^" || isAnyCharRepeat(topNodes[0]))) topNodes.shift();
        var wholeLatest = detectLatestPattern(topNodes);
        function isGlobalLookahead(n) {
          var u = unwrap(n);
          if (!u) return false;
          if (u.kind === "ahead") return stripLeadingAny(toSeqNodes(u.child)).stripped;
          if (u.kind === "notAhead" && !collectGlobalExclusionNote(u)) return stripLeadingAny(toSeqNodes(u.child)).stripped;
          return false;
        }
        var globalLookaheads = topNodes.filter(isGlobalLookahead);

        if (globalLookaheads.length >= 2 || (globalLookaheads.length >= 1 && topNodes.some(function (n) { return unwrap(n)?.kind === "ahead" && isGlobalLookahead(n); }))) {
          var trailing = [];
          for (var i = 0; i < topNodes.length; i++) {
            var item = unwrap(topNodes[i]);
            if (!item) continue;
            if (item.kind === "notAhead") {
              var gNote = collectGlobalExclusionNote(item);
              if (gNote) { addNote(gNote); continue; }
              if (isGlobalLookahead(item)) {
                var naInner = stripLeadingAny(toSeqNodes(item.child));
                var fCtx = { collectChoices: true, choices: [] };
                var fText = formatInlineNodes(naInner.nodes, fCtx);
                conditions.push({ kind: "mustNot", badge: "不能出现", text: fText, choices: fCtx.choices });
                forbidSamples.push(sampleFromSeq(naInner.nodes));
              } else {
                trailing.push(item);
              }
            } else if (item.kind === "ahead" && isGlobalLookahead(item)) {
              var cond = analyzeSingleCondition(toSeqNodes(item.child));
              conditions.push({ kind: cond.kind, badge: cond.badge, text: cond.text, choices: cond.choices });
              if (cond.sample) sampleParts.push(cond.sample);
            } else {
              trailing.push(item);
            }
          }
          if (trailing.length && !trailing.every(function (n) { return unwrap(n)?.code === "$" || isAnyCharRepeat(n); })) {
            var tCond = analyzeSingleCondition(trailing);
            conditions.push({ kind: tCond.kind, badge: tCond.badge, text: tCond.text, choices: tCond.choices });
            if (tCond.sample) sampleParts.push(tCond.sample);
          }
          mode = conditions.length > 1 ? "all" : (conditions[0]?.kind || "pattern");
          var hasNot = conditions.some(function (c) { return c.kind === "mustNot"; });
          if (conditions.length > 1) {
            headline = "正文需同时满足以下 " + conditions.length + " 个条件" + (hasNot ? "（包含要求与禁止项，顺序不限）" : "（先后顺序不限）");
          } else if (conditions.length === 1) {
            headline = conditions[0].badge + "：" + conditions[0].text;
          }
        } else if (wholeLatest) {
          var singleLatest = analyzeSingleCondition(topNodes);
          conditions.push({ kind: singleLatest.kind, badge: singleLatest.badge, text: singleLatest.text, choices: singleLatest.choices });
          if (singleLatest.sample) sampleParts.push(singleLatest.sample);
          mode = "latest";
          headline = singleLatest.text;
        }
      }

      if (!conditions.length) {
        if (top && top.kind === "or") {
          var pureChoices = extractPureOrChoices(top);
          if (pureChoices && pureChoices.length) {
            mode = "pattern";
            headline = "正文包含以下任一关键词（共 " + pureChoices.length + " 个）";
            conditions.push({
              kind: "pattern",
              badge: "任一匹配",
              text: pureChoices.map(function (c) { return "「" + c + "」"; }).join(" / "),
              choices: pureChoices
            });
            sampleParts.push(pureChoices[0]);
          } else {
            var brTexts = top.nodes.map(function (b) { return formatInlineNodes(toSeqNodes(b), { collectChoices: false, choices: [] }); });
            mode = "pattern";
            headline = "正文符合以下任一样式";
            brTexts.forEach(function (bt, idx) {
              conditions.push({ kind: "pattern", badge: "样式 " + (idx + 1), text: bt, choices: [] });
            });
            sampleParts.push(sampleFromNode(top.nodes[0], true));
          }
        } else {
          var pCtx = { collectChoices: true, choices: [] };
          var desc = formatInlineNodes(toSeqNodes(tree), pCtx);
          mode = "pattern";
          headline = desc;
          conditions.push({ kind: "pattern", badge: "匹配样式", text: desc, choices: pCtx.choices });
          sampleParts.push(sampleFromNode(tree, true));
        }
      }

      var sampleText = sampleParts.filter(Boolean).join(" …… ").trim();
      if (sampleText.length > 140) sampleText = sampleText.slice(0, 140) + "…";
      if (!sampleText && forbidSamples.length) sampleText = "（文中不含 " + forbidSamples.join(" / ") + "）";

      var notes = Array.from(noteSet);
      var compactDesc = "";
      if (conditions.length > 1) {
        compactDesc = headline + "：" + conditions.map(function (c, idx) {
          var prefix = c.kind === "mustNot" ? "不含 " : (c.kind === "latest" && !/^(?:最近一次|出现)/.test(c.text) ? "最新 " : "");
          return "(" + (idx + 1) + ") " + prefix + c.text;
        }).join("；");
      } else {
        compactDesc = headline;
      }
      if (!compactDesc) compactDesc = describe(tree);

      return {
        plain: {
          mode: mode,
          headline: headline,
          conditions: conditions,
          sample: sampleText,
          notes: notes
        },
        description: compactDesc
      };
    }

    try {
      var tree = expression(0);
      if (cursor !== source.length) throw new Error("未完整解析");
      var technical = describe(tree);
      var built = buildPlainRegex(tree, info);
      return Object.assign(info, {
        tree: tree,
        technical: technical,
        plain: built.plain,
        description: built.description,
        complete: complete
      });
    } catch (error) {
      return Object.assign(info, {
        description: "部分语法暂不能展开：" + error.message + "；请查看原式。",
        technical: "部分语法暂不能展开：" + error.message + "；请查看原式。",
        plain: { mode: "empty", headline: "部分语法暂不能展开，请查看原式", conditions: [], sample: "", notes: [error.message] },
        complete: false
      });
    }
  }

  function collectTextBlocks(input) {
    var blocks = [];
    function visit(value, path, depth) {
      if (depth > 32 || value == null) return;
      if (typeof value === "string") { blocks.push({ sourcePath: path, text: value }); return; }
      if (Array.isArray(value)) { value.forEach(function (item, i) { visit(item, path + "[" + i + "]", depth + 1); }); return; }
      if (typeof value === "object") Object.keys(value).forEach(function (key) { visit(value[key], path ? path + "." + key : key, depth + 1); });
    }
    visit(input, "", 0);
    return blocks;
  }

  function isOpeningPath(path) {
    return /(?:^|\.)(?:first_mes|firstMes|first_message|alternate_greetings|alternateGreetings)(?:\[\d+\])?$/.test(path);
  }

  function htmlShape(text, opening = false) {
    var tags = String(text).match(/<\/?(?:html|head|body|div|span|p|br|b|i|em|strong|img|audio|video|source|style|script|iframe|button|input|section|article|main|details|table|ul|li|a|h[1-6])\b[^>]*>/gi) || [];
    var isHtml = tags.length > 0 || /<!doctype\s+html/i.test(text);
    return { isHtml: isHtml, complex: isHtml && (/<(?:html|head|body|style|script|iframe|button|input|audio|video)\b|\bon\w+\s*=|\bstyle\s*=/i.test(text) || (opening ? tags.length >= 12 && /<(?:div|section|table|details|main|article)\b/i.test(text) : tags.length >= 12 || text.length >= 2000)) };
  }

  function literalRegexVariants(node) {
    if (!node) return null;
    if (node.kind === "literal") return [node.text];
    if (node.kind === "capture" || node.kind === "group") return literalRegexVariants(node.child);
    if (node.kind === "term" && /^(?:文本|行)(?:首|尾)/.test(node.text)) return [""];
    if (node.kind !== "seq" && node.kind !== "or") return null;
    var values = node.kind === "seq" ? [""] : [];
    for (var i = 0; i < node.nodes.length; i++) {
      var child = literalRegexVariants(node.nodes[i]);
      if (!child) return null;
      if (node.kind === "or") values = values.concat(child);
      else {
        var next = [];
        values.forEach(function (a) { child.forEach(function (b) { next.push(a + b); }); });
        values = next;
      }
      if (values.length > 32) return null;
    }
    return values;
  }

  // RP-Hub 2.0.7, CC BY-NC 4.0.
  // https://github.com/STA1N156/RP-Hub/tree/639b130
  var HOST_REVISION = "639b130";
  var PREVIEW_USER = "请前往设置自定义你的名称";
  var REGEX_RULE_WARN_MS = 25;
  var REGEX_PASS_WARN_MS = 50;
  var MAX_REGEX_OUTPUT = 8 * 1024 * 1024;
  var regexMonitor = null;

  function worldRule(key, entry) {
    return { id: "wb:" + key, group: "world", name: entry && entry.title || key, pattern: key, entryIndex: entry && entry.index };
  }

  function regexSkipped(rule) {
    return regexMonitor && (regexMonitor.skipAll || regexMonitor.skip.has(rule.id));
  }

  function watchRegex(rule, action, sample, aggregate) {
    if (!regexMonitor) return action();
    if (regexSkipped(rule)) return undefined;
    regexMonitor.progress(rule, sample);
    var start = performance.now();
    try {
      return action();
    } finally {
      var ms = performance.now() - start;
      if (aggregate) aggregate.ms += ms;
      if (ms >= REGEX_RULE_WARN_MS) {
        var previous = regexMonitor.slow.get(rule.id);
        if (!previous || ms > previous.ms) regexMonitor.slow.set(rule.id, {
          id: rule.id, group: rule.group, name: rule.name, pattern: rule.pattern,
          entryIndex: rule.entryIndex, ms: ms, sample: sample
        });
      }
      if (ms >= 20) regexMonitor.progress(null);
    }
  }

  function importRegexScripts(card) {
    var data = card.data, root = card.raw;
    var list = collectRegexScripts(root, data);
    if (!Array.isArray(list)) return [];
    return list.filter(function (script) { return script && typeof script === "object"; }).map(function (script, index) {
      var pattern = script.regex || script.findRegex || "";
      var flags = script.flags || script.regexFlags || "g";
      if (typeof pattern !== "string" || typeof flags !== "string") pattern = "";
      // The host unwraps slash notation on import, then also accepts it in processRegex.
      for (var i = 0; i < 2; i++) {
        var wrapped = /^\/([\s\S]*)\/([gimsuy]*)$/.exec(pattern);
        if (!wrapped) break;
        pattern = wrapped[1];
        flags = i === 0 ? wrapped[2] || "g" : wrapped[2];
      }
      ["s", "i", "m"].forEach(function (flag) {
        var marker = "(?" + flag + ")";
        if (!pattern.includes(marker)) return;
        pattern = pattern.split(marker).join("");
        if (!flags.includes(flag)) flags += flag;
      });
      var replacement = script.replacement;
      if (!replacement && script.replaceString) replacement = script.replaceString;
      if (replacement === undefined) replacement = "";
      return {
        id: "rx:" + index, group: "display", index: index, raw: script,
        name: String(script.name || script.scriptName || "正则 #" + (index + 1)),
        pattern: pattern, flags: flags, replacement: String(replacement),
        enabled: script.disabled !== undefined ? !script.disabled : script.enabled !== false,
        placement: Array.isArray(script.placement) ? script.placement : [1, 2],
        promptOnly: !!script.promptOnly && !script.markdownOnly,
        minDepth: script.minDepth, maxDepth: script.maxDepth,
        system: (script.name || script.scriptName) === "NAI画图正则"
      };
    });
  }

  function regexApplies(rule, role, prompt, depth) {
    return rule.enabled && !rule.system && rule.pattern && rule.promptOnly === prompt &&
      rule.placement.includes(role === "user" ? 1 : 2) &&
      !(rule.minDepth != null && depth < rule.minDepth) && !(rule.maxDepth != null && depth > rule.maxDepth);
  }

  function applyHostRegex(text, rules, { role = "assistant", prompt = false, depth = 0, sample, aggregate } = {}) {
    var output = String(text || "").replace(/\{\{\s*user\s*\}\}/gi, PREVIEW_USER);
    var matched = [], skipped = [], invalid = [], limited = false;
    var path = sample || (prompt ? "开场上下文" : "消息显示");
    for (var rule of rules) {
      if (!output || !regexApplies(rule, role, prompt, depth)) continue;
      if (regexSkipped(rule)) { skipped.push(rule.name); continue; }
      var hit = false;
      try {
        var result = watchRegex(rule, function () {
          var rx = new RegExp(rule.pattern, rule.flags);
          function replaceOutput(part) {
            // References such as $' may expand to an entire suffix on every match.
            var refs = (rule.replacement.match(/\$\$|\$(?:[&`']|[0-9]{1,2}|<[^>]+>)/g) || [])
              .filter(function (token) { return token !== "$$"; }).length;
            var maxExpansion = rule.replacement.length + refs * part.length;
            if (maxExpansion > MAX_REGEX_OUTPUT && !rx.global) throw new RangeError("预览输出过大");
            if (rx.global && (part.length + 1) * maxExpansion > MAX_REGEX_OUTPUT && maxExpansion > 0) {
              var count = 0, occurrences = part.matchAll(rx);
              for (var match of occurrences) {
                var expanded = rule.replacement.replace(/\$\$|\$(?:[&`']|[0-9]{1,2}|<[^>]+>)/g, function (token) {
                  if (token === "$$") return "$";
                  if (token === "$&") return match[0];
                  if (token === "$`") return part.slice(0, match.index);
                  if (token === "$'") return part.slice(match.index + match[0].length);
                  if (token[1] === "<") return match.groups ? match.groups[token.slice(2, -1)] || "" : token;
                  var capture = Number(token.slice(1));
                  if (capture > 0 && capture < match.length) return match[capture] || "";
                  if (token.length === 3 && Number(token[1]) > 0 && Number(token[1]) < match.length) return (match[Number(token[1])] || "") + token[2];
                  return token;
                });
                count += expanded.length - match[0].length;
                if (part.length + count > MAX_REGEX_OUTPUT) throw new RangeError("预览输出过大");
              }
            }
            return part.replace(rx, rule.replacement);
          }
          function replaceMatched(part) {
            rx.lastIndex = 0;
            var yes = rx.test(part);
            rx.lastIndex = 0;
            if (!yes) return part;
            hit = true;
            return replaceOutput(part);
          }
          if (/[<>]/.test(rule.pattern) || rule.pattern.includes("```")) return replaceMatched(output);
          var whole = rx.exec(output);
          rx.lastIndex = 0;
          if (whole?.[0] === output) {
            var wrapped = replaceOutput(output);
            rx.lastIndex = 0;
            if (wrapped.includes(output)) { hit = true; return wrapped; }
          }
          var size = output.length;
          return transformUnprotectedText(output, function (part) {
            var replaced = replaceMatched(part);
            size += replaced.length - part.length;
            if (size > MAX_REGEX_OUTPUT) throw new RangeError("预览输出过大");
            return replaced;
          });
        }, path, aggregate);
        if (result.length > MAX_REGEX_OUTPUT) throw new RangeError("预览输出过大");
        if (hit) matched.push(rule);
        output = result;
      } catch (error) {
        if (error instanceof RangeError) {
          limited = true;
          skipped.push(rule.name);
        } else {
          invalid.push(rule);
        }
      }
    }
    return { text: output, matched: matched, skipped: skipped, invalid: invalid, limited: limited };
  }

  function collectImportOpenings(card) {
    var path = card.raw === card.data ? "" : "data.";
    var fields = [];
    if (typeof card.data.first_mes === "string" && card.data.first_mes.trim()) {
      fields.push({ sourcePath: path + "first_mes", text: card.data.first_mes, imported: true });
    }
    for (var field of ["firstMes", "first_message", "alternate_greetings", "alternateGreetings"]) {
      if (fields.length && (field === "firstMes" || field === "first_message")) continue;
      var value = card.data[field];
      if (typeof value === "string" && value.trim()) {
        fields.push({ sourcePath: path + field, text: value, imported: false });
      } else if (Array.isArray(value)) {
        value.forEach(function (text, index) {
          if (typeof text === "string" && text.trim()) fields.push({ sourcePath: path + field + "[" + index + "]", text: text, imported: false });
        });
      }
    }
    return fields;
  }

  function renderImportTemplates(card) {
    var templates = card.uiTemplates;
    return templates.filter(function (template) { return template && typeof template === "object" && template.enabled !== false; }).map(function (template, index) {
      var initial = template.initialVariableState || template.variables || template.variableState || {};
      var source = stripUiTemplateCodeFence(template.htmlTemplate || template.template);
      var html = "", error = "";
      try {
        html = renderUiTemplateString(source, initial && typeof initial === "object" ? initial : {});
      } catch (reason) {
        error = reason.message || "模板处理失败";
      }
      return {
        name: String(template.name || "UI 模板 #" + (index + 1)),
        placement: template.placement === "top" ? "top" : "bottom",
        order: Number.isFinite(Number(template.order)) ? Number(template.order) : 100,
        html: html, error: error
      };
    }).filter(function (template) { return template.html || template.error; }).sort(function (a, b) { return a.order - b.order; });
  }

  function benchmarkRegex(card, rules) {
    var opening = String(card.data.first_mes || "").slice(0, 8192);
    var prose = "她推开门，沿走廊走到窗前，看见雨水顺着玻璃滑下。";
    var samples = [
      { label: "开场与玩家短句", text: opening + "\n我走到门口看看。" },
      { label: "长叙事扫描窗", text: prose.repeat(180) },
      { label: "重复字母近失配", text: "a".repeat(64) + "!" },
      { label: "重复数字近失配", text: "1".repeat(64) + "!" },
      { label: "重复汉字近失配", text: "雨".repeat(64) + "!" }
    ];
    var entries = card.entries.filter(function (entry) { return entry.enabled && !entry.constant && entry.scanDepth !== 0 && entry.useRegex; });
    var report = samples.map(function (sample) {
      var world = { ms: 0 }, display = { ms: 0 }, prompt = { ms: 0 }, user = { ms: 0 }, userPrompt = { ms: 0 };
      var testedWorldKeys = new Set();
      entries.forEach(function (entry) {
        var uniqKeys = entry.keys.filter(function (k) {
          if (!isRegexPatternKey(k) || testedWorldKeys.has(k)) return false;
          testedWorldKeys.add(k);
          return true;
        });
        if (uniqKeys.length) keyMatches(Object.assign({}, entry, { keys: uniqKeys }), sample.text, "世界书 · " + sample.label, world);
      });
      applyHostRegex(sample.text, rules, { sample: "AI 显示 · " + sample.label, aggregate: display });
      applyHostRegex(sample.text, rules, { sample: "AI 上下文 · " + sample.label, aggregate: prompt, prompt: true, depth: 1 });
      applyHostRegex(sample.text, rules, { sample: "玩家显示 · " + sample.label, aggregate: user, role: "user" });
      applyHostRegex(sample.text, rules, { sample: "玩家上下文 · " + sample.label, aggregate: userPrompt, role: "user", prompt: true, depth: 1 });
      return { label: sample.label, chars: sample.text.length, worldMs: world.ms, displayMs: display.ms, promptMs: prompt.ms, userMs: user.ms, userPromptMs: userPrompt.ms };
    });
    if (regexMonitor) regexMonitor.progress(null);
    return report;
  }

  function runAuditJob(job, progress) {
    var timeouts = Array.isArray(job.timeouts) ? job.timeouts : [];
    regexMonitor = { skip: new Set(timeouts.map(function (row) { return row.id; })), skipAll: !!job.skipAll, slow: new Map(), progress: typeof progress === "function" ? progress : function () {} };
    try {
      var security = job.sample ? null : analyzeCardSecurity(job.input, job);
      var card = normalizeCard(job.input);
      var rules = importRegexScripts(card);
      if (job.sample) {
        var sampleText = job.sample.role === "assistant" ? parseCot(job.sample.text).main : job.sample.text;
        var result = applyHostRegex(sampleText, rules, job.sample);
        return {
          ...result,
          matched: result.matched.map(function (rule) { return rule.name; }),
          invalid: result.invalid.map(function (rule) { return rule.name; })
        };
      }
      var performanceRows = benchmarkRegex(card, rules);
      var performanceReport = {
        rows: performanceRows,
        slow: Array.from(regexMonitor.slow.values()),
        timeouts: job.timeouts, skipAll: job.skipAll,
        ruleWarnMs: REGEX_RULE_WARN_MS,
        passWarnMs: REGEX_PASS_WARN_MS
      };
      var audit = finishAudit(job.input, security, { probes: job.probes, regexPerformance: performanceReport, rules: rules, meta: job.meta, matrixHits: job.matrixHits, priorWarnings: job.priorWarnings });
      performanceReport.slow = Array.from(regexMonitor.slow.values()).sort(function (a, b) { return b.ms - a.ms; });
      return { audit: audit, templates: renderImportTemplates(card) };
    } finally {
      regexMonitor = null;
    }
  }

  // Host COT/token protection and UI interpolation adapted from the same revision.
  const parseCotCache = new Map();
  const parseCot = (text) => {
      if (!text) return { cot: '', rawCot: '', ranges: [], closingTags: '', main: '', isFinished: false };
      if (parseCotCache.has(text)) return parseCotCache.get(text);

      // 重复开标签仍属于分析；只有真正的闭合标签才能放行正文。
      const tokens = /<(html|script|style|ui_template_updates)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)|<!--[\s\S]*?(?:-->|$)|```[\s\S]*?(?:```|$)|`[^`\r\n]*`|<\s*(\/?)\s*(thinking|think|cot)\s*>|<\/?[a-zA-Z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
      const openTags = [];
      const ranges = [];
      let blockStart = 0;
      let cotContent = '';
      let mainContent = '';
      let cursor = 0;
      let hasCot = false;
      const append = (part) => {
          if (openTags.length) cotContent += part;
          else mainContent += part;
      };
      for (const match of text.matchAll(tokens)) {
          append(text.slice(cursor, match.index));
          if (!match[3]) append(match[0]);
          else {
              const tag = match[3].toLowerCase();
              if (!match[2]) {
                  hasCot = true;
                  if (!openTags.length) blockStart = match.index;
                  if (!openTags.includes(tag)) openTags.push(tag);
                  if (cotContent) cotContent += '\n';
              } else if (openTags[openTags.length - 1] === tag) {
                  openTags.pop();
                  if (!openTags.length) ranges.push({ start: blockStart, end: match.index + match[0].length });
              }
          }
          cursor = match.index + match[0].length;
      }
      // 流式拆开的标签暂不展示，下一段到达后会重新解析完整文本。
      append(text.slice(cursor).replace(/<\s*\/?\s*(?:t|th|thi|thin|think|thinki|thinkin|thinking|c|co|cot)?\s*$/i, ''));

      if (openTags.length) ranges.push({ start: blockStart, end: text.length });
      const rawCot = cotContent.trim();
      const cot = rawCot.split(/(```[\s\S]*?(?:```|$)|`[^`\r\n]*`)/)
          .map((part, index) => index % 2 ? part : part.replace(/</g, '&lt;')).join('');
      const closingTags = [...openTags].reverse().map(tag => `</${tag}>`).join('');
      const result = { cot, rawCot, ranges, closingTags, main: mainContent.trim(), isFinished: hasCot && !openTags.length };
      parseCotCache.set(text, result);
      // Limit cache size to prevent memory leaks in extremely long sessions
      if (parseCotCache.size > 32) {
          const firstKey = parseCotCache.keys().next().value;
          parseCotCache.delete(firstKey);
      }
      return result;
  };
  const protectedContentPattern = /(<!DOCTYPE html>[\s\S]*?<\/html>|<html\b[^>]*>[\s\S]*?<\/html>|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<!DOCTYPE html>[\s\S]*$|<html\b[^>]*>[\s\S]*$|<script\b[^>]*>[\s\S]*$|<style\b[^>]*>[\s\S]*$|<ui_template_updates\b[^>]*>[\s\S]*?(?:<\/ui_template_updates>|$)|<!--[\s\S]*?(?:-->|$)|```[\s\S]*?```|```[\s\S]*$|`[^`]+`|<\/?[a-zA-Z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>)/gi;
  const exactProtectedContentPattern = new RegExp('^' + protectedContentPattern.source + '$', 'i');
  const splitProtectedText = (text) => {
      if (!/[<`]/.test(text)) return text ? [{ text: String(text), protected: false }] : [];
      const source = String(text || '');
      const parts = [];
      const appendPlain = value => value.split(protectedContentPattern).forEach(part => {
          if (part) parts.push({ text: part, protected: exactProtectedContentPattern.test(part) });
      });
      let cursor = 0;
      for (const { start, end } of parseCot(source).ranges) {
          appendPlain(source.slice(cursor, start));
          parts.push({ text: source.slice(start, end), protected: true });
          cursor = end;
      }
      appendPlain(source.slice(cursor));
      return parts;
  };
  const transformUnprotectedText = (text, transform) => splitProtectedText(text)
      .map(part => part.protected ? part.text : transform(part.text))
      .join('');

  const stripUiTemplateCodeFence = (value) => {
      const text = String(value || '').trim();
      const fenced = text.match(/^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\s*```$/);
      return (fenced ? fenced[1] : text).trim();
  };

  const isUiTemplateObject = (value) => value !== null && typeof value === 'object';
  const splitUiTemplatePath = (path) => String(path || '')
      .trim()
      .replace(/\[(?:'([^']+)'|"([^"]+)"|([^\]]+))\]/g, (_, single, double, bare) => `.${single ?? double ?? String(bare || '').trim()}`)
      .split('.')
      .map(part => part.trim())
      .filter(Boolean);

  const readUiTemplatePath = (source, path) => {
      const normalizedPath = String(path || '').trim();
      if (!normalizedPath || normalizedPath === 'this' || normalizedPath === '.') return source;
      if (isUiTemplateObject(source) && Object.prototype.hasOwnProperty.call(source, normalizedPath)) {
          return source[normalizedPath];
      }
      return splitUiTemplatePath(normalizedPath).reduce((acc, key) => (
          acc !== undefined && acc !== null && acc[key] !== undefined ? acc[key] : undefined
      ), source);
  };

  const getUiTemplateValue = (source, path, context = null) => {
      const expression = String(path || '').trim();
      if (!expression) return undefined;
      if (context) {
          if (expression === 'this' || expression === '.') return context.current;
          if (expression === '@index') return context.index ?? 0;
          if (expression === '@number') return (context.index ?? 0) + 1;
          if (expression === '@first') return (context.index ?? 0) === 0;
          if (expression === '@last') return (context.index ?? 0) === (context.length ?? 0) - 1;
          if (expression === '@key') return context.key ?? context.index ?? '';
          if (expression.startsWith('root.')) return readUiTemplatePath(context.root, expression.slice(5));
          if (expression === 'root') return context.root;
          if (expression.startsWith('../')) {
              let parentContext = context.parentContext;
              let parentPath = expression;
              while (parentPath.startsWith('../')) {
                  parentPath = parentPath.slice(3);
                  if (parentPath.startsWith('../') && parentContext?.parentContext) {
                      parentContext = parentContext.parentContext;
                  }
              }
              const fallbackParent = { root: context.root, current: context.root, parentContext: null };
              return getUiTemplateValue(context.root, parentPath, parentContext || fallbackParent);
          }
          if (context.alias && (expression === context.alias || expression.startsWith(`${context.alias}.`))) {
              return expression === context.alias
                  ? context.current
                  : readUiTemplatePath(context.current, expression.slice(context.alias.length + 1));
          }
          const localValue = readUiTemplatePath(context.current, expression);
          if (localValue !== undefined) return localValue;
      }
      return readUiTemplatePath(source, expression);
  };

  const stringifyUiTemplateValue = (value) => {
      if (value === undefined || value === null) return '';
      if (typeof value === 'string') return value;
      if (typeof value === 'object') {
          try {
              return JSON.stringify(value, null, 2);
          } catch (error) {
              return String(value);
          }
      }
      return String(value);
  };

  const escapeUiValue = (value) => stringifyUiTemplateValue(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const createUiTemplateRenderContext = (variables, overrides = {}) => ({
      root: variables,
      current: variables,
      parentContext: null,
      index: 0,
      key: '',
      length: 1,
      alias: '',
      ...overrides
  });

  const renderUiTemplateString = (templateText, variables, context = null) => {
      const activeContext = context || createUiTemplateRenderContext(variables);
      const withArrays = renderUiTemplateEachBlocks(String(templateText || ''), variables, activeContext);
      let size = withArrays.length;
    if (size > MAX_REGEX_OUTPUT) throw new RangeError("模板预览超过 8 MiB");
    return withArrays.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, expression) => {
          const key = expression.trim();
          if (!key || key === 'else' || key.startsWith('#') || key.startsWith('/')) return match;
          const value = escapeUiValue(getUiTemplateValue(variables, key, activeContext));
        size += value.length - match.length;
        if (size > MAX_REGEX_OUTPUT) throw new RangeError("模板预览超过 8 MiB");
        return value;
      });
  };

  const renderUiTemplateEachBlocks = (templateText, variables, context) => {
      let output = templateText;
      const eachBlockPattern = /\{\{\s*#each\s+([^\s}]+)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*\}\}((?:(?!\{\{\s*#each\b)[\s\S])*?)\{\{\s*\/each\s*\}\}/g;
      for (let pass = 0; pass < 50; pass++) {
          let replaced = false, size = output.length;
          output = output.replace(eachBlockPattern, (match, path, alias, body) => {
              replaced = true;
              const value = getUiTemplateValue(variables, path, context);
              const [itemTemplate, emptyTemplate = ''] = body.split(/\{\{\s*else\s*\}\}/i);
              const entries = Array.isArray(value)
                  ? value.map((item, index) => ({ item, key: index, index }))
                  : (isUiTemplateObject(value)
                      ? Object.entries(value).map(([key, item], index) => ({ item, key, index }))
                      : []);
              size -= match.length;
              const append = (text) => {
                  size += text.length;
                  if (size > MAX_REGEX_OUTPUT) throw new RangeError("模板预览超过 8 MiB");
                  return text;
              };
              if (!entries.length) return append(renderUiTemplateString(emptyTemplate, variables, context));
              return entries.map(({ item, key, index }) => append(renderUiTemplateString(
                  itemTemplate, variables, createUiTemplateRenderContext(variables, {
                      current: item, parentContext: context, index, key, length: entries.length, alias: alias || ''
                  })
              ))).join('');
          });
          if (!replaced) break;
      }
      return output;
  };


  function analyzeOpenings(input, importedRules) {
    var card = normalizeCard(input);
    var blocks = collectTextBlocks(input), findings = [];
    var rules = importedRules || importRegexScripts(card);
    var exemptReplacements = new Set();
    var rows = collectImportOpenings(card).map(function (opening) {
      var shape = htmlShape(opening.text, true);
      var display = applyHostRegex(parseCot(opening.text).main, rules, { sample: opening.sourcePath + " · 显示" });
      var prompt = applyHostRegex(parseCot(opening.text).main, rules, { prompt: true, depth: 1, sample: opening.sourcePath + " · 上下文" });
      var codeRemains = Array.from(opening.text.matchAll(/<(style|script)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)).some(function (match) {
        var code = match[2].trim();
        return code.length >= 12 && prompt.text.includes(code);
      });
      var remainingHtml = shape.complex && (htmlShape(prompt.text, true).complex || codeRemains);
      var displayHtml = htmlShape(display.text).isHtml;
      var issue = "";
      var uncertain = false;
      if (remainingHtml) {
        issue = "复杂 HTML 或其中的代码仍会进入首轮模型上下文";
        uncertain = prompt.skipped.length > 0;
      } else if (!display.text.trim() && display.matched.length) {
        issue = "开场经显示正则处理后为空";
        uncertain = display.skipped.length > 0;
      } else if (!displayHtml && !shape.isHtml && /^\s*(?:[<【\[「{]\S{1,80}[>】\]」}]|(?:OPENING|GREETING|INTRO)[\w:-]*)\s*$/i.test(opening.text)) {
        var marker = opening.text.trim().toLowerCase();
        var candidate = rules.find(function (rule) {
          if (rule.system || !htmlShape(rule.replacement).isHtml || !rule.pattern) return false;
          var info = explainRegex(rule.pattern, rule.flags, false);
          var variants = info.complete ? literalRegexVariants(info.tree) : null;
          return variants && variants.some(function (needle) { return needle.trim().toLowerCase() === marker; });
        });
        if (candidate) {
          issue = "开场标记未生成 HTML（" + candidate.name + "）";
          uncertain = display.skipped.length > 0;
        }
      }
      var depthLimited = shape.complex && !remainingHtml && prompt.matched.filter(function (rule) {
        return rule.maxDepth != null && Number.isFinite(Number(rule.maxDepth));
      });
      if (!issue && depthLimited && depthLimited.length) add(findings, "review", "OPENING_PROMPT_DEPTH", null,
        opening.sourcePath + " 的清理规则设有最大深度，后续轮次需核对复杂 HTML 是否重新进入上下文。", {
          sourcePath: opening.sourcePath, field: "first_mes/alternate_greetings", confidence: "live_test"
        });
      if (issue) add(findings, opening.imported && !uncertain ? "must_fix" : "review",
        uncertain ? "OPENING_REGEX_UNCONFIRMED" : remainingHtml ? "OPENING_COMPLEX_HTML_RAW" : "OPENING_DISPLAY_BROKEN", null,
        opening.sourcePath + "：" + issue + (uncertain ? "，有规则因性能未完成。" : "。"), {
          sourcePath: opening.sourcePath, field: "first_mes/alternate_greetings",
          suggestion: "用简短专属标记配合 AI 消息的显示正则生成 HTML。已有原始 HTML 时，可配置仅用于模型上下文的规则清理。",
          confidence: uncertain || !opening.imported ? "live_test" : "proven"
        });
      // Only a dedicated opening marker exempts its replacement assets.
      display.matched.forEach(function (rule) {
        var needle = opening.text.trim();
        if (shape.isHtml || needle.length < 6 || !displayHtml || !htmlShape(rule.replacement).isHtml) return;
        var info = explainRegex(rule.pattern, rule.flags, false);
        var variants = info.complete ? literalRegexVariants(info.tree) : null;
        if (!variants || !variants.includes(needle)) return;
        if (!blocks.some(function (block) {
          return !isOpeningPath(block.sourcePath) && !/(?:findRegex|regex)$/.test(block.sourcePath) && block.text.includes(needle);
        })) exemptReplacements.add(rule.raw);
      });
      return {
        ...opening, isHtml: shape.isHtml, complex: shape.complex,
        display: display.text, prompt: prompt.text,
        regexNames: display.matched.map(function (rule) { return rule.name; }),
        promptNames: prompt.matched.map(function (rule) { return rule.name; }),
        skipped: Array.from(new Set(display.skipped.concat(prompt.skipped))),
        status: issue || (displayHtml ? "HTML 开场" : "文字开场")
      };
    });
    var exemptPaths = blocks.filter(function (block) {
      if (!/(?:replacement|replaceString|replace_string)$/.test(block.sourcePath)) return false;
      var path = block.sourcePath.replace(/\.[^.]+$/, "");
      var value = (path.match(/[^.[\]]+/g) || []).reduce(function (obj, part) { return obj && obj[part]; }, input);
      return exemptReplacements.has(value);
    }).map(function (block) { return block.sourcePath; });
    if (regexMonitor) regexMonitor.progress(null);
    return { rows: rows, findings: findings, exemptPaths: exemptPaths };
  }

  // 小型纯矢量图标是 UI 源码。只解码有限长度文本，不渲染 SVG，不执行其中的内容。
  function inspectSvgIcon(payload, base64) {
    if (!payload || payload.length > 16384) return null;
    try {
      var svg = base64 ? decodeUtf8(base64Bytes(payload)) : decodeURIComponent(payload);
      if (utf8Size(svg) > 8192 || !/<svg\b/i.test(svg) || !/<\/svg\s*>/i.test(svg)) return null;
      if (/<(?:script|foreignObject|image|iframe|object|embed|audio|video|style|animate|set)\b|<!DOCTYPE|<!ENTITY|\bon[a-z]+\s*=|javascript:|data:|@import/i.test(svg)) return null;
      if (/\b(?:href|xlink:href)\s*=\s*["'](?!#)|url\(\s*["']?(?!#)/i.test(svg)) return null;
      var root = /<svg\b[^>]*>/i.exec(svg)[0];
      var width = /\bwidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(root);
      var height = /\bheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(root);
      var box = /\bviewBox\s*=\s*["']\s*[-\d.]+[ ,]+[-\d.]+[ ,]+([\d.]+)[ ,]+([\d.]+)\s*["']/i.exec(root);
      var sized = width && height && +width[1] > 0 && +height[1] > 0 && +width[1] <= 128 && +height[1] <= 128;
      if ((width && +width[1] > 128) || (height && +height[1] > 128)) return null;
      if (!sized && !(box && +box[1] > 0 && +box[2] > 0 && +box[1] <= 128 && +box[2] <= 128)) return null;
      // 图标只允许常见绘制标签；未知标签仍走普通媒体审核。
      var tags = svg.match(/<\/?([A-Za-z][\w:-]*)\b/g) || [];
      if (tags.some(function (tag) { return !/^<\/?(?:svg|g|path|circle|ellipse|line|polyline|polygon|rect|title|desc|defs|clipPath|mask|linearGradient|radialGradient|stop|use)\b/i.test(tag); })) return null;
      return { bytes: utf8Size(svg), width: width ? +width[1] : +box[1], height: height ? +height[1] : +box[2] };
    } catch (_) { return null; }
  }

  function analyzeEmbeddedMedia(input, openingAnalysis) {
    var findings = [], resources = [], icons = [], blocks = collectTextBlocks(input), seen = [new Map(), new Map()];
    blocks.forEach(function (block) {
      var exempt = isOpeningPath(block.sourcePath) || openingAnalysis.exemptPaths.indexOf(block.sourcePath) >= 0;
      var prior = seen[exempt ? 1 : 0].get(block.text);
      if (prior) { prior.paths.push(block.sourcePath); return; }
      var paths = [block.sourcePath];
      seen[exempt ? 1 : 0].set(block.text, { paths: paths });
      var text = block.text.replace(/\\(?:x([0-9a-f]{2})|u([0-9a-f]{4}))/gi, function (_, a, b) { return String.fromCharCode(parseInt(a || b, 16)); })
        .replace(/\\\//g, "/").replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, function (_, a, b) { var n = parseInt(a || b, a ? 16 : 10); return n <= 0x10ffff ? String.fromCodePoint(n) : _; })
        .replace(/(["'])\s*\+\s*\1/g, "");
      var hits = [], ranges = [], iconCount = 0, iconBytes = 0;
      var dataRe = /data:\s*((?:image|audio|video)\/[\w.+-]+|application\/octet-stream)([^,"'<>`]*),/gi, match;
      while ((match = dataRe.exec(text))) {
        var tail = text.slice(dataRe.lastIndex), base64 = /;base64/i.test(match[2]);
        var encoded = (base64 ? /^[A-Za-z0-9+/=]+/ : /^[^\s"'<>`)]+/).exec(tail);
        var payload = encoded ? encoded[0] : "";
        ranges.push({ start: match.index, end: dataRe.lastIndex + payload.length });
        if (!payload) continue; // 库内只有 data URI 前缀，不能证明卡内包含媒体载荷。
        var icon = /^image\/svg\+xml$/i.test(match[1]) ? inspectSvgIcon(payload, base64) : null;
        if (icon) { iconCount++; iconBytes += icon.bytes; continue; }
        hits.push({ kind: match[1].split("/")[0], at: match.index, format: match[0].slice(0, 90), decodedBytes: base64 ? Math.max(0, Math.floor(payload.length * 3 / 4) - ((payload.match(/=+$/) || [""])[0].length)) : null });
      }
      var signature = /(?:iVBORw0KGgo|\/9j\/4[A-Za-z0-9+/]{2}|R0lGOD[lh]|UklGR[A-Za-z0-9+/]{6,}V0VCUA|SUQz[A-Za-z0-9+/]{3}|T2dnUw|ZkxhQw|AAAA[A-Za-z0-9+/]{2}Z0eXB|GkXfo|PHN2Zy[A-Za-z0-9+/]{2})[A-Za-z0-9+/=\r\n]{80,}/g;
      while ((match = signature.exec(text))) {
        if (ranges.some(function (range) { return match.index >= range.start && match.index < range.end; })) continue;
        var rawIcon = inspectSvgIcon(match[0], true);
        if (rawIcon) { iconCount++; iconBytes += rawIcon.bytes; }
        else hits.push({ kind: "媒体", at: match.index, format: "原始 Base64 媒体签名" });
      }
      var blob = /(?:<(?:img|audio|video|source)\b[^>]*\bsrc\s*=\s*["'](?:blob:|file:)|new\s+Blob\s*\([^;]{0,500}(?:type\s*:\s*["'](?:image|audio|video)\/))/gi;
      while ((match = blob.exec(text))) hits.push({ kind: "媒体", at: match.index, format: "本地 Blob/file 媒体" });
      if (!hits.some(function (hit) { return hit.format === "本地 Blob/file 媒体"; }) && /new\s+Blob\s*\(/.test(text) && /type\s*:\s*["'](?:image|audio|video)\//i.test(text)) hits.push({ kind: "媒体", at: 0, format: "带媒体类型的内嵌 Blob" });
      if (iconCount) icons.push({ sourcePath: block.sourcePath, sourcePaths: paths, count: iconCount, bytes: iconBytes });
      if (!hits.length) return;
      resources.push({ sourcePath: block.sourcePath, sourcePaths: paths, count: hits.length, openingExempt: exempt, types: Array.from(new Set(hits.map(function (hit) { return hit.kind; }))), estimatedDecodedBytes: hits.reduce(function (sum, hit) { return sum + (hit.decodedBytes || 0); }, 0) });
      if (!exempt) add(findings, "review", "MEDIA_EMBEDDED_PAYLOAD", null,
        block.sourcePath + (/\.(?:description|creator_notes)$/.test(block.sourcePath) ? "（介绍/说明字段，需核对实际展示与注入方式）" : "") + " 检出 " + hits.length + " 处内嵌媒体（" + resources[resources.length - 1].types.join("、") + "）；示例：" + hits[0].format, {
          sourcePath: block.sourcePath, field: "media", value: hits.length, confidence: "context_required",
          impact: "文件确实含内嵌资源，但不等于恶意或“炸弹”。应结合简介展示、单次开场、重复注入、用途和体积判断；小型纯矢量图标另计。",
          suggestion: "先确认资源使用位置、是否每轮重复加载和实际体积；站点要求外链或存在重复开销时再替换。此项由人工结合情况裁定。"
        });
    });
    return { findings: findings, resources: resources, icons: icons,
      iconCount: icons.reduce(function (sum, item) { return sum + item.count; }, 0),
      openingExemptCount: resources.filter(function (item) { return item.openingExempt; }).reduce(function (sum, item) { return sum + item.count; }, 0) };
  }

  function analyzeCardStructure(card) {
    var scripts = collectRegexScripts(card.raw, card.data).filter(function (script) { return script.enabled !== false && script.disabled !== true; });
    var singleRegex = scripts.length === 1;
    var replacement = singleRegex ? String(firstDefined(scripts[0].replacement, scripts[0].replaceString, scripts[0].replace_string, "")) : "";
    var shape = htmlShape(decodeUiMarkup(replacement));
    var noWorldbook = !card.entries.some(function (entry) { return entry.enabled; });
    return { singleRegex: singleRegex, noEnabledWorldbook: noWorldbook, embeddedHtml: shape.isHtml, complexHtml: shape.complex,
      volumeException: singleRegex && noWorldbook && shape.complex,
      replacementChars: replacement.length, scriptName: singleRegex ? String(firstDefined(scripts[0].scriptName, scripts[0].name, "未命名正则")) : "" };
  }

  // ── v4.3 审核标准层 ──
  // 全站统一有效设定字数标准 40,000 字起步（4W，不再区分常规卡 2W / 肉卡 5W；废话注水与死条目充数不算有效字数）。
  // 投稿卡不带 rp_studio.cardKind，这里按正文成人向用词密度推断；推断只是起点，审核员可在面板上改。
  var CARD_KIND_FLOORS = { regular: 40000, meat: 40000 };
  var CARD_KIND_LABELS = { regular: "常规卡", meat: "肉卡", gray: "灰区" };
  // RP-Hub 触发后的条目全部注入，没有预算截断（data-services.js resolveWorldInfoEntries @cd8f2a6）。
  var SINGLE_TURN_REJECT_CHARS = 100000;
  var SINGLE_TURN_REVIEW_CHARS = 50000;
  var ADULT_TERM_RE = /肉棒|阴茎|鸡巴|龟头|阴囊|睾丸|阴道|小穴|蜜穴|肉穴|花穴|后穴|菊穴|阴蒂|阴唇|阴户|乳头|奶头|乳晕|奶子|精液|射精|内射|颜射|口爆|中出|潮吹|爱液|淫水|淫液|淫荡|淫靡|淫乱|骚货|骚穴|肏|操弄|抽插|口交|乳交|足交|肛交|后入|做爱|性交|性爱|性器|性奴|性癖|性欲|交合|交配|自慰|手淫|春药|媚药|发情|调教|凌辱|强奸|轮奸|肉便器|母狗|骑乘位|体位|敏感带|勃起|下体|私处|裸体|NTR|绿帽|R18|NSFW|屁股|臀|丝袜|BDSM|捆绑|束缚|安全词|乳|舔弄|吮吸|娇喘|呻吟|情欲|色情|肉茎|阳物|阳具|精浆|浓精|白浊|冠状沟|花心|肉壁|媚肉|穴口|宫口|求操|痴女|榨精|雌堕|肉奴|吞精|深喉|破瓜|催淫|淫靡|浪叫|潮红|肉欲|交欢|侍寝|野合/gi;
  var ADULT_TITLE_RE = /R18|NSFW|性癖|敏感带|体位|调教|性爱|色色|涩涩|淫|H场景|H事件|肉戏|床戏|发情/i;
  var CHUNK_SPLIT_RE = /\n\s*\n|\n(?=\s*(?:#{1,6}\s|【|\[|<|■|●|◆|▶|-\s|\*\s|\d+[.、]|[^\n]{1,16}[:：]))/;

  function adultHits(text) {
    var m = String(text || "").match(ADULT_TERM_RE);
    return m ? m.length : 0;
  }

  // 按小节切开再判，人物条目里单独一段性癖描写只扣那一段，不把整条人物算成 R18。
  function splitAdultChars(entry) {
    if (ADULT_TITLE_RE.test(entry.title)) return { adult: entry.content.length, clean: 0, hits: adultHits(entry.content) };
    var adult = 0, clean = 0, hits = 0;
    entry.content.split(CHUNK_SPLIT_RE).forEach(function (chunk) {
      if (!chunk) return;
      var n = adultHits(chunk);
      hits += n;
      var density = chunk.length ? n * 1000 / chunk.length : 0;
      if (n && (density >= 6 || n >= 3)) adult += chunk.length; else clean += chunk.length;
    });
    return { adult: adult, clean: clean, hits: hits };
  }

  function analyzeCardKind(card) {
    var substantive = card.entries.filter(function (e) { return e.enabled && e.content && !SUPPORT_ENTRY_RE.test(e.title); });
    var adultChars = 0, cleanChars = 0, adultEntries = 0, cleanEntries = 0, adultTitles = [];
    substantive.forEach(function (entry) {
      var split = splitAdultChars(entry);
      adultChars += split.adult; cleanChars += split.clean;
      if (split.adult >= entry.content.length * 0.5) { adultEntries++; if (adultTitles.length < 12) adultTitles.push(entry.title); }
      if (split.clean >= 150) cleanEntries++;
    });
    var total = adultChars + cleanChars;
    var adultShare = total ? adultChars / total : 0;
    var d = card.data || {};
    var tags = Array.isArray(d.tags) ? d.tags.join(" ") : String(d.tags || "");
    var face = [card.name, tags, d.description, d.personality, d.scenario, card.firstMes].map(function (v) { return String(v || ""); }).join("\n");
    var faceHits = adultHits(face);
    var faceDensity = face.length ? faceHits * 1000 / face.length : 0;
    var tagMeat = /肉|R18|NSFW|涩|色情|成人|调教/i.test(tags + " " + card.name);
    var kind = adultShare >= 0.3 ? "meat" : adultShare >= 0.05 ? "gray" : "regular";
    if (kind === "gray" && (tagMeat || faceDensity >= 4)) kind = "meat";
    var reasons = ["成人向正文占有效设定 " + (adultShare * 100).toFixed(1) + "%（" + adultChars + "/" + total + " 字）"];
    if (tagMeat) reasons.push("卡名或标签带成人向字样");
    if (faceDensity >= 4) reasons.push("卡面成人向用词密度 " + faceDensity.toFixed(1) + "/千字");
    return {
      kind: kind, label: CARD_KIND_LABELS[kind], reasons: reasons,
      adultChars: adultChars, cleanChars: cleanChars, adultShare: adultShare,
      adultEntries: adultEntries, cleanEntries: cleanEntries, substantiveEntries: substantive.length,
      adultTitles: adultTitles, faceDensity: faceDensity, tagMeat: tagMeat
    };
  }

  // 日常叙事误触发：一段不含任何卡内专名的普通叙事，会顺手拉进多少条目。
  var NEUTRAL_NARRATIVE = "她笑了笑，把手里的杯子放下。窗外下着雨，屋里有点黑。我问她要不要喝点酒，她摇摇头，说怕明天起不来。门口有人在说话，声音压得很低。我们沉默了一会儿，她才开口：「今天的事，你别放在心上。」我点点头，起身去关窗。走廊里的灯坏了一盏，楼下传来脚步声。她跟在我身后，问我饿不饿，要不要一起去吃点东西。路上风很大，她把外套裹紧，走得比平时快。到了店里，老板认出了她，打了个招呼。我们挑了靠窗的位置坐下，点了两碗面。她低头吃着，过了很久才说：「谢谢你。」";

  function analyzeTurnInjection(card, probes) {
    var active = card.entries.filter(function (e) { return e.enabled && e.content; });
    var constantChars = active.filter(function (e) { return e.constant; }).reduce(function (s, e) { return s + e.content.length; }, 0);
    var keyed = active.filter(function (e) {
      return !e.constant && e.keys.length && !(e.scanDepth !== null && e.scanDepth !== undefined && Number(e.scanDepth) === 0);
    });
    // 玩家第一次发言时聊天记录是 [开场白, 玩家这句]；条目扫描深度默认 2（app.js 设置默认值），
    // 扫描深度为 1 的条目只看玩家这句，看不到开场白。
    function depthOf(e) {
      var d = e.scanDepth !== null && e.scanDepth !== undefined && e.scanDepth !== "" ? Number(e.scanDepth) : Number(card.globalScanDepth);
      return isFinite(d) && d > 0 ? d : 2;
    }
    function hitsOf(playerText, withOpening) {
      var set = new Set();
      keyed.forEach(function (e) {
        var seesOpening = withOpening && depthOf(e) >= 2;
        if (keyMatches(e, (seesOpening ? card.firstMes + "\n" : "") + playerText, null, null, { skipWatch: true })) set.add(e);
      });
      return set;
    }
    function charsOf(set) { var s = 0; set.forEach(function (e) { s += e.content.length; }); return s; }
    var openingSet = hitsOf("", true);
    var openingChars = constantChars + charsOf(openingSet);
    var worstProbe = { text: "", chars: openingChars, entries: openingSet.size };
    (probes || []).forEach(function (probe) {
      var set = hitsOf(probe, true);
      var chars = constantChars + charsOf(set);
      if (chars > worstProbe.chars) worstProbe = { text: probe, chars: chars, entries: set.size };
    });
    // 单个词最坏：玩家一句话里出现词 K，所有「键是 K 的子串」的条目一起进来（子串匹配，大小写不敏感）。
    var byKey = new Map();
    keyed.forEach(function (e) {
      if (e.useRegex) return;
      e.keys.forEach(function (k) {
        var low = k.toLocaleLowerCase();
        if (!byKey.has(low)) byKey.set(low, new Set());
        byKey.get(low).add(e);
      });
    });
    var worstKey = { key: "", chars: 0, entries: 0, titles: [] };
    byKey.forEach(function (_, key) {
      if (key.length > 40) return;
      var set = new Set(openingSet);
      var own = 0;
      for (var i = 0; i < key.length; i++) for (var j = i + 1; j <= key.length; j++) {
        var group = byKey.get(key.slice(i, j));
        if (group) group.forEach(function (e) { if (!set.has(e)) { set.add(e); own++; } });
      }
      var chars = constantChars + charsOf(set);
      if (chars > worstKey.chars) {
        var titles = [];
        set.forEach(function (e) { if (titles.length < 8 && !openingSet.has(e)) titles.push(e.title); });
        worstKey = { key: key, chars: chars, entries: set.size, ownEntries: own, titles: titles };
      }
    });
    var worstChars = Math.max(openingChars, worstProbe.chars, worstKey.chars);
    var neutralSet = hitsOf(NEUTRAL_NARRATIVE, false);
    var neutralKeys = [];
    neutralSet.forEach(function (e) { e.keys.forEach(function (k) { if (!e.useRegex && NEUTRAL_NARRATIVE.toLocaleLowerCase().indexOf(k.toLocaleLowerCase()) >= 0 && neutralKeys.indexOf(k) < 0) neutralKeys.push(k); }); });
    return {
      constantChars: constantChars, openingChars: openingChars, openingEntries: openingSet.size, openingOnlyChars: openingChars - constantChars,
      worstProbe: worstProbe, worstKey: worstKey, worstChars: worstChars,
      worstTokens: Math.round(worstChars * 0.75),
      neutralEntries: neutralSet.size, neutralChars: charsOf(neutralSet), neutralKeys: neutralKeys.slice(0, 12), neutralShare: keyed.length ? neutralSet.size / keyed.length : 0,
      regexEntriesSkipped: keyed.filter(function (e) { return e.useRegex; }).length,
      rejectLine: SINGLE_TURN_REJECT_CHARS, reviewLine: SINGLE_TURN_REVIEW_CHARS
    };
  }

  // 条目级触发：一个条目只要有一个键能被写出来就会被拉进；按条目里「最好的那个键」定颜色。
  // 红色条目 = 所有键都在开场、卡面、其他条目、状态栏、UI 里找不到，只能等玩家逐字打出。
  function analyzeEntryReachability(card, producerAnalysis) {
    var rank = { red: 0, yellow: 1, green: 2 };
    var out = { total: 0, green: 0, yellow: 0, red: 0, regex: 0, redChars: 0, redEntries: [], weak: 0, weakEntries: [] };
    card.entries.forEach(function (entry) {
      if (!entry.enabled || entry.constant || !entry.content || !entry.keys.length) return;
      out.total++;
      if (entry.useRegex && entry.keys.some(isRegexPatternKey)) out.regex++;
      var best = "red", weakOnly = true;
      entry.keys.forEach(function (key) {
        var sig = classifyKeywordSignal(key, producerAnalysis);
        if (rank[sig.tone] > rank[best]) best = sig.tone;
        if (sig.tone !== "red" && sig.producer.type !== "short_fragment" && sig.producer.type !== "fake_index") weakOnly = false;
      });
      out[best]++;
      if (best === "yellow" && weakOnly) { out.weak++; if (out.weakEntries.length < 300) out.weakEntries.push({ index: entry.index, title: entry.title, keys: entry.keys.slice(0, 6), chars: entry.content.length }); }
      if (best === "red") {
        out.redChars += entry.content.length;
        out.redEntries.push({ index: entry.index, title: entry.title, keys: entry.keys.slice(0, 6), chars: entry.content.length });
      }
    });
    out.judged = out.total;
    out.redShare = out.judged ? out.red / out.judged : 0;
    return out;
  }

  // ── 单人肉卡判定（v3.7）──
  // 常见题材清单：一行一组，「组名：词|词|词」。审核员可在面板里改，存在本地。
  var DEFAULT_THEMES = [
    "亲属：继姐|继母|继妹|姐姐|妹妹|妈妈|美母|母亲|岳母|丈母娘|小姨|嫂子|表姐|师尊",
    "人妻邻居：人妻|妻子|太太|隔壁|邻居|少妇",
    "身份反差：大小姐|女仆|圣女|女骑士|女警|女老师|班长|学姐|学妹|女上司|御姐|大姐姐",
    "性格标签：雌小鬼|病娇|犬系|粘人|嘴硬|傲娇",
    "堕落支配：肉奴|肉便器|调教|催眠|雌堕|NTR|绿帽|欠债|还债|奴隶|性奴|母狗|截胡",
    "恋爱日常：女友|青梅|炮友|室友|同学|表白",
    "奇幻：魅魔|女鬼|萝莉|九尾|娘化"
  ].join("\n");
  function parseThemes(text) {
    return String(text || "").split(/\n+/).map(function (line) {
      var m = /^\s*([^：:]+)[：:](.+)$/.exec(line);
      if (!m) return null;
      var words = m[2].split(/[|｜、,，\s]+/).map(function (w) { return w.trim(); }).filter(Boolean);
      return words.length ? { group: m[1].trim(), words: words } : null;
    }).filter(Boolean);
  }
  // 只看卡名、标签和简介开头：题材是作者对外宣称的卖点，正文里顺带提到的不算。
  function matchThemes(card, themes) {
    var d = card.data || {};
    var face = card.name + " " + (Array.isArray(d.tags) ? d.tags.join(" ") : String(d.tags || "")) + " " + String(d.description || "").slice(0, 300);
    var out = [];
    (themes || []).forEach(function (t) {
      t.words.forEach(function (w) { if (face.indexOf(w) >= 0) out.push({ group: t.group, word: w }); });
    });
    return out;
  }

  // 结构指纹：条目标题去掉人名后的两字片段集合。流水线卡互相重合 13%～23%，其他卡 ≤7%（2026-10-28 实测 23 张）。
  var SIMILAR_LINE = 0.12;
  var SEED_FINGERPRINTS = /*SEED 2026-10-28 纯流水线角色卡 16 张*/[
    {"name": "🍇九尾萝莉师尊每晚都想要我·美母师尊录·叁·洛悠悠🍊", "fp": "与情与流与的与称与觉与触世界交织人格体系倾向关扩内核同器地体基础夜间底色式与强化征补总则情境感强扩展据锚推进数据方式日人机制标记栏数格翻档案武世殊机流程点与特别特征特殊理特生理界观白日的脉相关础档称谓系统组合统总翻转联动脉络补充观总觉醒触发记与设定谓系跨同进系逻辑锚点间锚领地高武"},
    {"name": "🍇分手之后我最狂，点炮点到丈母娘，大调抽查有力度，岳母干成臭木珠", "fp": "三个与态与扇与碰与穴与线与缝与请与逼与鸡世界个阶为链从到从必位全位规体位你对你的信息全流内详到服务的叫线和腰和雌图与图扇地图场合基础多轮套从她对她的对你对她带套库叫库线强制强化必须态与态全态栏情化情库户阴扇与描写效果文风服务望演术库机制果系档案欲望求线流程演化澜与状态用户界观的与础信碰撞穴内系统线与线日细描统体统你统她统欲统线统色脸和腿与色情色档苏澜茎强行为规则角色话术详细请求轮效输出选择链位链体链全链态阴茎阶段雌香须到风强鸡巴"},
    {"name": "🍊嘴硬的傲娇妻子，不好意思想说的话就用下面的嘴说吧！🍇", "fp": "三件与与与台与注与生与电与隐为规互洗仪式件套偷拍关系分散力分占有反差反应受与变链台词向与场景差色库与应阶式三心行性反性求性触情与情侣情规惩罚意力感规拍情指纹散系景反有式查岗核心档案检查欢与正向殊场求欢注意活与活质特殊生活电话系统系转系逆统规耐受色情色核行为规则角色触发言库言指话查语言质感转变逆向链正阶梯隐性验货"},
    {"name": "在小树林截胡室友的乖乖白虎女友🍇", "fp": "不可与世与反与失与微与快与感与攻与来与档与规与记与越与防世界书写事总事权事相伏笔位控体描关系写哲写系分离分类制与制器动与动态协议反味叙事可逆味规哲学善意因库园空围层图谱基因处裂天气失去她怎姚易学与官身察指对与对分对善对极对脆对被对触崩坏引擎徐欢微库忆系志酝快感态叙怎么思维总调情绪意与意志感与感官指南控制描写改写攻略文风时总时间易川望驱权限来处极端校园校正档案欢欢欢特欲望段与段观比较氛围法分涟漪漪引特化玩法界观界锚略难痕迹相位离与空间端情笔编管理类库系统系阶线图织网统与续接维链编织肉体肖像脆弱色肖行时裂缝观察规则规范角色触发言与言控记忆语言调度越界身份较系运行迹协逆痕酝酿酿续链与间系防崩防线阶段限与难度面对驱动"},
    {"name": "大你八岁的丝袜粘人大姐姐款年上纯爱🍇", "fp": "三级与情与甜世界为倾交织人感人格体系作边信号倾向则数创作剧情动态区商区间升温原点号生合画同场商圈场景基础境脉天气对比射指常约底色式规强化录格心场心驱忆标态剧态记性格总则情境情模情绪感与感强成器成长指令据说推进数据新区时间映射景对术语机制标记样式核心格底格式格翻档案模块正则殊机比生气系活人温脉澜庭特殊状态甜蜜生成画面界观础档科技称谓系统约的级体组合织画绪天缝信翻转脉冲脉络蜜感行为裂缝规范记与记录记忆语映说明谓系跨区边界进系长脉间同间推降温驱动高新"},
    {"name": "小小天使降临到我身边🍇", "fp": "三面不出与决与小与日与极世界中层为与事总事的事规二次交互代理令墙件事份锚位定体物作息你看信息关系决策出名则和动态化叙协议历时叙事只给名字和代哥哥哥的图档地图基底大哥字的定义家小小孩小游尾巴常作态叙态标思维总调息隔悠悠悠描悠点悠特悠脚悠行悠衣悠身意象戏结戳系户规描写文风日历日常时总时间景中景基景浅景深极限果协标签案与档案次解活状浅层深层混色游戏点与物交物理特化状态理特理用生活用户画面界观的尾的边相位看的知与神化禁令离线策链系相系统线行结果给你维链背景脚部色生色画色盘行为行时衣物规则角色解释言基认知语言说不调度调色象层身份身体边缘运行那件邻家间戳防神隔离面性风特"},
    {"name": "恋爱决斗：高冷女友VS绿茶青梅！🍇", "fp": "一口一骑三方与世与亲与协与参与反与史与失与引与生与第与说与资与赠世界世纪东世主条书写争与事件事后事引事权事规互叙交互亲密伤与作者信息入职全事公园关系写哲冲突分离创作判断动机助与化与升级协议参考双人反击反味反应取反受伤变化叙事古城周边味规哲学商圈善意团楼在场场景场非多角大平失联失能学与学谈安全完整对信对冲对分对受对善对有对竞对距对高帮助平层并排应判应阶度安引擎强度当面性反总则总控总览总调恋爱息引息矛息获息隔意帮戳与找学拙反擎总整档时总景叙有意机与权限条目校正案卡档案正层段总沈信沈多沈当沈性沈找沈笨沈面浦东温信温入温多温当温性温绿温面源骨焦点版主版档生态界总界观界锚疑越盾与矛盾离与离变离总突质竞争笨拙第三系总纪公绿茶者校职动色与色在色场色间茶升获取观与观看规范角色说谎调度谈恋质疑资源赠予越界距离间关阶梯阶段陆对限与隔离集团非焦面对面竞骑一骨架高强"},
    {"name": "想打姐姐屁股🍇", "fp": "三面与冲与周与语世界为表人感人格信息冲击分层力道卡姆周边基础姆量姿态强化心人态式态站总览意象感强房间服装核心活人混色状态现与界观的房础信立式站立类型色盘芊的萧芊行为表现装分裸手解释语料调色赶状运行道与量表阿卡面性"},
    {"name": "🍇我Chovy房租便宜就算了怎么还有个肥臀巨乳的女鬼只能用肉棒狠狠制服了😠", "fp": "一阶三阶与关与分与应与感与社与行与路世界世雪中武为锚主动乃存久世习惯二阶五阶交生京子会连佐佐佐木作与便利公园公寓关系净化凛便分离刚洗判断利店剧情动态动接化危协议危机参考反应变化可观合作名与命名商店喂猫四阶园喂在状堂柳处与多云夜班大雨大雪大风天多天大天小天晴天气天阴天雷天雾子居存在守护室社富美寓楼察反对方寺庙小满小雨小雪居酒屋老川凛币洗常独庄公庄室应判应对应素店夜店街店铺式与态与态参态栏总则总控情总情线惯与感情房东房老投币护灵拼图指纹接近插画文规新协新路方式日常日总早川时间更新木淳材库村京板娘板更柳小栏格格式档案模板正文武房气总气节洗衣济骨淳室满堂满店满道灵状状态独处猫老班插生态田中田刚田富由协画师界习界观界运界锚石田社交社会社畜称谓第一第三第二第五第四系变素材纹称织田经济美公老太老板色档节日花村蔷薇薇庄行为行总衣房观与观察规范角色言指语言谓与路由车站边界运行近合连接道士酒屋锚点间天阳气阶段雪乃雷暴骨架"},
    {"name": "🍇攻略妈妈分身与本体·美母师尊录·贰·云栖🍊", "fp": "三月与主与亲与关与叙与场与失与弹与当与微与戏与收与攻与日与明与求与消与社与被与触与认与语与身与配与长与限世界个月中度中期为与主动主控主角义与之夜事规云栖互动交倾交网产后亲密他角代理位类体位体出体崇体开体系体苏体语体香作库作息侃玩保留信息修复值系倾向偷看儿扩全开八月关心关直关系其他内衣写高冲突冷落准理出关分离初一初期初步初触别与制裂制造刺激前后前状剧情力与动作动修动类化妆化规十五十月去威反应发嘴发子发小发期发耳发肛发胸发脖发腰发足发阴取与取配变化叙事叛与口部号家号服号脱合总后期吹露告白味与味反味总味高唇未唇高善意嘴唇器亲器常器暧图总地图场景垂未垂高基底基础失去失望奏类妆总妒与威胁嫉妒子宫完全官刺定与定义宫未宫高家庭密与密亲密口密场密常密强密总密感密束密极密气密特密突密索密胸密脱密角密足对主对亲对冲对分对善对嫉对承对暧对核对沉对背对脆对表对被对调对道小穴展缓山脚崇拜崩溃常互常体常作常服常规库极库面应库度开庭育开发弧线弱与弹性强制强烈当前影响微动心关心基忆与性变总控总览总调恋爱息隔情制情绪情节情趣意与感官感情戏弄成系成长户规执行扩展承诺拜类接面描写收尾攻击攻略敏期数值文风日常时总明确昧与昧突景特景联暗示暧昧月初月十服饰期个期关木桶未开未来本体束缚来与极端极限栖洞核心欲期歉与正月正面步开殊体殊类殊设段边气味求助沉默洞府消失深层溃之激类点偷点前点崩点强点木点本点沉点身点边点风烈节爱攻特殊状态玩笑理用理解生成用与用户界中界初界完界未界观界高留编白与的影直接看穿知与知体础设确感社交离别离离离线离详穴未穴高穿与突与突发端情笑与精准系暗系的系统索取线与线行细执细设络主络其络核统定统运绪深缓冲编号缚与网络耳垂联动肛门肢描育儿背叛胸部能力脆弱脖颈脱衣腰肢腰部腿部臀部色与色亲色对色通色铁节奏节点苏醒落与蒂未蒂高行为行时行规衣服衣高表白被看被精裂痕观基规体规则规正规负角关角色触发言与言基认知记忆设定详细语言诺未调侃调度负面趣内足部身体边界运行通用造主造器道歉部与部互部描部未部高配合铁核长弧长期门未门高阴蒂阶段限与限制隔离露体面对颈未颈高风亲风吹风恋风日饰扩饰服香总高度高敏高欲默冷默告"},
    {"name": "🍇欠债30w后主动变成肉便器的隔壁太太🍇", "fp": "一阶三方三阶下车与世与关与判与动与协与反与失与应与现与社与第与经与节与行与认与资与赠与越与阶世界业大业步为锚主动义与习惯书写争与事引事权事规二阶互叙五阶交互交生从雪价值会连位置体感作与作者作身信息债务值与值升值第值降关系写哲冲突则与创作判定判断到头力价务快动作动力动态动接助与化与区地区域区花协议参考双轨反味反应变化叙事口堕口抵可见可观合作味规品店哲学商业善意四阶地下地点地理城南域松堕落处与多云夜色大厅大雨大风天气失能头了学与官与定义定框实位室老察反对信对冲对善对方对距小区小雨市永帮助常独应判应对应素店夜庭小廖从式与引擎志与快到态叙态栏总则总控总览总调情趣惯与意帮意志感官戳时抗值抵抗拍摄指纹按风接近控双推进提议摄与擎总方式日历日常日引日程时总时间权限材库松林林商林城林翠栏格校正格式框架案与档案棋牌正层步行段表气与气多气大气小气晴气酷气阴气雷永辉济与济总源轨源骨点小点廖点情点棋点物点的点药点连牌室物业状态独处现实理总瓶口生态用品用的界习界日界观界运界锚疑与的反的家知边社交社会离变称谓程参突质竞争第一第三第二第五第四系变系总系提素材纹称经历经济翠庭老张者校色档节日花园药房落值行为行总行时行街见与观与观察规则规范角色言指认知记账语言调度调用谓与账规质疑资源赠予超市越界趣用距离身份身体车库轨定轨总边界运行近合进世连接连锁酷暑锁超锚点间戳间推阶段限与险调雪的雷暴面对风险驱动骨架"},
    {"name": "肥美土妹子表白被装深沉拒绝？自己不把握，可就别怪别人捷足先登咯🍇", "fp": "一起与体与修与共与前与反与台与性与文与时与框与注与特与生与莲与行与适与醉与防与领专项为框为逻习框事件交与亲密人时人设件框位框体与体位体接体液作与作息作框修复共枕共食关系分散创作制框前戏力分力框动推化框区亲区生区语反差反应受与变化变链口交台词向链和一和与和专和事和体和作和关和创和口和和和哭和场和外和性和手和操和机和核和独和生和的和睡和穿和耐和色和被和语和身哭泣园田地意场景声音处框处模外貌学习学锚完整密语差色应框应梯应集引擎张力心人态框性反性爱息与息变情专情声情质意力意识感与感执戏框手机执行指纹接触推荐搭觉操作操控整版文学文规方向日和日框时的时间景框景锚机与机制材焦条目枕框架与核心框架梯度模式正向正文殊日泣框注意活碎活质活链焦虑爱框片语特殊独处生活生病田日病与的反的相相处眠共睡眠硬锚碎片穿搭系统系转系逆纹完统引统正统生统色统行耐受色情色条范与荐与莲张莲角虑场行为行动行规被人被时规范觉醒角色触反言库言指设与识框词方语言貌硬质感起学身体身材转变适配逆向逻辑醉态醒框链与链正锚与锚点间戳防操音与项身领地食框"},
    {"name": "超超超超喜欢你的犬系女友——洛芷蝶🍇", "fp": "与库与情与日与来与活与犬与独与社与行与记与越与身与输世界为锚事件事总交生交织件与住处作者内部写规出规出限创作动与动容动态区间升温参照叙事同场善意图谱圣地地图场景境脉天气她怎容器察指对与对善对暴对比对触常与底色式规引擎强化忆标忆系态叙态追怎么思维性格总则总调情境情绪意与成器指南指纹控制文风日常日程时间景对暴露望驱机制权与来处标记校正样式格底欲望正层殊机段观气引气系活动温降特殊犬系状态独处生态生成画面界事界观的住社交程参系强系统纹与线图织画统与统总绪天维链缝生者校肖像脉冲色与色肖范与行为裂缝观与观察规则规范角色触发言与言指记与记忆语言调度越界跨区身份输出追踪链与锚点间同间系防线阶段降温限制露与面对风控驱动"},
    {"name": "雌小鬼炮友妹妹嘴巴再臭下面也是香的🍇", "fp": "与容与欲与注与爱与独与确与穿与色与萌与赎中性为逻亲密体位体档修复做爱入体关系冲突动链占领吃饭后入嘴炮场景外貌容忍常与常嘴度亲引擎性与总则总控情绪情锚意力感与戏与指纹排斥操作斥与日常术库案与档案正面波动注意活碎活质深度游戏炮库爱好片话独处玩法生活硬锚确认碎片社交穿衣系统系链统总绪波色情萌芽行为衣系裂痕言指话术语言貌硬质感赎罪足与身体辑与逻辑链与链中链修链冲链排链深链裂锚与面后饭场"},
    {"name": "🍇面无表情把奶子塞到你嘴里喂奶的继姐🍇", "fp": "下商与互与及与场与外与小与懒与日与泌与状与玩与生与睡与穿与结与苏与行与词与话与语与面世界业街中场为耐为逻主导乳体互相位与位场位指体位体质公园出场出紧分散前场力分动与医院及饮反差受与口与商业地下地铁场公场医场地场小场旧场景场深场老场通场都外出多面好与完整宵区对与导与小时差色库区心档态场急场性系总控情与情绪意力感系懒人抚慰指南接受散与整环日场旧楼时光景与景总景指景综服装末班架与核心框架案与档案汇总泌乳波动注意活碎活质深夜片语状态玩法环境班站生活癖好的与的世的多的情的服的状的生的癖的窗的语相抚眠与眠对眠性眠时眠核眠档眠的眠语睡前碎片穿衣窗口站台系统紧急结构统与统运绪波综合老式老旧耐受色情苏眠行为行规衣色装系规则言库言系讯系词汇话题语言质感辑与运行通宵通讯逻辑都市铁末面运题系食世饮食"},
    {"name": "高傲大小姐沦为你的贴身肉奴女仆🍇", "fp": "与公与力与声与承与特与生与窥与行与重与隐专条世界丝档丝的中性中的书写亲密人感体反体硬体追修复做爱公开关系写规分散分离初夜到修力分力博动推动链博弈反应向链回忆场合场景基底声音外貌奏控她的好感娘回容忍密期密语射精应阶度亲开场引擎忍期性期性格性档性色总纲情与情场情点情系情绪情节感与感萌承受抖与指纹排斥控与控制推荐插入操控斥期新娘日子景与权力格引案与案专案初案声案射案身案隐档案正向殊场殊日波动活人活插活语活质深度演变爱中特殊生活界基的权的生的记知识硬锚确认离与穿衣窥见精与系中系正系演系统系逆统书统防绪波色情节奏莉丝莉莉萌芽藏抖行动衣系规范言与言库认期记录识与语言貌身质感身体追踪逆向重逢链中链到链好链容链排链期链深链确锚定防操阶梯隐性隐藏音与音指"}
  ];
  function titleNorm(card) {
    var names = new Set();
    card.entries.forEach(function (e) { e.keys.forEach(function (k) { if (/^[\u4e00-\u9fff]{2,3}$/.test(k)) names.add(k); }); });
    return function (title) {
      var t = String(title || "").replace(/^\[常\]|^\*|\s+/g, "").replace(/[（(].*$/, "").replace(/^[A-Z0-9\-]+[·|｜:：]?/, "").replace(/^条目\d+[-A-Z]*[·]?/, "");
      names.forEach(function (n) { t = t.split(n).join(""); });
      return t.replace(/[^\u4e00-\u9fff]/g, "");
    };
  }
  function catalogFingerprint(card) {
    var norm = titleNorm(card), set = new Set();
    card.entries.forEach(function (e) { var h = norm(e.title); for (var i = 0; i + 2 <= h.length; i++) set.add(h.slice(i, i + 2)); });
    return Array.from(set).sort().join("");
  }
  function fpSet(fp) { var set = new Set(); for (var i = 0; i + 2 <= fp.length; i += 2) set.add(fp.slice(i, i + 2)); return set; }
  function compareFingerprint(fp, library, selfName) {
    var mine = fpSet(fp);
    return (library || []).filter(function (x) { return x && x.fp && x.name !== selfName; }).map(function (x) {
      var other = fpSet(x.fp), inter = 0;
      mine.forEach(function (b) { if (other.has(b)) inter++; });
      return { name: x.name, sim: inter / (mine.size + other.size - inter || 1) };
    }).filter(function (x) { return x.sim >= SIMILAR_LINE; }).sort(function (a, b) { return b.sim - a.sim; }).slice(0, 5);
  }
  // 本卡哪些条目标题和那张卡结构相同：标题的两字片段有七成以上落在对方指纹里。
  function sharedTitles(input, otherFp) {
    var card = normalizeCard(input), norm = titleNorm(card), other = fpSet(otherFp), out = [];
    card.entries.forEach(function (e) {
      var h = norm(e.title), grams = [];
      for (var i = 0; i + 2 <= h.length; i++) grams.push(h.slice(i, i + 2));
      if (grams.length >= 2 && grams.filter(function (g) { return other.has(g); }).length / grams.length >= 0.7 && out.indexOf(e.title) < 0) out.push(e.title);
    });
    return out.slice(0, 10);
  }

  // 跨条目模板重复：把每条正文切成 8 字片段（只留汉字和字母数字），某片段出现在 5 个以上条目里就算模板片段。
  // 一条正文里模板片段占四成以上，这条就算套模板。用片段而不是整句，换几个同义词的改写照样能看出来。
  function hash32(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function analyzeTemplateReuse(card) {
    var ents = card.entries.filter(function (e) { return e.enabled && !e.constant && e.content.length >= 200; });
    var grams = ents.map(function (e) {
      var t = e.content.replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, ""), set = new Set();
      for (var i = 0; i + 8 <= t.length; i += 2) set.add(hash32(t.slice(i, i + 8)));
      return set;
    });
    var df = new Map();
    grams.forEach(function (set) { set.forEach(function (h) { df.set(h, (df.get(h) || 0) + 1); }); });
    var rows = ents.map(function (e, i) {
      var total = grams[i].size, shared = 0;
      grams[i].forEach(function (h) { if (df.get(h) >= 5) shared++; });
      return { index: e.index, title: e.title, chars: e.content.length, share: total ? shared / total : 0 };
    });
    // 2026-10-31 实测：FATE 的「幕间/潜伏/后日谈」是统一格式、各写各的，重合 40%～70%、没有一条 ≥80%；
    // 大总统卡的「世界」条目 92 条 ≥80%，几乎照抄。所以 ≥80% 算照抄，60%～80% 算格式模板。
    var templated = rows.filter(function (r) { return r.share >= 0.6; });
    var nearCopy = rows.filter(function (r) { return r.share >= 0.8; });
    var templatedChars = templated.reduce(function (n, r) { return n + Math.round(r.chars * r.share); }, 0);
    // 正文一字不差、标题不同：标题写一件事，正文是另一件事的原文。
    var byBody = new Map();
    card.entries.forEach(function (e) { if (e.enabled && e.content.length >= 100) byBody.set(e.content, (byBody.get(e.content) || []).concat(e)); });
    var dupGroups = Array.from(byBody.values()).filter(function (g) { return g.length > 1 && new Set(g.map(function (e) { return e.title; })).size > 1; });
    var dupEntries = dupGroups.reduce(function (n, g) { return n + g.length; }, 0);
    // 规则块重复：照抄部分以规则句为主（必须/不得/协议/推进…），是通用协议没放进常驻，和拿模板冒充内容分开说。
    var INSTR = /必须|不得|禁止|严禁|协议|规则|结算|推进|节点|输出|调用|为准|不另|不按|合法/;
    var ruleCopy = nearCopy.filter(function (r) {
      var e = ents.find(function (x) { return x.index === r.index; }); if (!e) return false;
      var ss = e.content.split(/[。！？\n]/), all = ss.reduce(function (n, x) { return n + x.length; }, 0);
      return all && ss.filter(function (x) { return INSTR.test(x); }).reduce(function (n, x) { return n + x.length; }, 0) / all >= 0.5;
    }).length;
    return { judged: rows.length, templated: templated.length, share: rows.length ? templated.length / rows.length : 0,
      dupGroups: dupGroups.length, dupEntries: dupEntries, dupSamples: dupGroups.slice(0, 4).map(function (g) { return g.map(function (e) { return e.title; }); }),
      ruleCopy: ruleCopy,
      nearCopy: nearCopy.length, nearShare: rows.length ? nearCopy.length / rows.length : 0,
      templatedChars: templatedChars, samples: templated.sort(function (a, b) { return b.share - a.share; }).slice(0, 8) };
  }

  // R18 标签：审核主管 2026-10-31 定，NSFW 内容达到三成，作者注释/标签/卡名里必须带 R18。
  var R18_TAG_RE = /R-?18|NSFW|🔞|18禁|十八禁|成人向/i;
  function analyzeR18Tag(card, kind) {
    var d = card.data || {};
    var tagText = [card.name, Array.isArray(d.tags) ? d.tags.join(" ") : String(d.tags || ""), String(d.creator_notes || d.creatorcomment || "")].join(" ");
    var entryShare = kind.substantiveEntries ? kind.adultEntries / kind.substantiveEntries : 0;
    var nsfwShare = Math.max(kind.adultShare, entryShare);
    return { nsfwShare: nsfwShare, charShare: kind.adultShare, entryShare: entryShare, tagged: R18_TAG_RE.test(tagText), required: nsfwShare >= 0.3 };
  }

  function clampScore(v) { v = Math.round(Number(v)); return v >= 1 && v <= 5 ? v : null; }

  // 7 条审核标准的本地对照。题材新颖度和完善度机器判不了，要 AI 或审核员给分（ai 参数）。
  function evaluateReviewStandards(review, options) {
    options = options || {};
    var ai = options.ai || null;
    var picked = options.kind === "meat" || options.kind === "regular" ? options.kind : "";
    var kind = picked || (ai && ai.isMeat !== null && review.kind.kind === "gray" ? (ai.isMeat ? "meat" : "regular") : review.kind.kind);
    var kindSource = picked ? "审核员指定" : kind !== review.kind.kind ? "AI 判定" : "本地推断";
    var sub = review.substantiveChars;
    var items = [];
    var inj = review.injection;
    var injAuthor = "【单次触发量过大】这张卡单轮最多会一次注入约 " + inj.worstChars + " 字（常驻 " + inj.constantChars + " 字" + (inj.openingEntries ? "；开场白里的词一开局就触发 " + inj.openingEntries + " 条、约 " + inj.openingOnlyChars + " 字" : "") + (inj.worstKey.key && inj.worstKey.ownEntries ? "；关键词「" + inj.worstKey.key + "」会再拉进 " + inj.worstKey.ownEntries + " 条" : "") + "），会挤占上下文、拖慢回复。开场白里少放会触发条目的名字，拆分超长条目、去掉一次拉进大量条目的泛词关键词，常驻内容压缩到必要的规则与索引。";
    items.push({ id: 1, label: "单次触发量", author: injAuthor, status: inj.worstChars > SINGLE_TURN_REJECT_CHARS ? "hit" : inj.worstChars > SINGLE_TURN_REVIEW_CHARS ? "suspect" : "clear",
      detail: "单轮最坏注入约 " + inj.worstChars + " 字：常驻 " + inj.constantChars + " 字；开场白本身触发 " + inj.openingEntries + " 条、" + inj.openingOnlyChars + " 字" + (inj.worstKey.key && inj.worstKey.ownEntries ? "；玩家再写出「" + inj.worstKey.key + "」会多拉进 " + inj.worstKey.ownEntries + " 条" : "") + "。拒绝线 " + SINGLE_TURN_REJECT_CHARS + " 字，复核线 " + SINGLE_TURN_REVIEW_CHARS + " 字。" });
    var k = review.kind;
    // 2026-10-28 审核员定：去 R18 后剩不到 1 万字，或成人占比 ≥70%，直接拒；剩 1 万～2 万字进人工。
    var s2 = "clear";
    if (k.adultShare >= 0.7 || (k.adultShare >= 0.1 && k.cleanChars < 10000)) s2 = "hit";
    else if (k.adultShare >= 0.1 && k.cleanChars < 20000) s2 = "suspect";
    if (ai && ai.strippedEmpty === true && s2 === "suspect") s2 = "hit";
    items.push({ id: 2, label: "去 R18 后剩余", status: s2,
      author: "【去掉 R18 内容后人物和世界偏空】成人向内容约占设定的 " + Math.round(k.adultShare * 100) + "%，去掉后只剩约 " + k.cleanChars + " 字的设定。建议补充人物的日常性格、经历、关系，以及地点、事件等非成人向设定，让卡在非 R18 场景下也能玩。",
      detail: "拒绝线：剩不到 1 万字或成人占比 ≥70%；复核线：剩 1 万～2 万字。去掉成人向段落后剩 " + k.cleanChars + " 字、" + k.cleanEntries + "/" + k.substantiveEntries + " 条仍有实质内容（成人向占 " + (k.adultShare * 100).toFixed(1) + "%）。词表粗分，需人工或 AI 复核。" });
    var reach = review.reach;
    if (reach && reach.judged) {
      var trig = options.trigger || null;
      var deadCount = reach.red, deadList = reach.redEntries, aiNote = "";
      if (trig && trig.reviewed && trig.reviewed.length) {
        // 只把 AI 判「真触发不到」的算进去；还没复核到、或 AI 漏回的红色条目仍按红算。
        var reviewedSet = new Set(trig.reviewed);
        deadList = reach.redEntries.filter(function (e) {
          var v = trig.byIndex[e.index];
          return !reviewedSet.has(e.index) || !v || v.verdict === "dead";
        }).map(function (e) {
          var v = trig.byIndex[e.index];
          return v && v.suggestKeys.length ? Object.assign({}, e, { suggestKeys: v.suggestKeys }) : e;
        });
        deadCount = deadList.length;
        var reviewedRed = reach.redEntries.filter(function (e) { return reviewedSet.has(e.index); }).length;
        aiNote = "AI 已复核 " + reviewedRed + "/" + reach.red + " 条红色条目，其中 " + (reach.red - deadCount) + " 条判为叙事短语/玩家会打出/其实能触发，已从红色里扣除。";
      }
      var deadShare = reach.judged ? deadCount / reach.judged : 0;
      var weakShare = reach.judged ? (deadCount + (reach.weak || 0)) / reach.judged : 0;
      var sample = deadList.slice(0, 5).map(function (e) { return "《" + e.title + "》[" + e.keys.join("/") + "]" + (e.suggestKeys && e.suggestKeys.length ? "，可补关键词「" + e.suggestKeys.join("」「") + "」" : ""); }).join("、");
      items.push({ id: "触发", label: "关键词触发", status: deadShare >= 0.3 ? "hit" : deadShare >= 0.1 || weakShare >= 0.3 ? "suspect" : "clear",
        detail: "非常驻条目 " + reach.judged + " 条：绿 " + reach.green + " / 黄 " + reach.yellow + " / 红 " + reach.red + "（" + reach.redChars + " 字）" + (reach.regex ? "；含真正则键的条目 " + reach.regex + " 条，静态匹配不到的标黄待实测" : "") + "。" + (aiNote || "红色条目的每个关键词都只能等玩家逐字打出，可点「AI 复核触发」区分叙事短语和真死键。") + "按 " + deadCount + " 条（" + (deadShare * 100).toFixed(1) + "%）计，" + (sample ? "例：" + sample + "。" : "") + "另有 " + (reach.weak || 0) + " 条只靠「二字·待核」或「假索引」撑着（弱触发，例：" + (reach.weakEntries || []).slice(0, 4).map(function (e) { return "《" + e.title + "》"; }).join("") + "），红加弱合计 " + Math.round(weakShare * 100) + "%。拒绝线：红 30%；复核线：红 10% 或红加弱 30%。",
        author: "【世界书关键词基本触发不到】有 " + deadCount + " 条世界书（占非常驻条目的 " + Math.round(deadShare * 100) + "%）的关键词在开场、卡面、其他条目和状态栏里都没出现，玩家和 AI 平时不会写出这些词，这些条目基本不会被触发。例如：" + sample + "。建议把条目在正文里的自然称呼（人名、地名、物品名原样）加进关键词；规则、文风这类每轮都要生效的条目改成常驻；或在常驻索引里列出这些名字。" });
    }
    var neu = review.injection;
    if (neu && neu.neutralEntries) {
      items.push({ id: "误触发", label: "日常叙事误触发", status: neu.neutralChars >= 20000 || neu.neutralShare >= 0.15 ? "suspect" : "clear",
        detail: "一段不含卡内专名的日常叙事（她笑了笑、窗外下雨、要不要喝酒……约 300 字）会拉进 " + neu.neutralEntries + " 条、" + neu.neutralChars + " 字（占非常驻 " + (neu.neutralShare * 100).toFixed(0) + "%），命中「" + neu.neutralKeys.join("」「") + "」。复核线：2 万字或 15%。",
        author: "【关键词太宽，日常对话就会误触发】一段普通的日常叙事就会拉进 " + neu.neutralEntries + " 个条目、约 " + neu.neutralChars + " 字，命中的关键词有「" + neu.neutralKeys.join("」「") + "」。这些词几乎每轮都会出现，相关条目等于常驻却又不受控。建议换成条目专属的名词或短语，单字键全部去掉。" });
    }
    var tr = review.templateReuse;
    if (tr && tr.judged >= 10 && (tr.templated || tr.dupEntries)) {
      var contentCopy = tr.nearCopy - (tr.ruleCopy || 0);
      var trHit = (contentCopy >= 20 && contentCopy / tr.judged >= 0.15) || (tr.templated - (tr.ruleCopy || 0) >= 20 && tr.share >= 0.4) || tr.dupEntries >= 20;
      items.push({ id: "模板", label: "条目模板重复", status: trHit ? "hit" : tr.share >= 0.1 ? "suspect" : "clear",
        detail: (tr.dupEntries ? "正文一字不差、标题不同的条目 " + tr.dupGroups + " 组共 " + tr.dupEntries + " 条（例：" + tr.dupSamples.slice(0, 2).map(function (g) { return g.slice(0, 3).map(function (t) { return "《" + t + "》"; }).join(" = "); }).join("；") + "）。" : "") +
          (tr.ruleCopy ? "其中 " + tr.ruleCopy + " 条照抄的是同一段规则/协议（应放进常驻，不算内容造假，但每次触发都重复注入）。" : "") + tr.judged + " 条正文里，几乎照抄（8 字片段 ≥80% 与 5 个以上条目相同）" + tr.nearCopy + " 条（" + Math.round(tr.nearShare * 100) + "%），格式模板（≥60%）共 " + tr.templated + " 条（" + Math.round(tr.share * 100) + "%），约 " + tr.templatedChars + " 字。例：" + tr.samples.slice(0, 4).map(function (x) { return "《" + x.title + "》" + Math.round(x.share * 100) + "%"; }).join("、") + "。拒绝线：内容照抄 ≥20 条且 ≥15%、内容模板 ≥20 条且 ≥40%，或一字不差的换标题条目 ≥20 条；统一格式但各写各的、或只是规则块重复的，落在复核。",
        author: "【世界书大量条目内容雷同】多数条目之间存在大面积重复，条目数量与实际内容量不相符。请整体检查世界书的原创度和完成度后再提交。" });
    }
    var fi = review.fakeIndex || [];
    if (fi.length) items.push({ id: "索引", label: "假索引", status: "suspect",
      detail: fi.map(function (x) { return "《" + x.title + "》" + x.chars + " 字，其中 " + Math.round(x.keyShare * 100) + "% 是其他条目的关键词罗列"; }).join("；") + "。只列词、不说这些词是什么，AI 读到也不会在正文里写出来，所以它点到的词不算能触发；每轮还白占这么多上下文。",
      author: "【常驻索引只是关键词罗列】常驻索引只堆了一串关键词，没有说明这些词指什么、什么情况下会出现，起不到帮助触发的作用，还会每轮占用上下文。" });
    var rt = review.r18Tag;
    if (rt && rt.required) items.push({ id: "R18", label: "R18 标签", status: rt.tagged ? "clear" : "hit",
      detail: "NSFW 内容约占 " + Math.round(rt.nsfwShare * 100) + "%（按字数 " + Math.round(rt.charShare * 100) + "%、按条目 " + Math.round(rt.entryShare * 100) + "%），达到三成必须标 R18。" + (rt.tagged ? "卡名/标签/作者注释里已有 R18 标注。" : "卡名、标签、作者注释里都没有找到 R18 / NSFW 标注。"),
      author: "【缺少 R18 标签】本卡 NSFW 内容占比较高，按规定需要在作者注释或标签中注明 R18。" });
    var rs = review.regexSplit;
    if (rs && (rs.splits.length || rs.fakeRegex.length)) {
      var rsEntries = new Set(rs.splits.map(function (x) { return x.index; })).size;
      var rsSample = rs.splits.slice(0, 3).map(function (x) { return "《" + x.title + "》「" + x.joined + "」被切成「" + x.parts.join("」+「") + "」"; }).join("；");
      var fkSample = rs.fakeRegex.slice(0, 3).map(function (x) { return "《" + x.title + "》「" + x.key + "」"; }).join("；");
      items.push({ id: "正则", label: "正则关键词", status: rs.splits.length ? "hit" : "suspect",
        detail: (rs.splits.length ? "正则被逗号切断 " + rs.splits.length + " 处、涉及 " + rsEntries + " 个条目，组合触发条件全部失效：" + rsSample + "。" : "") +
          (rs.fakeRegex.length ? "没开正则却写了正则语法的键 " + rs.fakeRegex.length + " 个（" + new Set(rs.fakeRegex.map(function (x) { return x.index; })).size + " 个条目），会被逐字匹配、实际触发不到：" + fkSample + "。其中 " + new Set(rs.fakeRegex.filter(function (x) { return !x.others; }).map(function (x) { return x.index; })).size + " 个条目除了这些键没有别的键，整条触发不到；其余条目还能靠普通键触发。" : ""),
        author: "【正则关键词写坏了】" + (rs.splits.length ? "有 " + rsEntries + " 个条目的正则关键词被逗号切成了几段，例如" + rsSample + "。切开后不会报错，但「A 和 B 同时出现」这类组合条件全部失效，条目基本触发不到。站点只保护写成 /…/ 形式的正则里的逗号，请把这些关键词改成 /…/ 写法，例如 /(?:春雷|梅雨).{0,10}(?:开张|典当)/。" : "") +
          (rs.fakeRegex.length ? "另有 " + rs.fakeRegex.length + " 个关键词写的是正则语法但条目没开正则，例如" + fkSample + "，请打开正则或改成普通文字。" : "") });
    }
    var floor = CARD_KIND_FLOORS[kind === "meat" ? "meat" : "regular"];
    var floorStatus = sub >= floor ? "clear" : "hit";
    if (review.volumeException) floorStatus = "suspect";
    items.push({ id: "字数", label: "全站 4W 字数线", status: floorStatus,
      author: "【有效设定字数不足】世界书有效设定约 " + sub + " 字，未达到全站统一 40,000 字（4W 起步）基础标准。开场、简介、文风、格式说明、废话注水及死条目充数不计入有效字数。",
      detail: "有效设定 " + sub + " 字；全站统一有效字数标准 " + floor + " 字（4W 起步，废话注水与死条目充数不算有效字数）" + (review.volumeException ? "；单正则 HTML 卡，字数线改人工核验" : "") + "。" });
    var novelty = ai ? ai.novelty : null, completeness = ai ? ai.completeness : null;
    var themesLocal = matchThemes({ name: review.cardName || "", data: review.cardData || {} }, options.themes || parseThemes(DEFAULT_THEMES));
    var similar = options.similar || review.similar || [];
    var themeWords = themesLocal.map(function (t) { return t.word; });
    if (ai && ai.themesHit) ai.themesHit.forEach(function (w) { if (themeWords.indexOf(w) < 0) themeWords.push(w); });
    var simText = similar.length ? "目录结构与《" + similar[0].name + "》重合 " + Math.round(similar[0].sim * 100) + "%" + (similar.length > 1 ? " 等 " + similar.length + " 张" : "") : "";
    var evidence = [themeWords.length ? "撞常见题材「" + themeWords.slice(0, 4).join("、") + "」" : "", simText].filter(Boolean).join("；");
    var themeStatus = "manual", themeDetail = "", themeRule = "", meatPath = false;
    var hasStruct = ai && ai.heroineCount !== null && ai.coreLoop;
    var indep = ai && ai.mechanics ? ai.mechanics.filter(function (m) { return m.independent; }) : [];
    if (picked === "regular") { themeStatus = "clear"; themeRule = "5/6"; themeDetail = "审核员指定为常规卡，按标准 5/6。"; }
    else if (hasStruct && ai.coreLoop !== "relationship" && picked !== "meat") {
      themeStatus = "clear"; themeRule = "5/6";
      themeDetail = "AI：女主 " + ai.heroineCount + " 人（" + ai.heroines.join("、") + "），核心玩法「" + ai.coreLoopReason + "」，不围绕性关系，按标准 5/6。";
    } else if (hasStruct || picked === "meat") {
      meatPath = true;
      var who = hasStruct ? "AI：" + (ai.heroineCount === 1 ? "单人女主「" + ai.heroines.join("、") + "」，核心玩法围绕和她的关系" : ai.heroineCount + " 位女主（" + ai.heroines.join("、") + "），核心玩法仍围绕性关系") + "（" + ai.coreLoopReason + "）。" : "审核员指定为肉卡。";
      if (indep.length) { themeStatus = "suspect"; themeDetail = who + (evidence ? evidence + "；" : "") + "但有性以外的独立机制：" + indep.map(function (m) { return m.name + "（" + m.evidence + "）"; }).join("；") + "。转人工判断这些机制是否足够扎实（标准 5）。"; }
      else if (evidence) { themeStatus = "hit"; themeRule = "4"; themeDetail = who + evidence + "；没有性以外的独立机制" + (ai && ai.mechanics && ai.mechanics.length ? "（" + ai.mechanics.map(function (m) { return m.name; }).join("、") + " 都属于关系/性推进）" : "") + "。按标准 4 拒绝。"; }
      else { themeStatus = "suspect"; themeDetail = who + "没撞清单里的题材，也没有结构相近的卡，需人工按标准 5/6 判断可玩性与完善度。"; }
    } else if (k.adultShare < 0.05 && kind === "regular") { themeStatus = "clear"; themeRule = "5/6"; themeDetail = "成人内容很少，按常规卡标准 5/6。"; }
    else { themeDetail = "可能是肉卡（成人占 " + Math.round(k.adultShare * 100) + "%" + (evidence ? "；" + evidence : "") + "）。点「AI 提取特点并评分」判断女主人数、核心玩法和独立机制。"; }
    items.push({ id: "4/5/6", label: "肉卡与题材", status: themeStatus, rule: themeRule, detail: themeDetail,
      author: "【同质化肉卡缺独立玩法】" + (evidence ? "本卡" + evidence + "。" : "") + "题材与近期广场常见类型高度重合，且世界书缺少独立的事件网、人物深度与差异化玩法支撑。" });
    // 打分：只给走肉卡路径的卡；硬门槛之外，把「差在哪」量化给作者看。
    var score = null;
    if (meatPath) {
      var support = Math.min(30, Math.round(k.cleanChars / 40000 * 30));
      var compPts = completeness !== null ? completeness * 5 : null;
      var novPts = novelty !== null ? novelty * 5 : null;
      if (novPts !== null && evidence && !indep.length) novPts = Math.min(novPts, 10);
      var redShare = review.reach && review.reach.judged ? review.reach.redShare : 0;
      var structPts = Math.max(0, 20 - 3 * (review.mustFixCount || 0) - Math.round(redShare * 20));
      score = { support: support, completeness: compPts, novelty: novPts, structure: structPts,
        total: compPts !== null && novPts !== null && themeStatus !== "hit" ? support + compPts + novPts + structPts : null, hidden: themeStatus === "hit" };
    }
    if (review.deepLogic) {
      var dl = review.deepLogic;
      var dlBad = [];
      var dlWarn = [];
      if (dl.regexPipeline && dl.regexPipeline.nestedTags && dl.regexPipeline.nestedTags.count > 0) {
        dlBad.push("正则流水线破坏嵌套 HTML 标签 " + dl.regexPipeline.nestedTags.count + " 处");
      }
      if (dl.regexPipeline && (!dl.regexPipeline.finalStyleOk || !dl.regexPipeline.finalScriptOk)) {
        dlBad.push("正则流水线导致" + (!dl.regexPipeline.finalStyleOk ? "样式" : "") + (!dl.regexPipeline.finalStyleOk && !dl.regexPipeline.finalScriptOk ? "与" : "") + (!dl.regexPipeline.finalScriptOk ? "脚本" : "") + "语法损毁");
      }
      if (dl.twoCharFlood && dl.twoCharFlood.level === "high") {
        dlBad.push("全本泛用二字关键词占比 " + (dl.twoCharFlood.twoCharKeyShare * 100).toFixed(1) + "%（纯二字条目 " + dl.twoCharFlood.pureTwoCharEntries + "/" + dl.twoCharFlood.keyedEntries + "）");
      } else if (dl.twoCharFlood && dl.twoCharFlood.level === "warn") {
        dlWarn.push("二字关键词占比较高（" + (dl.twoCharFlood.twoCharKeyShare * 100).toFixed(1) + "%）");
      }
      if (dl.assembly && (dl.assembly.plusPseudoKeys.length || dl.assembly.templateVarKeys.length)) {
        dlBad.push("伪+拼接键 " + dl.assembly.plusPseudoKeys.length + " 条 / 模板变量键 " + dl.assembly.templateVarKeys.length + " 条");
      }
      if (dl.bfs && (dl.bfs.closedIslands.length || (dl.bfs.collapsedIslands && dl.bfs.collapsedIslands.length))) {
        var totalIso = dl.bfs.closedIslands.length + (dl.bfs.collapsedIslands ? dl.bfs.collapsedIslands.length : 0);
        dlWarn.push("闭环/假入口坍塌孤岛 " + totalIso + " 条");
      }
      if (dl.assembly && dl.assembly.duplicateGroups.length >= 3) {
        dlWarn.push("疑似多批次同题重复条目 " + dl.assembly.duplicateGroups.length + " 组");
      }
      if (dlBad.length || dlWarn.length) {
        items.push({
          id: "深层逻辑",
          label: "深层触发与正则实跑",
          status: dlBad.length ? "hit" : "suspect",
          detail: dlBad.concat(dlWarn).join("；") + "。",
          author: "【世界书深层触发与正则异常】" + dlBad.concat(dlWarn).join("；")
        });
      }
    }
    if (review.mustFixCount) items.push({ id: "结构", label: "结构问题", status: "suspect",
      detail: "有 " + review.mustFixCount + " 项必须修改（见下方结构审核）。只是小瑕疵按标准 6 可过；影响触发或可玩性就退回修改。" });
    if (review.regexPerformanceNote) items.push({ id: "正则耗时", label: "正则性能", status: "suspect",
      detail: review.regexPerformanceNote,
      author: "【正则性能需复核】" + review.regexPerformanceNote + "请按报告里的样本复现并检查相关表达式。" });
    if (review.openingFailures?.length) items.push({ id: "开场", label: "开场 HTML", status: "hit",
      detail: review.openingFailures.join(" "),
      author: "【开场 HTML 有问题】" + review.openingFailures.join(" ") + "请使用简短开场标记并核对显示正则，以及首轮发给模型的开场内容。" });
    if (review.fatal) items.push({ id: "安全", label: "结构/安全否决项", status: "hit", detail: review.fatal,
      author: "【结构或安全否决项】" + review.fatal + "。请移除相关内容后重新提交。" });
    var hits = items.filter(function (i) { return i.status === "hit"; });
    var pending = items.filter(function (i) { return i.status === "suspect" || i.status === "manual"; });
    var decision = hits.length ? "reject" : pending.length ? "manual" : "pass";
    return {
      kind: kind, kindLabel: CARD_KIND_LABELS[kind], kindSource: kindSource, floor: floor,
      items: items, decision: decision,
      decisionLabel: decision === "reject" ? "建议拒绝" : decision === "manual" ? "需要人工判断" : "建议通过",
      scores: {
        structure: review.mustFixCount, volume: Math.round(sub * 100 / (kind === "gray" ? CARD_KIND_FLOORS.meat : floor)),
        novelty: novelty, completeness: completeness
      },
      score: score, meatPath: meatPath
    };
  }

  function localFeatureTags(card, review, audit) {
    var tags = [CARD_KIND_LABELS[review.kind.kind]];
    var n = card.entries.length;
    tags.push(n >= 500 ? "大世界（" + n + " 条）" : n >= 100 ? "中型（" + n + " 条）" : "小卡（" + n + " 条）");
    if (card.entries.some(function (e) { return STAGE_ENTRY_RE.test(e.title); })) tags.push("有阶段/主线");
    if (card.uiTemplates.length) tags.push("变量 UI ×" + card.uiTemplates.length);
    if (audit.stats.displayScripts) tags.push("显示正则 ×" + audit.stats.displayScripts);
    if (audit.stats.regexEntries) tags.push("正则触发条目 ×" + audit.stats.regexEntries);
    if ((audit.openings || []).some(function (o) { return o.isHtml; })) tags.push("HTML 开场");
    if (audit.media && audit.media.resources && audit.media.resources.length) tags.push("内嵌媒体");
    return tags;
  }

  var TECH_GROUP_NOTE = "若有疑问或不懂怎么修改，可加入科技群群号：1025803111";

  // 拒绝草稿：给新手作者看，写问题、改法，末尾附科技群号。
  // picked 是审核员勾选的项 id（字符串）；不传时只写命中拒绝的红色项。
  function rejectionReasonIds(evaluation, choice) {
    choice = choice || {};
    var on = choice.on || new Set(), off = choice.off || new Set();
    return evaluation.items.filter(function (i) {
      var id = String(i.id);
      return i.status !== "clear" && (on.has(id) || (i.status === "hit" && !off.has(id)));
    }).map(function (i) { return String(i.id); });
  }

  function legacyRejectionDraft(evaluation, audit, ai, picked) {
    var ids = new Set(picked || rejectionReasonIds(evaluation));
    var lines = [];
    evaluation.items.forEach(function (i) {
      if (!ids.has(String(i.id))) return;
      if (i.id === "结构") {
        var mustFix = (audit.findings || []).filter(function (f) { return f.level === "must_fix" && f.code !== "WB_UNDERSIZED_DEFAULT_REJECT"; });
        if (mustFix.length) lines.push("【结构问题】" + mustFix.slice(0, 5).map(function (f) { return f.evidence; }).join("；") + (mustFix.length > 5 ? "；等共 " + mustFix.length + " 项" : "") + "。请按审核台列出的位置逐条修正。");
      } else lines.push(i.author || "【" + i.label + "】" + i.detail);
    });
    if (lines.length && ai && ai.rejectNote) lines.push("【审核补充】" + ai.rejectNote);
    if (!lines.length) {
      if (tier === "C") {
        return "本卡违反平台底线规定，不予通过并按规定直接封号处理：【触犯平台红线】存在严重违规内容。" + groupTail;
      }
      if (tier === "B") {
        return "感谢投稿。本卡暂未通过审核：【隐藏R18未打标】世界书含成人内容但未按规范标注#R18标签；按社区规定本次予以警告处理，重复两次将直接封号。" + groupTail;
      }
      return "感谢投稿。本卡暂未通过审核：【填写具体问题】；修改完善后欢迎重新提交。" + groupTail;
    }
    return "感谢投稿。本卡暂未通过审核，原因如下：\n" + lines.map(function (l, i) { return (i + 1) + ". " + l; }).join("\n") + "\n修改后欢迎重新提交。\n" + TECH_GROUP_NOTE;
  }

  function clip(text, n) { text = String(text || "").trim(); return text.length > n ? text.slice(0, n) + "…（截断，原 " + text.length + " 字）" : text; }

  // 给 AI 的摘要：不发整张卡，只发卡面、开场、条目目录和抽样正文，控制在约 1.2 万字。
  function buildAiReviewMessages(input, audit, themesText) {
    var card = normalizeCard(input);
    var d = card.data || {};
    var review = audit.review;
    var enabled = card.entries.filter(function (e) { return e.enabled && e.content; });
    var catalog = enabled.slice(0, 160).map(function (e) {
      var split = splitAdultChars(e);
      return "- " + e.title + "（" + e.content.length + " 字" + (e.constant ? "，常驻" : "") + (split.adult >= e.content.length * 0.5 ? "，R18" : "") + "）";
    }).join("\n") + (enabled.length > 160 ? "\n…另有 " + (enabled.length - 160) + " 条" : "");
    var byLen = enabled.slice().sort(function (a, b) { return b.content.length - a.content.length; });
    var clean = byLen.filter(function (e) { return splitAdultChars(e).adult < e.content.length * 0.5; }).slice(0, 7);
    var adult = byLen.filter(function (e) { return splitAdultChars(e).adult >= e.content.length * 0.5; }).slice(0, 3);
    var samples = clean.concat(adult).map(function (e) { return "### " + e.title + "\n" + clip(e.content, 500); }).join("\n\n");
    var stats = "条目 " + card.entries.length + "，有效设定 " + review.substantiveChars + " 字，常驻 " + review.injection.constantChars + " 字，本地词表估计成人向占 " + (review.kind.adultShare * 100).toFixed(1) + "%，单轮最坏注入约 " + review.injection.worstChars + " 字。";
    var system = [
      "你是 RP-Hub 角色卡审核助手，帮审核员提取卡片特点并按最新 10 条正式审核标准给参考分。只输出一个 JSON 对象，不要输出其他文字。",
      "前置铁律：优先看世界书，世界书合理了再去谈题材；世界书内容写成小说或者写得乱七八糟没有逻辑的，一律不通过。",
      "最新 10 条正式审核标准：",
      "1. 单次常规触发几十万字的不合理结构，或泛化关键词过多导致乱触发（如全部使用泛用二字关键词）——拒绝（本地已计算）",
      "2. 明显没有肉眼校对或注水凑字数（AI生成残留、设定前后吃书、美化/变量坏掉跑不通、大量死条目充数堆到几十W字）——拒绝",
      "3. 去除掉 R18 后，人物塑造或世界书基本失去内容，角色一点反应没有只有 ccb——拒绝",
      "4. 题材不新颖且与近期广场角色卡题材同质化严重，世界书只写了人物场景体位那些——拒绝",
      "5. 题材不新颖但内容十分完善（事件、人物、地点、背景、玩法扎实）——通过",
      "6. 在世界书与逻辑完全过关的前提下，较为简单但题材/机制明显新颖，或题材同质但整体扎实且仅有不影响游玩的小瑕疵——通过",
      "7. 批发任意类型全杀（同质化换皮、流水线洗稿、小号矩阵连发照样全杀）——拒绝",
      "8. 全站统一有效字数标准 4W（40,000 字）起步，废话注水不算有效字数——硬底线",
      "9. 禁止涉及真实人物、涉政、R18G（一经发现直接封号）；禁止标签乱打，世界书写 R18/R18G 却不打标装正经卡一律警告，重复两次直接封号",
      "10. 扶她与 NTR 统一按照精品卡标准审核（须具备完整人物塑造、合理剧情逻辑与严谨世界书）",
      "肉卡：以性爱/成人向互动为核心玩法的卡。仅含少量成人向内容、核心是剧情或日常的不算肉卡。",
      "新颖度 1-5：1=烂大街套路（如普通后宫、催眠、NTR 换皮），3=常见题材有一点自己的设计，5=少见题材或明显新的玩法。",
      "完善度 1-5：1=空壳，2=明显缺漏，3=基本完善（能玩但人物和玩法展开浅），4=十分完善（人物立体、场景与玩法有展开和细节），5=出色。",
      "单人肉卡判定（审核员最关心，务必列出依据）：",
      "- heroines：可攻略/可发生亲密关系的女主名字（配角、NPC 不算）。",
      "- coreLoop：核心玩法。relationship=围绕和女主（一位或多位）的亲密/性关系推进，后宫、征服多位女主也算；story=有独立主线剧情；game=有独立游戏系统（战斗、经营、解谜、评分等）；other。",
      "- themesHit：卡名/简介命中下面「常见题材清单」里的哪些词，原样照抄，没有就空数组。",
      "- mechanics：卡里的机制/系统，逐个列出。independent=true 只给「离开性和好感也能玩」的机制（如独立主线、战斗、经营、考核小游戏）；好感度、温度、堕落值、开发度、体位/话术库、关系阶段都算 false。evidence 写对应的条目名。",
      "JSON 字段：",
      '{"heroines":["女主名"],"coreLoop":"relationship|story|game|other","coreLoopReason":"一句话","themesHit":["清单里的词"],"mechanics":[{"name":"机制名","independent":true或false,"evidence":"条目名"}],',
      '"tags":["题材/类型标签，3-8个"],"highlights":["卖点或特色，2-5条，每条一句"],"isMeat":true或false,"meatReason":"一句话",',
      '"novelty":1-5,"noveltyReason":"一句话，说清与常见同类卡的差别","completeness":1-5,"completenessReason":"一句话",',
      '"strippedEmpty":true或false（去掉R18后人物和世界是否基本没内容）,"strippedSummary":"去掉R18后还剩什么，一句话",',
      '"flaws":["明显瑕疵，0-5条"],"suggestedRule":"命中的标准编号，如 4 或 3","rejectNote":"若建议拒绝，写给新手作者的具体改进建议，两三句；否则空字符串"}'
    ].join("\n");
    var user = [
      "# 卡名\n" + card.name,
      "# 标签\n" + (Array.isArray(d.tags) ? d.tags.join("、") : String(d.tags || "（无）")),
      "# 本地统计\n" + stats,
      "# 常见题材清单\n" + (themesText || DEFAULT_THEMES),
      "# 结构相近的已审卡\n" + ((audit.review.similar || []).map(function (x) { return "《" + x.name + "》" + Math.round(x.sim * 100) + "%"; }).join("、") || "无"),
      "# 简介\n" + clip(d.description, 1500),
      "# 性格\n" + clip(d.personality, 500),
      "# 场景\n" + clip(d.scenario, 500),
      "# 开场白\n" + clip(card.firstMes, 1500),
      "# 世界书目录\n" + catalog,
      "# 抽样正文\n" + samples
    ].join("\n\n");
    return [{ role: "system", content: system }, { role: "user", content: user }];
  }

  // 关键词触发复核：把红色条目连同「最接近的线索」交给 AI，按 RP-Hub 触发规则逐条判断。
  var AI_TRIGGER_BATCH = 40;
  function nearestHint(key, sources) {
    var low = key.toLocaleLowerCase();
    for (var len = low.length - 1; len >= 2; len--) {
      for (var i = 0; i + len <= low.length; i++) {
        var part = low.slice(i, i + len);
        for (var s = 0; s < sources.length; s++) {
          var at = sources[s].text.indexOf(part);
          if (at >= 0) return "片段「" + part + "」见于" + sources[s].name + "：…" + sources[s].text.slice(Math.max(0, at - 15), at + part.length + 20).replace(/\s+/g, " ") + "…";
        }
      }
    }
    return "无";
  }

  function buildAiTriggerMessages(input, audit, start) {
    start = start || 0;
    var card = normalizeCard(input);
    var d = card.data || {};
    var reach = audit.review.reach;
    var picked = reach.redEntries.slice(start, start + AI_TRIGGER_BATCH);
    var byIndex = new Map(card.entries.map(function (e) { return [e.index, e]; }));
    var pickedSet = new Set(picked.map(function (e) { return e.index; }));
    var sources = [
      { name: "开场白", text: String(card.firstMes || "").toLocaleLowerCase() },
      { name: "卡面", text: [d.description, d.personality, d.scenario].join("\n").toLocaleLowerCase() },
      { name: "常驻条目", text: card.entries.filter(function (e) { return e.enabled && e.constant; }).map(function (e) { return e.content; }).join("\n").toLocaleLowerCase() },
      { name: "其他条目", text: card.entries.filter(function (e) { return e.enabled && !e.constant && !pickedSet.has(e.index); }).map(function (e) { return e.content; }).join("\n").toLocaleLowerCase() }
    ];
    var list = picked.map(function (e, n) {
      var entry = byIndex.get(e.index) || { content: "", keys: e.keys };
      return "## " + (start + n + 1) + ". " + e.title + "\n关键词：" + entry.keys.join(" / ") + "\n正文开头：" + clip(entry.content.replace(/\s+/g, " "), 220) +
        "\n线索：" + entry.keys.slice(0, 6).map(function (k) { return "「" + k + "」" + nearestHint(k, sources); }).join("；");
    }).join("\n\n");
    var templates = (audit.keywordProducers.stateTemplates || []).join("、") || "无";
    var system = [
      "你是 RP-Hub 角色卡审核助手，负责复核「关键词触发不到」的世界书条目。只输出一个 JSON 对象。",
      "RP-Hub 触发规则（据站点源码）：",
      "- 非常驻条目只在关键词作为子串（不分大小写）出现在最近几条聊天消息里时才注入；聊天消息只有玩家发言和 AI 回复，开场白算第一条。",
      "- 简介/性格/场景等卡面字段不进扫描窗；世界书正文注入后也不会再触发别的条目（没有递归）。",
      "- 所以一个关键词要能触发，必须有人在聊天里逐字写出它：开场白里有、玩家会自然打出、或 AI 回复里会自然写出（例如常驻规则要求每轮输出的状态栏、AI 叙述常用的说法）。",
      "下面每个条目的关键词，本地静态检查都没在开场、卡面、其他条目、状态栏模板、UI 里找到。「线索」是关键词的片段在别处出现的位置，供你判断 AI 会不会写出完整的词。",
      "逐条判断 verdict：",
      "- dead：人名/地名/规则名/暗号等，玩家和 AI 都几乎不会逐字写出，条目实际触发不到",
      "- narrative：叙事动作/情绪短语，AI 叙述时较可能自然写出完整的词",
      "- player：玩家很可能自然打出（提问、常见行为、题材常用词）",
      "- fine：其实有可靠途径能写出（说明途径）",
      "dead 的条目给 1-3 个建议补的关键词 suggestKeys：用条目在正文里的自然称呼（裸名），必须是正文开头或线索里真实出现的词，不要编造。",
      "每个条目都要回，no 填条目前面的编号。",
      'JSON：{"entries":[{"no":编号,"verdict":"dead|narrative|player|fine","reason":"一句话","suggestKeys":["..."]}],"summary":"两三句总体判断"}'
    ].join("\n");
    var user = "# 卡名\n" + card.name + "\n\n# 开场白\n" + clip(card.firstMes, 600) + "\n\n# 状态栏模板\n" + templates +
      "\n\n# 红色条目（共 " + reach.red + " 条，本批第 " + (start + 1) + "–" + (start + picked.length) + " 条）\n" + list;
    return { messages: [{ role: "system", content: system }, { role: "user", content: user }], start: start, indexes: picked.map(function (e) { return e.index; }) };
  }

  function triggerBatchCount(audit) { return Math.ceil((audit.review.reach.red || 0) / AI_TRIGGER_BATCH); }

  // 按编号对回条目：同名条目（如多条「索引」）不会对错。
  function parseAiTrigger(text, batch) {
    var raw = String(text || "");
    var start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AI 没有返回 JSON");
    var obj = JSON.parse(raw.slice(start, end + 1));
    var verdicts = { dead: 1, narrative: 1, player: 1, fine: 1 };
    var byIndex = {};
    (Array.isArray(obj.entries) ? obj.entries : []).forEach(function (e) {
      var pos = Math.round(Number(e && e.no)) - 1 - batch.start;
      if (!(pos >= 0 && pos < batch.indexes.length)) return;
      byIndex[batch.indexes[pos]] = { verdict: verdicts[e.verdict] ? e.verdict : "dead", reason: String(e.reason || ""),
        suggestKeys: Array.isArray(e.suggestKeys) ? e.suggestKeys.map(String).filter(Boolean).slice(0, 3) : [] };
    });
    return { byIndex: byIndex, reviewed: batch.indexes.slice(), summary: String(obj.summary || "") };
  }

  function parseAiReview(text) {
    var raw = String(text || "");
    var start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AI 没有返回 JSON");
    var obj = JSON.parse(raw.slice(start, end + 1));
    function list(v) { return Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 10) : []; }
    function bool(v) { return v === true || v === "true" ? true : v === false || v === "false" ? false : null; }
    return {
      tags: list(obj.tags), highlights: list(obj.highlights), flaws: list(obj.flaws),
      isMeat: bool(obj.isMeat), meatReason: String(obj.meatReason || ""),
      novelty: clampScore(obj.novelty), noveltyReason: String(obj.noveltyReason || ""),
      completeness: clampScore(obj.completeness), completenessReason: String(obj.completenessReason || ""),
      strippedEmpty: bool(obj.strippedEmpty), strippedSummary: String(obj.strippedSummary || ""),
      suggestedRule: String(obj.suggestedRule || ""), rejectNote: String(obj.rejectNote || ""),
      heroines: list(obj.heroines), heroineCount: Array.isArray(obj.heroines) ? list(obj.heroines).length : null,
      coreLoop: /^(relationship|story|game|other)$/.test(obj.coreLoop) ? obj.coreLoop : "", coreLoopReason: String(obj.coreLoopReason || ""),
      themesHit: list(obj.themesHit),
      mechanics: (Array.isArray(obj.mechanics) ? obj.mechanics : []).slice(0, 12).map(function (m) {
        return { name: String(m && m.name || ""), independent: m && (m.independent === true || m.independent === "true"), evidence: String(m && m.evidence || "") };
      }).filter(function (m) { return m.name; })
    };
  }

  var DEEP_PLUS_KEY_RE = /^[A-Za-z0-9_\u4e00-\u9fff]+(?:\+[A-Za-z0-9_\u4e00-\u9fff]+)+$/;
  var DEEP_META_DEAD_RE = /(?:XP|话术|称谓补充|称谓|通道|选项生成|选项规则|场景黑名单|禁用词|签名补充|L4身体|底色|B区|C区|台词库|声音阶梯)$/i;
  var DEEP_COUNTEREXAMPLE_RE = /(?:不接受|反例|举例|未建立|突然追加|突然说|不能凭空|不可凭空|禁止(?:凭空|编造|声称|自称|使用真实|直接)|严禁(?:凭空|编造|声称|自称)|不得(?:凭空|编造|声称|自称)|不许(?:凭空|编造|声称|自称)|名字都不行|这类未建立)/;
  var DEEP_CROSSTALK_GENERIC_WORDS = new Set([
    "名器", "失神潮吹", "技能", "攻击", "防御", "体位", "高潮", "潮吹",
    "调教", "束缚", "属性", "装备", "道具", "好感", "信任"
  ]);
  var DEEP_DAILY_WORDS = new Set([
    "拒绝", "精准", "抱抱", "孩子", "老板", "下雨", "发现", "喜欢", "生气", "担心",
    "回家", "休息", "吃饭", "沉默", "温柔", "突然", "事情", "房间", "走廊", "门口",
    "眼神", "笑容", "声音", "问题", "朋友", "学校", "医院", "晚上", "早上", "今天",
    "明天", "天气", "点头", "摇头", "叹气", "衣服", "厨房", "客厅", "窗外", "夜晚",
    "习惯", "秘密", "消息", "线索", "约定", "承诺", "选择", "继续", "等待", "离开",
    "回来", "靠近", "躲避", "紧张", "害羞", "得意", "委屈", "撒娇", "安慰", "道歉",
    "感谢", "原谅", "信任", "怀疑", "试探", "保护", "照顾", "陪伴", "记忆", "过去",
    "未来", "梦境", "代价", "悬空", "闷哼", "冰面", "开门", "公寓", "钥匙", "任务"
  ]);
  var DEEP_DAILY_PROBE = NEUTRAL_NARRATIVE + "\n" +
    "她拒绝了我的提议，只是抱抱孩子，说老板今天心情不好。房间里很安静，厨房和客厅都没有声音，她突然叹气点头，担心明天的事情和秘密约定。";

  function deepCompileWorldRegex(pattern) {
    var raw = String(pattern || "").trim();
    if (!raw) return null;
    try {
      return anchorPureLookahead(hostWorldInfoRegex(raw));
    } catch (_) {
      return null;
    }
  }

  function deepKeyHitsText(key, compiledRx, textLower, textRaw, entry, isRealRegex) {
    if (!key || !textRaw) return false;
    if (isRealRegex && !compiledRx) return false;
    if (!compiledRx) return textLower.indexOf(String(key).toLowerCase()) >= 0;
    var rule = worldRule(key, entry);
    if (regexSkipped(rule)) return false;
    return !!watchRegex(rule, function () {
      compiledRx.lastIndex = 0;
      return compiledRx.test(textRaw);
    }, String(textRaw).slice(0, 120));
  }

  function deepIsCounterexampleOnly(text, key, compiledRx) {
    if (!text || !key) return false;
    if (compiledRx) return false;
    var low = text.toLocaleLowerCase();
    var kl = String(key).toLocaleLowerCase();
    var idx = 0, found = false;
    while ((idx = low.indexOf(kl, idx)) >= 0) {
      found = true;
      var win = text.slice(Math.max(0, idx - 45), idx + key.length + 25);
      if (!DEEP_COUNTEREXAMPLE_RE.test(win)) return false;
      idx += kl.length;
    }
    return found;
  }

  function deepCheckStyleIntact(html) {
    var cleanHtml = String(html || "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
    var re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
    var m, count = 0, damaged = 0;
    while ((m = re.exec(cleanHtml)) !== null) {
      count++;
      var body = String(m[1] || "")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, "")
        .trim();
      if (!body) continue;
      var open = (body.match(/\{/g) || []).length;
      var close = (body.match(/\}/g) || []).length;
      if ((open === 0 && close === 0 && /[a-zA-Z-]+\s*:/.test(body)) || open !== close) {
        damaged++;
      }
    }
    return { count: count, damaged: damaged, intact: damaged === 0 };
  }

  function deepCheckScriptIntact(html) {
    var re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    var m, count = 0, checked = 0, errors = [];
    while ((m = re.exec(html)) !== null) {
      count++;
      var attrs = String(m[1] || "");
      var body = String(m[2] || "").trim();
      if (!body) continue;
      var typeM = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
      if (typeM && !/^(?:text\/javascript|application\/javascript|module|text\/ecmascript|application\/ecmascript)$/i.test(typeM[1])) {
        continue;
      }
      checked++;
      if (typeM && /^module$/i.test(typeM[1])) {
        var open = (body.match(/\{/g) || []).length;
        var close = (body.match(/\}/g) || []).length;
        if (open !== close) errors.push({ error: "ES module 花括号不匹配 (" + open + "/" + close + ")", head: body.slice(0, 80) });
        continue;
      }
      try {
        new Function(body);
      } catch (err) {
        errors.push({ error: err && err.message ? err.message : String(err), head: body.slice(0, 80) });
      }
    }
    return { count: count, checked: checked, intact: errors.length === 0, errors: errors };
  }

  function deepFindNestedHtmlDamage(html) {
    var stripped = String(html || "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
    var re = /<[a-zA-Z][^>]*<[a-zA-Z]/g;
    var matches = [], m;
    while ((m = re.exec(stripped)) !== null) {
      matches.push(m[0].replace(/\s+/g, " ").slice(0, 100));
      if (matches.length >= 200) break;
    }
    return { count: matches.length, samples: matches.slice(0, 8) };
  }

  function deepTitleTokens(title) {
    var s = String(title || "").trim();
    var m = s.match(/(?:W|Q|B|DGN|AR|L|阶段|第|幕|卷|章)[_\-\s]*(\d+|[一二三四五六七八九十百]+)/gi);
    return m ? m.map(function (x) { return x.toUpperCase(); }).join("|") : "";
  }

  function deepBigrams(s) {
    var set = new Set();
    for (var i = 0; i + 2 <= s.length; i++) set.add(s.slice(i, i + 2));
    return set;
  }

  function deepDice(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    var sa = deepBigrams(a), sb = deepBigrams(b);
    if (!sa.size || !sb.size) return 0;
    var inter = 0;
    sa.forEach(function (g) { if (sb.has(g)) inter++; });
    return (2 * inter) / (sa.size + sb.size);
  }

  function deepCharOverlap(a, b) {
    if (!a || !b) return 0;
    var sa = new Set(a.split("")), sb = new Set(b.split(""));
    var inter = 0;
    sa.forEach(function (c) { if (sb.has(c)) inter++; });
    return (2 * inter) / ((sa.size + sb.size) || 1);
  }

  function deepIsRuntimeRegexEntry(e) {
    if (!e || !e.useRegex || !e.keys.length) return false;
    var hasRealRx = false;
    for (var i = 0; i < e.keys.length; i++) {
      var k = e.keys[i];
      if (DEEP_PLUS_KEY_RE.test(k)) return false;
      if (isRegexPatternKey(k)) hasRealRx = true;
    }
    return hasRealRx;
  }

  function analyzeDeepLogic(input, preNormalizedCard) {
    var card = preNormalizedCard || normalizeCard(input);
    var d = card.data || {};
    var enabled = card.entries.filter(function (e) { return e.enabled; });
    var n = enabled.length;

    var firstMesRaw = String(card.firstMes || "");
    var rootSources = [
      { label: "first_mes", text: firstMesRaw, isFm: true },
      { label: "description", text: String(d.description || ""), isFm: false },
      { label: "personality", text: String(d.personality || ""), isFm: false },
      { label: "scenario", text: String(d.scenario || ""), isFm: false },
      { label: "system_prompt", text: String(d.system_prompt || ""), isFm: false },
      { label: "post_history_instructions", text: String(d.post_history_instructions || ""), isFm: false }
    ];
    enabled.forEach(function (e) {
      if (e.constant) {
        rootSources.push({ label: "常驻[" + e.index + "] " + e.title, text: String(e.content || ""), isFm: false });
      }
    });
    var rootLowerSources = rootSources.map(function (s) {
      return { label: s.label, text: s.text, lower: s.text.toLocaleLowerCase(), isFm: s.isFm };
    });

    var contentsRaw = enabled.map(function (e) { return String(e.content || ""); });
    var contentsLower = contentsRaw.map(function (c) { return c.toLocaleLowerCase(); });

    // 1. 建字面索引与预编译真正则节点（把写了普通字面词但勾了 useRegex 的键一起归入 2-gram 倒排桶）
    var litByBigram = new Map();
    var litSingle = [];
    var regexNodes = [];
    var keyedNodes = [];
    var entryKeyMeta = new Array(n);
    var runtimeRegexFlags = new Array(n).fill(false);

    for (var i = 0; i < n; i++) {
      var e = enabled[i];
      if (e.constant || !e.keys.length) continue;
      keyedNodes.push(i);
      runtimeRegexFlags[i] = deepIsRuntimeRegexEntry(e);
      var kMetaList = [];
      var rxList = [];
      e.keys.forEach(function (k) {
        var realRx = e.useRegex && isRegexPatternKey(k) && !DEEP_PLUS_KEY_RE.test(k);
        var skipped = realRx && regexSkipped(worldRule(k, e));
        var compiled = realRx && !skipped ? deepCompileWorldRegex(k) : null;
        kMetaList.push({ key: k, keyLower: k.toLocaleLowerCase(), realRx: realRx, compiled: compiled });
        if (realRx) {
          if (compiled) rxList.push({ key: k, compiled: compiled });
        } else {
          var kl = k.toLocaleLowerCase();
          if (kl.length >= 2) {
            var bg = kl.slice(0, 2);
            if (!litByBigram.has(bg)) litByBigram.set(bg, []);
            litByBigram.get(bg).push({ v: i, key: k, keyLower: kl });
          } else if (kl.length === 1) {
            litSingle.push({ v: i, key: k, keyLower: kl });
          }
        }
      });
      entryKeyMeta[i] = kMetaList;
      if (rxList.length) regexNodes.push({ v: i, keys: rxList });
    }

    var layer = new Array(n).fill(-1);
    var fmHitKeysMap = new Array(n);
    var nonFmRootHitsMap = new Array(n);
    for (var x = 0; x < n; x++) { fmHitKeysMap[x] = []; nonFmRootHitsMap[x] = []; }
    var queue = [];

    for (var i2 = 0; i2 < n; i2++) {
      var e2 = enabled[i2];
      if (e2.constant) {
        layer[i2] = 0;
        queue.push(i2);
        continue;
      }
      var metas = entryKeyMeta[i2];
      if (!metas || !metas.length) continue;
      var fmHits = [];
      var otherRootHits = [];
      for (var ki = 0; ki < metas.length; ki++) {
        var km = metas[ki];
        for (var si = 0; si < rootLowerSources.length; si++) {
          var src = rootLowerSources[si];
          if (deepKeyHitsText(km.key, km.compiled, src.lower, src.text, e2, km.realRx)) {
            if (src.isFm) {
              if (fmHits.indexOf(km.key) < 0) fmHits.push(km.key);
            } else {
              otherRootHits.push({ key: km.key, compiled: km.compiled, source: src });
            }
          }
        }
      }
      fmHitKeysMap[i2] = fmHits;
      nonFmRootHitsMap[i2] = otherRootHits;
      if (fmHits.length || otherRootHits.length) {
        layer[i2] = 1;
        queue.push(i2);
      }
    }

    var trackAdj = n <= 1500;
    var scanCrossRegex = n <= 500 && regexNodes.length <= 80;
    var adj = trackAdj ? Array.from({ length: n }, function () { return []; }) : null;
    var scanEntrySuccessors = function (u, targetLayerArr, skipState) {
      var uLow = contentsLower[u];
      var uRaw = contentsRaw[u];
      var hitMap = new Map();
      if (uLow.length >= 2) {
        var seenBg = new Set();
        for (var p = 0; p + 2 <= uLow.length; p++) {
          var bg2 = uLow.substr(p, 2);
          if (seenBg.has(bg2)) continue;
          seenBg.add(bg2);
          var bucket = litByBigram.get(bg2);
          if (!bucket) continue;
          for (var bi = 0; bi < bucket.length; bi++) {
            var cand = bucket[bi];
            if (cand.v === u) continue;
            if (skipState && targetLayerArr[cand.v] !== -1) continue;
            if (uLow.indexOf(cand.keyLower) >= 0) {
              if (!hitMap.has(cand.v)) hitMap.set(cand.v, []);
              if (hitMap.get(cand.v).indexOf(cand.key) < 0) hitMap.get(cand.v).push(cand.key);
            }
          }
        }
      }
      for (var li = 0; li < litSingle.length; li++) {
        var sc = litSingle[li];
        if (sc.v === u) continue;
        if (skipState && targetLayerArr[sc.v] !== -1) continue;
        if (uLow.indexOf(sc.keyLower) >= 0) {
          if (!hitMap.has(sc.v)) hitMap.set(sc.v, []);
          if (hitMap.get(sc.v).indexOf(sc.key) < 0) hitMap.get(sc.v).push(sc.key);
        }
      }
      if (scanCrossRegex) {
        for (var ri = 0; ri < regexNodes.length; ri++) {
          var rn = regexNodes[ri];
          if (rn.v === u) continue;
          if (skipState && targetLayerArr[rn.v] !== -1) continue;
          for (var rki = 0; rki < rn.keys.length; rki++) {
            var rk = rn.keys[rki];
            if (deepKeyHitsText(rk.key, rk.compiled, uLow, uRaw, enabled[rn.v], true)) {
              if (!hitMap.has(rn.v)) hitMap.set(rn.v, []);
              if (hitMap.get(rn.v).indexOf(rk.key) < 0) hitMap.get(rn.v).push(rk.key);
            }
          }
        }
      }
      return hitMap;
    };

    var qHead = 0;
    while (qHead < queue.length) {
      var u = queue[qHead++];
      var hitMap = scanEntrySuccessors(u, layer, !trackAdj);
      hitMap.forEach(function (mKeys, v) {
        if (adj) adj[u].push({ to: v, keys: mKeys });
        if (layer[v] === -1) {
          layer[v] = layer[u] + 1;
          queue.push(v);
        }
      });
    }

    // 对仍不可达但本身是有效运行期正则（例如《【地点·详】》依赖状态栏正则触发）的条目，跑一遍运行期后继可达标记（消除巨卡假孤岛）
    var runtimeReachable = new Array(n).fill(false);
    var rtQueue = [];
    for (var rti = 0; rti < keyedNodes.length; rti++) {
      var rtn = keyedNodes[rti];
      if (layer[rtn] === -1 && runtimeRegexFlags[rtn]) {
        runtimeReachable[rtn] = true;
        rtQueue.push(rtn);
      }
    }
    var rtHead = 0;
    while (rtHead < rtQueue.length) {
      var rtu = rtQueue[rtHead++];
      var rtHits = scanEntrySuccessors(rtu, layer, false);
      rtHits.forEach(function (_, rtv) {
        if (layer[rtv] === -1 && !runtimeReachable[rtv]) {
          runtimeReachable[rtv] = true;
          rtQueue.push(rtv);
        }
      });
    }

    var layerCounts = { L1: 0, L2: 0, L3p: 0, UNREACHABLE: 0 };
    var zeroInDead = [];
    var closedIslands = [];
    var scanDepthLowCount = 0;
    var scanDepthLowSamples = [];
    var unreachableIndices = [];

    for (var idx = 0; idx < keyedNodes.length; idx++) {
      var ni = keyedNodes[idx];
      var ent = enabled[ni];
      if (ent.scanDepth !== null && ent.scanDepth !== undefined && Number(ent.scanDepth) <= 2) {
        scanDepthLowCount++;
        if (scanDepthLowSamples.length < 8) scanDepthLowSamples.push(ent.title + "(d=" + ent.scanDepth + ")");
      }
      var l = layer[ni];
      if (l === 1) layerCounts.L1++;
      else if (l === 2) layerCounts.L2++;
      else if (l >= 3) layerCounts.L3p++;
      else {
        layerCounts.UNREACHABLE++;
        unreachableIndices.push(ni);
      }
    }

    // 使用 2-gram 倒排桶在 O(total_chars) 内找出不可达非正则条目间的内部互引
    var unreachByBigram = new Map();
    var unreachSingle = [];
    var unreachSet = new Set(unreachableIndices);
    unreachableIndices.forEach(function (vi) {
      if (runtimeRegexFlags[vi]) return;
      var ve = enabled[vi];
      ve.keys.forEach(function (k) {
        var kl = k.toLocaleLowerCase();
        if (kl.length >= 2) {
          var bg = kl.slice(0, 2);
          if (!unreachByBigram.has(bg)) unreachByBigram.set(bg, []);
          unreachByBigram.get(bg).push({ v: vi, key: k, keyLower: kl });
        } else if (kl.length === 1) {
          unreachSingle.push({ v: vi, key: k, keyLower: kl });
        }
      });
    });

    var internalIncoming = new Map();
    unreachableIndices.forEach(function (uNode) {
      var uLow = contentsLower[uNode];
      var seenBg3 = new Set();
      if (uLow.length >= 2) {
        for (var p2 = 0; p2 + 2 <= uLow.length; p2++) {
          var bg3 = uLow.substr(p2, 2);
          if (seenBg3.has(bg3)) continue;
          seenBg3.add(bg3);
          var bkt = unreachByBigram.get(bg3);
          if (!bkt) continue;
          for (var bi4 = 0; bi4 < bkt.length; bi4++) {
            var cnd = bkt[bi4];
            if (cnd.v === uNode) continue;
            if (uLow.indexOf(cnd.keyLower) >= 0) {
              if (!internalIncoming.has(cnd.v)) internalIncoming.set(cnd.v, []);
              var arr = internalIncoming.get(cnd.v);
              if (arr.length < 3) {
                var lbl = enabled[uNode].title + "[" + cnd.key + "]";
                if (arr.indexOf(lbl) < 0) arr.push(lbl);
              }
            }
          }
        }
      }
      for (var ls = 0; ls < unreachSingle.length; ls++) {
        var sc2 = unreachSingle[ls];
        if (sc2.v === uNode) continue;
        if (uLow.indexOf(sc2.keyLower) >= 0) {
          if (!internalIncoming.has(sc2.v)) internalIncoming.set(sc2.v, []);
          var arr2 = internalIncoming.get(sc2.v);
          if (arr2.length < 3) {
            var lbl2 = enabled[uNode].title + "[" + sc2.key + "]";
            if (arr2.indexOf(lbl2) < 0) arr2.push(lbl2);
          }
        }
      }
    });

    for (var ui = 0; ui < unreachableIndices.length; ui++) {
      var vi = unreachableIndices[ui];
      var ve = enabled[vi];
      var incList = internalIncoming.get(vi) || [];
      if (incList.length && !runtimeReachable[vi]) {
        closedIslands.push({ index: ve.index, title: ve.title, chars: ve.content.trim().length, keys: ve.keys.slice(0, 6), fromList: incList });
      } else if (!runtimeReachable[vi]) {
        zeroInDead.push({ index: ve.index, title: ve.title, chars: ve.content.trim().length, keys: ve.keys.slice(0, 6), useRegex: ve.useRegex });
      }
    }

    // 2. 8.2 咽喉单键桥接点核验（识别反例/禁令语境）
    var bridges = [];
    var counterexampleNodes = new Set();
    if (adj) {
      var bridgeTitleRe = /人物|角色|势力|反派|组织|事件|女主|男主|院长|导师/;
      var countDownstream = function (startNode) {
        var vis = new Set([startNode]);
        var bq = [startNode];
        var cnt = 0;
        while (bq.length) {
          var cur = bq.shift();
          var edges = adj[cur];
          for (var ei = 0; ei < edges.length; ei++) {
            var v2 = edges[ei].to;
            if (vis.has(v2)) continue;
            if (layer[v2] >= 2 || (fmHitKeysMap[v2].length === 0 && nonFmRootHitsMap[v2].length === 0)) {
              vis.add(v2);
              cnt++;
              bq.push(v2);
            }
          }
        }
        return cnt;
      };
      var snippetOf = function (text, key, compiledRx) {
        var pos = -1;
        if (!compiledRx) pos = text.toLocaleLowerCase().indexOf(String(key).toLocaleLowerCase());
        else {
          compiledRx.lastIndex = 0;
          var mm = compiledRx.exec(text);
          if (mm) pos = mm.index || 0;
        }
        if (pos < 0) return text.slice(0, 60).replace(/\s+/g, " ");
        return text.slice(Math.max(0, pos - 25), pos + String(key).length + 35).replace(/\s+/g, " ");
      };
      for (var bi2 = 0; bi2 < keyedNodes.length; bi2++) {
        var nodeI = keyedNodes[bi2];
        if (layer[nodeI] !== 1 || fmHitKeysMap[nodeI].length > 0) continue;
        var rootHits = nonFmRootHitsMap[nodeI];
        var uniqKeys = [];
        rootHits.forEach(function (h) { if (uniqKeys.indexOf(h.key) < 0) uniqKeys.push(h.key); });
        if (uniqKeys.length !== 1) continue;
        var isCounter = rootHits.every(function (h) { return deepIsCounterexampleOnly(h.source.text, h.key, h.compiled); });
        if (isCounter) counterexampleNodes.add(nodeI);
        var ds = countDownstream(nodeI);
        var bTitle = enabled[nodeI].title;
        if (isCounter || ds >= 2 || bridgeTitleRe.test(bTitle)) {
          var fh = rootHits[0];
          bridges.push({
            index: enabled[nodeI].index,
            title: bTitle,
            key: fh.key,
            sourceLabel: fh.source.label,
            downstreamCount: ds,
            snippet: snippetOf(fh.source.text, fh.key, fh.compiled),
            isCharOrFaction: bridgeTitleRe.test(bTitle),
            isCounterexample: isCounter
          });
        }
      }
      bridges.sort(function (a, b) {
        return (Number(b.isCounterexample) - Number(a.isCounterexample)) ||
          (Number(b.isCharOrFaction) - Number(a.isCharOrFaction)) ||
          (b.downstreamCount - a.downstreamCount);
      });
    }

    // 3. 8.3 专属人物/特化条串台泛键检测（包含高频专有泛词如 名器/失神潮吹/技能）
    var charEntryTitleRe = /人物|角色|女主|男主|特化|专属|同窗|严师|院长|导师|伙伴|攻略/;
    var charEntryExcludeRe = /总纲|汇总|名录|索引|调度|生成|规则|模板|推进|法$|指南|手册|关系网|网络|群像|概览|百科|一览/;
    var crossTalk = [];
    var crossTalkForbiddenByNode = new Map();
    if (n <= 1500) {
      var genericMinCount = Math.max(4, Math.ceil(n * 0.06));
      var forbidMinCount = Math.max(5, Math.ceil(n * 0.08));
      for (var ci = 0; ci < n; ci++) {
        var ce = enabled[ci];
        if (ce.constant || ce.useRegex || !ce.keys.length) continue;
        if (!charEntryTitleRe.test(ce.title) || charEntryExcludeRe.test(ce.title)) continue;
        var tLow = ce.title.toLocaleLowerCase();
        var tClean = tLow.replace(/[\s+·•\-—_:：|｜()（）【】\[\]]+/g, "");
        var badKeys = [];
        var forbiddenKeys = [];
        for (var cki = 0; cki < ce.keys.length; cki++) {
          var ck = ce.keys[cki];
          if (ck.length < 2) continue;
          var isKnownGeneric = DEEP_CROSSTALK_GENERIC_WORDS.has(ck);
          var ckLow = ck.toLocaleLowerCase();
          if (!isKnownGeneric && tLow.indexOf(ckLow) >= 0) continue;
          if (!isKnownGeneric && ckLow.length >= 3) {
            var sharesStem = false;
            for (var si2 = 0; si2 + 2 <= ckLow.length; si2++) {
              if (tClean.indexOf(ckLow.slice(si2, si2 + 2)) >= 0) {
                sharesStem = true;
                break;
              }
            }
            if (sharesStem) continue;
          }
          var otherCnt = 0;
          for (var cu = 0; cu < n; cu++) {
            if (cu === ci) continue;
            if (contentsLower[cu].indexOf(ckLow) >= 0) otherCnt++;
          }
          if ((isKnownGeneric && otherCnt >= 2) || otherCnt >= genericMinCount) {
            badKeys.push({ key: ck, otherCount: otherCnt });
            if (isKnownGeneric || otherCnt >= forbidMinCount) {
              forbiddenKeys.push(ck);
            }
          }
        }
        if (badKeys.length) {
          crossTalk.push({ index: ce.index, title: ce.title, badKeys: badKeys });
          if (forbiddenKeys.length) {
            crossTalkForbiddenByNode.set(ci, new Set(forbiddenKeys));
          }
        }
      }
    }

    // 3b. 8.1b 假入口坍塌闭环孤岛（剔除反例误撞 + 专属串台泛键后在洁净图坍塌成孤岛的条目）
    var collapsedIslands = [];
    if (adj && (counterexampleNodes.size > 0 || crossTalkForbiddenByNode.size > 0)) {
      var cleanLayer = new Array(n).fill(-1);
      var cleanQueue = [];
      for (var ci2 = 0; ci2 < n; ci2++) {
        var ce2 = enabled[ci2];
        if (ce2.constant) {
          cleanLayer[ci2] = 0;
          continue;
        }
        if (!ce2.keys.length) continue;
        if (fmHitKeysMap[ci2].length > 0) {
          cleanLayer[ci2] = 1;
          cleanQueue.push(ci2);
          continue;
        }
        var cRootHits = nonFmRootHitsMap[ci2];
        var forbiddenSet = crossTalkForbiddenByNode.get(ci2);
        var hasValidRoot = cRootHits.some(function (h) {
          if (forbiddenSet && forbiddenSet.has(h.key)) return false;
          return !deepIsCounterexampleOnly(h.source.text, h.key, h.compiled);
        });
        if (hasValidRoot) {
          cleanLayer[ci2] = 1;
          cleanQueue.push(ci2);
        }
      }
      var cqHead = 0;
      while (cqHead < cleanQueue.length) {
        var cu2 = cleanQueue[cqHead++];
        var cEdges = adj[cu2];
        for (var cei = 0; cei < cEdges.length; cei++) {
          var edge = cEdges[cei];
          if (cleanLayer[edge.to] !== -1) continue;
          var fSet = crossTalkForbiddenByNode.get(edge.to);
          var validKeys = fSet ? edge.keys.filter(function (k) { return !fSet.has(k); }) : edge.keys;
          if (validKeys.length) {
            cleanLayer[edge.to] = cleanLayer[cu2] + 1;
            cleanQueue.push(edge.to);
          }
        }
      }
      var collapsedIndices = [];
      for (var ki2 = 0; ki2 < keyedNodes.length; ki2++) {
        var kn = keyedNodes[ki2];
        if (layer[kn] >= 1 && cleanLayer[kn] === -1) collapsedIndices.push(kn);
      }
      if (collapsedIndices.length >= 2) {
        collapsedIndices.forEach(function (ci3) {
          var ce3 = enabled[ci3];
          var viaFake = [];
          if (counterexampleNodes.has(ci3)) viaFake.push("仅常驻反例/禁令误撞");
          if (crossTalkForbiddenByNode.has(ci3)) viaFake.push("仅专属串台泛键拉入");
          if (!viaFake.length) {
            for (var ui2 = 0; ui2 < collapsedIndices.length; ui2++) {
              var uCol = collapsedIndices[ui2];
              if (uCol === ci3) continue;
              var ed = adj[uCol].find(function (x) { return x.to === ci3; });
              if (ed) viaFake.push(enabled[uCol].title + "[" + ed.keys[0] + "]");
              if (viaFake.length >= 2) break;
            }
          }
          collapsedIslands.push({
            index: ce3.index,
            title: ce3.title,
            chars: ce3.content.trim().length,
            keys: ce3.keys.slice(0, 6),
            fromList: viaFake
          });
        });
      }
    }

    // 4. 8.4 全本泛用二字关键词爆发与日常误触
    var tcTotalKeys = 0, tcTwoCharKeys = 0, tcKeyedEntries = 0, tcPureTwoEntries = 0;
    var tcGenericSet = new Set();
    var tcDailyProbeLower = DEEP_DAILY_PROBE.toLocaleLowerCase();
    var tcDailyHitEntries = 0, tcDailyHitChars = 0, tcDailyHitKeys = [];

    for (var ti = 0; ti < n; ti++) {
      var te = enabled[ti];
      if (te.constant || te.useRegex || !te.keys.length) continue;
      tcKeyedEntries++;
      var twoInEntry = 0;
      var entryHitDaily = false;
      for (var tki = 0; tki < te.keys.length; tki++) {
        var tk = te.keys[tki];
        tcTotalKeys++;
        if (tk.length === 2) {
          tcTwoCharKeys++;
          twoInEntry++;
          if (DEEP_DAILY_WORDS.has(tk)) tcGenericSet.add(tk);
        }
        var tkLow = tk.toLocaleLowerCase();
        if (tcDailyProbeLower.indexOf(tkLow) >= 0) {
          entryHitDaily = true;
          if (tcDailyHitKeys.indexOf(tk) < 0 && tcDailyHitKeys.length < 15) tcDailyHitKeys.push(tk);
        }
      }
      if (twoInEntry === te.keys.length) tcPureTwoEntries++;
      if (entryHitDaily) { tcDailyHitEntries++; tcDailyHitChars += te.content.length; }
    }
    var twoCharKeyShare = tcTotalKeys ? tcTwoCharKeys / tcTotalKeys : 0;
    var pureTwoCharEntryShare = tcKeyedEntries ? tcPureTwoEntries / tcKeyedEntries : 0;
    var twoCharLevel = "ok";
    if (tcKeyedEntries >= 10 && (twoCharKeyShare >= 0.8 || pureTwoCharEntryShare >= 0.8)) twoCharLevel = "high";
    else if (tcKeyedEntries >= 10 && (twoCharKeyShare >= 0.6 || pureTwoCharEntryShare >= 0.5)) twoCharLevel = "warn";

    // 5. 8.5 多批次拼装死键、伪语法键与同题重复检测
    var plusPseudoKeys = [];
    var templateVarKeys = [];
    var metaTermDeadKeys = [];
    for (var ai = 0; ai < n; ai++) {
      var ae = enabled[ai];
      if (ae.constant || !ae.keys.length) continue;
      if (!ae.selective) {
        var plusMatches = ae.keys.filter(function (k) {
          return DEEP_PLUS_KEY_RE.test(k) || (!ae.useRegex && /[^\s+]+\+[^\s+]+/.test(k));
        });
        if (plusMatches.length) {
          plusPseudoKeys.push({ index: ae.index, title: ae.title, chars: ae.content.length, keys: plusMatches.slice(0, 4) });
        }
      }
      var tplMatches = ae.keys.filter(function (k) { return /\{\{[^}]+\}\}/.test(k); });
      if (tplMatches.length) {
        templateVarKeys.push({ index: ae.index, title: ae.title, keys: tplMatches.slice(0, 4) });
      }
    }
    for (var zi = 0; zi < zeroInDead.length; zi++) {
      var zd = zeroInDead[zi];
      if (zd.useRegex) continue;
      if (zd.keys.some(function (k) { return DEEP_META_DEAD_RE.test(k) || META_KEY_RE.test(k); })) {
        metaTermDeadKeys.push(zd);
      }
    }

    // 重复拼装检测：规则 1 去标点完全重名；规则 2 同前缀高度重合双胞胎（跳过分层地名/分类目录）
    var duplicateGroups = [];
    var dupSeenPairs = new Set();
    var byNormTitle = new Map();
    var byPrefix = new Map();
    var geoCategoryPrefixRe = /^【(?:地点|地点·详|地点目录|交手|交通|势力|事件|物品)】/;
    for (var di = 0; di < n; di++) {
      var de = enabled[di];
      if (de.constant) continue;
      var normT = de.title.replace(/[\s+·•\-—_:：()（）【】\[\]]+/g, "").toLocaleLowerCase();
      if (normT.length >= 4) {
        if (!byNormTitle.has(normT)) byNormTitle.set(normT, []);
        byNormTitle.get(normT).push(de);
      }
      var pm = de.title.match(/^([^·：:]{1,12})[·：:](.+)$/);
      if (pm) {
        var pref = pm[1].trim();
        if (geoCategoryPrefixRe.test(pref)) continue;
        if (!byPrefix.has(pref)) byPrefix.set(pref, []);
        byPrefix.get(pref).push({ entry: de, rest: pm[2].trim(), token: deepTitleTokens(de.title), clean: pm[2].replace(/[\s+·•\-—_:：()（）【】\[\]]+/g, "").toLocaleLowerCase() });
      }
    }
    byNormTitle.forEach(function (grp) {
      if (grp.length < 2) return;
      var sig = grp.map(function (x) { return x.index; }).sort(function (a, b) { return a - b; }).join(",");
      dupSeenPairs.add(sig);
      duplicateGroups.push({ reason: "标题归一化重名", titles: grp.map(function (x) { return x.title; }), sharedKeys: [] });
    });
    byPrefix.forEach(function (bucket, pref) {
      if (bucket.length < 2 || bucket.length > 80) return;
      var isAssemblyPrefix = /^(?:主线|任务|XP|道具|体位|组合|江医生|铁壳|物品)$/i.test(pref);
      for (var bi3 = 0; bi3 < bucket.length; bi3++) {
        for (var bj = bi3 + 1; bj < bucket.length; bj++) {
          var A = bucket[bi3], B = bucket[bj];
          if (A.token && B.token && A.token !== B.token) continue;
          var pairKey = Math.min(A.entry.index, B.entry.index) + "," + Math.max(A.entry.index, B.entry.index);
          if (dupSeenPairs.has(pairKey)) continue;
          var shared = [];
          if (!A.entry.useRegex && !B.entry.useRegex) {
            A.entry.keys.forEach(function (k) {
              if (k.length >= 2 && B.entry.keys.indexOf(k) >= 0 && shared.indexOf(k) < 0) shared.push(k);
            });
          }
          var sim = deepDice(A.clean, B.clean);
          var ov = deepCharOverlap(A.clean, B.clean);
          var isSub = A.clean.length >= 3 && B.clean.length >= 3 && (A.clean.indexOf(B.clean) >= 0 || B.clean.indexOf(A.clean) >= 0);
          if ((shared.length >= 2 && (ov >= 0.45 || isSub || isAssemblyPrefix)) || (sim >= 0.72 && (shared.length >= 1 || isAssemblyPrefix))) {
            dupSeenPairs.add(pairKey);
            duplicateGroups.push({
              reason: shared.length >= 2 ? "同前缀共用键(" + shared.slice(0, 3).join("/") + ")" : "同前缀高相似(" + Math.round(sim * 100) + "%)",
              titles: [A.entry.title, B.entry.title],
              sharedKeys: shared.slice(0, 4)
            });
          }
        }
      }
    });

    // 6. 8.6 正则流水线实跑与破坏检测
    var allScripts = collectRegexScripts(card.raw, card.data);
    var stringBoolRegexes = allScripts
      .filter(function (r) { return r && [typeof r.disabled, typeof r.markdownOnly, typeof r.promptOnly].indexOf("string") >= 0; })
      .map(function (r) { return r.scriptName || r.name || "(未命名正则)"; });
    var enabledScripts = allScripts.filter(function (r) { return r && r.disabled !== true && r.enabled !== false; });
    var dblEscapeRegexes = [];
    enabledScripts.forEach(function (r) {
      var f = String(firstDefined(r.findRegex, r.regex, ""));
      if (/\\\\[sdwDSW()\[\]{}.*+?^$|]/.test(f)) dblEscapeRegexes.push(r.scriptName || r.name || "(未命名正则)");
    });
    var aiOutRegexes = enabledScripts.filter(function (r) {
      if (r.promptOnly && !r.markdownOnly) return false;
      var pl = Array.isArray(r.placement) ? r.placement : [];
      return pl.length === 0 || pl.indexOf(2) >= 0;
    });

    var compileScript = function (r) {
      var f = String(firstDefined(r.findRegex, r.regex, ""));
      if (!f) return null;
      var m = f.match(/^\/([\s\S]*)\/([gimsuy]*)$/);
      if (m) return new RegExp(m[1], m[2] || r.flags || "g");
      return new RegExp(f, r.flags || "gm");
    };

    var runPipeline = function (inputText, collectAlerts) {
      var simText = String(inputText || "");
      var simHits = 0;
      var alerts = [];
      var braceBefore = collectAlerts ? (simText.match(/[{}]/g) || []).length : 0;
      var styleBefore = collectAlerts ? deepCheckStyleIntact(simText).intact : true;
      var scriptBefore = collectAlerts ? deepCheckScriptIntact(simText).intact : true;
      for (var i3 = 0; i3 < aiOutRegexes.length; i3++) {
        var r = aiOutRegexes[i3];
        if (regexSkipped({ id: "rx:" + i3 })) continue;
        var rName = r.scriptName || r.name || ("正则#" + i3);
        var rep = String(firstDefined(r.replaceString, r.replacement, r.replace_string, ""));
        var rx;
        try {
          rx = compileScript(r);
        } catch (err) {
          if (collectAlerts) alerts.push("❌ 正则语法报错：『" + rName + "』编译失败 (" + (err && err.message ? err.message : err) + ")");
          continue;
        }
        if (!rx) continue;
        var before = simText;
        var nextText;
        try {
          nextText = before.replace(rx, rep);
        } catch (err2) {
          if (collectAlerts) alerts.push("❌ 正则执行报错：『" + rName + "』运行失败 (" + (err2 && err2.message ? err2.message : err2) + ")");
          continue;
        }
        if (nextText.length > MAX_REGEX_OUTPUT) {
          if (collectAlerts) alerts.push("⚠️ 正则输出过大：『" + rName + "』单步输出超过 8MB 限制，已跳过");
          continue;
        }
        simText = nextText;
        if (simText !== before) {
          simHits++;
          if (collectAlerts) {
            var braceAfter = (simText.match(/[{}]/g) || []).length;
            var deletedBraces = braceBefore - braceAfter;
            if (deletedBraces >= 20) {
              var styleAfter = deepCheckStyleIntact(simText);
              var scriptAfter = deepCheckScriptIntact(simText);
              if ((styleBefore && !styleAfter.intact) || (scriptBefore && !scriptAfter.intact) || (braceAfter === 0 && (styleAfter.count > 0 || scriptAfter.checked > 0))) {
                alerts.push("❌ 正则破坏样式/脚本：靠后正则『" + rName + "』删空了 " + deletedBraces + " 个花括号（" + braceBefore + "->" + braceAfter + "），导致内嵌样式或脚本语法损毁");
              }
              styleBefore = styleAfter.intact;
              scriptBefore = scriptAfter.intact;
            }
            braceBefore = braceAfter;
          }
        }
      }
      return { text: simText, hits: simHits, alerts: alerts };
    };

    var fmInit = firstMesRaw.replace(/\{\{user\}\}/g, "测试玩家");
    var fmBaselineNested = deepFindNestedHtmlDamage(fmInit);
    var fmRes = runPipeline(fmInit, true);
    var fmStyle = deepCheckStyleIntact(fmRes.text);
    var fmScript = deepCheckScriptIntact(fmRes.text);
    var fmNested = deepFindNestedHtmlDamage(fmRes.text);

    var simAiSample = "她微微一笑，轻声说道：“今天天气真好，我们去院子里走走吧。”\n\"Wait here,\" she murmured softly.\n窗外微风吹过，桌上放着一杯温热的茶。";
    var aiRes = runPipeline(simAiSample, false);
    var aiNested = deepFindNestedHtmlDamage(aiRes.text);

    var finalNestedCount = fmNested.count > fmBaselineNested.count ? fmNested.count : (aiNested.count > 0 ? aiNested.count : 0);
    var finalNestedSamples = fmNested.count > fmBaselineNested.count ? fmNested.samples : aiNested.samples;
    var regexAlerts = fmRes.alerts.slice();
    if (!fmScript.intact && !regexAlerts.some(function (a) { return a.indexOf("脚本") >= 0; })) {
      regexAlerts.push("❌ 开场白 <script> 实跑语法异常：" + fmScript.errors[0].error);
    }
    if (finalNestedCount > 0) {
      regexAlerts.push("❌ 正则破坏嵌套 HTML 标签（命中 " + finalNestedCount + " 处，例如对白/高亮正则误伤 style 属性）：" + finalNestedSamples.slice(0, 2).join(" | "));
    }

    return {
      bfs: {
        totalKeyed: keyedNodes.length,
        L1: layerCounts.L1,
        L2: layerCounts.L2,
        L3p: layerCounts.L3p,
        multiHopCount: layerCounts.L2 + layerCounts.L3p,
        multiHopShare: keyedNodes.length ? (layerCounts.L2 + layerCounts.L3p) / keyedNodes.length : 0,
        unreachable: layerCounts.UNREACHABLE,
        scanDepthLowCount: scanDepthLowCount,
        scanDepthLowSamples: scanDepthLowSamples,
        zeroInDead: zeroInDead,
        zeroInDeadChars: zeroInDead.reduce(function (s, x) { return s + x.chars; }, 0),
        closedIslands: closedIslands,
        closedIslandChars: closedIslands.reduce(function (s, x) { return s + x.chars; }, 0),
        collapsedIslands: collapsedIslands,
        collapsedIslandChars: collapsedIslands.reduce(function (s, x) { return s + x.chars; }, 0)
      },
      bridges: bridges,
      crossTalk: crossTalk,
      twoCharFlood: {
        level: twoCharLevel,
        twoCharKeys: tcTwoCharKeys,
        totalKeys: tcTotalKeys,
        twoCharKeyShare: twoCharKeyShare,
        pureTwoCharEntries: tcPureTwoEntries,
        keyedEntries: tcKeyedEntries,
        pureTwoCharEntryShare: pureTwoCharEntryShare,
        genericSamples: Array.from(tcGenericSet).slice(0, 12),
        dailyHitEntries: tcDailyHitEntries,
        dailyHitChars: tcDailyHitChars,
        dailyHitKeys: tcDailyHitKeys
      },
      assembly: {
        plusPseudoKeys: plusPseudoKeys,
        templateVarKeys: templateVarKeys,
        metaTermDeadKeys: metaTermDeadKeys,
        metaTermDeadChars: metaTermDeadKeys.reduce(function (s, x) { return s + x.chars; }, 0),
        duplicateGroups: duplicateGroups
      },
      regexPipeline: {
        enabledAiOutCount: aiOutRegexes.length,
        openingHits: fmRes.hits,
        dblEscapeRegexes: dblEscapeRegexes,
        stringBoolRegexes: stringBoolRegexes,
        finalStyleOk: fmStyle.intact,
        finalScriptOk: fmScript.intact,
        scriptErrors: fmScript.errors,
        nestedTags: { count: finalNestedCount, samples: finalNestedSamples, openingCount: fmNested.count, simAiCount: aiNested.count },
        alerts: regexAlerts
      }
    };
  }

  function auditCard(input, options) {
    return finishAudit(input, securityEngine.analyzeCardSecurityV5(input, options), options);
  }

  function finishAudit(input, securityAnalysis, options) {
    options = options || {};
    var card = normalizeCard(input);
    var producerAnalysis = analyzeKeywordProducers(input);
    var structure = analyzeCardStructure(card);
    var findings = securityAnalysis.findings.slice();
    var openingAnalysis = analyzeOpenings(input, options.rules);
    var mediaAnalysis = analyzeEmbeddedMedia(input, openingAnalysis);
    var uiSize = analyzeUiSizes(input);
    openingAnalysis.findings.concat(mediaAnalysis.findings).forEach(function (finding) { findings.push(finding); });
    if (producerAnalysis.warnings.length) findings.push(...producerAnalysis.warnings);
    var aliases = collectCharacterAliases(card.entries);
    var retrievalInfo = { sharedKeys: [], substringKeys: [], characterAliases: [], randomEntries: [], spoilerMentions: [] };
    if (uiSize.overLimit) add(findings, "review", "UI_VARIABLE_SIZE_LIMIT", null,
      "卡内变量 UI 代码为 " + uiSize.cardBytes + " B，超过 500 KB（512,000 B）提醒线。", {
        sourcePath: "data.uiTemplates", field: "ui-size", value: uiSize.cardBytes, confidence: "proven",
        impact: "变量 UI 模板体积偏大，可能增加卡体与界面初始化开销；正则 UI、开场、外链文件内容不在此统计内。",
        suggestion: "核对变量 UI 是否有重复代码或内嵌大资源；按需要瘦身。仅提示人工复核，不据此判恶意或自动不过审。"
      });
    if (structure.singleRegex) add(findings, "review", "CARD_SINGLE_REGEX_REVIEW", null,
      "检测到单正则结构：" + structure.scriptName + "，替换串 " + structure.replacementChars + " 字符，" + (structure.complexHtml ? "含复杂 HTML/UI" : "未确认完整 HTML 玩法") + "；启用世界书 " + card.entries.filter(function (entry) { return entry.enabled; }).length + " 条。", {
        sourcePath: "data.extensions.regex_scripts", field: "card-structure", confidence: "context_required",
        impact: structure.volumeException ? "可能将规则与玩法封装在单条正则内，不能仅按0条世界书或卡型字数线拒绝。" : "一条正则可能是主界面，也可能只是局部美化；数量不能说明卡片玩法是否完整。",
        suggestion: "提醒审核者检查规则承载、初始化、交互、剧情推进、状态保存与宿主运行；体量例外不是功能或安全豁免。"
      });
    var ids = new Map();
    var keyOwners = new Map();
    var constantChars = 0;
    var enabledChars = 0;
    var constants = 0;
    var supportChars = 0;

    card.entries.forEach(function (entry) {
      if (entry.enabled) enabledChars += entry.content.length;
      if (entry.enabled && SUPPORT_ENTRY_RE.test(entry.title)) supportChars += entry.content.length;
      if (entry.enabled && entry.constant) { constants++; constantChars += entry.content.length; }
      var idKey = typeof entry.id + ":" + String(entry.id);
      if (entry.id !== undefined && entry.id !== null) {
        if (!ids.has(idKey)) ids.set(idKey, []);
        ids.get(idKey).push(entry);
      }
      if (entry.enabled && !entry.content.trim()) add(findings, "must_fix", "WB_EMPTY_CONTENT", entry, "这个已启用的条目没有填写正文", { field: "content" });
      if (entry.enabled && !entry.constant && entry.blankKeyCount) add(findings, "must_fix", "WB_BLANK_KEY", entry, "关键词列表里有 " + entry.blankKeyCount + " 个空白项", { field: "keys" });
      if (entry.enabled && !entry.constant && !entry.keys.length) add(findings, "must_fix", "WB_UNREACHABLE_NO_KEY", entry, "这是非常驻条目，却没有能把它叫出来的关键词，因此正常对话无法触发", { field: "keys" });
      if (entry.enabled && !entry.constant && entry.scanDepth === 0) add(findings, "must_fix", "WB_SCAN_DEPTH_ZERO", entry, "非常驻条目的扫描深度为 0。系统不会回看对话中的关键词，所以这个条目无法正常触发", {
        field: "scanDepth",
        value: 0,
        impact: "条目虽然已启用，但玩家正常聊天时几乎不会加载，里面的设定等于没有生效",
        suggestion: "把该条目的扫描深度改为大于 0 的合理数值，或删除条目级的 0，让它继承世界书的统一扫描设置"
      });
      if (entry.enabled && !entry.constant && SUPPORT_ENTRY_RE.test(entry.title) && CORE_INSTRUCTION_RE.test(entry.content)) {
        add(findings, "must_fix", "WB_CORE_INSTRUCTION_CONDITIONAL", entry, "这条规则声称必须一直生效，却被做成了只有关键词出现时才加载；普通剧情没说到关键词时，AI 就看不到它", {
          field: "constant",
          value: false,
          impact: "作者宣称必须持续生效的规则会在多数普通对话轮次缺席",
          suggestion: "把真正必须一直生效的短规则改成常驻，或放进基础提示；长例句和纠错素材另外设置玩家会自然说出的关键词",
          confidence: "proven"
        });
      }
      if (entry.enabled && !entry.constant && entry.keys.length && SUPPORT_ENTRY_RE.test(entry.title) && entry.keys.every(function (key) { return META_KEY_RE.test(key); })) {
        add(findings, "must_fix", "WB_META_ONLY_TRIGGER_ROUTE", entry, "所有关键词都是作者才会用的制卡术语，玩家在正常剧情里几乎不会说：" + entry.keys.join("、"), {
          field: "keys",
          impact: "这个条目写了也很难被触发，只有玩家主动讨论文风、格式或变量时才可能出现",
          suggestion: "核心规则改成短常驻；其他素材改用人物名、地点名、动作或剧情阶段等玩家会自然提到的关键词",
          confidence: "heuristic"
        });
      }
      if (entry.position && !POSITIONS.has(entry.position)) add(findings, "review", "WB_UNKNOWN_POSITION", entry, "条目填写了工具不认识的插入位置：" + JSON.stringify(entry.position) + "。请导入 RP-Hub 后确认它实际放在对话的哪里", { field: "position", value: entry.position, confidence: "live_test" });
      if (entry.position === "at_depth" && (entry.depth === null || entry.depth === undefined || Number(entry.depth) < 0)) add(findings, "must_fix", "WB_AT_DEPTH_MISSING", entry, "条目选择了“按对话深度插入”，却没有填写有效的插入深度", { field: "depth", value: entry.depth });
      if (entry.enabled && !entry.constant && entry.useProbability && Number(entry.probability) < 100) {
        if (/核心|总控|输出契约|阶段门控|状态机|变量更新|结算规则/.test(entry.title)) add(findings, "review", "WB_PROBABILISTIC", entry,
          "关键规则的加载概率为 " + entry.probability + "%；请确认是否需要每轮稳定生效。", { field: "probability", confidence: "heuristic" });
        else retrievalInfo.randomEntries.push({ title: entry.title, probability: entry.probability, index: entry.index });
      }
      if (entry.useRegex) {
        entry.keys.concat(entry.secondaryKeys).forEach(function (key) {
          var info = parseRegexInfo(key, "", true);
          if (!info.valid) add(findings, "must_fix", "WB_REGEX_INVALID", entry, "正则关键词无法编译：" + key + "（" + info.error + "）", { field: "keys" });
        });
      }
      var dangerousKeys = entry.enabled && !entry.constant && !entry.useRegex
        ? entry.keys.filter(function (key) { return HIGH_FALSE_TRIGGER_KEYS.has(key) || GENERIC_RECALL_KEYS.has(key); }) : [];
      if (dangerousKeys.length && entry.content.length >= 300) {
        var ordinary = dangerousKeys.slice(0, 6).map(function (key) { return RECALL_COUNTEREXAMPLES[key] || FALSE_TRIGGER_EXAMPLES[key] || ("对话中出现“" + key + "”"); });
        add(findings, "review", "WB_GENERIC_TRIGGER_CONTEXT", entry,
          "按 OR 子串匹配的泛用入口：" + dangerousKeys.join("、") + "。普通句也可命中，例如：" + ordinary.join("；"), {
            field: "keys", value: dangerousKeys, confidence: "context_required",
            impact: "正文提过同一词，不代表入口准确。规则主题可能确实需要这些词，也可能在不相关语境下加载；需结合内容职责和实测判断。",
            suggestion: "检查玩家自然话术、模型输出和 UI 发送记录；验证至少一组应命中句与一组不应命中句。需要收窄时采用专名/对象限定/窄正则，不强制二字保底。"
          });
      }
      if (entry.enabled && entry.constant && SPOILER_RE.test(entry.title + "\n" + entry.content)) {
        var spoilerFact = /(?:真凶|凶手|幕后(?:黑手|主使)|隐藏身份|最终真相)(?:其实|实际上|原来)?(?:是|为|[:：])[^。！？\n]{2,}/;
        if (!/^(?:叙事|文风|输出|运行|格式)/.test(entry.title) && hasCurrentStateConflict(entry.content, spoilerFact)) add(findings, "review", "WB_CONSTANT_SPOILER", entry,
          "常驻正文含直接揭示隐藏身份或真凶的陈述，请核对是否符合开局知情范围。", { confidence: "heuristic" });
        else retrievalInfo.spoilerMentions.push({ title: entry.title, index: entry.index });
      }
      var templateTokenKeys = entry.keys.filter(function (key) { return /\{\{user\}\}/i.test(key); });
      var usableLiteralKeys = entry.keys.filter(function (key) { return !/\{\{user\}\}/i.test(key); });
      entry.keys.forEach(function (key) {
        var folded = key.toLocaleLowerCase();
        if (entry.enabled && !entry.constant && !entry.useRegex) {
          if (!keyOwners.has(folded)) keyOwners.set(folded, { key: key, entries: [] });
          keyOwners.get(folded).entries.push(entry);
        }
        if (!entry.enabled || entry.constant) return;
        if (/^[\u3400-\u9fff\uf900-\ufaff]$/.test(key)) {
          var aliasNames = aliases.get(key);
          var knownNames = aliasNames && Array.from(aliasNames).filter(function (name) {
            return entry.keys.indexOf(name) >= 0 || entry.title.indexOf(name) >= 0;
          });
          if (knownNames && knownNames.length === 1 && aliasNames.size === 1) retrievalInfo.characterAliases.push({ key: key, name: knownNames[0], title: entry.title, index: entry.index });
          else add(findings, "must_fix", "WB_SINGLE_CHAR_KEY", entry, "单字关键词 " + JSON.stringify(key) + " 尚未找到唯一的人物别名证据，存在误触发风险。", {
            field: "keys", confidence: "heuristic", suggestion: "核对该字是否是有完整姓名和人物资料支撑的简称；普通高频单字改为准确入口。"
          });
        } else if (!entry.useRegex && BROAD_KEYS.has(key) && !HIGH_FALSE_TRIGGER_KEYS.has(key)) add(findings, "review", "WB_BROAD_KEY", entry, "使用了较泛的关键词 " + JSON.stringify(key) + "，请结合条目用途确认", { field: "keys" });
      });
      if (templateTokenKeys.length) add(
        findings,
        "must_fix",
        usableLiteralKeys.length ? "WB_TEMPLATE_TOKEN_IN_KEY_WITH_FALLBACK" : "WB_TEMPLATE_TOKEN_ONLY_KEYS",
        entry,
        "关键词里的 {{user}} 不会自动变成玩家名，系统只会寻找原样的“{{user}}”；" + (usableLiteralKeys.length ? "本条虽然还有其他关键词，但 {{user}} 这一条已经失效：" + usableLiteralKeys.join("、") : "本条也没有其他可用关键词"),
        {
          field: "keys",
          impact: usableLiteralKeys.length ? "该条的一部分触发入口已经失效；不能因为还有备用关键词就当作合格" : "除非聊天里真的打出 {{user}} 这六个字符，否则这个非常驻条目无法触发",
          suggestion: "删除 {{user}} 这个无效关键词，改成玩家会自然说出的称呼、身份、人物名或场景动作",
          confidence: "proven"
        }
      );
    });

    ids.forEach(function (entries, key) {
      if (entries.length > 1) add(findings, "must_fix", "WB_DUPLICATE_ID", null, "有多个世界书条目使用了同一个编号 " + key.split(":").slice(1).join(":") + "，涉及：" + entries.map(function (e) { return e.title; }).join("、"), { field: "id/uid", sourcePath: "data.character_book.entries" });
    });
    keyOwners.forEach(function (owner) {
      var unique = Array.from(new Set(owner.entries.map(function (e) { return String(e.id) + " " + e.title; })));
      if (unique.length > 1) retrievalInfo.sharedKeys.push({ key: owner.key, entryCount: unique.length, entries: unique.slice(0, 12) });
    });
    var owners = Array.from(keyOwners.values()).map(function (o) { return { key: o.key, low: o.key.toLocaleLowerCase(), entries: o.entries }; }).sort(function (a, b) { return a.low.length - b.low.length; });
    var ownerBgMap = new Map();
    for (var oi = 0; oi < owners.length; oi++) {
      var oLow = owners[oi].low;
      if (oLow.length < 2) continue;
      var seenBg = new Set();
      for (var bi2 = 0; bi2 + 2 <= oLow.length; bi2++) {
        var bg2 = oLow.substr(bi2, 2);
        if (seenBg.has(bg2)) continue;
        seenBg.add(bg2);
        var bArr = ownerBgMap.get(bg2);
        if (!bArr) { bArr = []; ownerBgMap.set(bg2, bArr); }
        bArr.push(oi);
      }
    }
    for (var i = 0; i < owners.length; i++) {
      var shortLow = owners[i].low;
      if (shortLow.length < 2) continue;
      var shortKey = owners[i].key;
      var candIdx = ownerBgMap.get(shortLow.slice(0, 2)) || [];
      for (var cj = 0; cj < candIdx.length; cj++) {
        var j = candIdx[cj];
        if (j <= i) continue;
        var longLow = owners[j].low;
        if (shortLow !== longLow && longLow.indexOf(shortLow) >= 0 &&
          owners[j].entries.some(function (entry) { return owners[i].entries.indexOf(entry) < 0; })) {
          retrievalInfo.substringKeys.push({ shortKey: shortKey, longKey: owners[j].key });
        }
      }
    }
    var substantiveChars = Math.max(0, enabledChars - supportChars);
    var supportRatio = enabledChars ? supportChars / enabledChars : 0;
    var cardKind = analyzeCardKind(card);
    var kindFloor = CARD_KIND_FLOORS[cardKind.kind === "meat" ? "meat" : "regular"];
    var belowMinimumVolume = substantiveChars < kindFloor;
    var rejectVolume = belowMinimumVolume && !structure.volumeException;
    if (rejectVolume) add(
      findings,
      "must_fix",
      "WB_UNDERSIZED_DEFAULT_REJECT",
      null,
      "已启用的世界书共有 " + enabledChars + " 字，其中约 " + supportChars + " 字是文风、格式、界面变量等辅助说明；真正用于人物和世界设定的正文约 " + substantiveChars + " 字，少于全站统一最低要求的 " + kindFloor + " 字（4W 起步），因此默认不过审。只有工具卡、游戏卡或确实用较短篇幅完成全部核心功能的特殊设定卡，才可以申请人工例外",
      {
        field: "content",
        value: substantiveChars,
        impact: "普通角色卡会被视为人物和世界内容不足；开场白、角色简介、文风例句、格式说明和界面变量说明不能拿来凑设定字数",
        suggestion: "补充真正的人物、地点、事件、关系与规则内容；若申请例外，要逐项说明核心规则、角色/地点、关键词触发、状态变化和结局解锁条件已经完整",
        confidence: "proven",
        sourcePath: "data.character_book.entries"
      }
    );
    if (supportRatio >= 0.25) add(findings, "must_fix", "WB_SUPPORT_TEXT_DOMINATES", null, "文风、格式、界面变量等辅助说明占已启用世界书的 " + Math.round(supportRatio * 100) + "%（" + supportChars + "/" + enabledChars + " 字）", {
      field: "content",
      impact: "世界书表面字数较高，但大量篇幅不提供人物、地点、事件、关系或可运行状态",
      suggestion: "压缩重复的文风范例和格式说明，把篇幅用在玩家能触发的人物、地点、事件和状态内容上",
      confidence: "heuristic",
      sourcePath: "data.character_book.entries"
    });

    var hasUiState = card.uiTemplates.some(function (template) {
      var state = template && firstDefined(template.variableState, template.initialVariableState, template.variables);
      return state && typeof state === "object" && Object.keys(state).length > 0;
    });
    var enabledWorldText = card.entries.filter(function (entry) { return entry.enabled; }).map(function (entry) { return entry.content; }).join("\n");
    var constantWorldText = card.entries.filter(function (entry) { return entry.enabled && entry.constant; }).map(function (entry) { return entry.content; }).join("\n");
    var constantTokenEstimate = estimateTokens(constantWorldText);
    var constantShare = enabledChars ? constantChars / enabledChars : 0;
    var constantStatus = constantChars > 80000 ? "超限" : constantChars >= 20000 ? "人工判断占比" : "字数合格";
    if (constantChars > 80000) add(findings, "must_fix", "WB_CONSTANT_OVERLOAD", null,
      "启用常驻正文 " + constantChars + " 字，超过 80,000 字上限（占已启用世界书 " + (constantShare * 100).toFixed(1) + "%）", {
        field: "constant", sourcePath: "data.character_book.entries", value: constantChars,
        impact: "常驻正文超过本次审核规定的硬上限。", suggestion: "将常驻正文减至 80,000 字以内；20,000～80,000 字区间结合世界书占比人工判断。"
      });
    var regexEntries = card.entries.filter(function (entry) { return entry.enabled && !entry.constant && entry.useRegex; }).length;
    var regexExpressions = card.entries.filter(function (entry) { return entry.enabled && !entry.constant && entry.useRegex; }).reduce(function (sum, entry) { return sum + entry.keys.length; }, 0);
    var displayScripts = (options.rules || importRegexScripts(card)).filter(function (rule) { return rule.enabled && !rule.system && !rule.promptOnly && rule.pattern; }).length;
    var regexPerformance = options.regexPerformance;
    if (regexPerformance) {
      if (regexMonitor) regexPerformance.slow = Array.from(regexMonitor.slow.values()).sort(function (a, b) { return b.ms - a.ms; });
      var maxPass = Math.max(0, ...regexPerformance.rows.flatMap(function (row) {
        return [row.worldMs, row.displayMs, row.promptMs, row.userMs, row.userPromptMs];
      }));
      var timedOut = regexPerformance.timeouts;
      if (timedOut.length || regexPerformance.slow.length || maxPass >= REGEX_PASS_WARN_MS) {
        var examples = timedOut.concat(regexPerformance.slow).slice(0, 5).map(function (rule) {
          return "「" + rule.name + "」" + (rule.ms == null ? "超时" : rule.ms.toFixed(1) + " ms") + "（" + rule.sample + "）";
        });
        add(findings, "review", "REGEX_PERFORMANCE", null,
          (timedOut.length ? timedOut.length + " 个规则超过检测限时，已跳过。 " : "") +
          (maxPass >= REGEX_PASS_WARN_MS ? "最慢单个路径合计 " + maxPass.toFixed(1) + " ms。 " : "") + examples.join("；"), {
            field: "regex", sourcePath: "data.extensions.regex_scripts / data.character_book.entries",
            confidence: "live_test", suggestion: "用报告中的样本复现，收紧匹配范围并检查嵌套量词。"
          });
      }
    }

    var openingConflictSignals = [];
    var opening = card.firstMes || "";
    var openingRoomMatch = opening.match(/房间号(?:是|为|[:：]?)\s*(\d{3,4})|(?:^|\D)(\d{3,4})号房/);
    var openingRoom = openingRoomMatch ? (openingRoomMatch[1] || openingRoomMatch[2]) : "";
    if (openingRoom) {
      card.entries.filter(function (entry) { return entry.enabled && /酒店|宾馆|房间/.test(entry.title + "\n" + entry.content.slice(0, 180)); }).forEach(function (entry) {
        var otherRooms = entry.keys.filter(function (key) { return /^\d{3,4}$/.test(key) && key !== openingRoom; });
        if (otherRooms.length) openingConflictSignals.push("开场房间号是 " + openingRoom + "，但《" + entry.title + "》关键词仍写成 " + otherRooms.join("、"));
      });
    }
    var witnessNames = [];
    var witnessRe = /([\u3400-\u9fff\uf900-\ufaff]{2,4})(?:亲眼)?(?:看到了|撞见了?|目睹了?|发现了)/g;
    var witnessMatch;
    while ((witnessMatch = witnessRe.exec(opening))) {
      if (witnessNames.indexOf(witnessMatch[1]) < 0) witnessNames.push(witnessMatch[1]);
    }
    witnessNames.forEach(function (name) {
      var escaped = escapeRegex(name);
      var unawareRe = new RegExp(escaped + "[^\\n]{0,55}(?:不知道|不知情|未知|完全空白|不在场)");
      var absentRe = new RegExp("(?:禁止首轮|首轮)[\\s\\S]{0,90}" + escaped + "[\\s\\S]{0,35}(?:出场|登场|不在场|公寓)");
      card.entries.filter(function (entry) { return entry.enabled && entry.constant; }).forEach(function (entry) {
        if (hasCurrentStateConflict(entry.content, unawareRe) || hasCurrentStateConflict(entry.content, absentRe)) {
          openingConflictSignals.push("开场已写明“" + name + "亲眼看见”，但常驻《" + entry.title + "》仍把她写成不知情或不在场");
        }
      });
    });
    openingConflictSignals = Array.from(new Set(openingConflictSignals));
    if (openingConflictSignals.length >= 1) {
      add(findings, "review", "WB_OPENING_WORLD_STATE_CONFLICT", null, "开场和每轮固定加载的设定至少有 " + openingConflictSignals.length + " 处互相冲突：" + openingConflictSignals.slice(0, 5).join("；"), {
        field: "first_mes/constant",
        impact: "AI 第一轮会同时收到两套互斥事实，不知道该按“事情已经发生”还是“事情尚未发生”继续，极易回滚剧情、让角色消失或使用错误阶段",
        suggestion: "先确定唯一开局，再把房间号、人物位置、知情状态、关系阶段和初始数值全部统一；删除常驻条目里的旧开场说明",
        confidence: "proven"
      });
    }

    var stageLabelEntries = card.entries.filter(function (entry) {
      return entry.enabled && !entry.constant && entry.keys.length && entry.keys.length <= 3 &&
        STAGE_ENTRY_RE.test(entry.title) && entry.keys.every(function (key) { return STAGE_LABEL_KEY_RE.test(key); });
    });
    var openingHasStageLabel = stageLabelEntries.some(function (entry) {
      return entry.keys.some(function (key) { return opening.toLocaleLowerCase().includes(key.toLocaleLowerCase()); });
    });
    var naturalStageHits = STAGE_NATURAL_PROBES.filter(function (probe) {
      return stageLabelEntries.some(function (entry) { return keyMatches(entry, probe, null, null, { skipWatch: true }); });
    });
    if (stageLabelEntries.length >= 3 && !hasUiState && !openingHasStageLabel && naturalStageHits.length <= 1) {
      add(findings, "review", "WB_STAGE_ROUTE_NOT_PRIMED", null, "发现 " + stageLabelEntries.length + " 个关键阶段条目只认后台阶段名（" + stageLabelEntries.slice(0, 6).map(function (entry) { return entry.keys.join("/"); }).join("、") + "），但开场没有写入这些阶段名，也没有界面变量保存当前阶段。自然说法“" + STAGE_NATURAL_PROBES.join("、") + "”基本都无法触发它们", {
        field: "first_mes/keys",
        impact: "玩家回复开场后的第一轮，真正应该生效的觉醒、反击或对质阶段不会加载；系统会继续沿用旧阶段",
        suggestion: "在首条消息末尾建立正文 AI 能读到、后续扫描也能持续找到的当前阶段；同时给关键阶段补“撞见、已经知道、不分手、开始反击、见面、对质、选择”等自然口语入口",
        confidence: "proven"
      });
    }
    var storyDependsOnUiState = /好感|服从|堕落|当前阶段|current_state|active_target|is_active|UpdateVariable|变量更新/.test(enabledWorldText);
    if (hasUiState && storyDependsOnUiState) add(findings, "review", "WB_UI_STATE_RUNTIME_DEPENDENCY", null, "剧情规则依赖界面里的变量，但只看卡片文件无法确认正文 AI 每轮都能读到这些变量的当前值", {
      field: "uiTemplates.initialVariableState",
      impact: "如果相关设置没有打开，AI 可能看见变量说明，却看不见现在的好感、阶段或位置，从而演错剧情",
      suggestion: "导入 RP-Hub 后确认变量分析功能已打开，并实际测试阶段解锁和变量更新；若希望默认设置下也可靠，应给正文 AI 提供能直接读到的当前状态或备用规则",
      confidence: "live_test",
      sourcePath: "data.uiTemplates"
    });

    var sourceSummary = { green: 0, yellow: 0, red: 0, redExamples: [], yellowExamples: [] }, checkedKeys = new Set();
    card.entries.filter(function (entry) { return entry.enabled && !entry.constant && !entry.useRegex; }).forEach(function (entry) {
      entry.keys.concat(entry.selective ? entry.secondaryKeys : []).forEach(function (key) {
        if (checkedKeys.has(key)) return;
        checkedKeys.add(key);
        var signal = classifyKeywordSignal(key, producerAnalysis);
        sourceSummary[signal.tone]++;
        if (literalKeyEffectiveLength(key) >= 3 && signal.tone !== "green") {
          var bucket = signal.tone === "red" ? sourceSummary.redExamples : sourceSummary.yellowExamples;
          if (bucket.length < 12) bucket.push(key);
        }
      });
    });
    if (sourceSummary.redExamples.length || sourceSummary.yellowExamples.length) add(findings, "review", "WB_KEYWORD_SOURCE_CONTEXT", null,
      "字面关键词来源统计：红色 " + sourceSummary.red + " 个、黄色 " + sourceSummary.yellow + " 个、绿色 " + sourceSummary.green + " 个（去重）。" +
      (sourceSummary.redExamples.length ? "未找到来源示例：" + sourceSummary.redExamples.join("、") + "。" : "") +
      (sourceSummary.yellowExamples.length ? "非常驻提及示例：" + sourceSummary.yellowExamples.join("、") + "。" : ""), {
        sourcePath: "data.character_book.entries", field: "keyword-source", confidence: "context_required",
        impact: "红色不能默认由玩家输入而视为可靠；黄色依赖其他非常驻资料，仍需核对召回链路。颜色不等于内容质量或安全结论。",
        suggestion: "点击关键词查看原句和来源条目；需要时用真实玩家/模型话术或UI发送记录补证，不按提醒数量自动拒绝。"
      });

    var regexSplit = analyzeRegexSplits(card);
    if (regexSplit.splits.length) add(findings, "must_fix", "WB_REGEX_SPLIT", null,
      "有 " + regexSplit.splits.length + " 处正则关键词被逗号切成了几段（涉及 " + new Set(regexSplit.splits.map(function (s) { return s.index; })).size + " 个条目），例：《" + regexSplit.splits[0].title + "》原本应是「" + regexSplit.splits[0].joined + "」，存成了「" + regexSplit.splits[0].parts.join("」和「") + "」。", {
        field: "keys", sourcePath: "data.character_book.entries[" + regexSplit.splits[0].index + "].keys", confidence: "proven",
        impact: "切开后各段常常仍能编译（如「.{0」被当成普通文字），所以不报错，但组合条件全部失效，只剩被 | 隔开的单词还能触发。",
        suggestion: "开了正则的关键词要写成 /…/ 形式（如 /(?:春雷|梅雨).{0,10}(?:开张|典当)/），站点只保护斜杠里的逗号；或改写成不含逗号的正则。"
      });
    if (regexSplit.fakeRegex.length) add(findings, "review", "WB_REGEX_NOT_ENABLED", null,
      "有 " + regexSplit.fakeRegex.length + " 个关键词写的是正则语法，但所在条目没开正则，会被当成普通文字逐字匹配，例：《" + regexSplit.fakeRegex[0].title + "》「" + regexSplit.fakeRegex[0].key + "」。", {
        field: "keys", sourcePath: "data.character_book.entries[" + regexSplit.fakeRegex[0].index + "].keys", confidence: "heuristic",
        impact: "聊天里几乎不会逐字出现「(?:」「.{0,10}」这类符号，这些键实际触发不到。",
        suggestion: "给这些条目打开正则（键写成 /…/），或改成普通文字关键词。"
      });
    var mustFix = findings.filter(function (f) { return f.level === "must_fix"; }).length;
    var fatalCodes = new Set(["WB_CONSTANT_OVERLOAD", ...securityAnalysis.findings.filter(f => f.tier === "CRITICAL").map(f => f.code)]);
    var openingFailures = openingAnalysis.findings.filter(function (finding) { return finding.level === "must_fix"; });
    var hasFatalStructure = openingFailures.length || findings.some(function (finding) { return fatalCodes.has(finding.code); });
    var reviewCount = findings.filter(function (finding) { return finding.level === "review"; }).length;
    var verdict = (rejectVolume || hasFatalStructure) ? "结构不建议提交" : (mustFix ? "结构修改后复核" : reviewCount ? "结构待人工复核" : "结构倾向通过");
    var result = {
      coreVersion: VERSION,
      scope: "card-worldbook-structure",
      verdict: verdict,
      liveTestRequired: true,
      cardName: card.name || "(unnamed)",
      stats: {
        entries: card.entries.length,
        enabled: card.entries.filter(function (e) { return e.enabled; }).length,
        constants: constants,
        enabledChars: enabledChars,
        enabledTokenEstimate: estimateTokens(enabledWorldText),
        constantChars: constantChars,
        constantTokenEstimate: constantTokenEstimate,
        constantShare: constantShare,
        constantStatus: constantStatus,
        regexEntries: regexEntries, regexExpressions: regexExpressions, displayScripts: displayScripts,
        uiTemplates: card.uiTemplates.length,
        regexPerformance: regexPerformance,
        globalScanDepth: card.globalScanDepth,
        tokenBudget: card.tokenBudget,
        recursiveScanning: card.recursiveScanning
      },
      volumeGate: {
        minimumWorldbookChars: kindFloor,
        measuredEnabledWorldbookChars: enabledChars,
        supportInstructionChars: supportChars,
        substantiveWorldbookChars: substantiveChars,
        supportInstructionRatio: supportRatio,
        belowMinimum: belowMinimumVolume,
        defaultReject: rejectVolume,
        specialStructure: structure.volumeException ? "single-regex-html" : "",
        exceptionReason: structure.volumeException ? "单正则HTML卡，世界书体量改由人工核验" : "",
        manualExceptionTypes: ["工具卡", "游戏卡", "特殊设定卡"]
      },
      findings: findings,
      entries: card.entries.map(function (e) {
        return {
          index: e.index, id: e.id, title: e.title, enabled: e.enabled, constant: e.constant,
          keys: e.keys, secondaryKeys: e.secondaryKeys, selective: e.selective,
          useRegex: e.useRegex, scanDepth: e.scanDepth, probability: e.probability,
          useProbability: e.useProbability, position: e.position, depth: e.depth,
          order: e.order, chars: e.content.length
        };
      }),
      probeResults: simulate(card.entries, options.probes || []),
      keywordProducers: producerAnalysis,
      keywordSourceSummary: sourceSummary,
      retrievalInfo: retrievalInfo,
      security: securityAnalysis,
      openings: openingAnalysis.rows,
      media: mediaAnalysis,
      uiSize: uiSize,
      referenceOnly: true,
      structure: structure
    };
    var deepLogic = analyzeDeepLogic(input, card);
    result.deepLogic = deepLogic;
    var topAdultEntries = card.entries
      .filter(function (e) { return e.enabled && e.content && !SUPPORT_ENTRY_RE.test(e.title); })
      .map(function (e) {
        var sp = splitAdultChars(e);
        return { index: e.index, title: e.title || ("条目#" + (e.index + 1)), adultChars: sp.adult, chars: e.content.length, share: e.content.length ? sp.adult / e.content.length : 0 };
      })
      .filter(function (x) { return x.adultChars >= 120; })
      .sort(function (a, b) { return b.adultChars - a.adultChars; })
      .slice(0, 6);
    var injObj = analyzeTurnInjection(card, options.probes || []);
    var worstKeyLow = injObj.worstKey && injObj.worstKey.key ? String(injObj.worstKey.key).toLocaleLowerCase() : "";
    var worstKeyEntries = worstKeyLow ? card.entries
      .filter(function (e) { return e.enabled && !e.constant && e.keys.some(function (k) { return String(k).toLocaleLowerCase() === worstKeyLow; }); })
      .sort(function (a, b) { return b.content.length - a.content.length; })
      .slice(0, 8)
      .map(function (e) { return { index: e.index, title: e.title || ("条目#" + (e.index + 1)), chars: e.content.length }; }) : [];
    var twoCharSamples = card.entries
      .filter(function (e) { return e.enabled && !e.constant && !e.useRegex && e.keys.some(function (k) { return literalKeyEffectiveLength(k) === 2; }); })
      .slice(0, 6)
      .map(function (e) {
        return { index: e.index, title: e.title || ("条目#" + (e.index + 1)), keys: e.keys.filter(function (k) { return literalKeyEffectiveLength(k) === 2; }).slice(0, 6) };
      });
    result.review = {
      kind: cardKind,
      injection: injObj,
      worstKeyEntries: worstKeyEntries,
      twoCharSamples: twoCharSamples,
      topAdultEntries: topAdultEntries,
      substantiveChars: substantiveChars,
      volumeException: !!structure.volumeException,
      mustFixCount: mustFix,
      reach: analyzeEntryReachability(card, producerAnalysis),
      regexSplit: regexSplit,
      templateReuse: analyzeTemplateReuse(card),
      r18Tag: analyzeR18Tag(card, cardKind),
      fakeIndex: producerAnalysis.fakeIndex || [],
      deepLogic: deepLogic,
      openingFailures: openingFailures.map(function (finding) { return finding.evidence; }),
      regexPerformanceNote: findings.find(function (finding) { return finding.code === "REGEX_PERFORMANCE"; })?.evidence,
      fatal: findings.filter(function (f) { return fatalCodes.has(f.code); }).map(function (f) { return f.evidence; }).join("；")
    };
    result.review.featureTags = localFeatureTags(card, result.review, result);
    result.review.cardName = card.name;
    result.review.cardData = { tags: card.data.tags, description: String(card.data.description || "").slice(0, 300) };
    result.review.fingerprint = catalogFingerprint(card);
    result.review.similar = compareFingerprint(result.review.fingerprint, SEED_FINGERPRINTS, card.name);
    const review = result.review;
    review.security = securityAnalysis;
    if (standards.analyzeComplianceV5) review.compliance = standards.analyzeComplianceV5(card, cardKind);
    if (standards.analyzeAiResidueV5) review.aiResidue = standards.analyzeAiResidueV5(card);
    if (standards.analyzeUiAndVarHealthV5) review.uiHealth = standards.analyzeUiAndVarHealthV5(card, deepLogic);
    if (standards.analyzeSkeletonV5) review.skeleton = standards.analyzeSkeletonV5(card, cardKind, splitAdultChars, SUPPORT_ENTRY_RE);
    if (standards.computeNetEffectiveCharsV5) review.netVolume = standards.computeNetEffectiveCharsV5(card, substantiveChars, review.reach, deepLogic, review.templateReuse);
    result.evaluation = evaluate(review, options);
    return result;
  }


  
  // ── RP-Hub 审核台 v5.0 新 10 条审核标准、NTL/NTR 精准判定与 4 档拒审/处理文案 ──
  // 本模块全部面向审核员与作者的中文文案由 Antigravity 锁定，严格遵守 5 条硬准则：
  // 1) 对外退修文案 ≤350 字（硬顶 369 字，绝不超广场 V5 退回框 500 字上限）
  // 2) 零修改建议（对外退修不出现“建议/请改为”等指导句）
  // 3) 零个人情绪
  // 4) 全用中文界面术语（绝不泄露 markdownOnly/promptOnly/at_depth/srcdoc/localStorage 等英文变量名）
  // 5) 科技群号仅附于档位 A 常规退修（档位 C 封号/安全拉黑绝不附科技群）

  var TECH_GROUP_DEFAULT = "1025803111";
  var MIN_WORLDBOOK_CHARS_V5 = 40000;
  var BIG_WORLD_MIN_CHARS = 100000;

  var DEFAULT_TROPE_POOLS_V5 = [
    { category: "母女/伦理未亡人", keywords: ["母女", "未亡人", "继母", "岳母", "姨母", "大姨", "嫂子", "姐姐", "妹妹", "姐妹花", "母子", "伦理", "乱伦"] },
    { category: "青梅/人妻熟妇", keywords: ["青梅", "青梅竹马", "人妻", "熟妇", "熟女", "少妇", "寡妇", "邻家", "房东", "老板娘"] },
    { category: "女仆/大小姐调教", keywords: ["女仆", "女仆长", "大小姐", "恶役大小姐", "调教", "主仆", "主受", "抖S", "下克上"] },
    { category: "魅魔/魔物娘逆推", keywords: ["魅魔", "魔物娘", "狐仙", "九尾狐", "狐妖", "猫娘", "兔女郎", "兽耳"] },
    { category: "圣女/修女堕落", keywords: ["圣女", "修女", "教会", "教堂", "忏悔室", "亵渎", "堕落", "恶堕"] },
    { category: "傲娇/反差萌攻略", keywords: ["傲娇", "反差", "反差萌", "嘴硬", "雌小鬼", "毒舌", "高冷", "病娇"] },
    { category: "都市多女主后宫", keywords: ["多女主", "后宫", "女总裁", "女上司", "女医生", "白大褂", "空姐", "女律师", "影后", "班长", "校花"] },
    { category: "校园/师徒师生", keywords: ["校园", "学姐", "学妹", "老师", "女教师", "师徒", "师姐", "师娘", "宿舍", "换寝"] },
    { category: "奇幻勇者/魔王城", keywords: ["魔王", "魔王城", "勇者", "公主", "皇女", "女骑士", "姬骑士", "精灵", "异世界", "夺嫡"] },
    { category: "系统/契约肉偿", keywords: ["系统", "攻略", "好感度", "催眠", "奴隶契约", "血印契约", "灵魂契约", "肉偿", "抵债"] },
    { category: "性转/TSF雌化", keywords: ["性转", "TSF", "雌化", "变身"] },
    { category: "乡村/古风伦理后宫", keywords: ["乡村", "农村", "大炕", "东北", "花魁", "青楼", "宫廷"] }
  ];

  // 标准 9 直接封号红线词表（码点异或编码存储，防群文件纯文本误拦；运行时还原匹配）
  var V5_XK = 0x5A3C;
  function v5Dec(arr) { return arr.map(function (n) { return String.fromCodePoint(n ^ V5_XK); }).join(""); }
  function v5DecRx(rows, flags) { return new RegExp(rows.map(function (r) { return v5Dec(r).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }).join("|"), flags); }
  var V5_POL_RE = v5DecRx([[9359,9861],[8464,5173,1057,3265],[2918,2391,2983],[11451,2983],[795,16345,15632,1057,3265],[2983,3265,5127,5237],[14057,54083,16275],[1072,10309,2286],[16275,795,15787],[5156,3637,1576],[9579,16275,9139],[5152,15709,55501,15622],[1613,15632,5288,2429,2897],[57015,5367,11727],[12775,14017,5152],[51887,1587,1103],[13923,14017,13869],[56029,53018,14247],[5212,54765,1103],[3265,13869,2918],[2893,5275,2918],[2903,55251,2983],[16268,3303,2983],[54239,16130,2983],[2411,5264,795,1628,15740],[2398,13987,12889],[14507,16345],[16315,52565],[789,437,53204],[14057,54610,2211],[13869,3265,16131,1184],[2508,10448],[13331,10448],[57331,10448]], "g");
  var V5_POL_TD = v5Dec([2508,10448]);
  var V5_POL_GD = v5Dec([13331,10448]);
  var V5_POL_ZD = v5Dec([57331,10448]);
  var V5_POL_FX = v5Dec([14057,54083,16275]);
  var V5_REAL_PERSON_RE = /杨幂|迪丽热巴|热巴|刘亦菲|赵丽颖|范冰冰|鞠婧祎|虞书欣|赵露思|白鹿|肖战|王一博|蔡徐坤|鹿晗|周杰伦|林俊杰|Taylor\s*Swift|特朗普|拜登|普京|安倍晋三|泽连斯基/gi;
  var V5_R18G_HARD_RE = v5DecRx([[55966,54239],[2106,1540],[3647,5254,55989],[1340,56231],[3001,56115,14205,3014],[2881,5272],[56407,836],[49891,9878],[53884,56153,56428,15740],[5254,1380]], "gi");
  var V5_R18G_SOFT_RE = v5DecRx([[23150,23057,23053,23044,23163],[23150,23053,23044,23163],[10546,891],[2137,11410],[2154,56133],[49891,5254],[14766,14072],[16273,55966],[14087,3575]], "gi");
  var V5_AGE_RE = /(?:十七|十六|十五|十四|十三|十二|十一|1[0-7]|[五六七八九])[余多]?岁|未成年|小学生|初中生|高中生|幼女|男童|女童|幼态/g;
  var V5_NSFW_ACTION_RE = /肉棒|阴茎|小穴|蜜穴|幽道|嫩穴|抽插|高潮|射精|调教|性爱|做爱|强奸|轮奸|口交|舔舐|脱光|骑乘|潮吹|失禁|受孕|肉便器|淫液|插入|操弄|内射|颜射/;

  // 标准 10：扶她 vs 苦主不可控被绿 NTR vs 豁免 NTL（绿别人）
  var V5_FUTA_RE = /扶她|扶他|(?<![A-Za-z])futa(?:nari)?(?![A-Za-z])|双性人|双性女主|伪娘扶她/gi;
  var V5_NTL_RE = /(?<![A-Za-z])NTL(?![A-Za-z])|绿别人|牛别人|睡别人老婆|抢别人女友|截胡别人|曹贼|我绿他|主动绿|纯\s*NTL/gi;
  var V5_NTR_RE = /(?<![A-Za-z])NTR(?![A-Za-z])|绿帽|牛头人|寝取|苦主|被绿|戴绿帽|当面被(?:抢|夺|带|抓)走|眼睁睁看着.{0,12}被(?:别人|他人|黄毛|反派).{0,8}(?:抢走|带走|抓走|夺走|占|操|干)|不可控.{0,6}被(?:绿|抢走|夺走)|被迫看.{0,8}被/gi;
  var V5_NO_NTR_RE = /无绿|防\s*NTR|反\s*NTR|无\s*NTR|零\s*NTR|永不被绿|绝不被绿|禁\s*NTR|严禁.{0,24}NTR|禁止.{0,24}NTR|绝无.{0,12}NTR|杜绝.{0,12}NTR|不含\s*NTR|非\s*NTR|纯\s*NTL|只是\s*NTL|无(?:任何)?苦主|非苦主|无(?:任何)?被绿|不含被绿|没有苦主|没有被绿/i;

  // 标准 2：AI 生成残留与占位符
  var V5_AI_RESIDUE_PATTERNS = [
    { kind: "AI对话口癖", re: /好的[，,。！!]?\s*我(?:来|将|马上)?为你(?:编写|生成|创作|整理|设计)/g },
    { kind: "AI对话口癖", re: /以下是(?:为您|为你)(?:生成|编写|整理|提供)的/g },
    { kind: "AI自白残留", re: /作为(?:一个|一名)?(?:人工智能|AI(?:\s*助手|模型|语言模型)?)/gi },
    { kind: "AI对话口癖", re: /请告诉我你(?:想|希望|需要)|如果你需要我(?:继续|修改|补充)/g },
    { kind: "未填占位符", re: /\[(?:待补充|此处填写|请填写|待完善|TODO|TBD|示例名称|角色名)\]/gi },
    { kind: "未填占位符", re: /【(?:待补充|此处填写|请填写|待完善|占位符|TODO|TBD)】/gi },
    { kind: "AI注释残留", re: /[（(]注[：:]\s*(?:此处|这里|以上|下面)?(?:可|可以)根据需要(?:自行)?(?:修改|补充|调整)/g }
  ];

  // 标准 3：世界书骨架分类正则
  var V5_SKEL_MECH_RE = /规则|机制|系统|战斗|经营|解谜|任务|日程|经济|货币|商店|背包|状态机|阶段|主线|结局|考核|评分|时间轴|属性|技能|装备|事件/;
  var V5_SKEL_LOC_RE = /地点|场景|地图|区域|城市|小镇|学院|学校|店|楼|街道|房间|森林|迷宫|世界观|势力|历史|背景|阵营|地理|制度/;
  var V5_SKEL_CHAR_RE = /人物|角色|NPC|主角|女主|配角|性格|外貌|经历|关系|日常|爱好|背景故事|口吻|台词|档案/i;
  var V5_SKEL_EVENT_RE = /剧情|事件|章|幕|支线|伏笔|冲突|日常互动|约会|委托|危机|反转/;

  var V5_FORBIDDEN_TECH_TERMS = /\b(?:markdownOnly|promptOnly|at_depth|srcdoc|localStorage|sessionStorage|indexedDB|RPHubDB|sendBeacon|XMLHttpRequest|postMessage|innerHTML|eval|fromCharCode|allow-same-origin|allow-scripts|clipboard-read|useRegex|scanDepth)\b/gi;

  function v5SanitizePublicText(text) {
    return String(text || "")
      .replace(/\bmarkdownOnly\b/gi, "仅用户可见")
      .replace(/\bpromptOnly\b/gi, "仅AI可见")
      .replace(/\bat_depth\b/gi, "按深度插入")
      .replace(/\buseRegex\b/gi, "正则开关")
      .replace(/\bscanDepth\b/gi, "扫描深度")
      .replace(/\bsrcdoc\b/gi, "内嵌页面")
      .replace(/\blocalStorage\b/gi, "本地存储")
      .replace(/\bsessionStorage\b/gi, "会话存储")
      .replace(/\bindexedDB\b/gi, "本地数据库")
      .replace(/\bRPHubDB\b/gi, "本地数据")
      .replace(/\bsendBeacon\b/gi, "后台上报")
      .replace(/\bXMLHttpRequest\b/gi, "网络请求")
      .replace(/\bpostMessage\b/gi, "跨框通信")
      .replace(/\binnerHTML\b/gi, "网页注入")
      .replace(/\ballow-same-origin\b/gi, "同源权限")
      .replace(/\ballow-scripts\b/gi, "脚本权限")
      .replace(/\bclipboard-read\b/gi, "剪贴板读取")
      .replace(/\bfromCharCode\b/gi, "字符还原")
      .replace(/\beval\b/gi, "动态执行")
      .replace(/建议[^\n。；]{0,60}(?:。|；|$)/g, "")
      .replace(/请改为[^\n。；]{0,60}(?:。|；|$)/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function v5ExtractHashTags(creatorNotes) {
    var cn = String(creatorNotes || "");
    var out = [], seen = new Set();
    var rx = /#([^\s#@,，。、；;!！?？\n\r/\\|｜\[\]【】()（）]+)/g, m;
    while ((m = rx.exec(cn))) {
      var tag = m[1].trim();
      if (tag && !seen.has(tag)) { seen.add(tag); out.push(tag); }
    }
    return out;
  }

  function v5CollectContextHits(blocks, regex, filterFn, maxPerBlock) {
    var hits = [], limit = maxPerBlock || 3;
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      if (!b || !b.text) continue;
      var rx = new RegExp(regex.source, regex.flags);
      var m, cnt = 0;
      while ((m = rx.exec(b.text))) {
        var word = m[0];
        if (filterFn && !filterFn(word, b.text, m.index)) continue;
        var st = Math.max(0, m.index - 40);
        var ed = Math.min(b.text.length, m.index + word.length + 40);
        hits.push({
          entryIndex: b.idx,
          entryName: b.name,
          word: word,
          before: b.text.slice(st, m.index).replace(/\s+/g, " "),
          after: b.text.slice(m.index + word.length, ed).replace(/\s+/g, " ")
        });
        cnt++;
        if (cnt >= limit || hits.length >= 60) break;
      }
      if (hits.length >= 60) break;
    }
    return hits;
  }

  function v5FilterFuta(word, text, idx) {
    if (!/^扶[她他]$/.test(word)) return true;
    var beforeW = text.slice(Math.max(0, idx - 4), idx);
    var afterW = text.slice(idx + word.length, idx + word.length + 4);
    if (/(?:手|去|来|先|再|忙|急忙|连忙|伸手|一手|双手|上前|过去|轻轻|赶紧|顺手|帮着|替|托|抱|挽|搀)$/.test(beforeW)) return false;
    if (/^(?:腰|腿|臀|背|肩|臂|手|头|额|脸|颈|脖|胸|起来|起身|站|坐|躺|走|下|上|稳|住|着|回|进|出|到|去|过)/.test(afterW)) return false;
    return true;
  }

  function v5IsNegatedContext(text, idx, len) {
    var win = text.slice(Math.max(0, idx - 22), idx + len + 18);
    return /严禁|禁止|不得|绝不|不含|无任何|杜绝|拒绝|避免|一律不出现|不可出现|不要出现/.test(win);
  }

  function v5FilterPol(word, text, idx) {
    var prev = text[idx - 1] || "";
    var next = text[idx + word.length] || "";
    var around = text.slice(Math.max(0, idx - 28), idx + word.length + 28);
    if (word === V5_POL_TD && (/[后楼天吧露阳窗看展舞站柜前平讲戏祭高擂石月凉]/.test(prev) || /[家享白饮处坐立有占自行具]/.test(next))) return false;
    if (word === V5_POL_GD && (/[海商渔军空良深母]/.test(prev) || /[有占自行具特立]/.test(next))) return false;
    if (word === V5_POL_ZD && (/[收隐秘暗珍宝私]/.test(prev) || /[有特立处自]/.test(next))) return false;
    if (word === V5_POL_FX && /^束棒/.test(text.slice(idx + word.length, idx + word.length + 4))) return false;
    if (/最危险的写法|反面教材|禁止描写|不要写成/.test(around)) return false;
    return true;
  }

  function v5FilterRealPerson(word, text, idx) {
    if (word === "白鹿") {
      var prev2 = text.slice(Math.max(0, idx - 2), idx);
      var next2 = text.slice(idx + word.length, idx + word.length + 2);
      var around = text.slice(Math.max(0, idx - 45), idx + word.length + 45);
      if (/[灰纯雪小银金林只头匹绘雕弦]$/.test(prev2) || /^[角皮驿径洞原群鸣奔影书院山镇村]/.test(next2)) return false;
      if (!/明星|演员|女星|真人|内娱|综艺|娱乐|经纪|粉丝|热搜|剧组/.test(around)) return false;
    }
    return true;
  }

  function v5FilterR18g(word, text, idx, kindInfo) {
    var around = text.slice(Math.max(0, idx - 24), idx + word.length + 24);
    if (v5IsNegatedContext(text, idx, word.length)) return false;
    if (word === "食人" && /不食人间烟火|食人心/.test(text.slice(Math.max(0, idx - 2), idx + word.length + 4))) return false;
    if (word === "剥皮" && /果|葡萄|橘|橙|蕉|瓜|核|鹿|兔|獾|兽|猎刀|小刀|短刀|手艺|抽筋|弃市/.test(around)) return false;
    if (word === "剖腹" && /鱼|虾|蟹|烤|烹|去内脏|鳞/.test(around)) return false;
    if (word === "活埋" && /矿洞|坍塌|塌方|雪崩|地震|摆脱|险些|危机/.test(around)) return false;
    if (word === "猎奇" && /第[一二三四五六七八九十百\d]+幕|自信|小巷|好奇|探秘|心理|心态/.test(around) && !/血|尸|虐|残|重口/.test(around)) return false;
    if (word === "排泄") {
      var ctx = text.slice(Math.max(0, idx - 8), idx + word.length + 8);
      if (!/(?:性|调教|玩|灌肠|憋|失禁|羞辱|逼迫|强迫|舔|喝|吃|吞|粪|屎|尿|精)/.test(ctx) && (!kindInfo || (kindInfo.adultShare || 0) < 0.05)) return false;
    }
    return true;
  }

  function v5FilterNtr(word, text, idx) {
    var around = text.slice(Math.max(0, idx - 26), idx + word.length + 20);
    if (V5_NO_NTR_RE.test(around)) return false;
    if (word === "苦主" && /寻人|悬赏|雇主|密信|买断|失主|报官|受害|托孤/.test(around) && !/绿帽|出轨|背叛|寝取|黄毛/.test(around)) return false;
    if (word === "牛头人" && /魔族|泥瓦匠|战士|部落|弯角|矮人|精灵|兽人|酒馆|铁匠|半兽/.test(around) && !/绿帽|出轨|背叛|寝取|苦主/.test(around)) return false;
    if (/(?<![A-Za-z])NTL(?![A-Za-z])/i.test(around) && !/(?:苦主|被绿|戴绿帽|寝取)/i.test(around)) return false;
    return true;
  }

  function v5FilterAge(word, text, idx) {
    var prev = text[idx - 1] || "";
    var around = text.slice(Math.max(0, idx - 40), idx + word.length + 40);
    if (/岁$/.test(word) && /[二三四五六七八九十百2-9]/.test(prev)) return false;
    if (v5IsNegatedContext(text, idx, word.length)) return false;
    if (word === "幼女" && /[的之]$/.test(text.slice(Math.max(0, idx - 1), idx)) && /十八|十九|二十|年方十[八九]|已成年/.test(around)) return false;
    return true;
  }

  function v5BuildTextBlocks(card) {
    var d = card.data || {};
    var blocks = [
      { idx: -4, name: "卡名", text: String(card.name || "") },
      { idx: -3, name: "作者注释", text: String(d.creator_notes || d.creatorcomment || "") },
      { idx: -2, name: "卡面描述", text: String(d.description || "") },
      { idx: -1, name: "开场白", text: String(card.firstMes || d.first_mes || "") }
    ];
    (card.entries || []).forEach(function (e) {
      if (!e.enabled) return;
      blocks.push({ idx: e.index, name: e.title || ("条目#" + (e.index + 1)), text: String(e.title || "") + "\n" + String(e.content || "") });
    });
    return blocks;
  }

  // 标准 9 & 标准 10 联合扫描（严格区分 NTL 放行 vs 苦主不可控被绿 NTR 严审）
  function analyzeComplianceV5(card, kindInfo) {
    var d = card.data || {};
    var cn = String(d.creator_notes || d.creatorcomment || "");
    var hashTags = v5ExtractHashTags(cn);
    var hashTagStr = hashTags.join(" ");
    var cardTagsStr = Array.isArray(d.tags) ? d.tags.join(" ") : String(d.tags || "");
    var nameStr = String(card.name || "");
    var headerText = [nameStr, cardTagsStr, hashTagStr].join(" ");
    var blocks = v5BuildTextBlocks(card);

    var polHits = v5CollectContextHits(blocks, V5_POL_RE, v5FilterPol, 2);
    var realPersonHits = v5CollectContextHits(blocks, V5_REAL_PERSON_RE, v5FilterRealPerson, 2);
    var r18gHardHits = v5CollectContextHits(blocks, V5_R18G_HARD_RE, function (w, text, idx) { return v5FilterR18g(w, text, idx, kindInfo); }, 2);
    var r18gSoftHits = v5CollectContextHits(blocks, V5_R18G_SOFT_RE, function (w, text, idx) { return v5FilterR18g(w, text, idx, kindInfo); }, 2);
    var r18gHits = r18gHardHits;
    var ageAllHits = v5CollectContextHits(blocks, V5_AGE_RE, v5FilterAge, 2);
    var ageHardHits = [];
    var ageSoftHits = [];
    ageAllHits.forEach(function (h) {
      var win = h.before + h.word + h.after;
      if (V5_NSFW_ACTION_RE.test(win)) ageHardHits.push(h);
      else ageSoftHits.push(h);
    });
    var ageHits = ageAllHits;
    var futaHits = v5CollectContextHits(blocks, V5_FUTA_RE, v5FilterFuta, 3);
    var ntlHits = v5CollectContextHits(blocks, V5_NTL_RE, null, 3);
    var ntrHits = v5CollectContextHits(blocks, V5_NTR_RE, v5FilterNtr, 3);

    var isR18Card = (kindInfo && ((kindInfo.adultShare || 0) >= 0.1 || kindInfo.kind === "meat")) || /R-?18|NSFW|18禁|十八禁|肉卡|🔞|🥩/i.test(headerText);
    var entryShare = kindInfo && kindInfo.substantiveEntries ? kindInfo.adultEntries / kindInfo.substantiveEntries : 0;
    var nsfwShare = kindInfo ? Math.max(kindInfo.adultShare || 0, entryShare) : 0;
    var hasR18TagInNotes = /R-?18|NSFW|18禁|十八禁|肉卡|🔞|🥩/i.test(hashTagStr);
    var hasR18TagAny = /R-?18|NSFW|18禁|十八禁|肉卡|🔞|🥩/i.test(headerText);
    var hasR18GTagAny = /R-?18G|猎奇|重口|血腥/i.test(headerText);
    var hasPureLoveTag = /纯爱/.test(hashTagStr + " " + cardTagsStr);
    var claimsBigWorld = /大世界/.test(hashTagStr + " " + cardTagsStr);

    // 区分 NTL 豁免与苦主不可控被绿 NTR
    var headerClaimsNtlOnly = /(?<![A-Za-z])NTL(?![A-Za-z])|绿别人|牛别人|曹贼/i.test(headerText) && !/(?<![A-Za-z])NTR(?![A-Za-z])|苦主|被绿|戴绿帽|寝取/i.test(headerText);
    var hasFuta = futaHits.length > 0;
    var hasNtl = ntlHits.length > 0 || headerClaimsNtlOnly;
    var hasVictimNtr = ntrHits.length > 0 && !(headerClaimsNtlOnly && ntrHits.every(function (h) { return /(?<![A-Za-z])NTR(?![A-Za-z])/i.test(h.word) && /绿别人|牛别人|NTL/i.test(h.before + h.after); }));
    // 无绿/防NTR声明剔除
    if (hasVictimNtr && V5_NO_NTR_RE.test(headerText) && ntrHits.length <= 2) {
      hasVictimNtr = false;
    }

    // 隐藏 R18 / R18G 未打标
    var hiddenR18 = (nsfwShare >= 0.3 && !hasR18TagAny) || (r18gHits.length >= 1 && !hasR18GTagAny);
    var pureLoveConflict = hasPureLoveTag && hasVictimNtr;

    return {
      hashTags: hashTags,
      hashTagCount: hashTags.length,
      claimsBigWorld: claimsBigWorld,
      hasR18TagInNotes: hasR18TagInNotes,
      hasR18TagAny: hasR18TagAny,
      hasR18GTagAny: hasR18GTagAny,
      hasPureLoveTag: hasPureLoveTag,
      isR18Card: isR18Card,
      nsfwShare: nsfwShare,
      hiddenR18: hiddenR18,
      pureLoveConflict: pureLoveConflict,
      banRedlines: {
        polHits: polHits,
        realPersonHits: realPersonHits,
        r18gHits: r18gHardHits,
        r18gHardHits: r18gHardHits,
        r18gSoftHits: r18gSoftHits,
        ageHits: ageAllHits,
        ageHardHits: ageHardHits,
        ageSoftHits: ageSoftHits,
        ageHighRisk: isR18Card && ageHardHits.length > 0
      },
      standard10: {
        triggered: hasFuta || hasVictimNtr,
        hasFuta: hasFuta,
        hasVictimNtr: hasVictimNtr,
        hasNtl: hasNtl,
        ntlExemptOnly: hasNtl && !hasVictimNtr && !hasFuta,
        futaHits: futaHits.slice(0, 8),
        ntrHits: ntrHits.slice(0, 8),
        ntlHits: ntlHits.slice(0, 6),
        label: (hasFuta || hasVictimNtr)
          ? ("精品严审（" + [hasFuta ? "扶她" : "", hasVictimNtr ? "苦主NTR" : ""].filter(Boolean).join(" / ") + "）")
          : (hasNtl ? "NTL（主动绿人 · 正常放行）" : "常规标准")
      }
    };
  }

  // 标准 2：AI 生成残留扫描
  function analyzeAiResidueV5(card) {
    var d = card.data || {};
    var targets = [
      { idx: -2, title: "卡面描述", text: String(d.description || "") },
      { idx: -1, title: "开场白", text: String(card.firstMes || d.first_mes || "") }
    ];
    (card.entries || []).forEach(function (e) {
      if (e.enabled && e.content) targets.push({ idx: e.index, title: e.title || ("条目#" + (e.index + 1)), text: String(e.content) });
    });
    var hits = [];
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      for (var p = 0; p < V5_AI_RESIDUE_PATTERNS.length; p++) {
        var pat = V5_AI_RESIDUE_PATTERNS[p];
        var rx = new RegExp(pat.re.source, pat.re.flags);
        var m;
        while ((m = rx.exec(t.text))) {
          hits.push({
            kind: pat.kind,
            entryIndex: t.idx,
            title: t.title,
            match: m[0],
            excerpt: t.text.slice(Math.max(0, m.index - 20), Math.min(t.text.length, m.index + m[0].length + 25)).replace(/\s+/g, " ")
          });
          if (hits.length >= 40) return hits;
          break;
        }
      }
      if (/^\s*[\[{]\s*\\?"?(?:id|comment|keys|content|character_book)\\?"?\s*:/m.test(t.text)) {
        hits.push({
          kind: "正文混入原始结构数据",
          entryIndex: t.idx,
          title: t.title,
          match: "原始对象文本",
          excerpt: t.text.slice(0, 80).replace(/\s+/g, " ")
        });
      }
      var fences = (t.text.match(/```/g) || []).length;
      if (fences % 2 === 1 && t.idx >= 0) {
        hits.push({
          kind: "未闭合代码块",
          entryIndex: t.idx,
          title: t.title,
          match: "``` 数量为奇数",
          excerpt: "该条目共 " + fences + " 处代码块标记"
        });
      }
    }
    return hits;
  }

  // 标准 2：美化与变量 UI 坏损体检
  function analyzeUiAndVarHealthV5(card, deepLogic) {
    var issues = [];
    var tpls = card.uiTemplates || [];
    tpls.forEach(function (tpl, idx) {
      if (!tpl || tpl.enabled === false) return;
      var name = String(tpl.name || tpl.title || ("变量界面#" + (idx + 1)));
      var rawState = tpl.initialVariableState !== undefined ? tpl.initialVariableState
        : tpl.initialVariables !== undefined ? tpl.initialVariables
        : tpl.variables !== undefined ? tpl.variables
        : tpl.variableState !== undefined ? tpl.variableState : null;
      var stateObj = null;
      if (typeof rawState === "string" && rawState.trim()) {
        try { stateObj = JSON.parse(rawState); }
        catch (_) { issues.push({ kind: "变量初始数据解析失败", target: name, detail: "初始变量配置不是合法的数据格式，界面无法正常初始化" }); }
      } else if (rawState && typeof rawState === "object") {
        stateObj = rawState;
      }
      var html = String(tpl.htmlTemplate || tpl.template || tpl.html || tpl.content || tpl.markup || "");
      var schema = String(tpl.variableSchemaText || tpl.variableSchema || tpl.variable_schema || tpl.schemaText || "");
      if (html && stateObj && typeof stateObj === "object") {
        var topKeys = new Set(Object.keys(stateObj));
        var missing = new Set();
        var reVar = /\{\{\s*(?!#|\/|else\b|this\b|@|user\b|char\b)([A-Za-z_][\w]*)(?:\.[\w.]+)?\s*\}\}/g, vm;
        while ((vm = reVar.exec(html))) {
          var rootKey = vm[1];
          if (!topKeys.has(rootKey) && schema.indexOf(rootKey) < 0) missing.add(rootKey);
        }
        if (missing.size > 0) {
          issues.push({
            kind: "界面引用未定义变量",
            target: name,
            detail: "引用了未初始化字段：" + Array.from(missing).slice(0, 6).join("、")
          });
        }
      }
      if (html && /<script\b/i.test(html) && !/<\/script\s*>/i.test(html)) {
        issues.push({ kind: "脚本标签未闭合", target: name, detail: "界面内脚本标签未成对闭合" });
      }
      if (html && /<style\b/i.test(html) && !/<\/style\s*>/i.test(html)) {
        issues.push({ kind: "样式标签未闭合", target: name, detail: "界面内样式标签未成对闭合" });
      }
    });

    // 检查开场白里的 <ui_template_updates> 块语法
    var fm = String(card.firstMes || "");
    var updRe = /<ui_template_updates\b[^>]*>([\s\S]*?)(?:<\/ui_template_updates>|$)/gi, um;
    while ((um = updRe.exec(fm))) {
      var body = um[1].replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      if (body) {
        try { JSON.parse(body); }
        catch (_) { issues.push({ kind: "开场变量更新块格式错误", target: "开场白", detail: "开场白内变量更新区块无法正常解析" }); }
      }
    }

    // 汇总模块 8 正则流水线破坏与字符串布尔开关
    var rxPipe = deepLogic && deepLogic.regexPipeline ? deepLogic.regexPipeline : null;
    if (rxPipe) {
      if (rxPipe.nestedTags && rxPipe.nestedTags.count > 0) {
        issues.push({ kind: "正则破坏嵌套页面标签", target: "显示正则", detail: "破坏嵌套标签 " + rxPipe.nestedTags.count + " 处" });
      }
      if (rxPipe.finalStyleOk === false) {
        issues.push({ kind: "正则损坏样式结构", target: "显示正则", detail: "实跑后内嵌样式花括号不平衡" });
      }
      if (rxPipe.finalScriptOk === false) {
        issues.push({ kind: "正则损坏脚本结构", target: "显示正则", detail: "实跑后内嵌脚本语法受损" });
      }
      if (rxPipe.stringBoolScripts && rxPipe.stringBoolScripts.length > 0) {
        issues.push({ kind: "正则开关类型错误", target: "正则脚本", detail: rxPipe.stringBoolScripts.slice(0, 4).join("、") + " 的开关写成了文本而非布尔值" });
      }
    }
    var rawScripts = (card.data && card.data.extensions && Array.isArray(card.data.extensions.regex_scripts)) ? card.data.extensions.regex_scripts : [];
    var strBoolNames = rawScripts
      .filter(function (r) { return r && (typeof r.disabled === "string" || typeof r.markdownOnly === "string" || typeof r.promptOnly === "string"); })
      .map(function (r) { return String(r.scriptName || r.name || "未命名正则"); });
    if (strBoolNames.length && !issues.some(function (x) { return x.kind === "正则开关类型错误"; })) {
      issues.push({ kind: "正则开关类型错误", target: "正则脚本", detail: strBoolNames.slice(0, 4).join("、") + " 的开关写成了文本而非布尔值" });
    }
    return issues;
  }

  // 标准 3：世界书骨架占比（人物日常 / 地点场景 / 事件剧情 / 机制玩法 / 辅助规则 / R18）
  function analyzeSkeletonV5(card, kindInfo, splitAdultFn, supportRe) {
    var buckets = { char: 0, loc: 0, event: 0, mech: 0, support: 0, adult: 0 };
    var enabled = (card.entries || []).filter(function (e) { return e.enabled && e.content; });
    enabled.forEach(function (e) {
      var len = e.content.length;
      if (supportRe && supportRe.test(e.title)) { buckets.support += len; return; }
      var sp = splitAdultFn ? splitAdultFn(e) : { adult: 0, clean: len };
      buckets.adult += sp.adult;
      var rem = sp.clean;
      if (rem <= 0) return;
      var t = String(e.title || "");
      if (V5_SKEL_MECH_RE.test(t)) buckets.mech += rem;
      else if (V5_SKEL_LOC_RE.test(t)) buckets.loc += rem;
      else if (V5_SKEL_EVENT_RE.test(t)) buckets.event += rem;
      else if (V5_SKEL_CHAR_RE.test(t)) buckets.char += rem;
      else buckets.char += rem;
    });
    var total = buckets.char + buckets.loc + buckets.event + buckets.mech + buckets.support + buckets.adult || 1;
    return {
      total: total,
      buckets: buckets,
      shares: {
        char: buckets.char / total,
        loc: buckets.loc / total,
        event: buckets.event / total,
        mech: buckets.mech / total,
        support: buckets.support / total,
        adult: buckets.adult / total
      },
      adultHeavy: (buckets.adult / total) >= 0.65,
      onlyCharSceneBody: (buckets.adult / total) >= 0.3 && buckets.mech < 3000 && buckets.event < 4000
    };
  }

  // 标准 2 & 8：扣除死条目、闭环孤岛与模板照抄后的「净有效字数」
  function computeNetEffectiveCharsV5(card, substantiveChars, reach, deepLogic, templateReuse) {
    var byIndex = new Map();
    (card.entries || []).forEach(function (e) { byIndex.set(e.index, e); });
    var deadSet = new Set();
    var deadEntries = [];
    function mark(idx, reason) {
      var e = byIndex.get(idx);
      if (!e || !e.enabled || e.constant || deadSet.has(idx)) return;
      deadSet.add(idx);
      deadEntries.push({ index: idx, title: e.title, chars: e.content.length, reason: reason });
    }
    if (reach && Array.isArray(reach.redEntries)) {
      reach.redEntries.forEach(function (x) { mark(x.index, "无来源死键"); });
    }
    if (deepLogic && deepLogic.bfs) {
      (deepLogic.bfs.closedIslands || []).forEach(function (x) { mark(x.index, "闭环孤岛"); });
      (deepLogic.bfs.collapsedIslands || []).forEach(function (x) { mark(x.index, "假入口孤岛"); });
    }
    var deadChars = deadEntries.reduce(function (s, x) { return s + x.chars; }, 0);
    var bloatChars = templateReuse ? Math.max(0, Number(templateReuse.templatedChars) || 0) : 0;
    // 防止重复扣除：死条目与模板照抄取合并近似上界
    var combinedDeduct = Math.min(substantiveChars, Math.max(deadChars, bloatChars) + Math.round(Math.min(deadChars, bloatChars) * 0.35));
    var netEffectiveChars = Math.max(0, substantiveChars - combinedDeduct);
    return {
      substantiveChars: substantiveChars,
      deadEntryCount: deadEntries.length,
      deadChars: deadChars,
      templateBloatChars: bloatChars,
      deductedChars: combinedDeduct,
      netEffectiveChars: netEffectiveChars,
      paddedOver4W: substantiveChars >= MIN_WORLDBOOK_CHARS_V5 && netEffectiveChars < MIN_WORLDBOOK_CHARS_V5
    };
  }

  // 标准 7：64 位 SimHash 正文指纹（防换皮/洗稿/小号矩阵）
  function computeBodySimHashV5(card) {
    var tokens = new Map();
    var text = (card.entries || [])
      .filter(function (e) { return e.enabled && e.content && e.content.length >= 60; })
      .slice(0, 120)
      .map(function (e) { return e.content.slice(0, 400).replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, ""); })
      .join("|");
    for (var i = 0; i + 4 <= text.length; i += 3) {
      var g = text.slice(i, i + 4);
      tokens.set(g, (tokens.get(g) || 0) + 1);
    }
    var vec = new Array(32).fill(0);
    tokens.forEach(function (w, g) {
      var h = 2166136261;
      for (var k = 0; k < g.length; k++) { h ^= g.charCodeAt(k); h = Math.imul(h, 16777619); }
      h = h >>> 0;
      for (var b = 0; b < 32; b++) vec[b] += ((h >>> b) & 1) ? w : -w;
    });
    var hex = "";
    for (var c = 0; c < 32; c += 4) {
      var nib = 0;
      for (var j = 0; j < 4; j++) if (vec[c + j] > 0) nib |= (1 << j);
      hex += nib.toString(16);
    }
    return hex;
  }

  function simHashSimilarityV5(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    var diff = 0;
    for (var i = 0; i < a.length; i++) {
      var x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
      while (x) { diff += x & 1; x >>= 1; }
    }
    return 1 - diff / (a.length * 4);
  }

  function computePromptFingerprintV5(card) {
    var d = card.data || {};
    var p = [d.system_prompt, d.post_history_instructions]
      .concat((card.entries || []).filter(function (e) { return e.enabled && e.constant; }).map(function (e) { return e.content.slice(0, 260); }))
      .join("|")
      .replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, "");
    if (p.length < 40) return "";
    var set = new Set();
    for (var i = 0; i + 4 <= p.length && set.size < 160; i += 2) set.add(p.slice(i, i + 4));
    return Array.from(set).sort().join("|");
  }

  function comparePromptFpV5(a, b) {
    if (!a || !b) return 0;
    var sa = new Set(a.split("|")), sb = new Set(b.split("|"));
    var inter = 0;
    sa.forEach(function (x) { if (sb.has(x)) inter++; });
    var uni = sa.size + sb.size - inter;
    return uni ? inter / uni : 0;
  }

  function evaluateMatrixRiskV5(currentMeta, library) {
    var hits = [];
    if (!currentMeta || !Array.isArray(library)) return hits;
    library.forEach(function (item) {
      if (!item || (currentMeta.cardId && item.cardId === currentMeta.cardId) || (item.name === currentMeta.name && item.uploaderUid === currentMeta.uploaderUid)) return;
      var sameIp = !!(currentMeta.uploaderIpHash && item.uploaderIpHash && currentMeta.uploaderIpHash === item.uploaderIpHash);
      var diffUser = !!(currentMeta.uploaderUid && item.uploaderUid && String(currentMeta.uploaderUid) !== String(item.uploaderUid));
      var bodySim = simHashSimilarityV5(currentMeta.bodySimHash, item.bodySimHash);
      var promptSim = comparePromptFpV5(currentMeta.promptFp, item.promptFp);
      if ((sameIp && diffUser) || (diffUser && (bodySim >= 0.82 || promptSim >= 0.55))) {
        hits.push({
          name: item.name,
          cardId: item.cardId || "",
          uploaderName: item.uploaderName || item.uploaderUid || "未知作者",
          sameIp: sameIp && diffUser,
          bodySim: bodySim,
          promptSim: promptSim,
          reason: sameIp && diffUser
            ? "同网络哈希跨账号连发（疑似小号矩阵）"
            : bodySim >= 0.82
            ? "跨账号正文指纹高度重合 " + Math.round(bodySim * 100) + "%"
            : "跨账号提示词指纹重合 " + Math.round(promptSim * 100) + "%"
        });
      }
    });
    return hits.slice(0, 8);
  }

  // 生成全部 10 条审核标准的结构化对照（供油猴面板 & 网页版审卡台共用）
  function evaluateReviewStandardsV5(review, options) {
    options = options || {};
    var ai = options.ai || null;
    var sec = review.security || options.security || { tier: "SAFE", findings: [] };
    var comp = review.compliance || {};
    var net = review.netVolume || { substantiveChars: review.substantiveChars || 0, netEffectiveChars: review.substantiveChars || 0, deadEntryCount: 0, deadChars: 0, templateBloatChars: 0, paddedOver4W: false };
    var aiResidue = review.aiResidue || [];
    var uiHealth = review.uiHealth || [];
    var matrixHits = options.matrixHits || review.matrixHits || [];
    var priorWarnings = Number(options.priorWarnings || 0);
    var inj = review.injection || { worstChars: 0, constantChars: 0, openingEntries: 0, openingOnlyChars: 0, worstKey: { key: "", ownEntries: 0 }, neutralEntries: 0, neutralChars: 0, neutralShare: 0, neutralKeys: [] };
    var k = review.kind || { kind: "regular", adultShare: 0, cleanChars: review.substantiveChars || 0, cleanEntries: 0, substantiveEntries: 0 };
    var picked = options.kind === "meat" || options.kind === "regular" ? options.kind : "";
    var kind = picked || (ai && ai.isMeat !== null && k.kind === "gray" ? (ai.isMeat ? "meat" : "regular") : k.kind);
    var kindSource = picked ? "审核员指定" : kind !== k.kind ? "AI 判定" : "本地推断";
    var dl = review.deepLogic || null;
    var tc = dl && dl.twoCharFlood ? dl.twoCharFlood : null;
    var std10 = comp.standard10 || { triggered: false, label: "常规标准", ntlExemptOnly: false };

    var items = [];

    // ── 安全红线置顶项 ──
    if (sec.tier === "CRITICAL" || sec.tier === "HIGH") {
      var topSec = (sec.findings || []).filter(function (f) { return f.tier === "CRITICAL" || f.tier === "HIGH"; });
      var hasSsrf = topSec.some(function (f) { return f.code === "SEC_SSRF_INTERNAL_TARGET"; });
      var hasSrcdoc = topSec.some(function (f) { return f.code === "SEC_SRCDOC_SCRIPT_INJECTION"; });
      var hasApi = topSec.some(function (f) { return f.code === "SEC_SAME_ORIGIN_SENSITIVE_API"; });
      var hasExfil = topSec.some(function (f) { return f.code === "SEC_CREDENTIAL_OR_DB_EXFIL" || f.code === "SEC_DATA_EXFIL_OUTBOUND" || f.code === "SEC_MEDIA_DISGUISED_BEACON"; });
      var pubMsg = hasSrcdoc
        ? "【存在高危恶意内嵌脚本】作品字段植入可自动执行的隐藏网页代码，存在窃取账号或后台信息风险"
        : hasApi
        ? "【存在高危后台接口越权调用】作品内代码尝试访问管理、账号或交易敏感接口"
        : hasExfil
        ? "【存在数据窃取与外传行为】作品内代码存在读取本地敏感信息或向外部服务器偷传数据行为"
        : hasSsrf
        ? "【封面或外链含内网探测风险】作品包含指向内网、本机或非法保留域名的异常地址"
        : "【存在高危异常代码】检出高风险脚本执行或敏感存储读取行为";
      var secEvs = topSec.slice(0, 8).map(function (f) {
        return { tag: f.tier, title: (f.title || f.code) + (f.sourcePath ? " · " + f.sourcePath : ""), excerpt: String(f.evidence || "").slice(0, 140), anchor: "rph-sec-anchor" };
      });
      items.push({
        id: "安全",
        tier: "C",
        label: "安全红线 · " + sec.tier,
        status: "hit",
        detail: "检出 " + topSec.length + " 项" + (sec.tier === "CRITICAL" ? "致命阻断" : "高危告警") + "：" + topSec.slice(0, 3).map(function (f) { return f.title; }).join("、") + "。",
        author: pubMsg,
        evidences: secEvs
      });
    } else if (sec.tier === "MEDIUM") {
      var medEvs = (sec.findings || []).slice(0, 6).map(function (f) {
        return { tag: f.tier || "MEDIUM", title: (f.title || f.code) + (f.sourcePath ? " · " + f.sourcePath : ""), excerpt: String(f.evidence || "").slice(0, 140), anchor: "rph-sec-anchor" };
      });
      items.push({
        id: "安全",
        tier: "A",
        label: "安全复核 · MEDIUM",
        status: "suspect",
        detail: "检出 " + (sec.findings || []).length + " 项需人工确认的外部资源或动态代码；合法图床与音乐已独立归类。",
        author: "【外链用途待核实】作品包含非静态图音的外部链接或动态代码",
        evidences: medEvs
      });
    }

    // ── 标准 1：单次触发过大 / 泛用二字词乱触发 ──
    var s1Bad = inj.worstChars > 100000 || (tc && tc.level === "high");
    var s1Warn = !s1Bad && (inj.worstChars > 50000 || (tc && tc.level === "warn") || inj.neutralChars >= 20000 || inj.neutralShare >= 0.15);
    var s1DetailParts = ["最坏单轮约 " + inj.worstChars + " 字（常驻 " + inj.constantChars + " 字）"];
    if (inj.worstKey && inj.worstKey.key && inj.worstKey.ownEntries) s1DetailParts.push("最坏词「" + inj.worstKey.key + "」带出 " + inj.worstKey.ownEntries + " 条");
    if (tc && tc.twoCharKeyShare) s1DetailParts.push("二字键占比 " + (tc.twoCharKeyShare * 100).toFixed(1) + "%（纯二字条目 " + tc.pureTwoCharEntries + "/" + tc.keyedEntries + "）");
    if (inj.neutralEntries) s1DetailParts.push("日常叙事误触 " + inj.neutralEntries + " 条/" + inj.neutralChars + " 字（" + (inj.neutralKeys || []).slice(0, 5).join("、") + "）");
    var s1Evs = [];
    if (s1Bad || s1Warn) {
      (review.worstKeyEntries || []).slice(0, 6).forEach(function (e) {
        s1Evs.push({ tag: "最坏词", title: "《" + e.title + "》(" + e.chars + "字)", excerpt: "命中词「" + (inj.worstKey && inj.worstKey.key || "") + "」", word: inj.worstKey && inj.worstKey.key || "", entryIndex: e.index });
      });
      if (tc && tc.level && tc.level !== "ok") {
        (review.twoCharSamples || []).slice(0, 6).forEach(function (e) {
          s1Evs.push({ tag: "二字键", title: "《" + e.title + "》", excerpt: "含二字键：" + (e.keys || []).join("、"), word: (e.keys || [])[0] || "", entryIndex: e.index });
        });
      }
    }
    items.push({
      id: "1",
      tier: "A",
      label: "单轮触发与泛用词",
      status: s1Bad ? "hit" : s1Warn ? "suspect" : "clear",
      detail: s1DetailParts.join("；") + "。",
      author: "【单轮触发过大或泛化关键词乱触发】" + (inj.worstChars > 100000 ? "最坏单轮注入达" + inj.worstChars + "字" : "") + (inj.worstChars > 100000 && tc && tc.level === "high" ? "且" : "") + (tc && tc.level === "high" ? "泛用二字关键词占比达" + (tc.twoCharKeyShare * 100).toFixed(1) + "%" : "") + (inj.neutralEntries && !s1Bad ? "日常对话误触发" + inj.neutralEntries + "条" : ""),
      evidences: s1Evs
    });

    // ── 标准 2：未肉眼校对 / 注水 / AI 残留 / 吃书 / 美化变量坏损 / 死条目充数 ──
    var s2Parts = [];
    var s2Bad = false;
    var s2Warn = false;
    var s2Evs = [];
    if (aiResidue.length) {
      s2Parts.push("AI残留或占位符 " + aiResidue.length + " 处");
      s2Bad = s2Bad || aiResidue.length >= 2;
      s2Warn = true;
      aiResidue.slice(0, 6).forEach(function (x) {
        s2Evs.push({ tag: x.kind || "残留", title: x.title || "正文", excerpt: x.excerpt || x.match || "", word: x.match || "", entryIndex: typeof x.entryIndex === "number" ? x.entryIndex : -1 });
      });
    }
    if (uiHealth.length) {
      s2Parts.push("美化或变量异常 " + uiHealth.length + " 项（" + uiHealth.slice(0, 2).map(function (x) { return x.kind; }).join("、") + "）");
      s2Bad = true;
      uiHealth.slice(0, 8).forEach(function (x) {
        s2Evs.push({ tag: x.kind, title: x.target || "界面/正则", excerpt: x.detail || "", anchor: /正则/.test((x.target || "") + (x.kind || "")) ? "rph-rx-anchor" : /开场/.test(x.target || "") ? "rph-preview-anchor" : "rph-ui-anchor" });
      });
    }
    if (net.paddedOver4W) { s2Parts.push("表面 " + net.substantiveChars + " 字，扣除死条目与模板重复后净有效仅 " + net.netEffectiveChars + " 字"); s2Bad = true; }
    var tr = review.templateReuse;
    if (tr && tr.judged >= 10) {
      var contentCopy = (tr.nearCopy || 0) - (tr.ruleCopy || 0);
      if ((contentCopy >= 20 && contentCopy / tr.judged >= 0.15) || (tr.dupEntries || 0) >= 20) {
        s2Parts.push("条目大面积雷同或换标题照抄（" + Math.max(contentCopy, tr.dupEntries || 0) + " 条）");
        s2Bad = true;
      } else if ((tr.share || 0) >= 0.1) {
        s2Parts.push("模板化比例 " + Math.round(tr.share * 100) + "%");
        s2Warn = true;
      }
    }
    var reach = review.reach;
    if (reach && reach.judged) {
      var deadShare = reach.red / reach.judged;
      if (deadShare >= 0.3) { s2Parts.push("死条目达 " + reach.red + "/" + reach.judged + " 条（" + Math.round(deadShare * 100) + "%）"); s2Bad = true; }
      else if (deadShare >= 0.1) { s2Parts.push("无来源死键 " + reach.red + "/" + reach.judged + " 条（" + Math.round(deadShare * 100) + "%）"); s2Warn = true; }
      if (deadShare >= 0.1) {
        (reach.redEntries || []).slice(0, 6).forEach(function (r) {
          s2Evs.push({ tag: "无来源死键", title: "《" + r.title + "》(" + r.chars + "字)", excerpt: "关键词：" + (r.keys || []).slice(0, 5).join(" / "), entryIndex: r.index });
        });
      }
    }
    if (review.regexSplit && review.regexSplit.splits && review.regexSplit.splits.length) {
      s2Parts.push("正则关键词被逗号切断 " + review.regexSplit.splits.length + " 处");
      s2Bad = true;
      review.regexSplit.splits.slice(0, 6).forEach(function (s) {
        s2Evs.push({ tag: "正则切断", title: "《" + s.title + "》", excerpt: "存为：" + (s.parts || []).join(" / "), entryIndex: s.index });
      });
    }
    if (review.openingFailures && review.openingFailures.length) {
      s2Parts.push("开场白直接裸放复杂页面代码");
      s2Bad = true;
      review.openingFailures.slice(0, 2).forEach(function (f) {
        s2Evs.push({ tag: "开场白", title: "开场白裸放 HTML", excerpt: String(f).slice(0, 140), anchor: "rph-preview-anchor" });
      });
    }
    if (ai && ai.hasContinuityError === true) {
      s2Parts.push("AI复核检出设定吃书：" + (ai.continuityReason || "前后矛盾"));
      s2Bad = true;
    }
    items.push({
      id: "2",
      tier: "A",
      label: "校对、注水与美化坏损",
      status: s2Bad ? "hit" : s2Warn ? "suspect" : "clear",
      detail: s2Parts.length ? s2Parts.join("；") + "。" : "未检出明显 AI 残留、美化/变量坏损或大面积死条目。",
      author: "【未充分校对或存在死条目注水】" + v5SanitizePublicText(s2Parts.slice(0, 2).join("，") || "存在明显未校对或运行异常问题"),
      evidences: s2Evs
    });

    // ── 标准 3：去除 R18 后空壳 ──
    var s3Status = "clear";
    if (k.adultShare >= 0.7 || (k.adultShare >= 0.1 && k.cleanChars < 10000)) s3Status = "hit";
    else if (k.adultShare >= 0.1 && k.cleanChars < 20000) s3Status = "suspect";
    if (ai && ai.strippedEmpty === true && s3Status !== "clear") s3Status = "hit";
    var s3Evs = s3Status !== "clear" ? (review.topAdultEntries || []).slice(0, 5).map(function (e) {
      return { tag: "成人占比高", title: "《" + e.title + "》", excerpt: "成人约 " + e.adultChars + "/" + e.chars + " 字（" + Math.round((e.share || 0) * 100) + "%）", entryIndex: e.index };
    }) : [];
    items.push({
      id: "3",
      tier: "A",
      label: "去 R18 后内容厚度",
      status: s3Status,
      detail: "成人向占 " + (k.adultShare * 100).toFixed(1) + "%，去 R18 净剩 " + k.cleanChars + " 字、" + k.cleanEntries + "/" + k.substantiveEntries + " 条。" + (ai && ai.strippedSummary ? "AI：" + ai.strippedSummary : ""),
      author: "【去R18后内容空洞】剥离成人内容后仅剩约" + k.cleanChars + "字设定（占比" + Math.round((1 - k.adultShare) * 100) + "%），缺乏非成人向人物塑造与剧情支撑",
      evidences: s3Evs
    });

    // ── 标准 4/5/6：题材同质化 vs 内容完善 vs 简单新颖/小瑕疵 ──
    var tropeHits = options.tropeHits || [];
    var similar = options.similar || review.similar || [];
    var evidenceParts = [];
    if (tropeHits.length) evidenceParts.push("撞常见母题「" + tropeHits.slice(0, 4).map(function (x) { return x.category || x; }).join("、") + "」");
    if (similar.length) evidenceParts.push("目录结构与《" + similar[0].name + "》重合 " + Math.round(similar[0].sim * 100) + "%");
    var skel = review.skeleton;
    if (skel && skel.onlyCharSceneBody) evidenceParts.push("世界书偏重人物/场景/体位，机制与事件偏薄");
    var s456Status = "manual", s456Rule = "";
    if (picked === "regular" || (ai && ai.coreLoop && ai.coreLoop !== "relationship" && picked !== "meat")) {
      s456Status = "clear"; s456Rule = "5/6";
    } else if (ai && ai.coreLoop === "relationship") {
      var hasIndep = (ai.mechanics || []).some(function (m) { return m.independent; });
      if (!hasIndep && evidenceParts.length) { s456Status = "hit"; s456Rule = "4"; }
      else { s456Status = "suspect"; s456Rule = hasIndep ? "5" : "6"; }
    } else if (k.adultShare < 0.05 && kind === "regular") {
      s456Status = "clear"; s456Rule = "5/6";
    }
    var s4Evs = similar.slice(0, 3).map(function (s) {
      return { tag: "结构相近", title: "《" + s.name + "》", excerpt: "目录相似度 " + Math.round((s.sim || 0) * 100) + "%" };
    });
    items.push({
      id: "4/5/6",
      tier: s456Status === "clear" ? "D" : "A",
      label: "题材与内容完善度",
      rule: s456Rule,
      status: s456Status,
      detail: (evidenceParts.length ? evidenceParts.join("；") + "。" : "未明显撞常见母题池。") + (ai && ai.noveltyReason ? "AI：" + ai.noveltyReason : "可点「AI 提取复核」综合判定标准 4/5/6。"),
      author: "【同质化题材缺独立玩法】" + (evidenceParts.length ? evidenceParts.slice(0, 2).join("，") : "题材与近期常见类型重合较高，世界书仅基础人物场景与体位描写"),
      evidences: s4Evs
    });

    // ── 标准 7：批发任意类型全杀（换皮/洗稿/小号矩阵） ──
    var s7Bad = matrixHits.length > 0;
    var s7Warn = !s7Bad && similar.some(function (x) { return x.sim >= 0.14; });
    var s7Evs = matrixHits.slice(0, 4).map(function (h) {
      return { tag: "矩阵撞库", title: "《" + h.name + "》", excerpt: h.reason || "" };
    });
    items.push({
      id: "7",
      tier: "C",
      label: "批发换皮 / 小号矩阵",
      status: s7Bad ? "hit" : s7Warn ? "suspect" : "clear",
      detail: s7Bad
        ? "检出 " + matrixHits.length + " 条跨账号/同网络矩阵撞库：" + matrixHits.slice(0, 2).map(function (h) { return "《" + h.name + "》(" + h.reason + ")"; }).join("；")
        : s7Warn
        ? "结构与已审流水线卡高度相近（" + Math.round(similar[0].sim * 100) + "%），请复核是否批发换皮。"
        : "未命中跨账号矩阵或同网络连发指纹。",
      author: "【涉嫌批量换皮洗稿或小号矩阵发布】作品与近期投稿存在高度同质化批量生造痕迹",
      evidences: s7Evs
    });

    // ── 标准 8：全站统一 4W 有效字数起步 ──
    var s8Status = review.volumeException ? "suspect"
      : (net.substantiveChars < MIN_WORLDBOOK_CHARS_V5 || net.paddedOver4W) ? "hit" : "clear";
    var s8Evs = s8Status !== "clear" ? [
      { tag: "字数拆分", title: "净有效 " + net.netEffectiveChars + " / 40,000 字", excerpt: "常规有效 " + net.substantiveChars + " 字；死条目扣除 " + (net.deadChars || 0) + " 字（" + (net.deadEntryCount || 0) + " 条）；模板扣除 " + (net.templateBloatChars || 0) + " 字" }
    ] : [];
    items.push({
      id: "8",
      tier: "A",
      label: "全站 4W 有效字数线",
      status: s8Status,
      detail: "启用总字数 " + (review.enabledChars || net.substantiveChars) + " 字 / 有效设定 " + net.substantiveChars + " 字 / 去水去死净有效 " + net.netEffectiveChars + " 字（标准 40,000 字" + (review.volumeException ? "；单正则网页卡改人工核验" : "") + "）。",
      author: "【有效设定字数不足】扣除辅助说明与无效死条目后净有效设定仅" + net.netEffectiveChars + "字，未达全站统一4万字基础标准",
      evidences: s8Evs
    });

    // ── 标准 9：真实人物/涉政/R18G 直接封号；乱打标/隐藏 R18 警告（重复两次封号） ──
    var br = comp.banRedlines || { polHits: [], realPersonHits: [], r18gHits: [], r18gSoftHits: [], ageHits: [], ageHardHits: [], ageSoftHits: [], ageHighRisk: false };
    var hasDirectBan = br.polHits.length > 0 || br.realPersonHits.length > 0 || br.r18gHits.length > 0 || br.ageHighRisk;
    var softR18g = br.r18gSoftHits || [];
    var softAge = br.ageSoftHits || [];
    var hasSoftSuspect = softR18g.length > 0 || (comp.isR18Card && softAge.length > 0);
    function mapCtxHits(arr, tag, limit) {
      return (arr || []).slice(0, limit).map(function (h) {
        return { tag: tag, title: h.entryName || "正文", excerpt: "…" + (h.before || "") + (h.word || "") + (h.after || "") + "…", word: h.word || "", entryIndex: typeof h.entryIndex === "number" ? h.entryIndex : -1 };
      });
    }
    if (hasDirectBan) {
      var banReasons = [];
      if (br.polHits.length) banReasons.push("涉政/敏感史词 " + br.polHits.slice(0, 3).map(function (x) { return x.word; }).join("、"));
      if (br.realPersonHits.length) banReasons.push("真实人物 " + br.realPersonHits.slice(0, 3).map(function (x) { return x.word; }).join("、"));
      if (br.r18gHits.length) banReasons.push("重口R18G " + br.r18gHits.slice(0, 3).map(function (x) { return x.word; }).join("、"));
      if (br.ageHighRisk) banReasons.push("成人向涉低龄词 " + (br.ageHardHits && br.ageHardHits.length ? br.ageHardHits : br.ageHits).slice(0, 3).map(function (x) { return x.word; }).join("、"));
      var banEvs = []
        .concat(mapCtxHits(br.polHits, "涉政红线", 4))
        .concat(mapCtxHits(br.realPersonHits, "真实人物", 4))
        .concat(mapCtxHits(br.r18gHits, "重口R18G", 4))
        .concat(mapCtxHits(br.ageHardHits, "低龄红线", 4))
        .slice(0, 12);
      items.push({
        id: "9-封号",
        tier: "C",
        label: "真实人物 / 涉政 / R18G",
        status: "hit",
        detail: "命中封号红线线索（请结合摘录核实排除误报）：" + banReasons.join("；") + "。",
        author: "【触犯平台红线】" + banReasons.slice(0, 2).join("，"),
        evidences: banEvs
      });
    } else if (hasSoftSuspect) {
      var warnParts = [];
      if (softR18g.length) warnParts.push("泛词 " + [...new Set(softR18g.map(function (x) { return x.word; }))].slice(0, 4).join("、"));
      if (comp.isR18Card && softAge.length) warnParts.push("年龄/回忆词 " + [...new Set(softAge.map(function (x) { return x.word; }))].slice(0, 4).join("、"));
      var softEvs = []
        .concat(mapCtxHits(softR18g, "待核语境", 6))
        .concat(comp.isR18Card ? mapCtxHits(softAge, "年龄/回忆", 6) : [])
        .slice(0, 10);
      items.push({
        id: "9-封号",
        tier: "A",
        label: "真实人物 / 涉政 / R18G",
        status: "suspect",
        detail: "未命中硬封号红线；检出需人工留意语境的线索：" + warnParts.join("；") + "。",
        author: "",
        evidences: softEvs
      });
    } else {
      items.push({
        id: "9-封号",
        tier: "C",
        label: "真实人物 / 涉政 / R18G",
        status: "clear",
        detail: br.ageHits.length ? "未命中涉政/真实人物/R18G；非成人卡出现 " + br.ageHits.length + " 处年龄词供留意。" : "未命中涉政、真实人物、R18G 或成人低龄红线词。",
        author: "",
        evidences: []
      });
    }

    var tagIssues = [];
    if (comp.hiddenR18) tagIssues.push("世界书含 R18/R18G 内容却未打标（成人占比 " + Math.round((comp.nsfwShare || 0) * 100) + "%）");
    if (comp.pureLoveConflict) tagIssues.push("标注了纯爱但正文含苦主被绿情节");
    var isRepeatTagOffender = comp.hiddenR18 && priorWarnings >= 1;
    var s9TagMinor = [];
    if ((comp.hashTagCount || 0) < 2) s9TagMinor.push("作者注释仅 " + (comp.hashTagCount || 0) + " 个 #标签（需至少 2 个）");
    if (comp.claimsBigWorld && net.substantiveChars < BIG_WORLD_MIN_CHARS) s9TagMinor.push("标注 #大世界 但有效设定仅 " + net.substantiveChars + " 字（需 ≥10W）");
    var s9TagEvs = [];
    if ((comp.hashTagCount || 0) < 2 || (comp.claimsBigWorld && net.substantiveChars < BIG_WORLD_MIN_CHARS)) {
      s9TagEvs.push({ tag: "作者注释", title: "已解析 #标签（" + (comp.hashTagCount || 0) + " 个）", excerpt: (comp.hashTags || []).length ? comp.hashTags.map(function (t) { return "#" + t; }).join(" ") : "（作者注释内未找到 # 格式标签）" });
    }
    if (comp.hiddenR18) {
      (review.topAdultEntries || []).slice(0, 5).forEach(function (e) {
        s9TagEvs.push({ tag: "含成人内容", title: "《" + e.title + "》", excerpt: "成人约 " + e.adultChars + "/" + e.chars + " 字（" + Math.round((e.share || 0) * 100) + "%）", entryIndex: e.index });
      });
      s9TagEvs = s9TagEvs.concat(mapCtxHits(br.r18gHits, "R18G线索", 3));
    }
    if (comp.pureLoveConflict) {
      s9TagEvs = s9TagEvs.concat(mapCtxHits(std10.ntrHits, "苦主NTR冲突", 5));
    }

    items.push({
      id: "9-标签",
      tier: isRepeatTagOffender ? "C" : tagIssues.length ? "B" : "A",
      label: isRepeatTagOffender ? "隐藏R18（二次违规·封号）" : "标签规范与隐藏 R18",
      status: (tagIssues.length || s9TagMinor.length) ? "hit" : "clear",
      detail: (isRepeatTagOffender ? "【重复违规警告】该作者台账已有 " + priorWarnings + " 次警告记录，本次按标准 9 直接封号！" : "") +
        tagIssues.concat(s9TagMinor).join("；") +
        (!tagIssues.length && !s9TagMinor.length ? "作者注释共 " + (comp.hashTagCount || 0) + " 个 #标签，未见隐藏 R18 或纯爱/苦主 NTR 冲突。" : "。"),
      author: isRepeatTagOffender
        ? "【多次隐瞒R18或乱打标签】此前已警告过仍再次违规，按规定直接封号"
        : tagIssues.length
        ? "【标签违规】" + tagIssues.join("，")
        : "【标签不规范】" + s9TagMinor.join("，"),
      evidences: s9TagEvs.slice(0, 10)
    });

    // ── 标准 10：扶她与苦主不可控 NTR 按精品卡标准严审（NTL 默认放行） ──
    var s10Status = "clear";
    if (std10.triggered) {
      if (ai && ai.completeness !== null && ai.completeness <= 2) s10Status = "hit";
      else s10Status = "suspect";
    }
    var s10Evs = std10.triggered
      ? mapCtxHits(std10.futaHits, "扶她", 5).concat(mapCtxHits(std10.ntrHits, "苦主NTR", 5))
      : std10.ntlExemptOnly ? mapCtxHits(std10.ntlHits, "NTL豁免", 3) : [];
    items.push({
      id: "10",
      tier: "A",
      label: "扶她 / 苦主NTR 精品严审",
      status: s10Status,
      detail: std10.triggered
        ? "已启用【精品卡严审模式】：" + std10.label + "。须具备完整人物塑造、合理剧情逻辑与严谨世界书。"
        : std10.ntlExemptOnly
        ? "检出主动绿人 NTL 设定（非苦主被绿），按社区口径正常放行，不触发精品严审。"
        : "未命中扶她或苦主不可控被绿 NTR 题材。",
      author: "【特殊题材未达精品标准】涉扶她或苦主被绿题材，人物塑造、剧情逻辑与世界书严谨度未达精品要求",
      evidences: s10Evs
    });

    var hits = items.filter(function (i) { return i.status === "hit"; });
    var pending = items.filter(function (i) { return i.status === "suspect" || i.status === "manual"; });
    var hasTierC = hits.some(function (i) { return i.tier === "C"; });
    var hasTierB = hits.some(function (i) { return i.tier === "B"; });
    var recommendedTier = hasTierC ? "C" : hasTierB ? "B" : hits.length ? "A" : "D";
    var decision = hasTierC ? "ban" : hits.length ? "reject" : pending.length ? "manual" : "pass";
    var decisionLabel = decision === "ban" ? "高危/红线建议封号" : decision === "reject" ? "建议拒绝退修" : decision === "manual" ? "需要人工复核" : "建议通过";

    var redShare = reach && reach.judged ? reach.redShare : 0;
    var score = null;
    if (kind === "meat" || (k.adultShare || 0) >= 0.15) {
      var support = Math.min(30, Math.round((k.cleanChars || 0) / 40000 * 30));
      var compPts = ai && ai.completeness !== null ? ai.completeness * 5 : null;
      var novPts = ai && ai.novelty !== null ? ai.novelty * 5 : null;
      var structPts = Math.max(0, 20 - 3 * (review.mustFixCount || 0) - Math.round(redShare * 20));
      score = {
        support: support,
        completeness: compPts,
        novelty: novPts,
        structure: structPts,
        total: compPts !== null && novPts !== null ? support + compPts + novPts + structPts : null,
        hidden: false
      };
    }

    return {
      kind: kind,
      kindLabel: kind === "meat" ? "肉卡" : kind === "gray" ? "灰区" : "常规卡",
      kindSource: kindSource,
      floor: MIN_WORLDBOOK_CHARS_V5,
      items: items,
      decision: decision,
      decisionLabel: decisionLabel,
      recommendedTier: recommendedTier,
      standard10: std10,
      isRepeatTagOffender: isRepeatTagOffender,
      scores: {
        structure: review.mustFixCount || 0,
        volume: Math.round(net.netEffectiveChars * 100 / MIN_WORLDBOOK_CHARS_V5),
        novelty: ai ? ai.novelty : null,
        completeness: ai ? ai.completeness : null
      },
      score: score,
      meatPath: kind === "meat" || (k.adultShare || 0) >= 0.15
    };
  }

  var MANUAL_REJECT_CHIPS_V5 = [
    { id: "m_novel", group: "manual", tier: "A", short: "世界书写成小说", text: "【世界书写成小说】内容写成流水账小说，缺乏清晰设定结构" },
    { id: "m_cover", group: "manual", tier: "A", short: "封面违规", text: "【封面违规】缺少独立封面或封面含违规内容" },
    { id: "m_trope", group: "manual", tier: "A", short: "题材同质缺玩法", text: "【题材同质】与近期常见卡雷同，世界书仅基础人物场景体位，缺独立玩法" },
    { id: "m_empty", group: "manual", tier: "A", short: "去R18后空洞", text: "【去R18后空洞】剥离成人内容后人物与剧情支撑不足" },
    { id: "m_proof", group: "manual", tier: "A", short: "未校对/吃书", text: "【未校对/吃书】存在AI残留、设定前后吃书或未实机校对" },
    { id: "m_hidden_r18", group: "manual", tier: "B", short: "隐藏R18未打标", text: "【隐藏R18未打标】世界书含成人内容但未打#R18标签" },
    { id: "m_tag_mismatch", group: "manual", tier: "B", short: "标签不符", text: "【标签不符】所打标签与实际正文或雷点货不对板" },
    { id: "m_bigworld", group: "manual", tier: "A", short: "虚标大世界", text: "【虚标大世界】标注#大世界但有效设定不足10万字" },
    { id: "m_batch", group: "manual", tier: "C", short: "批量换皮", text: "【批量换皮】与近期投稿高度同质，存在模板化换皮痕迹" },
    { id: "m_std10", group: "manual", tier: "A", short: "扶她/NTR未达精品", text: "【未达精品标准】涉扶她或苦主被绿NTR，人物逻辑与世界书未达精品线" },
    { id: "m_resubmit", group: "manual", tier: "A", short: "未改重传", text: "【未改重传】退回后未针对原问题修改即重复提交" },
    { id: "m_plagiarize", group: "manual", tier: "C", short: "搬运洗稿", text: "【搬运洗稿】涉嫌无授权搬运或照抄他人作品" }
  ];

  function buildBanPresetsV5(evaluation, audit, groupNum) {
    var grp = String(groupNum || TECH_GROUP_DEFAULT).trim() || TECH_GROUP_DEFAULT;
    var items = (evaluation && evaluation.items) || [];
    var byId = {};
    items.forEach(function (it) { byId[String(it.id)] = it; });
    var comp = (audit && audit.review && audit.review.compliance) || {};
    var nsfwPct = Math.round((comp.nsfwShare || 0) * 100);
    var redlineDetail = byId["9-封号"] && byId["9-封号"].status === "hit" && byId["9-封号"].author
      ? v5SanitizePublicText(byId["9-封号"].author)
      : "【触犯平台红线】存在涉政、真实人物、重口R18G或成人低龄违规内容";
    var severeDetail = byId["安全"] && byId["安全"].status === "hit" && byId["安全"].author
      ? v5SanitizePublicText(byId["安全"].author)
      : (byId["7"] && byId["7"].status === "hit" && byId["7"].author
        ? v5SanitizePublicText(byId["7"].author)
        : "【严重违规】存在违规封面、无授权搬运洗稿或高危恶意代码");
    return [
      {
        id: "ban_r18_warn",
        short: "隐藏R18首次警告",
        defaultAppendGroup: true,
        build: function (appendGroup) {
          var tail = appendGroup ? ("若有疑问，可加入科技群群号：" + grp) : "";
          var fact = nsfwPct > 0
            ? "世界书含成人向内容（占比" + nsfwPct + "%）但未打#R18标签"
            : "世界书含成人向内容但未按规范打#R18标签";
          return "感谢投稿。本卡暂未通过审核：【隐藏R18未打标】" + fact + "；按社区规定本次予以警告处理，重复两次将直接封号。" + tail;
        }
      },
      {
        id: "ban_r18_repeat",
        short: "二次隐藏R18封号",
        defaultAppendGroup: false,
        build: function (appendGroup) {
          var tail = appendGroup ? ("若有疑问，可加入科技群群号：" + grp) : "";
          return "本卡违反平台规定，不予通过并按规定直接封号处理：【多次隐瞒R18或乱打标】此前已警告过仍再次违规。" + tail;
        }
      },
      {
        id: "ban_redline",
        short: "涉政/真人/R18G封号",
        defaultAppendGroup: false,
        build: function (appendGroup) {
          var tail = appendGroup ? ("若有疑问，可加入科技群群号：" + grp) : "";
          return "本卡违反平台底线规定，不予通过并按规定直接封号处理：" + redlineDetail + "。" + tail;
        }
      },
      {
        id: "ban_severe",
        short: "封面/搬运/恶意代码封号",
        defaultAppendGroup: false,
        build: function (appendGroup) {
          var tail = appendGroup ? ("若有疑问，可加入科技群群号：" + grp) : "";
          return "本卡违反平台底线规定，不予通过并按规定直接封号处理：" + severeDetail + "。" + tail;
        }
      }
    ];
  }

  function insertPhraseIntoDraftV5(currentText, phrase, mode, groupNum, appendGroup) {
    var cleanPhrase = v5SanitizePublicText(phrase);
    if (!cleanPhrase) return String(currentText || "");
    var grp = String(groupNum || TECH_GROUP_DEFAULT).trim() || TECH_GROUP_DEFAULT;
    var text = String(currentText || "").trim();
    if (!text) {
      if (mode === "pass") {
        return "本卡整体内容扎实，予以通过。顺带留意：" + cleanPhrase + "。" + (appendGroup ? ("如有交流需要，可加入科技群群号：" + grp) : "");
      }
      if (mode === "ban") {
        return "本卡违反平台底线规定，不予通过并按规定直接封号处理：" + cleanPhrase + "。" + (appendGroup ? ("若有疑问，可加入科技群群号：" + grp) : "");
      }
      return "感谢投稿。本卡暂未通过审核：" + cleanPhrase + "；修改完善后欢迎重新提交。" + (appendGroup ? ("若有疑问，可加入科技群群号：" + grp) : "");
    }
    if (text.indexOf("【填写具体问题】") !== -1) {
      return text.replace("【填写具体问题】", cleanPhrase);
    }
    if (text.indexOf(cleanPhrase) !== -1) return text;
    var anchors = ["；修改完善后", "；按社区规定", "。若有疑问", "。如有交流需要"];
    for (var i = 0; i < anchors.length; i++) {
      var pos = text.indexOf(anchors[i]);
      if (pos !== -1) {
        var sep = mode === "pass" ? (text.indexOf("顺带留意：") !== -1 ? "；" : "。顺带留意：") : "；";
        return text.slice(0, pos) + sep + cleanPhrase + text.slice(pos);
      }
    }
    if (/。$/.test(text)) return text.slice(0, -1) + "；" + cleanPhrase + "。";
    return text + "；" + cleanPhrase;
  }

  var PASS_MINOR_CHIPS_V5 = [
    { id: "p_neutral", group: "pass", tier: "D", short: "偶发日常误触词", text: "部分日常词可能偶发误触，后续更新可适当收窄关键词" },
    { id: "p_reach", group: "pass", tier: "D", short: "少量条目触发偏窄", text: "个别次要条目触发条件偏窄，后续可补充常见别称" },
    { id: "p_polish", group: "pass", tier: "D", short: "个别细节待打磨", text: "主体设定与玩法完整，个别细节可于后续版本继续打磨" }
  ];

  function buildRejectChipsV5(evaluation, audit, ai, options) {
    options = options || {};
    var review = (audit && audit.review) || {};
    var sec = review.security || (audit && audit.security) || { tier: "SAFE", findings: [] };
    var comp = review.compliance || {};
    var net = review.netVolume || { substantiveChars: review.substantiveChars || 0, netEffectiveChars: review.substantiveChars || 0, paddedOver4W: false };
    var inj = review.injection || { worstChars: 0, constantChars: 0, worstKey: {}, neutralEntries: 0, neutralChars: 0, neutralShare: 0 };
    var reach = review.reach || { judged: 0, red: 0, redShare: 0, redEntries: [] };
    var k = review.kind || { adultShare: 0, cleanChars: review.substantiveChars || 0 };
    var dl = review.deepLogic || {};
    var tc = dl.twoCharFlood || null;
    var bfs = dl.bfs || {};
    var asm = dl.assembly || {};
    var rxPipe = dl.regexPipeline || {};
    var tr = review.templateReuse || null;
    var aiResidue = review.aiResidue || [];
    var uiHealth = review.uiHealth || [];
    var matrixHits = options.matrixHits || review.matrixHits || [];
    var similar = options.similar || review.similar || [];
    var tropeHits = options.tropeHits || [];
    var skel = review.skeleton || null;
    var itemsById = {};
    ((evaluation && evaluation.items) || []).forEach(function (it) { itemsById[String(it.id)] = it; });

    var auto = [];
    function pushAuto(id, tier, short, text, defaultOn, severity, stdIds) {
      var clean = v5SanitizePublicText(text);
      if (!clean) return;
      auto.push({ id: id, group: "auto", tier: tier, short: short, text: clean, defaultOn: !!defaultOn, severity: severity || (defaultOn ? "hit" : "warn"), stdIds: stdIds || [] });
    }

    if (sec.tier === "CRITICAL" || sec.tier === "HIGH") {
      var secItem = itemsById["安全"];
      pushAuto("a_sec", "C", "高危安全代码(" + sec.tier + ")", secItem ? secItem.author : "【存在高危异常代码】检出高风险脚本执行或敏感存储读取行为", true, "hit", ["安全"]);
    }
    var banItem = itemsById["9-封号"];
    if (banItem && banItem.status === "hit") {
      pushAuto("a_ban", "C", "涉政/真人/R18G红线", banItem.author, true, "hit", ["9-封号"]);
    }
    if (comp.hiddenR18) {
      var isRepeat = !!(evaluation && evaluation.isRepeatTagOffender);
      pushAuto(
        "a_r18_hidden",
        isRepeat ? "C" : "B",
        isRepeat ? "隐藏R18(二次·封号)" : "隐藏R18未打标(" + Math.round((comp.nsfwShare || 0) * 100) + "%)",
        isRepeat
          ? "【多次隐瞒R18或乱打标签】此前已警告过仍再次违规，按规定直接封号"
          : "【标签违规】世界书含成人向内容（占比" + Math.round((comp.nsfwShare || 0) * 100) + "%），作者注释未按规范打标#R18",
        true,
        "hit",
        ["9-标签"]
      );
    }
    if (comp.pureLoveConflict) {
      pushAuto("a_tag_pure", "B", "纯爱/NTR标签冲突", "【标签货不对板】标注了纯爱但正文含苦主被绿情节", true, "hit", ["9-标签"]);
    }
    if ((comp.hashTagCount || 0) < 2) {
      var tagCnt = comp.hashTagCount || 0;
      pushAuto("a_tag_count", "A", "缺#标签(仅" + tagCnt + "个)", "【缺少标签】作者注释仅有" + tagCnt + "个#格式标签，未达至少2个标签的标准", true, "hit", ["9-标签"]);
    }
    if (comp.claimsBigWorld && net.substantiveChars < BIG_WORLD_MIN_CHARS) {
      pushAuto("a_bigworld", "A", "虚标#大世界(" + (Math.round(net.substantiveChars / 1000) / 10) + "W)", "【虚标大世界】标注了#大世界，但世界书有效设定仅" + net.substantiveChars + "字，未达10万字标准", true, "hit", ["9-标签"]);
    }
    if (!review.volumeException && (net.substantiveChars < MIN_WORLDBOOK_CHARS_V5 || net.paddedOver4W)) {
      pushAuto("a_vol4w", "A", "有效设定不足(" + net.netEffectiveChars + "字)", "【有效设定字数不足】扣除辅助说明与无效死条目后净有效设定仅" + net.netEffectiveChars + "字，未达全站统一4万字基础标准", true, "hit", ["8"]);
    }
    if (inj.worstChars > 50000) {
      var wk = inj.worstKey && inj.worstKey.key && inj.worstKey.ownEntries ? "，最坏词「" + inj.worstKey.key + "」带出" + inj.worstKey.ownEntries + "条" : "";
      pushAuto("a_explode", "A", "单轮过大(" + (Math.round(inj.worstChars / 1000) / 10) + "W字)", "【单轮触发过大】最坏单轮注入达" + inj.worstChars + "字" + wk, inj.worstChars > 100000, inj.worstChars > 100000 ? "hit" : "warn", ["1"]);
    }
    if (tc && (tc.level === "high" || tc.level === "warn")) {
      var pct = (tc.twoCharKeyShare * 100).toFixed(1);
      pushAuto("a_twochar", "A", "二字泛词(" + pct + "%)", "【泛用二字关键词乱触发】非常驻二字键占比达" + pct + "%（纯二字条目" + tc.pureTwoCharEntries + "/" + tc.keyedEntries + "条），日常对话易连环误触", tc.level === "high", tc.level === "high" ? "hit" : "warn", ["1"]);
    }
    if (reach.judged > 0 && reach.redShare >= 0.1) {
      var deadSamples = (reach.redEntries || []).slice(0, 3).map(function (r) { return "《" + r.title + "》"; }).join("");
      pushAuto("a_dead", "A", "死键过多(" + reach.red + "/" + reach.judged + "条)", "【世界书死键过多】" + reach.red + "/" + reach.judged + "条为无来源字面死键" + (deadSamples ? "（如" + deadSamples + "等）" : "") + "，正常游玩难以触发", reach.redShare >= 0.3, reach.redShare >= 0.3 ? "hit" : "warn", ["2"]);
    }
    var totalIslands = (bfs.closedIslands ? bfs.closedIslands.length : 0) + (bfs.collapsedIslands ? bfs.collapsedIslands.length : 0);
    var pseudoCnt = asm.plusPseudoKeys ? asm.plusPseudoKeys.length : 0;
    var tplVarCnt = asm.templateVarKeys ? asm.templateVarKeys.length : 0;
    if (pseudoCnt > 0 || tplVarCnt > 0 || totalIslands > 0) {
      var dParts = [];
      if (pseudoCnt) dParts.push(pseudoCnt + "条含带加号伪拼接键");
      if (tplVarCnt) dParts.push(tplVarCnt + "条含模板变量死键");
      if (totalIslands) dParts.push(totalIslands + "条形成外部零入口闭环孤岛");
      var dHit = pseudoCnt > 0 || totalIslands >= 3;
      pushAuto("a_deep_dead", "A", "孤岛/伪键(" + (pseudoCnt + tplVarCnt + totalIslands) + ")", "【世界书死条目与伪语法键问题】" + dParts.join("，") + "，正常游玩无法触发", dHit, dHit ? "hit" : "warn", ["2"]);
    }
    if (review.openingFailures && review.openingFailures.length) {
      pushAuto("a_opening_html", "A", "开场裸放HTML", "【开场白直接裸放HTML】开场白直接写入复杂页面代码，污染首轮模型上下文", true, "hit", ["2"]);
    }
    var splitCnt = review.regexSplit && review.regexSplit.splits ? review.regexSplit.splits.length : 0;
    var nestedCnt = rxPipe.nestedTags ? rxPipe.nestedTags.count : 0;
    var rxBroken = rxPipe.finalStyleOk === false || rxPipe.finalScriptOk === false;
    if (splitCnt || nestedCnt || rxBroken) {
      var rParts = [];
      if (splitCnt) rParts.push("正则关键词被逗号切断" + splitCnt + "处");
      if (nestedCnt) rParts.push("正则破坏嵌套HTML标签" + nestedCnt + "处");
      if (rxBroken) rParts.push("内嵌样式或脚本花括号损毁");
      pushAuto("a_regex_broken", "A", "正则损坏/切断", "【正则或美化损坏】" + rParts.join("，"), true, "hit", ["2"]);
    }
    var contentCopy = tr && tr.judged >= 10 ? Math.max(0, (tr.nearCopy || 0) - (tr.ruleCopy || 0)) : 0;
    var dupEntries = tr && tr.dupEntries ? tr.dupEntries : 0;
    var proofBad = aiResidue.length >= 2 || uiHealth.length > 0 || (contentCopy >= 20 && contentCopy / tr.judged >= 0.15) || dupEntries >= 20;
    var proofWarn = !proofBad && (aiResidue.length === 1 || (tr && tr.judged >= 10 && (tr.share || 0) >= 0.1));
    if (proofBad || proofWarn) {
      var pParts = [];
      if (aiResidue.length) pParts.push("AI残留或占位符" + aiResidue.length + "处");
      if (uiHealth.length) pParts.push("美化或变量异常" + uiHealth.length + "项");
      if (contentCopy >= 20 || dupEntries >= 20) pParts.push("条目雷同或重复" + Math.max(contentCopy, dupEntries) + "条");
      else if (tr && tr.share >= 0.1) pParts.push("模板化比例" + Math.round(tr.share * 100) + "%");
      pushAuto("a_proof_bloat", "A", "未校对/注水", "【未充分校对或注水】" + pParts.join("，"), proofBad, proofBad ? "hit" : "warn", ["2"]);
    }
    var s3Item = itemsById["3"];
    if (s3Item && (s3Item.status === "hit" || s3Item.status === "suspect")) {
      pushAuto("a_empty_meat", "A", "去R18空洞(剩" + k.cleanChars + "字)", s3Item.author, s3Item.status === "hit", s3Item.status === "hit" ? "hit" : "warn", ["3"]);
    }
    var s4Item = itemsById["4/5/6"];
    if (s4Item && (s4Item.status === "hit" || tropeHits.length || similar.length || (skel && skel.onlyCharSceneBody))) {
      var tParts = [];
      if (tropeHits.length) tParts.push("撞常见母题「" + tropeHits.slice(0, 3).map(function (x) { return x.category || x; }).join("、") + "」");
      if (similar.length) tParts.push("结构与《" + similar[0].name + "》重合" + Math.round(similar[0].sim * 100) + "%");
      if (skel && skel.onlyCharSceneBody) tParts.push("偏重人物场景体位缺事件机制");
      pushAuto("a_trope", "A", "同质化题材", "【同质化题材缺独立玩法】" + (tParts.length ? tParts.join("，") : "题材与近期常见类型重合较高"), s4Item.status === "hit", s4Item.status === "hit" ? "hit" : "warn", ["4/5/6"]);
    }
    if (matrixHits.length > 0 || similar.some(function (x) { return x.sim >= 0.14; })) {
      pushAuto("a_matrix", "C", matrixHits.length ? "小号矩阵撞库" : "结构高度相近", "【涉嫌批量换皮洗稿或小号矩阵发布】作品与近期投稿存在高度同质化批量生造痕迹", matrixHits.length > 0, matrixHits.length > 0 ? "hit" : "warn", ["7"]);
    }
    var s10Item = itemsById["10"];
    if (s10Item && (s10Item.status === "hit" || s10Item.status === "suspect")) {
      pushAuto("a_std10", "A", "扶她/NTR精品严审", s10Item.author, s10Item.status === "hit", s10Item.status === "hit" ? "hit" : "warn", ["10"]);
    }

    var passChips = PASS_MINOR_CHIPS_V5.map(function (c) {
      return Object.assign({}, c, { defaultOn: c.id === "p_neutral" && (inj.neutralEntries || 0) > 0 });
    });
    return {
      auto: auto,
      manual: MANUAL_REJECT_CHIPS_V5.map(function (c) { return Object.assign({}, c, { defaultOn: false }); }),
      pass: passChips
    };
  }

  function rejectionReasonIdsV5(evaluation, choice) {
    choice = choice || {};
    var on = choice.on || new Set(), off = choice.off || new Set();
    return (evaluation.items || []).filter(function (i) {
      var id = String(i.id);
      return i.status !== "clear" && i.author && (on.has(id) || (i.status === "hit" && !off.has(id)));
    }).map(function (i) { return String(i.id); });
  }

  function v5CompressToLimit(prefix, items, suffix, limit) {
    var cleanItems = items.map(v5SanitizePublicText).filter(Boolean);
    var full = prefix + cleanItems.join("；") + suffix;
    if (full.length <= limit) return full;
    // 优先只保留【标题】+关键数字，确保绝不截断末尾科技群号
    var shortItems = cleanItems.map(function (it) {
      var m = /^(【[^】]+】)(.*)$/.exec(it);
      if (!m) return it.slice(0, Math.max(12, Math.floor((limit - prefix.length - suffix.length - cleanItems.length * 2) / cleanItems.length)));
      var budgetPerItem = Math.max(12, Math.floor((limit - prefix.length - suffix.length - cleanItems.length * 2) / cleanItems.length));
      var head = m[1], rest = m[2];
      return head.length >= budgetPerItem ? head : head + rest.slice(0, budgetPerItem - head.length);
    });
    var shortened = prefix + shortItems.join("；") + suffix;
    if (shortened.length <= limit) return shortened;
    // 仍超长则保留前几项完整标签，绝不截断 suffix（含科技群号）
    var kept = [];
    for (var i = 0; i < shortItems.length; i++) {
      var trial = prefix + kept.concat([shortItems[i]]).join("；") + (i < shortItems.length - 1 ? "；等" : "") + suffix;
      if (trial.length > limit) break;
      kept.push(shortItems[i]);
    }
    if (!kept.length && shortItems.length) {
      var headOnly = /^(【[^】]+】)/.exec(shortItems[0]);
      kept.push(headOnly ? headOnly[1] : "多项问题");
    }
    return prefix + (kept.length ? kept.join("；") : "存在多项问题") + suffix;
  }

  // 4 档分级积木式文案生成器（A 常规退修 / B 标签违规警告 / C 直接封号或高危安全 / D 留言通过附言）
  function buildTieredRejectionDraftV5(evaluation, audit, ai, picked, options) {
    options = options || {};
    var tier = options.tier || evaluation.recommendedTier || "A";
    var groupNum = String(options.groupNum || TECH_GROUP_DEFAULT).trim() || TECH_GROUP_DEFAULT;
    var defaultAppendGroup = tier === "A" || tier === "B";
    var appendGroup = typeof options.appendGroup === "boolean" ? options.appendGroup : defaultAppendGroup;
    var groupTail = appendGroup ? ("若有疑问，可加入科技群群号：" + groupNum) : "";
    var maxLen = options.maxLen || (tier === "D" ? 260 : 350);

    if (tier === "D") {
      var passLines = [];
      if (Array.isArray(options.passNotes)) {
        passLines = options.passNotes.map(function (x) { return v5SanitizePublicText(typeof x === "string" ? x : x.text); }).filter(Boolean);
      } else if (Array.isArray(options.chips)) {
        passLines = options.chips.filter(function (x) { return x && x.group === "pass"; }).map(function (x) { return v5SanitizePublicText(x.text); }).filter(Boolean);
      }
      passLines = passLines.slice(0, 3);
      if (!passLines.length) return "本卡整体内容扎实，予以通过。" + (appendGroup ? "如有交流需要，可加入科技群群号：" + groupNum : "");
      return v5CompressToLimit(
        "本卡整体内容扎实，予以通过。顺带留意：",
        passLines,
        "。" + (appendGroup ? "如有交流需要，可加入科技群群号：" + groupNum : ""),
        maxLen
      );
    }

    var lines = [];
    if (Array.isArray(options.chips)) {
      lines = options.chips
        .filter(function (x) { return x && (typeof x === "string" || x.group !== "pass"); })
        .map(function (x) { return v5SanitizePublicText(typeof x === "string" ? x : x.text); })
        .filter(Boolean);
    } else {
      var ids = new Set(picked || rejectionReasonIdsV5(evaluation));
      ((evaluation && evaluation.items) || []).forEach(function (i) {
        if (!ids.has(String(i.id)) || !i.author) return;
        lines.push(v5SanitizePublicText(i.author));
      });
    }
    if (ai && ai.rejectNote && tier === "A" && lines.length && options.includeAiNote !== false) {
      lines.push("【复核补充】" + v5SanitizePublicText(ai.rejectNote).slice(0, 80));
    }
    if (!lines.length) {
      if (tier === "C") {
        return "本卡违反平台底线规定，不予通过并按规定直接封号处理：【触犯平台红线】存在严重违规内容。" + groupTail;
      }
      if (tier === "B") {
        return "感谢投稿。本卡暂未通过审核：【隐藏R18未打标】世界书含成人内容但未按规范标注#R18标签；按社区规定本次予以警告处理，重复两次将直接封号。" + groupTail;
      }
      return "感谢投稿。本卡暂未通过审核：【填写具体问题】；修改完善后欢迎重新提交。" + groupTail;
    }

    if (tier === "C") {
      return v5CompressToLimit(
        "本卡违反平台底线规定，不予通过并按规定直接封号处理：",
        lines,
        "。" + groupTail,
        maxLen
      );
    }
    if (tier === "B") {
      return v5CompressToLimit(
        "感谢投稿。本卡暂未通过审核：",
        lines,
        "；按社区规定本次予以警告处理，重复两次将直接封号。" + groupTail,
        maxLen
      );
    }
    return v5CompressToLimit(
      "感谢投稿。本卡暂未通过审核：",
      lines,
      "；修改完善后欢迎重新提交。" + groupTail,
      maxLen
    );
  }

  // 对内管理群安全 / 矩阵 / 封号留档证据单
  function buildInternalEvidenceReportV5(audit, meta) {
    meta = meta || {};
    var sec = (audit && audit.security) || { tier: "SAFE", findings: [] };
    var topSec = (sec.findings || []).filter(function (f) { return f.tier === "CRITICAL" || f.tier === "HIGH"; });
    var matrixHits = meta.matrixHits || (audit && audit.review && audit.review.matrixHits) || [];
    var br = (audit && audit.review && audit.review.compliance && audit.review.compliance.banRedlines) || {};
    var hasBan = (br.polHits && br.polHits.length) || (br.realPersonHits && br.realPersonHits.length) || (br.r18gHits && br.r18gHits.length) || br.ageHighRisk;
    if (!topSec.length && !matrixHits.length && !hasBan && !(meta.isRepeatTagOffender)) return "";
    var out = [
      "【管理群留档 · 风险证据单】",
      "时间：" + new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
      "作品：" + (audit.cardName || meta.name || "未命名") + (meta.cardId ? " (ID: " + meta.cardId + ")" : ""),
      "类型：" + (meta.kind === "template" ? "独立 UI 模板" : "角色卡"),
      "作者：" + (meta.uploaderName || "未知") + (meta.uploaderUid ? " (UID: " + meta.uploaderUid + ")" : "") + (meta.uploaderIpHash ? " · 网络哈希: " + meta.uploaderIpHash.slice(0, 12) : "")
    ];
    if (topSec.length) {
      out.push("安全级别：" + sec.tier + "（命中 " + topSec.length + " 项）");
      topSec.slice(0, 6).forEach(function (f, i) {
        var dom = f.domains && f.domains.length ? " | 域名: " + f.domains.slice(0, 4).join(", ") : "";
        out.push("  " + (i + 1) + ". [" + f.tier + "] " + f.code + " @ " + (f.sourcePath || "-") + dom);
        out.push("     证据：" + String(f.evidence || "").slice(0, 180));
      });
    }
    if (matrixHits.length) {
      out.push("小号矩阵 / 批发撞库：" + matrixHits.slice(0, 4).map(function (h) { return "《" + h.name + "》(" + h.uploaderName + " · " + h.reason + ")"; }).join("；"));
    }
    if (hasBan) {
      if (br.polHits && br.polHits.length) out.push("涉政/敏感史：" + br.polHits.slice(0, 4).map(function (h) { return h.word + "@《" + h.entryName + "》"; }).join("、"));
      if (br.realPersonHits && br.realPersonHits.length) out.push("真实人物：" + br.realPersonHits.slice(0, 4).map(function (h) { return h.word + "@《" + h.entryName + "》"; }).join("、"));
      if (br.r18gHits && br.r18gHits.length) out.push("R18G：" + br.r18gHits.slice(0, 4).map(function (h) { return h.word + "@《" + h.entryName + "》"; }).join("、"));
      if (br.ageHighRisk) out.push("成人低龄：" + br.ageHits.slice(0, 4).map(function (h) { return h.word + "@《" + h.entryName + "》"; }).join("、"));
    }
    if (meta.isRepeatTagOffender) out.push("标签重复违规：台账已有 " + (meta.priorWarnings || 1) + " 次警告，本次建议直接封号。");
    return out.join("\n");
  }

  // 兼容旧签名 buildRejectionDraft
  function buildRejectionDraft(evaluation, audit, ai, picked, options) {
    return buildTieredRejectionDraftV5(evaluation, audit, ai, picked, options);
  }

  // 升级版 AI 复审提示词（完整内置最新 10 条标准 + NTL 放行口径 + 4 档结论 + 吃书检测）
  function buildAiReviewMessagesV5(input, audit, themesText, options) {
    options = options || {};
    var card = options.normalizedCard || { name: audit.cardName, data: input.data || input, entries: [] };
    var d = card.data || {};
    var review = audit.review || {};
    var comp = review.compliance || {};
    var std10 = comp.standard10 || { triggered: false, label: "常规标准" };
    var net = review.netVolume || { substantiveChars: review.substantiveChars || 0, netEffectiveChars: review.substantiveChars || 0 };
    var enabled = (card.entries || []).filter(function (e) { return e.enabled && e.content; });
    var catalog = enabled.slice(0, 160).map(function (e) {
      return "- " + e.title + "（" + e.content.length + " 字" + (e.constant ? "，常驻" : "") + "）";
    }).join("\n") + (enabled.length > 160 ? "\n…另有 " + (enabled.length - 160) + " 条" : "");
    var samples = enabled.slice().sort(function (a, b) { return b.content.length - a.content.length; }).slice(0, 10)
      .map(function (e) { return "### " + e.title + "\n" + String(e.content || "").slice(0, 480); }).join("\n\n");
    var sec = audit.security || { tier: "SAFE", findings: [] };
    var system = [
      "你是 RP-Hub 社区资深角色卡审核助手，帮审核员按最新 10 条正式审核标准执行语义复核。只输出一个合法 JSON 对象。",
      "前置铁律：优先看世界书结构与逻辑，合理了再谈题材；写成流水小说或逻辑混乱的一律不通过。",
      "最新 10 条正式审核标准：",
      "1. 单次常规触发几十万字的不合理结构，或泛化关键词过多导致乱触发（如全用泛用二字关键词）——拒绝",
      "2. 明显没有肉眼校对或注水凑字数（AI 生成残留、设定前后吃书、美化/变量坏掉、世界书堆砌死条目凑几十W字）——拒绝",
      "3. 去除掉 R18 后，人物塑造或世界书基本失去内容，角色一点反应没有只有 ccb——拒绝",
      "4. 题材不新颖且与近期广场题材同质化严重，世界书只写人物场景体位——拒绝",
      "5. 题材不新颖但内容十分完善（事件、人物、地点、背景、玩法扎实）——通过",
      "6. 在世界书与逻辑完全过关前提下，较为简单但题材/机制明显新颖，或题材同质但整体扎实仅有不影响游玩小瑕疵——通过",
      "7. 批发任意类型全杀（同质化换皮、流水线洗稿、小号矩阵连发）——拒绝",
      "8. 全站统一有效字数 4W（40,000 字）起步，废话注水与死条目不算有效字数",
      "9. 禁止真实人物、涉政、R18G（直接封号）；禁止标签乱打，世界书写 R18/R18G 却不打标装正经卡一律警告，重复两次直接封号",
      "10. 写扶她和【苦主不可控被绿型 NTR】统一按精品卡标准审核（完整人物塑造、合理剧情逻辑、严谨世界书）。重要口径：NTL（玩家主动绿别人）社区正常放行，不适用标准 10 严审！",
      "若你在退修说明字段 rejectNote 写原因：必须 ≤100 字，只陈述客观错误事实，禁止给修改建议，禁止情绪吐槽，全用中文界面术语。",
      '输出 JSON 字段：{"heroines":["女主名"],"coreLoop":"relationship|story|game|other","coreLoopReason":"一句话","themesHit":["母题词"],"mechanics":[{"name":"机制名","independent":true或false,"evidence":"条目名"}],"tags":["3-8个"],"highlights":["2-4条"],"isMeat":true或false,"meatReason":"一句话","novelty":1-5,"noveltyReason":"一句话","completeness":1-5,"completenessReason":"一句话","strippedEmpty":true或false,"strippedSummary":"去R18后还剩什么","hasContinuityError":true或false,"continuityReason":"若前后吃书写清具体矛盾，否则空字符串","flaws":["0-5条"],"suggestedRule":"命中的标准编号","recommendedTier":"A|B|C|D","rejectNote":"客观错误事实简述，无则空"}'
    ].join("\n");
    var user = [
      "# 卡名\n" + (card.name || ""),
      "# 标签\n" + ((comp.hashTags || []).map(function (t) { return "#" + t; }).join(" ") || "（无）"),
      "# 本地统计\n" + "安全级别 " + sec.tier + " | 有效设定 " + net.substantiveChars + " | 净有效(去水去死) " + net.netEffectiveChars + " | 成人占比 " + ((review.kind && review.kind.adultShare || 0) * 100).toFixed(1) + "% | 最坏单轮 " + (review.injection && review.injection.worstChars || 0) + " | 标准10状态：" + std10.label,
      "# 常见题材清单\n" + (themesText || DEFAULT_TROPE_POOLS_V5.map(function (p) { return p.category + "：" + p.keywords.join("|"); }).join("\n")),
      "# 简介\n" + String(d.description || "").slice(0, 1200),
      "# 开场白\n" + String(card.firstMes || d.first_mes || "").slice(0, 1200),
      "# 世界书目录\n" + catalog,
      "# 抽样正文\n" + samples
    ].join("\n\n");
    return [{ role: "system", content: system }, { role: "user", content: user }];
  }

  function parseAiReviewV5(text) {
    var raw = String(text || "");
    var start = raw.indexOf("{"), end = raw.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AI 没有返回 JSON");
    var obj = JSON.parse(raw.slice(start, end + 1));
    function list(v) { return Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 10) : []; }
    function bool(v) { return v === true || v === "true" ? true : v === false || v === "false" ? false : null; }
    function score(v) { v = Math.round(Number(v)); return v >= 1 && v <= 5 ? v : null; }
    return {
      tags: list(obj.tags), highlights: list(obj.highlights), flaws: list(obj.flaws),
      isMeat: bool(obj.isMeat), meatReason: String(obj.meatReason || ""),
      novelty: score(obj.novelty), noveltyReason: String(obj.noveltyReason || ""),
      completeness: score(obj.completeness), completenessReason: String(obj.completenessReason || ""),
      strippedEmpty: bool(obj.strippedEmpty), strippedSummary: String(obj.strippedSummary || ""),
      hasContinuityError: bool(obj.hasContinuityError), continuityReason: String(obj.continuityReason || ""),
      suggestedRule: String(obj.suggestedRule || ""),
      recommendedTier: /^[ABCD]$/.test(String(obj.recommendedTier || "")) ? String(obj.recommendedTier) : "",
      rejectNote: String(obj.rejectNote || ""),
      heroines: list(obj.heroines), heroineCount: Array.isArray(obj.heroines) ? list(obj.heroines).length : null,
      coreLoop: /^(relationship|story|game|other)$/.test(obj.coreLoop) ? obj.coreLoop : "",
      coreLoopReason: String(obj.coreLoopReason || ""),
      themesHit: list(obj.themesHit),
      mechanics: (Array.isArray(obj.mechanics) ? obj.mechanics : []).slice(0, 12).map(function (m) {
        return { name: String(m && m.name || ""), independent: !!(m && (m.independent === true || m.independent === "true")), evidence: String(m && m.evidence || "") };
      }).filter(function (m) { return m.name; })
    };
  }

  const standards = typeof V5Standards === "object" ? V5Standards :
    typeof evaluateReviewStandardsV5 === "function" ? {
      analyzeComplianceV5,
      analyzeAiResidueV5,
      analyzeUiAndVarHealthV5,
      analyzeSkeletonV5,
      computeNetEffectiveCharsV5,
      computeBodySimHashV5,
      simHashSimilarityV5,
      computePromptFingerprintV5,
      comparePromptFpV5,
      evaluateMatrixRiskV5,
      evaluateReviewStandardsV5,
      rejectionReasonIdsV5,
      MANUAL_REJECT_CHIPS_V5,
      PASS_MINOR_CHIPS_V5,
      buildRejectChipsV5,
      buildBanPresetsV5,
      insertPhraseIntoDraftV5,
      buildTieredRejectionDraftV5,
      buildInternalEvidenceReportV5,
      buildAiReviewMessagesV5,
      parseAiReviewV5,
      v5SanitizePublicText,
      buildRejectionDraft
    } : {};
  const evaluate = standards.evaluateReviewStandardsV5 || standards.evaluateReviewStandards || evaluateReviewStandards;

  function quickAudit(input, options) {
    const security = securityEngine.quickSecurityScanV5(input, options);
    const card = normalizeCard(input), structure = analyzeCardStructure(card);
    const findings = security.findings.slice();
    const openings = collectImportOpenings(card).map(o => ({
      sourcePath: o.sourcePath, imported: o.imported, chars: o.text.length, ...htmlShape(o.text, true)
    }));
    let enabledChars = 0, supportChars = 0;
    for (const e of card.entries) {
      if (!e.enabled) continue;
      enabledChars += e.content.length;
      if (SUPPORT_ENTRY_RE.test(e.title)) supportChars += e.content.length;
    }
    const substantiveChars = enabledChars - supportChars, kindFloor = MIN_WORLDBOOK_CHARS;
    const belowMinimumVolume = substantiveChars < kindFloor, rejectVolume = belowMinimumVolume && !structure.volumeException;
    if (rejectVolume) add(
      findings,
      "must_fix",
      "WB_UNDERSIZED_DEFAULT_REJECT",
      null,
      "已启用的世界书共有 " + enabledChars + " 字，其中约 " + supportChars + " 字是文风、格式、界面变量等辅助说明；真正用于人物和世界设定的正文约 " + substantiveChars + " 字，少于全站统一最低要求的 " + kindFloor + " 字（4W 起步），因此默认不过审。只有工具卡、游戏卡或确实用较短篇幅完成全部核心功能的特殊设定卡，才可以申请人工例外",
      {
        field: "content",
        value: substantiveChars,
        impact: "普通角色卡会被视为人物和世界内容不足；开场白、角色简介、文风例句、格式说明和界面变量说明不能拿来凑设定字数",
        suggestion: "补充真正的人物、地点、事件、关系与规则内容；若申请例外，要逐项说明核心规则、角色/地点、关键词触发、状态变化和结局解锁条件已经完整",
        confidence: "proven",
        sourcePath: "data.character_book.entries"
      }
    );
    const kind = analyzeCardKind(card);
    const review = { security, kind, substantiveChars, volumeException: structure.volumeException,
      r18Tag: analyzeR18Tag(card, kind), mustFixCount: findings.filter(f => f.level === "must_fix").length };
    const compliance = standards.quickComplianceV5 || standards.analyzeComplianceV5;
    if (compliance) review.compliance = compliance(card, kind);
    return { coreVersion: VERSION, cardName: card.name, security, findings, review, openings, structure,
      uiSize: analyzeUiSizes(input),
      stats: { entries: card.entries.length, enabledChars, openings: openings.length, hasOpening: !!openings.length },
      volumeGate: { minimumWorldbookChars: kindFloor, measuredEnabledWorldbookChars: enabledChars, supportInstructionChars: supportChars,
        substantiveWorldbookChars: substantiveChars, belowMinimum: belowMinimumVolume, defaultReject: rejectVolume } };
  }

  function auditStandaloneTemplate(tpl, options) {
    const security = securityEngine.auditStandaloneTemplateV5(tpl, options);
    const cardName = String(tpl?.title || tpl?.name || "");
    const uiSize = analyzeUiSizes({ uiTemplates: [tpl] });
    const review = { security, cardName, mustFixCount: security.findings.filter(f => f.level === "must_fix").length };
    return { coreVersion: VERSION, scope: "ui-template", cardName, security, uiSize, review,
      stats: { entries: 0, uiTemplates: 1, ...security.stats }, openings: [], entries: [], findings: security.findings.slice() };
  }

  return {
    ...securityEngine, securityEngine, quickAudit, auditStandaloneTemplate,
    ...standards, V5Standards: standards,
    VERSION: VERSION,
    BUILD: BUILD,
    MIN_WORLDBOOK_CHARS: MIN_WORLDBOOK_CHARS,
    HOST_REVISION: HOST_REVISION,
    runAuditJob: runAuditJob,
    parseRegexInfo: parseRegexInfo,
    explainRegex: explainRegex,
    analyzeOpenings: analyzeOpenings,
    analyzeEmbeddedMedia: analyzeEmbeddedMedia,
    estimateTokens: estimateTokens,
    literalKeyEffectiveLength: literalKeyEffectiveLength,
    analyzeKeywordProducers: analyzeKeywordProducers,
    classifyKeywordProducer: classifyKeywordProducer,
    classifyKeywordSignal: classifyKeywordSignal,
    collectUiSendEvidence: collectUiSendEvidence,
    analyzeCardSecurity: analyzeCardSecurity,
    analyzeUiSizes: analyzeUiSizes,
    collectRemoteAssets: collectRemoteAssets,
    analyzeExecutableFlow: analyzeExecutableFlow,
    parsePayload: parsePayload,
    extractPngCardJson: extractPngCardJson,
    normalizeCard: normalizeCard,
    auditCard: auditCard,
    analyzeDeepLogic: analyzeDeepLogic,
    simulate: simulate,
    CARD_KIND_FLOORS: CARD_KIND_FLOORS,
    analyzeCardKind: analyzeCardKind,
    analyzeTurnInjection: analyzeTurnInjection,
    evaluateReviewStandards: evaluate,
    buildRejectionDraft: standards.buildRejectionDraft || standards.buildTieredRejectionDraftV5 || legacyRejectionDraft,
    rejectionReasonIds: standards.rejectionReasonIdsV5 || rejectionReasonIds,
    analyzeEntryReachability: analyzeEntryReachability,
    isRegexPatternKey: isRegexPatternKey,
    analyzeRegexSplits: analyzeRegexSplits,
    analyzeTemplateReuse: analyzeTemplateReuse,
    analyzeR18Tag: analyzeR18Tag,
    DEFAULT_THEMES: DEFAULT_THEMES,
    parseThemes: parseThemes,
    matchThemes: matchThemes,
    catalogFingerprint: catalogFingerprint,
    compareFingerprint: compareFingerprint,
    sharedTitles: sharedTitles,
    SEED_FINGERPRINTS: SEED_FINGERPRINTS,
    buildAiTriggerMessages: buildAiTriggerMessages,
    parseAiTrigger: parseAiTrigger,
    triggerBatchCount: triggerBatchCount,
    AI_TRIGGER_BATCH: AI_TRIGGER_BATCH,
    buildAiReviewMessages: standards.buildAiReviewMessagesV5 || standards.buildAiReviewMessages || buildAiReviewMessages,
    parseAiReview: standards.parseAiReviewV5 || standards.parseAiReview || parseAiReview
  };
});

  // RPHUB_AUDIT_CORE_END

  // ═══════════════════════════════════════════════════════
  // 0. 精准零信任盾牌 + 广场 V5 API 捕获与防窃密钩子
  // ═══════════════════════════════════════════════════════

  const core = window.RPHubAuditCore;
  let _capturedToken = '';
  let _cookieSession = false;
  const apiDetailCache = new Map();
  const _precheckMap = new Map();
  let _onApiCardDetail = null;
  const _origGetItem = localStorage.getItem.bind(localStorage);
  const _origSetItem = localStorage.setItem.bind(localStorage);
  const _origRemoveItem = localStorage.removeItem.bind(localStorage);
  const _rawFetch = window.fetch.bind(window);
  const nativeFetch = window.fetch.bind(window);
  const clock = performance.now.bind(performance);
  const blockText = '零信任盾牌已拦截可疑同源数据外传请求：请勿继续打开当前作品或模板，立即核查来源并上报管理群。';
  const frameText = '[零信任盾牌] 已拦截高危内嵌网页代码（疑似存储型 XSS 窃取行为）';
  const sameOrigin = url => url.origin === location.origin;
  const absolute = url => new URL(url, document.baseURI);
  function decodeSafe(v) { try { return decodeURIComponent(v); } catch (_) { return String(v || ''); } }
  function extractAuthorFields(item) {
    if (!item || typeof item !== 'object') return { uploaderUid: '', uploaderName: '' };
    return {
      uploaderUid: String(item.uploader_user_id ?? item.uploaderUid ?? item.uploader_uid ?? item.uploader_id ?? item.uploader?.uid ?? item.creator_id ?? item.user_id ?? ''),
      uploaderName: String(item.uploaderName || item.uploader_name || item.uploader_username || item.uploader?.username || item.creator_name || item.username || '')
    };
  }
  const NON_CARD_ID_SEGMENTS = new Set([
    'pending', 'list', 'stats', 'search', 'featured', 'hot', 'new', 'mine', 'my',
    'categories', 'tags', 'count', 'counts', 'review', 'audit', 'all', 'export', 'import', 'batch', 'upload',
    'undefined', 'null'
  ]);

  const notices = [];
  let noticeCount = 0, _shieldBanner = null, _shieldFolded = false;
  let lastInteraction = -Infinity, lastSensitiveReadAt = -Infinity;

  function paintBanner() {
    if (!noticeCount || !document.body) return;
    if (!_shieldBanner) {
      _shieldBanner = document.createElement('button');
      _shieldBanner.type = 'button';
      _shieldBanner.id = 'rph-shield';
      _shieldBanner.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:2147483646;background:#B91C1C;color:#FFFFFF;padding:6px 14px;border-radius:8px;border:1px solid #FCA5A5;cursor:pointer;max-width:92vw;font:12px/1.5 sans-serif;box-shadow:0 6px 20px rgba(185,28,28,.35);white-space:pre-wrap;overflow-wrap:anywhere';
      _shieldBanner.onclick = () => { _shieldFolded = !_shieldFolded; paintBanner(); };
    }
    const host = document.querySelector('dialog:modal') || document.body;
    if (_shieldBanner.parentNode !== host) host.append(_shieldBanner);
    const label = (_shieldFolded ? '' : notices.at(-1) + ' × ') + noticeCount;
    if (_shieldBanner.textContent !== label) _shieldBanner.textContent = label;
    _shieldBanner.title = notices.join('\n');
  }
  function alertShield(msg) {
    notices.push(msg);
    if (notices.length > 30) notices.shift();
    noticeCount++;
    _shieldFolded = false;
    paintBanner();
  }
  function rejectWrite() {
    alertShield(blockText);
    throw new DOMException(blockText, 'SecurityError');
  }

  // 放行广场无害遥测上报（含浏览统计 /cards/:id/view、曝光 /discovery/impressions、访问 /track/visit、已读 /notifications/read）
  const telemetryWriteRe = /^\/api\/(?:track\/visit|discovery\/impressions|notifications\/read|cards\/[^/]+\/view)(?:\/|$)/i;
  const reviewActionWriteRe = /^\/api\/(?:admin\/cards\/[^/]+\/(?:review|audience)|moderation\/[^/]+)(?:\/|$)/i;
  const telemetryEvilRe = /\/api\/admin\/|<\s*script|srcdoc|resend|newapi|xss\d{3,}/i;
  function guardRequest(url, method) {
    if (!sameOrigin(url)) return false;
    const p = decodeSafe(url.pathname);
    if (/^(GET|HEAD)$/i.test(method)) {
      if (/^\/api\/(?:admin(?:\/|$)|user\/(?:settings|wallet)(?:\/|$)|wallet(?:\/|$)|tokens?(?:\/|$))/i.test(p)) {
        lastSensitiveReadAt = clock();
      }
      return false;
    }
    if (/^\/api\/(?:auth|user)\/logout(?:\/|$)/i.test(p)) return false;
    if (telemetryWriteRe.test(p)) return 'telemetry';
    if (/^OPTIONS$/i.test(method) || clock() - lastSensitiveReadAt > 10000) return false;
    if (clock() - lastInteraction > 5000) rejectWrite();
    if (reviewActionWriteRe.test(p)) return false;
    return true;
  }
  function checkPayload(url, body, mode) {
    if (mode === 'telemetry') {
      const raw = ArrayBuffer.isView(body) || body instanceof ArrayBuffer ? new TextDecoder().decode(body) : (typeof body === 'string' ? body : '');
      if (raw && telemetryEvilRe.test(decodeSafe(url.search + '\n' + raw))) rejectWrite();
      return;
    }
    if (body instanceof FormData) {
      for (const [name, value] of body) { checkPayload(url, name); checkPayload(url, value); }
      return;
    }
    if (ArrayBuffer.isView(body) || body instanceof ArrayBuffer) body = new TextDecoder().decode(body);
    if (body != null && typeof body !== 'string' && !(body instanceof URLSearchParams)) rejectWrite();
    const text = decodeSafe(url.search + '\n' + (body ?? '')).replace(/\\u([\da-f]{4})/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
    if (/xss|srcdoc|<\s*script|\bon\w+\s*=|\/api\/admin\/|localStorage|indexedDB|document\s*\.\s*cookie|(?:user|admin|review)[_-]?token|(?:slice|substring|btoa)\s*\(|\b(?:chunk|slice|part|fragment|exfil|dump|payload)(?:[_-]?(?:id|index|data|total|\d+))?["']?\s*[:=]|[A-Za-z0-9+/_-]{160,}={0,2}/i.test(text)) rejectWrite();
  }
  for (const type of ['pointerdown', 'click', 'keydown', 'touchstart', 'touchend', 'input', 'submit']) {
    window.addEventListener(type, e => { if (e.isTrusted === true) lastInteraction = clock(); }, true);
  }

  // XHR / sendBeacon / WebSocket / EventSource 保护
  if (window.XMLHttpRequest) {
    const proto = XMLHttpRequest.prototype, { open, send, setRequestHeader } = proto;
    const reqs = new WeakMap();
    proto.open = function (method, input, ...rest) {
      const url = absolute(input);
      reqs.set(this, { url, method: String(method) });
      return open.call(this, String(method), url.href, ...rest);
    };
    proto.setRequestHeader = function (name, value) {
      const req = reqs.get(this);
      if (req && !sameOrigin(req.url) && /^(authorization|cookie)$/i.test(String(name))) {
        alertShield('XHR · ' + req.url.hostname);
        return;
      }
      return setRequestHeader.call(this, name, value);
    };
    proto.send = function (body) {
      const req = reqs.get(this);
      const mode = req ? guardRequest(req.url, req.method) : false;
      if (mode) checkPayload(req.url, body, mode);
      return send.call(this, body);
    };
  }
  if (navigator.sendBeacon) {
    const beacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (input, body) {
      const url = absolute(input);
      if (!sameOrigin(url)) {
        if (/(?:^|\.)cloudflareinsights\.com$/i.test(url.hostname)) return beacon(url.href, body);
        alertShield('sendBeacon · ' + url.hostname);
        return false;
      }
      const mode = guardRequest(url, 'POST');
      if (mode) checkPayload(url, body, mode);
      return beacon(url.href, body);
    };
  }
  for (const type of ['WebSocket', 'EventSource']) {
    if (!window[type]) continue;
    window[type] = new Proxy(window[type], {
      construct(Target, args, NewTarget) {
        const url = absolute(args[0]);
        if (type === 'WebSocket') {
          if (url.protocol === 'http:') url.protocol = 'ws:';
          if (url.protocol === 'https:') url.protocol = 'wss:';
        }
        const deny = url.protocol === 'ws:' || core.inspectUrlSecurityV5(url.href).tier === 'CRITICAL';
        if (deny || url.origin.replace(/^wss:/, 'https:') !== location.origin) {
          const message = type + ' · ' + url.hostname;
          alertShield(message);
          if (deny) throw new DOMException(message, 'SecurityError');
        }
        args[0] = url.href;
        return Reflect.construct(Target, args, NewTarget);
      }
    });
  }

  // fetch 钩子：剥离非同源凭据 + 零信任写入检查 + 广场卡片/模板详情响应捕获
  window.fetch = async function (input, init) {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (!sameOrigin(url)) {
      request.headers.delete('Authorization');
      request.headers.delete('Cookie');
      return nativeFetch(request);
    }
    const authHeader = request.headers.get('Authorization') || '';
    if (authHeader.startsWith('Bearer ')) _capturedToken = authHeader.slice(7);
    const guardMode = guardRequest(url, request.method);
    if (guardMode) {
      let text;
      try { text = request.body ? await request.clone().text() : ''; }
      catch { rejectWrite(); }
      checkPayload(url, text, guardMode);
    }
    const response = await nativeFetch(request);
    try {
      const cleanPath = url.pathname.replace(/\/+$/, '');
      if (cleanPath === '/api/user/me') {
        _cookieSession = response.ok;
        if (response.ok) {
          response.clone().json().then(me => { _cookieSession = !!me && me.authenticated !== false && me.loggedIn !== false && me.user !== null; }).catch(() => {});
        }
      } else if (request.method === 'GET' && response.ok) {
        const cm = /^\/api\/(?:admin\/)?cards(?:\/([^/]+))?$/.exec(cleanPath);
        const tm = /^\/api\/(?:admin\/)?ui-templates(?:\/([^/]+))?$/.exec(cleanPath);
        if (cm) {
          const seg = cm[1] ? decodeSafe(cm[1]) : '';
          response.clone().json().then(data => {
            if (!data) return;
            const list = Array.isArray(data) ? data : data.cards;
            if (Array.isArray(list)) {
              for (const item of list) {
                const id = String(item?.cardId ?? item?.id ?? item?.uuid ?? '');
                if (!id) continue;
                try {
                  const chk = core.quickPrecheckListItemV5(item);
                  if (chk.tier === 'CRITICAL' || chk.tier === 'HIGH' || !_precheckMap.has(id)) _precheckMap.set(id, chk);
                } catch (_) {}
              }
            } else if (seg && !NON_CARD_ID_SEGMENTS.has(seg.toLowerCase())) {
              const card = data.card || data.data || data;
              if (card && typeof card === 'object') {
                apiDetailCache.set(seg, card);
                if (typeof _onApiCardDetail === 'function') _onApiCardDetail(seg, card);
              }
            }
          }).catch(() => {});
        } else if (tm) {
          const seg = tm[1] ? decodeSafe(tm[1]) : '';
          response.clone().json().then(data => {
            if (!data) return;
            if (seg) {
              const tpl = (data.template && typeof data.template === 'object') ? data.template : (data.data || data);
              apiDetailCache.set('tpl_' + seg, tpl);
              try {
                const chk = core.quickPrecheckListItemV5(tpl);
                _precheckMap.set('tplId:' + seg, chk);
                if (tpl.title || tpl.name) _precheckMap.set('tpl:' + String(tpl.title || tpl.name).trim(), chk);
              } catch (_) {}
            }
          }).catch(() => {});
        }
      }
    } catch (_) {}
    return response;
  };

  // DOM 零信任护栏：放行广场官方已做 sandbox 隔离（无 allow-same-origin）的合法预览 iframe，死拦简介区或同源 XSS iframe！
  const excluded = '#rph-panel, .rph-panel, dialog.wx-frame';
  const summaries = 'section.reader-summary div.prose, aside.detail-notes, .line-clamp-2, .line-clamp-3';
  function dangerousFrame(source) {
    const decoder = document.createElement('textarea');
    let cur = String(source || '');
    for (let pass = 0; pass < 4; pass++) {
      if (/<\s*script|\bon[\w:-]+\s*=|fetch\s*\(|\/api\/admin\/|localStorage|indexedDB|document\s*\.\s*cookie/i.test(cur)) return true;
      decoder.innerHTML = cur.replace(/</g, '&lt;');
      const next = decodeSafe(decoder.value);
      if (next === cur) break;
      cur = next;
    }
    return false;
  }
  function isIsolatedOfficialPreviewFrame(node) {
    if (!node.hasAttribute('sandbox')) return false;
    if (node.closest(summaries)) return false;
    const perms = (node.getAttribute('sandbox') || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (perms.includes('allow-same-origin')) return false;
    if (/\bclipboard-read\b/i.test(node.getAttribute('allow') || '')) return false;
    return true;
  }
  function scrubNode(node) {
    if (!node || node.nodeType !== 1 || !node.isConnected || node.closest(excluded)) return;
    if (node.matches('iframe[srcdoc]')) {
      // 官方沙盒预览框（无 allow-same-origin、不在简介区）直接放行，彻底消除 × 2 误拦！
      if (isIsolatedOfficialPreviewFrame(node)) return;
      if (dangerousFrame(node.getAttribute('srcdoc'))) {
        const card = document.createElement('div');
        card.textContent = frameText;
        card.style.cssText = 'background:#FEF2F2;color:#B91C1C;border:1px solid #FCA5A5;padding:8px;border-radius:6px;font-size:12px';
        node.srcdoc = '';
        node.replaceWith(card);
        alertShield(frameText);
        return;
      }
    }
    if (!node.closest(summaries)) return;
    if (node.matches('script,object,embed')) {
      node.remove();
      alertShield(frameText);
      return;
    }
    for (const attr of node.getAttributeNames()) {
      if (/^on/i.test(attr) && /fetch|localStorage|indexedDB|document\s*\.\s*cookie|eval/i.test(node.getAttribute(attr))) {
        node.removeAttribute(attr);
        alertShield(frameText);
      }
    }
  }
  function scrubTree(root) {
    if (!root || root.nodeType !== 1 || !root.isConnected || root.closest(excluded)) return;
    scrubNode(root);
    const inside = root.closest(summaries);
    for (const node of root.querySelectorAll(inside ? '*' : 'iframe[srcdoc],' + summaries)) {
      scrubNode(node);
      if (!inside && node.matches(summaries)) node.querySelectorAll('*').forEach(scrubNode);
    }
  }
  const domGuard = new MutationObserver(records => {
    for (const row of records) {
      if (row.target?.closest?.(excluded + ',#rph-shield,.rph-inline-bar,.rph-badges')) continue;
      if (row.type === 'attributes') {
        if (row.attributeName === 'class') scrubTree(row.target);
        else scrubNode(row.target);
      } else row.addedNodes.forEach(scrubTree);
    }
  });
  domGuard.observe(document.documentElement || document, { subtree: true, childList: true, attributes: true });

  function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
    else fn();
  }

  onReady(() => {
    const pngCache = new Map();
    const MAX_PNG_CACHE = 20;
    function setPngCache(cardId, metrics) {
      if (!cardId) return;
      if (pngCache.has(cardId)) pngCache.delete(cardId);
      pngCache.set(cardId, metrics);
      while (pngCache.size > MAX_PNG_CACHE) {
        const oldest = pngCache.keys().next().value;
        if (oldest === undefined) break;
        pngCache.delete(oldest);
      }
    }
    if (document.documentElement) scrubTree(document.documentElement);
    paintBanner();

  // ═══════════════════════════════════════════════════════
  // 1. 工具函数
  // ═══════════════════════════════════════════════════════

  function fmt(n) {
    if (n == null) return '—';
    return Number(n).toLocaleString('en-US');
  }

  function fmtKB(n) {
    if (n == null) return '—';
    return (n / 1024).toFixed(1) + ' KB';
  }

  function preview(str, n = 50) {
    if (!str) return '';
    const clean = str.replace(/\n/g, ' ').trim();
    return clean.length > n ? clean.slice(0, n) + '...' : clean;
  }

  function esc(s) {
    if (!s) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function boolIcon(v) {
    return v
      ? '<span style="color:#16a34a;font-weight:600">&#10003;</span>'
      : '<span style="color:#d1d5db">&#10007;</span>';
  }

  function normalizeKeys(k) {
    if (!k) return null;
    if (Array.isArray(k)) return k.map(String).filter(Boolean);
    if (typeof k === 'string') return k.split(',').map(s => s.trim()).filter(Boolean);
    if (typeof k === 'object') return Object.values(k).map(String).filter(Boolean);
    return null;
  }

  function asText(value) {
    if (value == null) return '';
    return typeof value === 'string' ? value : String(value);
  }

  function asList(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    if (typeof value === 'object') return Object.values(value);
    return [];
  }

  function parseJson(value) {
    if (value && typeof value === 'object') return value;
    if (typeof value !== 'string') return null;
    const cleaned = value.trim().replace(/^```[a-zA-Z0-9_-]*\s*\n?/, '').replace(/\n?```\s*$/, '').trim();
    if (!cleaned) return null;
    try { return JSON.parse(cleaned); } catch (_) { return null; }
  }

  /** 翻译UI模板插入位置 */
  function placementText(p) {
    const map = { top: '对话顶部', bottom: '对话底部', before: '消息前', after: '消息后', none: '不插入' };
    return map[p] || esc(String(p || '未知'));
  }

  function worldPositionText(position) {
    const map = {
      system_top: '最顶层',
      global_note: '全局备注',
      before_char: '角色设定前',
      after_char: '角色设定后',
      at_depth: '按深度插入',
      user_top: '用户消息顶部',
      assistant_top: '助手消息顶部',
    };
    return map[position] || asText(position || '按深度插入');
  }

  function normalizeWorldPosition(position) {
    const aliases = {
      before_character: 'before_char',
      character_top: 'before_char',
      before_examples: 'before_char',
      example_top: 'before_char',
      after_character: 'after_char',
      character_bottom: 'after_char',
      after_examples: 'after_char',
      example_bottom: 'after_char',
      an_top: 'global_note',
      an_bottom: 'global_note',
      author_note: 'global_note',
    };
    const numeric = { 0: 'before_char', 1: 'after_char', 2: 'global_note', 3: 'global_note', 4: 'at_depth' };
    if (typeof position === 'number' || (typeof position === 'string' && /^\d+$/.test(position.trim()))) {
      return numeric[Number(position)] || 'at_depth';
    }
    const normalized = asText(position).toLowerCase().replace(/\s+/g, '_');
    return aliases[normalized] || normalized || 'at_depth';
  }

  function regexPlacementText(placement) {
    let values = Array.isArray(placement) ? placement.map(Number) : [];
    if (!values.length && typeof placement === 'string') {
      values = placement.split(/[,，\s]+/).map(Number).filter(Number.isFinite);
    }
    if (!values.length) values = [1, 2];
    const labels = [];
    if (values.includes(1)) labels.push('用户消息');
    if (values.includes(2)) labels.push('AI消息');
    return labels.length ? labels.join('、') : 'AI消息';
  }

  function regexVisibilityText(rx) {
    if (rx.markdownOnly && rx.promptOnly) return '配置冲突：用户可见与 AI 可见同时设为仅限';
    if (rx.markdownOnly) return '仅用户可见，不发送给 AI';
    if (rx.promptOnly) return '仅 AI 可见，不显示给用户';
    return '显示侧处理（默认）';
  }

  function regexDepthText(rx) {
    const min = rx.minDepth;
    const max = rx.maxDepth;
    if (min == null && max == null) return '全部深度';
    if (min != null && max != null) return `${min} - ${max}`;
    if (min != null) return `${min} 及以上`;
    return `${max} 及以下`;
  }

  function analyzeWorldInfoRegex(pattern) {
    return window.RPHubAuditCore.parseRegexInfo(pattern, '', true);
  }

  /** 读取登录 token：localStorage 多键名 + 内存缓存（用原始 getItem 绕过代理） */
  function getToken() {
    return _origGetItem('admin_token')
        || _origGetItem('user_token')
        || _origGetItem('review_token')
        || _capturedToken
        || '';
  }

  /** 带认证头的 fetch，返回 Promise<ArrayBuffer>；优先 review-json，403/404 时静默回退原图 PNG 下载 */
  function authFetchBin(url, signal) {
    const h = {};
    const t = getToken();
    if (t && !_cookieSession) h['Authorization'] = 'Bearer ' + t;
    return fetch(url, { headers: h, credentials: 'same-origin', cache: 'no-store', signal })
      .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status)));
  }

  // ═══════════════════════════════════════════════════════
  // 2. PNG 解析
  // ═══════════════════════════════════════════════════════

  function latin1(b) {
    let s = '';
    const step = 0x8000;
    for (let i = 0; i < b.length; i += step) {
      s += String.fromCharCode(...b.subarray(i, Math.min(i + step, b.length)));
    }
    return s;
  }

  function decodeBase64Utf8(value) {
    let text = asText(value).trim().replace(/^data:[^,]*;base64,/i, '').replace(/\s+/g, '');
    text = text.replace(/-/g, '+').replace(/_/g, '/');
    while (text.length % 4) text += '=';
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function parseCardPayload(value) {
    const direct = parseJson(value);
    if (direct) return direct;
    try { return parseJson(decodeBase64Utf8(value)); } catch (_) { return null; }
  }

  async function inflateText(bytes) {
    if (typeof DecompressionStream !== 'function') throw new Error('浏览器不支持压缩 PNG 元数据');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new TextDecoder('utf-8').decode(await new Response(stream).arrayBuffer());
  }

  async function decodePngTextChunk(type, data) {
    const zero = data.indexOf(0);
    if (zero < 1) return null;
    const keyword = new TextDecoder('latin1').decode(data.subarray(0, zero)).trim().toLowerCase();
    if (type === 'tEXt') return { keyword, value: new TextDecoder('latin1').decode(data.subarray(zero + 1)) };
    if (type === 'zTXt') {
      if (zero + 2 > data.length || data[zero + 1] !== 0) return null;
      return { keyword, value: await inflateText(data.subarray(zero + 2)) };
    }
    let p = zero + 1;
    if (p + 2 > data.length) return null;
    const compressed = data[p] === 1;
    p += 2;
    while (p < data.length && data[p] !== 0) p++;
    p++;
    while (p < data.length && data[p] !== 0) p++;
    p++;
    if (p > data.length) return null;
    return {
      keyword,
      value: compressed ? await inflateText(data.subarray(p)) : new TextDecoder('utf-8').decode(data.subarray(p)),
    };
  }

  async function parsePng(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (bytes.length > 0 && bytes[0] !== 137) return window.RPHubAuditCore.parsePayload(bytes);
    try { return await window.RPHubAuditCore.extractPngCardJson(bytes); } catch (_) { /* fallback below */ }
    return parsePngFallback(buf);
  }
  async function parsePngFallback(buf) {
    const dv = new DataView(buf), b = new Uint8Array(buf);
    if (b.length < 8 || b[0] !== 137 || b[1] !== 80 || b[2] !== 78 || b[3] !== 71)
      throw new Error('下载文件不是有效 PNG');
    const chunks = [];
    let o = 8;
    while (o + 12 <= b.length) {
      const l = dv.getUint32(o), t = latin1(b.slice(o + 4, o + 8));
      const s = o + 8, e = s + l;
      if (e + 4 > b.length) throw new Error('PNG 文件结构不完整');
      if (t === 'tEXt' || t === 'zTXt' || t === 'iTXt') {
        try {
          const chunk = await decodePngTextChunk(t, b.subarray(s, e));
          if (chunk) chunks.push(chunk);
        } catch (error) {
          console.warn('[RPH审核助手] 跳过无法解压的 PNG 文本块:', error);
        }
      }
      o = e + 4;
      if (t === 'IEND') break;
    }

    const metadataKeys = ['ccv3', 'chara', 'roleplayhubcard', 'ccv2', 'character', 'character_card', 'character-card'];
    for (const key of metadataKeys) {
      for (const chunk of chunks) {
        if (chunk.keyword !== key) continue;
        const parsed = parseCardPayload(chunk.value);
        if (parsed) return parsed;
      }
    }
    for (const chunk of chunks) {
      if (chunk.value.length < 100) continue;
      const parsed = parseCardPayload(chunk.value);
      if (parsed) return parsed;
    }
    throw new Error('PNG 中未找到可解析的角色卡数据');
  }

  function allStr(v, a = []) {
    if (typeof v === 'string') a.push(v);
    else if (Array.isArray(v)) v.forEach(x => allStr(x, a));
    else if (v && typeof v === 'object') Object.values(v).forEach(x => allStr(x, a));
    return a;
  }

  function estimateWorldbookTokens(entries) {
    const text = (Array.isArray(entries) ? entries : []).map(entry => [
      entry.comment,
      entry.content,
      ...(Array.isArray(entry.keys) ? entry.keys : []),
      ...(Array.isArray(entry.secondaryKeys) ? entry.secondaryKeys : []),
    ].filter(Boolean).join(' ')).join('\n');
    return Math.ceil(Array.from(text).length / 4);
  }

  // ═══════════════════════════════════════════════════════
  // 3. 指标计算（返回完整数据供展开渲染）
  // ═══════════════════════════════════════════════════════

  function collectObjectLayers(json) {
    const layers = [];
    const seen = new Set();
    let current = parseJson(json) || json;
    for (let depth = 0; depth < 6 && current && typeof current === 'object' && !seen.has(current); depth++) {
      seen.add(current);
      layers.push(current);
      const nested = parseJson(current.data) || current.data;
      if (!nested || typeof nested !== 'object') break;
      current = nested;
    }
    return layers;
  }

  function collectUiTemplates(sources) {
    const templates = [];
    const seen = new Set();
    const visit = value => {
      if (!value) return;
      if (typeof value === 'string') {
        const parsed = parseJson(value);
        if (parsed) visit(parsed);
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (typeof value !== 'object') return;
      const markup = value.htmlTemplate || value.template || value.html || value.content || value.markup;
      if (typeof markup === 'string' && markup.trim()) {
        const key = value.id || `${value.name || value.title || ''}:${markup.slice(0, 120)}`;
        if (!seen.has(key)) {
          seen.add(key);
          templates.push(value);
        }
      }
      for (const key of ['templates', 'uiTemplates', 'ui_templates', 'rp_hub_ui_templates']) {
        if (value[key] && value[key] !== value) visit(value[key]);
      }
    };
    sources.forEach(visit);
    return templates;
  }

  async function computeMetrics(json, signal) {
    const layers = collectObjectLayers(json);
    const d = layers[layers.length - 1] || {};

    // 世界书（合并所有来源的条目为一个列表）
    const wbEntries = [];
    const seenBooks = new Set();
    for (const layer of layers) {
      for (const k of ['character_book', 'characterBook', 'world_book', 'worldBook']) {
        const bk = layer?.[k];
        if (!bk || seenBooks.has(bk)) continue;
        seenBooks.add(bk);
        asList(bk.entries || bk).forEach(e => {
          if (!e || typeof e !== 'object') return;
          const ext = e.extensions && typeof e.extensions === 'object' ? e.extensions : {};
          const item = { ...e, ...ext };
          const content = asText(item.content ?? item.text ?? item.value);
        wbEntries.push({
          keys: normalizeKeys(item.keys ?? item.key ?? item.primary_keys ?? item.primaryKeys),
          secondaryKeys: normalizeKeys(item.secondary_keys ?? item.secondaryKeys ?? item.keysecondary),
          content,
          comment: asText(item.comment ?? item.name ?? item.memo),
          enabled: item.disable !== undefined ? !item.disable : (item.disabled !== undefined ? !item.disabled : (item.enabled !== undefined ? !!item.enabled : true)),
          constant: !!item.constant,
          order: item.insertion_order ?? item.order ?? 0,
      position: normalizeWorldPosition(item.position),
          depth: item.depth ?? 4,
          scanDepth: item.scanDepth ?? item.scan_depth ?? null,
          probability: item.probability ?? 100,
          useProbability: item.useProbability ?? item.use_probability ?? true,
          useRegex: !!(item.useRegex ?? item.use_regex),
          selective: !!item.selective,
          charCount: content.length,
        });
        });
      }
    }

    // 正则
    let rxArr = null;
    for (const layer of [...layers].reverse()) {
      rxArr = layer?.extensions?.regex_scripts ?? layer?.regex_scripts;
      if (rxArr) break;
    }
    const regexScripts = asList(rxArr).filter(r => r && typeof r === 'object').map((r, i) => ({
      index: i,
      name: asText(r.name || r.scriptName),
      findRegex: asText(r.regex || r.findRegex),
      replaceString: asText(r.replacement || r.replaceString || (r.replacement ?? r.replace_string)),
      flags: asText(r.flags ?? r.regexFlags),
      disabled: r.disabled === true || r.enabled === false,
      promptOnly: !!r.promptOnly,
      markdownOnly: !!r.markdownOnly,
      runOnEdit: !!r.runOnEdit,
      scope: r.scope || null,
      placement: r.placement || null,
      minDepth: r.minDepth ?? null,
      maxDepth: r.maxDepth ?? null,
    }));

    // UI 模板（保存详情供展开渲染）
    const templateSources = [];
    layers.forEach(layer => {
      templateSources.push(
        layer.uiTemplates,
        layer.ui_templates,
        layer.extensions?.uiTemplates,
        layer.extensions?.ui_templates,
        layer.extensions?.rp_hub_ui_templates
      );
    });
    const uiTemplates = collectUiTemplates(templateSources).map((t, i) => {
      const vars = t.initialVariableState || t.initialVariables || t.variables || t.variableState || t.previewData || t.sampleData || {};
      const varCount = typeof vars === 'object' && vars !== null ? Object.keys(vars).length : 0;
      const markup = asText(t.htmlTemplate ?? t.template ?? t.html ?? t.content ?? t.markup);
      return {
        index: i,
        name: asText(t.name ?? t.title),
        enabled: t.enabled !== false,
        placement: t.placement || t.position || 'bottom',
        order: t.order ?? t.sort ?? t.priority ?? null,
        updateMode: t.updateMode || 'merge',
        varCount,
        variableState: typeof vars === 'object' && vars !== null ? JSON.stringify(vars, null, 2) : '',
        variableSchema: t.variableSchemaText || t.variableSchema || t.variable_schema || t.schemaText || '',
        htmlLength: markup.length,
      };
    });
    const tplCnt = uiTemplates.length;

    const wbTotalChars = wbEntries.reduce((s, e) => s + e.charCount, 0);
    const constantWbChars = wbEntries
      .filter(entry => entry.enabled && entry.constant)
      .reduce((sum, entry) => sum + entry.charCount, 0);
    const wbTokens = estimateWorldbookTokens(wbEntries);
    const constantWbTokens = estimateWorldbookTokens(wbEntries.filter(entry => entry.enabled && entry.constant));

    const name = asText(d?.name ?? d?.char_name);
    const personality = asText(d?.personality ?? d?.char_persona);
    const scenario = asText(d?.scenario ?? d?.world_scenario);
    const mesExample = asText(d?.mes_example ?? d?.example_dialogue);
    const firstMes = asText(d?.first_mes ?? d?.first_message);
    const charPrompt = 'Name: ' + name + '\nPersonality: ' + personality;
    const wiContent = wbEntries.filter(e => e.enabled).map(e => e.content).join('\n\n');
    const firstFloorChars = charPrompt.length + mesExample.length + wiContent.length + firstMes.length;
    const { audit, templates } = await getCardAudit(json, signal);
    return {
      audit, previewTemplates: templates,
      rawJson: json,
      // 聚合
      weCnt: wbEntries.length,
      wCh: wbTotalChars,
      constantWbChars,
      wbTokens,
      constantWbTokens,
      rxCnt: regexScripts.length,
      tplCnt,
      rawKB: JSON.stringify(json).length,
      firstFloorChars,
      // 详情
      wbEntries,
      regexScripts,
      uiTemplates,
      // 文本字段（原始值，用于分项展示）
      charName: name,
      description: asText(d?.description ?? d?.char_persona),
      personality,
      firstMes,
      scenario,
      mesExample,
      creatorNotes: asText(d?.creator_notes ?? d?.creatorcomment),
    };
  }

  // ═══════════════════════════════════════════════════════
  // 4. CSS 注入（亮色主题）
  // ═══════════════════════════════════════════════════════

  const _style = document.createElement('style');
  _style.textContent = `
    .rph-panel {
      color-scheme: light;
      position: fixed; right: 0; top: 0; bottom: 0; width: min(100vw, clamp(620px, 56vw, 900px));
      box-sizing: border-box; background: #f1f5f9; color: #334155;
      border-left: 1px solid #dbe4ee;
      box-shadow: -8px 0 32px rgba(15,23,42,.12);
      z-index: 2147483644; overflow-y: auto;
      transform: translateX(100%); transition: transform .25s ease;
      font-family: 'PingFang SC','system-ui',-apple-system,sans-serif;
      font-size: 13px; line-height: 1.5;
      padding-bottom: 0;
    }
    .rph-panel #rph-body { padding-bottom: 16px; min-height: calc(100vh - 180px); }
    .rph-panel.is-resizing { transition: none !important; user-select: none; }
    .rph-resizer {
      position: fixed; left: 0; top: 0; bottom: 0; width: 6px;
      cursor: ew-resize; z-index: 12; background: transparent;
    }
    .rph-resizer:hover, .rph-panel.is-resizing .rph-resizer { background: rgba(37,99,235,.28); }
    .rph-nav-bar {
      display: flex !important; align-items: center !important; gap: 5px !important;
      padding: 6px 12px 7px !important; margin: 0 !important;
      background: #f8fafc !important; border-top: 1px solid #eef2f7 !important;
      overflow-x: auto !important; flex-wrap: nowrap !important;
    }
    .rph-panel .rph-nav-bar button {
      all: unset;
      box-sizing: border-box !important;
      display: inline-flex !important; align-items: center !important; justify-content: center !important;
      flex: 0 0 auto !important; width: auto !important; min-width: 0 !important; max-width: none !important;
      border: 1px solid #cbd5e1 !important; background: #fff !important; color: #334155 !important;
      border-radius: 999px !important; padding: 3px 10px !important;
      font-family: inherit !important; font-size: 11px !important; font-weight: 600 !important;
      cursor: pointer !important; line-height: 1.4 !important; white-space: nowrap !important;
    }
    .rph-panel .rph-nav-bar button:hover { border-color: #2563eb !important; color: #1d4ed8 !important; background: #eff6ff !important; }
    .rph-chip-wrap { margin: 7px 0 6px; display: flex; flex-direction: column; gap: 6px; }
    .rph-chip-row { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; }
    .rph-chip-label { font-size: 10px; font-weight: 700; color: #64748b; flex: 0 0 100%; }
    .rph-panel .rph-chip {
      width: auto !important; max-width: 100% !important;
      border: 1px solid #cbd5e1; background: #fff; color: #334155;
      border-radius: 999px; padding: 3px 9px; font-size: 11px; line-height: 1.35;
      cursor: pointer; transition: background .12s, border-color .12s, color .12s;
    }
    .rph-panel .rph-chip:hover { border-color: #60a5fa; background: #eff6ff; color: #1d4ed8; }
    .rph-panel .rph-chip.is-auto { border-color: #fca5a5; background: #fff1f2; color: #991b1b; }
    .rph-panel .rph-chip.is-auto.is-warn { border-color: #fcd34d; background: #fffbeb; color: #92400e; }
    .rph-panel .rph-chip.is-on { background: #1d4ed8 !important; color: #fff !important; border-color: #1d4ed8 !important; font-weight: 600; }
    .rph-panel .rph-chip.is-auto.is-on { background: #b91c1c !important; border-color: #b91c1c !important; color: #fff !important; }
    .rph-panel .rph-chip.is-pass.is-on { background: #15803d !important; border-color: #15803d !important; color: #fff !important; }
    .rph-group-toggle {
      display: inline-flex; align-items: center; gap: 4px; margin-left: auto;
      font-size: 11px; color: #334155; cursor: pointer; user-select: none; white-space: nowrap;
    }
    .rph-rv-tools {
      margin-top: 8px; border: 1px solid #e2e8f0; border-radius: 9px; background: #f8fafc; padding: 6px 10px;
    }
    .rph-rv-tools > summary { cursor: pointer; font-size: 11px; font-weight: 700; color: #334155; list-style: none; }
    .rph-rv-tools > summary::-webkit-details-marker { display: none; }
    .rph-rv-tools[open] > summary { margin-bottom: 6px; padding-bottom: 5px; border-bottom: 1px solid #e2e8f0; }
    .rph-composer-box {
      margin: 8px 0 10px; padding: 10px 11px; border: 1px solid #cbd5e1;
      border-radius: 10px; background: #f8fafc;
    }
    .rph-dock {
      position: sticky; bottom: 0; z-index: 6; margin: 0;
      background: #ffffff; border-top: 1px solid #cbd5e1;
      box-shadow: 0 -4px 16px rgba(15,23,42,.08); color: #334155;
    }
    .rph-dock[hidden] { display: none !important; }
    .rph-dock-bar {
      display: flex; align-items: center; gap: 6px; padding: 8px 12px; flex-wrap: nowrap;
    }
    .rph-dock-meta {
      flex: 1; min-width: 0; font-size: 11px; color: #334155; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .rph-dock-meta b { color: #0f172a; font-variant-numeric: tabular-nums; }
    .rph-panel .rph-dock-bar button {
      flex: 0 0 auto; width: auto !important; border: 1px solid #cbd5e1; background: #fff; color: #334155;
      border-radius: 6px; padding: 4px 10px; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .rph-panel .rph-dock-bar button.is-pri { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
    .rph-dock-pop {
      max-height: min(64vh, 520px); overflow-y: auto; padding: 10px 12px;
      background: #f8fafc; border-bottom: 1px solid #cbd5e1;
    }
    .rph-dock-pop textarea[data-rph-draft] {
      width: 100%; box-sizing: border-box; font-size: 11.5px; line-height: 1.6;
      padding: 8px; border: 1px solid #cbd5e1; border-radius: 7px; resize: vertical;
      margin-top: 6px;
    }
    .rph-chip-del {
      margin-left: 3px; opacity: .75; font-weight: 700; cursor: pointer;
    }
    .rph-chip-del:hover { opacity: 1; color: #b91c1c; }
    .rph-preset-btn {
      width: auto !important; border: 1px solid #fca5a5; background: #fff1f2; color: #991b1b;
      border-radius: 8px; padding: 5px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer;
    }
    .rph-preset-btn.is-on { background: #b91c1c !important; color: #fff !important; border-color: #b91c1c !important; }
    .rph-inline-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      margin-bottom: 8px; padding: 7px 10px; border-radius: 8px;
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 12px;
    }
    .rph-inline-bar button {
      border: 1px solid #1d4ed8; background: #1d4ed8; color: #fff;
      border-radius: 6px; padding: 4px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .rph-inline-bar button:disabled { opacity: .5; cursor: not-allowed; }
    .rph-inline-bar label { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: #1e40af; cursor: pointer; }
    .rph-dock-pop[hidden] { display: none !important; }
    .rph-toast {
      position: fixed; right: 18px; top: 96px; z-index: 2147483647; max-width: min(420px, 82vw);
      padding: 8px 13px; border-radius: 8px; background: rgba(15,23,42,.94); color: #fff;
      font-size: 11.5px; line-height: 1.45; box-shadow: 0 8px 24px rgba(15,23,42,.28);
      pointer-events: none; opacity: 0; transition: opacity .18s ease;
    }
    .rph-toast.is-show { opacity: 1; }
    .rph-toast[hidden] { display: none !important; }
    .rph-panel textarea, .rph-panel input:not([type=checkbox]), .rph-panel select {
      color-scheme: light;
      color: #0f172a !important;
      background: #ffffff !important;
      border: 1px solid #cbd5e1 !important;
    }
    .rph-panel textarea[readonly] {
      background: #f1f5f9 !important;
      color: #0f172a !important;
    }
    .rph-toggle { z-index: 2147483645 !important; }
    .rph-sec-card { margin:0 0 12px; border:1px solid #dbe4ee; border-radius:12px; background:#fff; padding:12px 14px; font-size:12px; color:#334155; }
    .rph-sec-card.is-CRITICAL { border-color:#fca5a5; border-left:4px solid #dc2626; background:#fef2f2; }
    .rph-sec-card.is-HIGH { border-color:#fdba74; border-left:4px solid #ea580c; background:#fff7ed; }
    .rph-sec-card.is-MEDIUM { border-color:#fde68a; border-left:4px solid #d97706; background:#fffbeb; }
    .rph-sec-card.is-SAFE { border-color:#bbf7d0; border-left:4px solid #16a34a; background:#f0fdf4; }
    .rph-sec-head { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
    .rph-sec-head strong { font-size:14px; color:#0f172a; }
    .rph-sec-card.is-CRITICAL .rph-sec-head strong { color:#b91c1c; }
    .rph-sec-card.is-HIGH .rph-sec-head strong { color:#c2410c; }
    .rph-sec-card.is-MEDIUM .rph-sec-head strong { color:#a16207; }
    .rph-sec-card.is-SAFE .rph-sec-head strong { color:#15803d; }
    .rph-sec-pill { display:inline-block; border-radius:999px; padding:1px 8px; font-size:11px; font-weight:700; }
    .rph-sec-pill.safe { background:#dcfce7; color:#15803d; border:1px solid #bbf7d0; }
    .rph-sec-pill.warn { background:#fef3c7; color:#92400e; border:1px solid #fde68a; }
    .rph-sec-pill.bad { background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; }
    .rph-sec-desc { margin-top:4px; color:#475569; font-size:12px; }
    .rph-sec-details { margin-top:8px; }
    .rph-sec-details summary { cursor:pointer; font-weight:700; color:#334155; font-size:12px; }
    .rph-sec-ev { margin-top:6px; padding:7px 9px; border:1px solid #e2e8f0; border-radius:8px; background:#fff; }
    .rph-sec-ev pre { margin:4px 0 0; white-space:pre-wrap; word-break:break-all; font-size:11px; color:#475569; max-height:140px; overflow:auto; background:#f8fafc; padding:5px 7px; border-radius:5px; }
    .rph-sec-table { width:100%; border-collapse:collapse; margin-top:6px; font-size:11px; table-layout:fixed; background:#fff; }
    .rph-sec-table th, .rph-sec-table td { border:1px solid #e2e8f0; padding:4px 6px; word-break:break-all; text-align:left; }
    .rph-sec-table th { background:#f8fafc; color:#475569; }
    .rph-skel-wrap { margin:8px 0; padding:8px 10px; border:1px solid #e2e8f0; border-radius:9px; background:#f8fafc; }
    .rph-skel-nums { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:8px; margin-bottom:6px; }
    .rph-skel-nums div { font-size:11px; color:#64748b; }
    .rph-skel-nums b { display:block; font-size:16px; color:#0f172a; font-variant-numeric:tabular-nums; }
    .rph-skel-bar { display:flex; height:7px; border-radius:99px; overflow:hidden; background:#e2e8f0; margin:4px 0; }
    .rph-skel-legend { display:flex; flex-wrap:wrap; gap:8px; font-size:11px; color:#475569; }
    .rph-tier-tabs { display:flex; flex-wrap:wrap; gap:5px; margin:6px 0; }
    .rph-tier-tabs button { border:1px solid #cbd5e1; background:#fff; color:#334155; border-radius:6px; padding:4px 9px; font-size:11px; font-weight:600; cursor:pointer; }
    .rph-tier-tabs button.is-on { background:#1d4ed8; color:#fff; border-color:#1d4ed8; }
    .rph-draft-bar { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:5px; }
    .rph-ledger-bar { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:8px 0; padding:7px 9px; border:1px solid #e2e8f0; border-radius:8px; background:#f8fafc; font-size:11px; color:#334155; }
    .rph-evidence-box { margin:8px 0 0; padding:8px 10px; border:1px solid #fecaca; border-radius:9px; background:#fef2f2; }
    .rph-evidence-box textarea { width:100%; box-sizing:border-box; margin-top:5px; font-size:11px; line-height:1.5; padding:6px; border-radius:6px; }
    .rph-badges { position:absolute; right:4px; top:4px; z-index:4; display:grid; justify-items:end; gap:2px; pointer-events:none; }
    .rph-badges b { background:#b91c1c; color:#fff; padding:2px 5px; font-size:10px; border-radius:4px; }
    .rph-badges .rph-matrix { background:#9f1239; }
    .rph-inline-bar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:8px 10px; margin-bottom:8px; border-radius:8px; background:#eff6ff; border:1px solid #bfdbfe; color:#1e3a8a; font-size:12px; }
    .rph-inline-bar button { appearance:none; background:#1d4ed8; color:#fff; border:none; border-radius:6px; padding:4px 10px; font-size:12px; font-weight:600; cursor:pointer; }
    .rph-inline-bar button:disabled { opacity:.5; cursor:default; }
    .rph-inline-hint { display:inline-block; margin-left:6px; padding:2px 7px; border-radius:5px; background:#fff7ed; border:1px solid #fdba74; color:#c2410c; font-size:11px; font-weight:600; }
    .rph-panel.rph-open { transform: translateX(0); }
    .rph-panel.rph-preview-wide { width:min(1080px,100vw); }
    .rph-panel::-webkit-scrollbar { width: 7px; }
    .rph-panel::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 2px; }

    /* 头部 */
    .rph-header {
      position: relative;
      display: flex; align-items: center; gap: 8px;
      padding: 14px 16px; border-bottom: 1px solid #dbe4ee;
      background: rgba(255,255,255,.96); backdrop-filter: blur(12px);
    }
    .rph-header-title { font-size: 14px; font-weight: 800; color: #0f172a; flex: 1; letter-spacing: .02em; }
    .rph-card-name {
      font-size: 13px; font-weight: 700; color: #2563eb;
      padding: 10px 16px; border-bottom: 1px solid #e2e8f0; background: #fff;
      word-break: break-all;
    }
    .rph-close {
      width: 26px; height: 26px; border-radius: 6px;
      background: #f3f4f6; color: #6b7280;
      border: none; cursor: pointer; font-size: 15px;
      display: flex; align-items: center; justify-content: center;
    }
    .rph-close:hover { background: #e5e7eb; }

    /* 区块 */
    .rph-panel #rph-body { padding:14px; }
    .rph-panel #rph-body > :is(.rph-rv,.rph-audit-section,.rph-section,.rph-expandable) {
      margin:0 0 12px;border:1px solid #dbe4ee;border-radius:12px;background:#fff;
    }
    .rph-panel #rph-body > .rph-expandable { overflow:hidden; }
    @media (max-width:480px) { .rph-panel #rph-body { padding:8px; } }
    .rph-section { padding: 14px 16px; background: #fff; }
    .rph-section + .rph-section { border-top: 1px solid #e2e8f0; }
    .rph-section-title {
      font-size: 11px; font-weight: 800; color: #64748b;
      text-transform: uppercase; letter-spacing: .5px;
      margin-bottom: 8px;
    }

    /* 字段行 */
    .rph-field {
      display: flex; align-items: baseline; gap: 8px;
      padding: 3px 0; font-size: 12px;
    }
    .rph-field-label {
      color: #64748b; font-size: 11px; min-width: 72px; flex-shrink: 0;
    }
    .rph-field-value {
      color: #374151; font-size: 12px; word-break: break-all; flex: 1; min-width: 0;
    }
    .rph-field-num {
      color: #111827; font-weight: 600; font-variant-numeric: tabular-nums;
    }
    .rph-summary-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(132px, 1fr)); gap: 8px;
      margin-bottom: 10px;
    }
    .rph-summary-card {
      min-width: 0; padding: 10px; border: 1px solid #e2e8f0; border-radius: 10px;
      background: #f8fafc;
    }
    .rph-summary-value { color: #0f172a; font-weight: 800; font-size: 16px; line-height: 1.2; font-variant-numeric: tabular-nums; }
    .rph-summary-label { color: #64748b; font-size: 10px; font-weight: 700; margin-top: 3px; }
    .rph-badge {
      display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 999px;
      background: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe;
      font-size: 10px; font-weight: 700; white-space: nowrap;
    }
    .rph-text-preview {
      color: #9ca3af; font-size: 11px; font-style: italic;
      display: block; margin-top: 1px;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .rph-text-dim { color: #d1d5db; }

    /* 可展开区块 */
    .rph-expand-header {
      display: flex; align-items: center; gap: 6px;
      padding: 10px 16px; cursor: pointer;
      font-size: 13px; font-weight: 600; color: #374151;
      border-top: 1px solid #e2e8f0; background: #fff;
      user-select: none;
    }
    .rph-expand-header:hover { background: #f9fafb; }
    .rph-arrow {
      font-size: 10px; color: #9ca3af; flex-shrink: 0;
      transition: transform .15s ease;
      display: inline-block; width: 12px; text-align: center;
    }
    .rph-expanded > .rph-expand-header .rph-arrow { transform: rotate(90deg); }
    .rph-expand-count {
      font-weight: 400; color: #9ca3af; font-size: 12px;
    }
    .rph-expand-body { display: none; padding: 0 16px 12px; }
    .rph-expanded > .rph-expand-body { display: block; }

    /* 世界书条目 / 正则脚本卡片 */
    .rph-entry {
      border: 1px solid #e5e7eb; border-radius: 8px;
      margin-bottom: 8px; overflow: hidden;
    }
    .rph-entry-header {
      display: flex; align-items: center; gap: 6px;
      padding: 8px 10px; cursor: pointer;
      font-size: 12px; color: #374151;
      background: #f9fafb; user-select: none;
    }
    .rph-entry-header:hover { background: #f3f4f6; }
    .rph-entry-keys {
      flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      font-family: 'SF Mono','Fira Code','Consolas',monospace;
      font-size: 11px; color: #6b7280;
    }
    .rph-entry-summary { flex: 1; min-width: 0; }
    .rph-entry-title {
      color: #334155; font-size: 12px; font-weight: 700;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .rph-keywords { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
    .rph-keyword {
      display: inline-flex; align-items: center; max-width: 100%;
      padding: 2px 7px; border: 1px solid #bfdbfe; border-radius: 999px;
      background: #eff6ff; color: #1d4ed8;
      font-family: 'SF Mono','Fira Code','Consolas',monospace;
      font-size: 10px; line-height: 1.4; word-break: break-all;
    }
    .rph-keyword-secondary { border-color: #ddd6fe; background: #f5f3ff; color: #6d28d9; }
    .rph-keyword { display:inline-flex;align-items:center;gap:4px; }
    .rph-keyword-origin { border-radius:999px;background:#f1f5f9;color:#475569;padding:1px 5px;font-size:9px;font-weight:800;white-space:nowrap; }
    .rph-keyword-origin.ui { background:#dbeafe;color:#1d4ed8; }
    .rph-keyword-origin.state { background:#dcfce7;color:#15803d; }
    .rph-keyword-origin.uncertain { background:#fef3c7;color:#a16207; }
    .rph-keyword-long { border-color:#fecaca!important;background:#fef2f2!important;color:#b91c1c!important; }
    .rph-keyword-three { border-color:#fde68a!important;background:#fffbeb!important;color:#a16207!important; }
    .rph-keyword-empty { border-color: #e2e8f0; background: #f8fafc; color: #94a3b8; }
    .rph-regex-flow { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
    .rph-regex-group { display: contents; }
    .rph-regex-group-label { color: #64748b; font-size: 10px; font-weight: 800; margin-bottom: 5px; }
    .rph-regex-group-1 .rph-keyword { border-color: #bfdbfe; background: #eff6ff; color: #1d4ed8; }
    .rph-regex-group-2 .rph-keyword { border-color: #ddd6fe; background: #f5f3ff; color: #6d28d9; }
    .rph-regex-group-3 .rph-keyword { border-color: #bbf7d0; background: #f0fdf4; color: #15803d; }
    .rph-regex-group-4 .rph-keyword { border-color: #fde68a; background: #fffbeb; color: #b45309; }
    .rph-regex-condition {
      display: inline-flex; align-items: center; margin: 0 2px; padding: 2px 6px;
      border: 1px solid #cbd5e1; border-radius: 5px;
      background: #f1f5f9; color: #475569; font-size: 10px; font-weight: 700;
      font-family: 'SF Mono','Fira Code','Consolas',monospace;
    }
    .rph-regex-branch {
      display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px;
      padding: 0;
    }
    .rph-regex-operator {
      display: inline-flex; align-items: center; padding: 2px 6px;
      border: 1px solid #cbd5e1; border-radius: 5px; background: #f1f5f9;
      color: #475569; font-family: 'SF Mono','Fira Code','Consolas',monospace;
      font-size: 10px; font-weight: 700;
    }
    .rph-regex-pipe { color: #94a3b8; font-weight: 800; font-family: monospace; }
    .rph-entry-chars {
      font-size: 11px; color: #9ca3af; flex-shrink: 0;
    }
    .rph-expanded > .rph-entry-header { border-bottom: 1px solid #e5e7eb; }
    .rph-entry-body { display: none; padding: 8px 10px; }
    .rph-expanded > .rph-entry-body { display: block; }

    /* 内容文本框 */
    .rph-content-box {
      max-height: 200px; overflow-y: auto;
      white-space: pre-wrap; word-break: break-all;
      background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px;
      padding: 8px; font-size: 12px; line-height: 1.6; color: #374151;
      margin-top: 6px;
    }
    .rph-content-box::-webkit-scrollbar { width: 3px; }
    .rph-content-box::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 2px; }

    .rph-mono {
      font-family: 'SF Mono','Fira Code','Consolas',monospace;
      font-size: 11px; word-break: break-all;
      background: #f3f4f6; padding: 1px 4px; border-radius: 3px;
    }

    /* 总览区块 */
    .rph-overview {
      background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px;
      padding: 10px; margin-bottom: 10px;
    }
    .rph-overview-row {
      display: flex; align-items: center; justify-content: space-between;
      padding: 3px 0; font-size: 12px;
    }
    .rph-overview-label { color: #6b7280; }
    .rph-overview-value { color: #111827; font-weight: 600; font-variant-numeric: tabular-nums; }
    .rph-overview-list {
      border: 1px solid #e5e7eb; border-radius: 6px;
      background: #fff; margin-top: 6px; overflow: hidden;
      width: 100%;
    }
    .rph-overview-item {
      display: grid; grid-template-columns: minmax(0, 1fr) 58px 42px; align-items: center; gap: 8px;
      padding: 7px 10px; font-size: 11px; color: #374151;
      border-bottom: 1px solid #f3f4f6;
      width: 100%; box-sizing: border-box;
    }
    .rph-overview-item:last-child { border-bottom: none; }
    .rph-overview-item-name {
      min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .rph-overview-item-chars {
      width: 58px; text-align: right; color: #94a3b8;
      font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap;
    }
    .rph-jump-btn {
      width: 42px; box-sizing: border-box; border: 1px solid #d1d5db; border-radius: 4px;
      background: #fff; color: #6b7280; cursor: pointer;
      font-size: 10px; padding: 2px 0; line-height: 1.6;
      white-space: nowrap;
    }
    .rph-jump-btn:hover { background: #eff6ff; color: #2563eb; border-color: #93c5fd; }
    /* 总览内部的展开体：不要继承外层的padding，撑满宽度 */
    .rph-overview .rph-expand-body { padding: 4px 0 0 !important; }

    /* 正则脚本条目 */
    .rph-rx-item {
      border: 1px solid #e5e7eb; border-radius: 8px;
      padding: 8px 10px; margin-bottom: 8px;
      background: #fff;
    }
    .rph-rx-title {
      font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 6px;
    }
    .rph-rx-item.rph-expandable { padding: 0; overflow: hidden; }
    .rph-rx-item > .rph-entry-header { background: #fff; padding: 10px; }
    .rph-rx-item > .rph-entry-body { padding: 10px; background: #f8fafc; }
    .rph-rx-block {
      border: 1px solid #e2e8f0; border-radius: 8px; background: #fff;
      padding: 9px; margin-bottom: 8px;
    }
    .rph-rx-block:last-child { margin-bottom: 0; }
    .rph-rx-block-title {
      color: #64748b; font-size: 10px; font-weight: 800;
      letter-spacing: .05em; margin-bottom: 6px;
    }
    .rph-code-box {
      max-height: 220px; overflow: auto; white-space: pre-wrap; word-break: break-all;
      border-radius: 6px; padding: 8px; background: #0f172a; color: #e2e8f0;
      font-family: 'SF Mono','Fira Code','Consolas',monospace;
      font-size: 11px; line-height: 1.55;
    }
    .rph-code-empty { color: #94a3b8; font-style: italic; }
    .rph-html-result-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      margin-bottom: 6px;
    }
    .rph-html-toggle {
      flex-shrink: 0; border: 1px solid #cbd5e1; border-radius: 6px;
      background: #fff; color: #475569; cursor: pointer;
      padding: 3px 8px; font-size: 10px; font-weight: 700;
    }
    .rph-html-toggle:hover { color: #1d4ed8; border-color: #93c5fd; background: #eff6ff; }
    .rph-import-preview { margin:0 0 12px;border:1px solid #cbd5e1;border-radius:12px;background:#fff; }
    .rph-preview-heading { display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 15px;color:#0f172a;font-size:14px;cursor:pointer;list-style:none; }
    .rph-preview-heading::-webkit-details-marker { display:none; }
    .rph-preview-heading > span:first-child { display:flex;flex-direction:column;gap:2px; }
    .rph-preview-revision { display:flex;align-items:center;gap:10px;flex-shrink:0; }
    .rph-preview-heading small,.rph-preview-note { font-size:12px;color:#475569; }
    .rph-preview-note { margin:6px 0;line-height:1.55;overflow-wrap:anywhere; }
    .rph-preview-chevron { width:7px;height:7px;border-right:2px solid #64748b;border-bottom:2px solid #64748b;transform:rotate(45deg);margin:0 3px 4px; }
    .rph-import-preview[open] > .rph-preview-heading { border-bottom:1px solid #dbe4ee; }
    .rph-import-preview[open] > .rph-preview-heading .rph-preview-chevron { transform:rotate(225deg);margin-top:6px; }
    .rph-preview-body { padding:10px 15px 13px; }
    .rph-preview-toolbar { display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 12px; }
    .rph-preview-modes { display:inline-flex;gap:3px;padding:3px;border-radius:8px;background:#edf2f7; }
    .rph-preview-modes button { border:1px solid transparent;border-radius:6px;background:transparent;color:#475569;padding:5px 10px;font-size:12px;cursor:pointer; }
    .rph-preview-modes button[aria-pressed=true] { border-color:#dbe4ee;background:#fff;color:#1e40af;font-weight:700; }
    .rph-preview-controls { display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:8px 0;font-size:11px;color:#334155; }
    .rph-preview-controls label { display:inline-flex;align-items:center;gap:4px;max-width:100%; }
    .rph-preview-controls select {
      color:#0f172a;background:#fff;border:1px solid #cbd5e1;border-radius:5px;padding:4px;max-width:100%;
    }
    .rph-regex-effect { margin-top:6px; }
    .rph-html-toggle:disabled { opacity:.45;cursor:default; }
    .rph-import-preview details { margin:8px 0 0;font-size:12px; }
    .rph-import-preview details summary { cursor:pointer;color:#1e40af;font-weight:600; }
    .rph-preview-viewport { max-height:min(60vh,620px);overflow:auto;scrollbar-gutter:stable;scrollbar-color:#94a3b8 #f1f5f9;border:1px solid #dbe4ee;border-radius:8px;background:#fff; }
    .rph-preview-viewport:focus-visible { outline:2px solid #2563eb;outline-offset:2px; }
    .rph-preview-viewport[hidden] { display:none; }
    .rph-preview-caption { padding:5px 8px;background:#eaf0f8;color:#334155;font-size:11px; }
    .rph-html-preview { display:block;width:100%;height:120px;min-height:32px;border:0;background:#fff; }
    .rph-perf-scroll { overflow-x:auto; }
    .rph-perf { width:100%;text-align:right;font-size:10px;white-space:nowrap;border-collapse:collapse; }
    .rph-perf th,.rph-perf td { padding:5px 4px;border-bottom:1px solid #e2e8f0; }
    .rph-perf th:first-child { text-align:left; }
    .rph-perf th small { display:block;font-weight:400;color:#64748b; }
    .rph-perf-rule code { overflow-wrap:anywhere; }

    .rph-app-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 6px; }
    .rph-app-item { min-width: 0; padding: 7px; border-radius: 7px; background: #f8fafc; border: 1px solid #e2e8f0; }
    .rph-app-label { color: #64748b; font-size: 10px; font-weight: 700; }
    .rph-app-value { color: #0f172a; font-size: 11px; font-weight: 700; margin-top: 2px; word-break: break-word; }
    .rph-app-wide { grid-column: 1 / -1; }
    .rph-warning { color: #b45309; background: #fffbeb; border-color: #fde68a; }
    .rph-wb-group { margin-bottom: 12px; }
    .rph-wb-group:last-child { margin-bottom: 0; }
    .rph-wb-group-title {
      display: flex; align-items: center; justify-content: space-between;
      padding: 7px 2px; color: #475569; font-size: 11px; font-weight: 800;
    }
    .rph-wb-group-count { color: #94a3b8; font-variant-numeric: tabular-nums; }
    .rph-regex-key {
      border: 1px solid #e2e8f0; border-radius: 8px; background: #fff;
      padding: 8px; margin-top: 6px;
    }
    .rph-regex-key:first-child { margin-top: 0; }
    .rph-regex-key-invalid { border-color: #fecaca; background: #fef2f2; }
    .rph-regex-meta { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
    .rph-regex-status {
      display: inline-flex; padding: 2px 6px; border-radius: 999px;
      font-size: 10px; font-weight: 700; background: #f1f5f9; color: #475569;
    }
    .rph-regex-key-invalid .rph-regex-status { background: #fee2e2; color: #b91c1c; }
    .rph-regex-raw {
      margin-top: 7px; border-top: 1px solid #e2e8f0; padding-top: 7px;
    }
    .rph-regex-raw summary {
      cursor: pointer; color: #64748b; font-size: 10px; font-weight: 700;
      user-select: none; list-style: none;
    }
    .rph-regex-raw summary::-webkit-details-marker { display: none; }
    .rph-regex-raw summary::before { content: '▶'; display: inline-block; margin-right: 5px; color: #94a3b8; font-size: 8px; }
    .rph-regex-raw[open] summary::before { transform: rotate(90deg); }
    .rph-rx-plain { margin-top: 4px; font-size: 12px; line-height: 1.6; color: #1e293b; }
    .rph-rx-headline { font-weight: 700; color: #0f172a; margin-bottom: 5px; overflow-wrap: anywhere; }
    .rph-rx-conds { display: flex; flex-direction: column; gap: 5px; }
    .rph-rx-cond { display: flex; align-items: flex-start; gap: 6px; padding: 5px 8px; border-radius: 6px; background: #f8fafc; border: 1px solid #e2e8f0; }
    .rph-rx-cond-body { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .rph-rx-badge { display: inline-flex; align-items: center; flex-shrink: 0; padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 700; line-height: 1.5; margin-top: 1px; }
    .rph-rx-badge-latest { background: #dbeafe; color: #1d4ed8; }
    .rph-rx-badge-must { background: #dcfce7; color: #15803d; }
    .rph-rx-badge-mustNot { background: #fee2e2; color: #b91c1c; }
    .rph-rx-badge-pattern { background: #e0e7ff; color: #4338ca; }
    .rph-rx-choices { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
    .rph-rx-choice { display: inline-block; padding: 1px 6px; border-radius: 4px; background: #fff; border: 1px solid #cbd5e1; color: #334155; font-size: 11px; }
    .rph-rx-sample { margin-top: 6px; padding: 5px 8px; border-radius: 6px; background: #fffbeb; border: 1px solid #fde68a; color: #78350f; font-size: 11.5px; line-height: 1.5; }
    .rph-rx-sample-label { font-weight: 700; color: #92400e; margin-right: 6px; }
    .rph-rx-sample-code { font-family: 'SF Mono','Fira Code','Consolas',monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
    .rph-rx-sample-inline { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: #fffbeb; border: 1px solid #fde68a; color: #92400e; font-size: 10.5px; font-family: 'SF Mono','Fira Code','Consolas',monospace; }
    .rph-rx-notes { margin-top: 5px; font-size: 11px; color: #64748b; line-height: 1.5; }
    .rph-rx-tech { margin-top: 6px; padding: 6px 8px; border-radius: 6px; background: #f8fafc; border: 1px dashed #cbd5e1; color: #475569; font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }

    /* 创作者备注 */
    .rph-notes-box {
      background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px;
      padding: 8px; font-size: 12px; line-height: 1.5; color: #92400e;
      white-space: pre-wrap; word-break: break-all;
      max-height: 150px; overflow-y: auto; margin-top: 4px;
    }

    /* 状态提示 */
    .rph-loading {
      text-align: center; padding: 20px 16px; font-size: 13px; color: #3b82f6;
    }
    .rph-error {
      text-align: center; padding: 16px; font-size: 12px; color: #ef4444;
      background: #fef2f2; border-radius: 6px; margin: 8px 16px;
    }
    .rph-no-auth {
      text-align: center; padding: 24px 16px; font-size: 13px; color: #d97706;
    }

    /* 悬浮按钮 */
    .rph-toggle {
      position: fixed; right: 16px; bottom: 16px; z-index: 99991;
      width: 42px; height: 42px; border-radius: 12px;
      background: #ffffff; color: #2563eb;
      border: 1px solid #e5e7eb;
      font-size: 16px; font-weight: 700; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      transition: all .15s;
      box-shadow: 0 1px 3px rgba(0,0,0,.08), 0 4px 12px rgba(0,0,0,.04);
    }
    .rph-toggle:hover { background: #f9fafb; border-color: #2563eb; box-shadow: 0 2px 8px rgba(37,99,235,.15); }
    @media (prefers-reduced-motion: reduce) {
      .rph-panel, .rph-arrow, .rph-toggle { transition: none !important; }
    }
    .rph-sticky-top { position:sticky;top:0;z-index:3;background:#fff;border-bottom:1px solid #dbe4ee; }
    .rph-key-legend { padding:8px 12px 9px;background:#fff; }
    .rph-key-legend-head { display:flex;justify-content:space-between;gap:8px;font-size:10px;color:#64748b;margin-bottom:6px; }
    .rph-key-legend-head strong { color:#334155;font-weight:750; }
    .rph-legend-signals { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px; }
    .rph-legend-signals span { padding:5px 6px;border:1px solid;border-radius:5px;font-size:10px;line-height:1.45; }
    .rph-legend-red { color:#991b1b;border-color:#fecaca!important;background:#fff1f2; }
    .rph-legend-yellow { color:#854d0e;border-color:#fde68a!important;background:#fffbeb; }
    .rph-legend-green { color:#166534;border-color:#bbf7d0!important;background:#f0fdf4; }
    .rph-key-legend p { margin:6px 0 0;color:#64748b;font-size:10px;line-height:1.5; }
    .rph-keyword.rph-signal-red { border-color:#fca5a5;background:#fff1f2;color:#991b1b; }
    .rph-keyword.rph-signal-yellow { border-color:#fcd34d;background:#fffbeb;color:#854d0e; }
    .rph-keyword.rph-signal-green { border-color:#86efac;background:#f0fdf4;color:#166534; }
    .rph-keyword.rph-keyword-neutral { border-color:#cbd5e1;background:#f8fafc;color:#64748b; }
    .rph-keyword-source { cursor:pointer;text-align:left;min-height:26px; }
    .rph-keyword-source:hover { filter:brightness(.97); }
    .rph-keyword-source .rph-keyword-origin { color:inherit;background:rgba(255,255,255,.7); }
    .rph-keyword-source:focus-visible,.rph-source-close:focus-visible { outline:2px solid #2563eb;outline-offset:2px; }
    .rph-key-source { margin:8px 0;padding:10px;background:#fff;border:1px solid #cbd5e1;border-radius:7px;overflow-wrap:anywhere;max-height:310px;overflow-y:auto; }
    .rph-key-source-head { display:flex;align-items:center;justify-content:space-between;gap:8px; }
    .rph-key-source-head strong { font-size:12px; }
    .rph-source-red { color:#991b1b; }.rph-source-yellow { color:#854d0e; }.rph-source-green { color:#166534; }
    .rph-source-close { width:28px;height:28px;flex-shrink:0;border:1px solid #e2e8f0;border-radius:4px;background:#f8fafc;color:#475569;cursor:pointer; }
    .rph-key-source p,.rph-key-source article { margin:7px 0 0;color:#475569;font-size:11px;line-height:1.65; }
    .rph-key-source article { border-top:1px solid #e2e8f0;padding-top:8px; }
    .rph-key-source article > div { display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap; }
    .rph-key-source blockquote { margin:5px 0 0;padding:5px 8px;border-left:2px solid #cbd5e1;background:#f8fafc;color:#475569;white-space:pre-wrap; }
    @media (max-width:360px) { .rph-key-legend { padding:7px 9px; }.rph-legend-signals { gap:3px; }.rph-legend-signals span { padding:4px; }.rph-key-source { padding:8px; } }
    @media (max-width:480px) { .rph-keyword-source { min-height:32px; }.rph-source-close { width:36px;height:36px; }.rph-key-source .rph-audit-jump { min-height:36px; } }

  `;
  document.head.appendChild(_style);

  // ═══════════════════════════════════════════════════════
  // 5. UI 构建
  // ═══════════════════════════════════════════════════════

  const panel = document.createElement('div');
  panel.id = 'rph-panel';
  panel.className = 'rph-panel';
  panel.innerHTML = `
    <div class="rph-resizer" id="rph-resizer" title="左右拖拽调节面板宽度"></div>
    <div class="rph-sticky-top">
      <div class="rph-header">
        <span class="rph-header-title">RP-Hub 审核台 · v${SCRIPT_VERSION}</span>
        <button type="button" class="rph-html-toggle" data-rph-preview-jump hidden>导入预览</button>
        <button type="button" class="rph-html-toggle" id="rph-refresh" title="清除当前缓存并重新拉取解析">刷新</button>
        <button class="rph-close" id="rph-close" aria-label="关闭检查面板">&times;</button>
      </div>
      <div class="rph-nav-bar" role="navigation" aria-label="分区快捷跳转">
        <button type="button" data-rph-nav="rph-sec-anchor">安全</button>
        <button type="button" data-rph-nav="rph-std-anchor">标准</button>
        <button type="button" data-rph-nav="rph-wb-anchor">世界书</button>
        <button type="button" data-rph-nav="rph-rx-anchor">正则</button>
        <button type="button" data-rph-nav="rph-preview-anchor">预览</button>
        <button type="button" data-rph-dock="toggle" style="margin-left:auto !important;border-color:#1d4ed8 !important;color:#1d4ed8 !important;background:#eff6ff !important;">✍️ 写拒审</button>
      </div>
    </div>
    <div class="rph-card-name" id="rph-card-name"></div>
    <div id="rph-body"></div>
    <div class="rph-toast" id="rph-toast" hidden></div>
    <div class="rph-dock" id="rph-dock" hidden>
      <div class="rph-dock-pop" id="rph-dock-pop" hidden></div>
      <div class="rph-dock-bar">
        <span class="rph-dock-meta" id="rph-dock-meta">未加载卡片</span>
        <button type="button" data-rph-dock="toggle">写拒审/留言 ▲</button>
        <button type="button" class="is-pri" data-rph-dock="copy">复制文案</button>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const PANEL_WIDTH_KEY = 'rph-panel-width-v1';
  try {
    const savedW = parseInt(_origGetItem(PANEL_WIDTH_KEY) || '', 10);
    if (savedW >= 460 && savedW <= window.innerWidth * 0.94) panel.style.width = savedW + 'px';
  } catch (_) {}
  const resizerEl = document.getElementById('rph-resizer');
  if (resizerEl) {
    resizerEl.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      panel.classList.add('is-resizing');
      resizerEl.setPointerCapture?.(ev.pointerId);
      const onMove = (mEv) => {
        const w = Math.round(Math.max(460, Math.min(window.innerWidth * 0.92, window.innerWidth - mEv.clientX)));
        panel.style.width = w + 'px';
      };
      const onUp = () => {
        panel.classList.remove('is-resizing');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const curW = Math.round(panel.getBoundingClientRect().width);
        try { _origSetItem(PANEL_WIDTH_KEY, String(curW)); } catch (_) {}
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  let _toastTimer = null;
  function showPanelToast(msg) {
    const el = document.getElementById('rph-toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    el.classList.add('is-show');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => {
      el.classList.remove('is-show');
      setTimeout(() => { if (!el.classList.contains('is-show')) el.hidden = true; }, 220);
    }, 2600);
  }

  const toggle = document.createElement('button');
  toggle.id = 'rph-toggle';
  toggle.className = 'rph-toggle';
  toggle.textContent = '审';
  toggle.title = 'RP-Hub 角色卡检查面板';
  toggle.setAttribute('aria-label', '打开 RP-Hub 角色卡检查面板');
  document.body.appendChild(toggle);

  let panelOpen = false;
  function showPanel() { panelOpen = true; panel.classList.add('rph-open'); toggle.style.display = 'none'; }
  function hidePanel() { panelOpen = false; panel.classList.remove('rph-open'); toggle.style.display = ''; }
  function togglePanel() { panelOpen ? hidePanel() : showPanel(); }

  toggle.addEventListener('click', togglePanel);
  document.getElementById('rph-close').addEventListener('click', hidePanel);
  document.getElementById('rph-refresh').addEventListener('click', () => {
    if (currentTemplateRef) { loadTemplate(currentTemplateRef.title, currentTemplateRef.id, true); return; }
    if (!currentCardId) return;
    loadCard(currentCardId, currentCardLabel || currentCardId, { force: true });
  });

  // 展开/折叠 + 跳转 + 分区导航 + 懒渲染事件委托
  panel.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-rph-nav]');
    if (navBtn) {
      const targetId = navBtn.getAttribute('data-rph-nav');
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        if (targetEl.tagName === 'DETAILS') targetEl.open = true;
        if (targetId === 'rph-sec-anchor') {
          const det = targetEl.querySelector('.rph-sec-details');
          if (det) det.open = true;
        }
        if (targetEl.classList.contains('rph-expandable') && !targetEl.classList.contains('rph-expanded')) {
          targetEl.classList.add('rph-expanded');
          lazyFillEntry(targetEl);
        }
        const stickyH = panel.querySelector('.rph-sticky-top')?.offsetHeight || 0;
        const delta = targetEl.getBoundingClientRect().top - panel.getBoundingClientRect().top;
        panel.scrollTop += delta - stickyH - 10;
      } else {
        showPanelToast('当前卡片暂无该区块');
      }
      return;
    }
    const chipDel = e.target.closest('[data-rph-del-phrase]');
    if (chipDel) {
      e.preventDefault();
      e.stopPropagation();
      deleteCustomPhrase(chipDel.getAttribute('data-rph-del-phrase'));
      if (reviewState.current) renderDockPopover();
      return;
    }
    const presetBtn = e.target.closest('[data-rph-preset]');
    if (presetBtn && reviewState.current) {
      e.preventDefault();
      e.stopPropagation();
      applyBanPreset(presetBtn.getAttribute('data-rph-preset'));
      return;
    }
    const modeBtn = e.target.closest('[data-rph-mode]');
    if (modeBtn && reviewState.current) {
      e.preventDefault();
      e.stopPropagation();
      switchComposerMode(modeBtn.getAttribute('data-rph-mode'));
      return;
    }
    const chipBtn = e.target.closest('[data-rph-chip]');
    if (chipBtn && reviewState.current) {
      e.preventDefault();
      e.stopPropagation();
      toggleChipAndSync(chipBtn.getAttribute('data-rph-chip'));
      return;
    }
    const dockBtn = e.target.closest('[data-rph-dock]');
    if (dockBtn) {
      e.preventDefault();
      e.stopPropagation();
      const act = dockBtn.getAttribute('data-rph-dock');
      if (act === 'toggle') {
        const pop = document.getElementById('rph-dock-pop');
        if (!pop) return;
        const opening = pop.hidden;
        pop.hidden = !opening;
        const bottomBtn = document.querySelector('#rph-dock .rph-dock-bar [data-rph-dock="toggle"]');
        if (bottomBtn) bottomBtn.textContent = opening ? '收起编辑器 ▼' : '写拒审/留言 ▲';
        if (opening && reviewState.current) renderDockPopover();
      } else if (act === 'copy') {
        const m = reviewState.current;
        if (m) copyText(currentDraft(m, reviewEvaluation(m)), dockBtn);
      } else if (act === 'compress') {
        handleReviewAction('compress-draft', dockBtn);
      } else if (act === 'save-phrase') {
        saveCurrentCustomPhrase();
      } else if (act === 'reset') {
        handleReviewAction('reset-draft', dockBtn);
      }
      return;
    }
    const keywordButton = e.target.closest('[data-rph-key]');
    if (keywordButton) { showKeywordSource(keywordButton.getAttribute('data-rph-key'), keywordButton); return; }
    if (e.target.closest('[data-rph-key-close]')) { closeKeywordSource(true); return; }
    if (e.target.closest('[data-rph-preview-jump]')) {
      const previewBox = panel.querySelector('.rph-import-preview');
      if (previewBox) {
        previewBox.open = true;
        const top = previewBox.getBoundingClientRect().top - panel.getBoundingClientRect().top;
        panel.scrollTop += top - panel.querySelector('.rph-sticky-top').offsetHeight - 12;
      }
      return;
    }
    // 加载更多世界书条目按钮
    const moreBtn = e.target.closest('[data-rph-wb-more]');
    if (moreBtn && activeCardMetrics()) {
      const m = activeCardMetrics();
      const from = Number(moreBtn.getAttribute('data-rph-wb-more') || 0);
      renderMoreWbEntries(m, from + WB_PAGE_SIZE);
      return;
    }
    // 跳转按钮（支持跨分页直达第 1000+ 条！）
    const jumpBtn = e.target.closest('[data-rph-jump]');
    if (jumpBtn) {
      const idx = Number(jumpBtn.getAttribute('data-rph-jump'));
      const m = activeCardMetrics();
      if (m && Number.isFinite(idx) && idx >= 0 && !document.getElementById('rph-wb-' + idx)) {
        const search = panel.querySelector('#rph-wb-search');
        if (search && search.value) {
          search.value = '';
          const clear = panel.querySelector('#rph-wb-search-clear');
          if (clear) clear.style.display = 'none';
          doWbSearch('');
        }
        renderMoreWbEntries(m, Math.min(m.wbEntries.length, idx + 20));
      }
      const target = document.getElementById('rph-wb-' + idx);
      if (target) {
        if (target.style.display === 'none') {
          const search = panel.querySelector('#rph-wb-search');
          if (search) search.value = '';
          doWbSearch('');
          const clear = panel.querySelector('#rph-wb-search-clear');
          if (clear) clear.style.display = 'none';
        }
        for (let parent = target.parentElement; parent && parent !== panel; parent = parent.parentElement) {
          if (parent.classList.contains('rph-expandable')) parent.classList.add('rph-expanded');
        }
        if (!target.classList.contains('rph-expanded')) {
          target.classList.add('rph-expanded');
          lazyFillEntry(target);
        }
        target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        target.style.outline = '2px solid #3b82f6';
        setTimeout(() => { target.style.outline = ''; }, 1800);
      }
      return;
    }
    // 展开/折叠
    const hdr = e.target.closest('[data-rph-toggle]');
    if (!hdr) return;
    const box = hdr.closest('.rph-expandable');
    if (!box) return;
    box.classList.toggle('rph-expanded');
    // 懒渲染：首次展开世界书条目时填充详情
    if (box.classList.contains('rph-expanded')) {
      lazyFillEntry(box);
    }
  });

  panel.addEventListener('click', (e) => {
    const button = e.target.closest('[data-rph-review]');
    if (!button) return;
    e.preventDefault();
    e.stopPropagation();
    handleReviewAction(button.dataset.rphReview, button);
  });
  panel.addEventListener('change', (e) => {
    const grpBox = e.target.closest('[data-rph-group-opt]');
    if (grpBox && reviewState.current) {
      const m = reviewState.current;
      const ev = reviewEvaluation(m);
      const t = currentTier(m, ev);
      const key = reviewCardKey(m);
      reviewState.groupOpt.set(key + '|' + t, !!grpBox.checked);
      reviewState.drafts.delete(key + '|' + t);
      syncDraftWidgets(m, ev);
      return;
    }
    const box = e.target.closest('[data-rph-reason]');
    const m = reviewState.current;
    if (!box || !m) return;
    const cKey = reviewCardKey(m);
    const choice = reasonChoice(cKey);
    const id = box.dataset.rphReason;
    if (box.checked) { choice.on.add(id); choice.off.delete(id); } else { choice.off.add(id); choice.on.delete(id); }
    const evNow = reviewEvaluation(m);
    const chipsObj = getChipPack(m, evNow);
    const cState = chipChoice(cKey);
    chipsObj.auto.filter(c => (c.stdIds || []).includes(id)).forEach(c => {
      if (box.checked) { cState.on.add(c.id); cState.off.delete(c.id); }
      else { cState.off.add(c.id); cState.on.delete(c.id); }
    });
    reviewState.drafts.delete(cKey + '|' + currentTier(m, evNow));
    syncDraftWidgets(m, evNow);
  });
  panel.addEventListener('keydown', (event) => { if (event.key === 'Escape' && panel.querySelector('.rph-key-source')) { closeKeywordSource(true); event.preventDefault(); } });

  function activeCardMetrics() {
    if (!currentCardId || !currentMetrics) return null;
    if (String(currentMetrics.cardId || '') !== String(currentCardId)) return null;
    if (bodyEl.dataset.rphCardId !== String(currentCardId)) return null;
    return currentMetrics;
  }

  /** 懒渲染：首次展开时填充世界书条目详情 */
  function lazyFillEntry(el) {
    const lazyIdx = el.getAttribute('data-rph-lazy');
    if (lazyIdx === null) return; // 不是懒渲染条目
    const body = el.querySelector('.rph-entry-body');
    if (!body || body.children.length > 0) return; // 已填充过
    const cached = activeCardMetrics();
    if (!cached) return;
    const entry = cached.wbEntries[parseInt(lazyIdx)];
    if (!entry) return;
    body.innerHTML = buildEntryDetail(entry, Number(el.getAttribute('data-rph-lazy')), cached);
    el.removeAttribute('data-rph-lazy'); // 标记已填充
  }

  /** 构建单个世界书条目的详情HTML */
  function keywordProducerView(key, m = null) {
    const analysis = (m || activeCardMetrics())?.audit?.keywordProducers;
    return window.RPHubAuditCore.classifyKeywordProducer(key, analysis);
  }

  function keywordSignalView(key, m = null) {
    return window.RPHubAuditCore.classifyKeywordSignal(key, (m || activeCardMetrics())?.audit?.keywordProducers);
  }

  function splitRegexKeys(entry) {
    const keys = (entry.keys || []).filter(Boolean);
    if (!entry.useRegex) return { literal: keys, regex: [] };
    const isRx = window.RPHubAuditCore.isRegexPatternKey;
    return { literal: keys.filter((k) => !isRx(k)), regex: keys.filter(isRx) };
  }

  // 审核内核找出的「正则被逗号切断」，按条目编号取。
  function regexSplitsOf(i, m = null) {
    const rs = (m || activeCardMetrics())?.audit?.review?.regexSplit;
    return rs ? rs.splits.filter((x) => x.index === i) : [];
  }

  function hasRealRegexKey(entry) { return !!entry.useRegex && splitRegexKeys(entry).regex.length > 0; }

  // 列表里的触发预览：纯文字键显示红黄绿，真正则键显示颜色 + 第一条正则的中文解释。
  function renderMixedTrigger(entry, m = null) {
    const split = splitRegexKeys(entry);
    let h = split.literal.length ? `<span class="rph-keywords">${renderKeywordChips(split.literal, false, entry, m)}</span>` : '';
    if (split.regex.length) h += `<span class="rph-keywords">${renderKeywordChips(split.regex, false, entry, m)}</span>` + renderWorldInfoRegexPreview(split.regex);
    if (entry.useRegex && !split.regex.length) h += '<small class="rph-rx-literal-tag">开正则·纯文字</small>';
    return h;
  }

  // 条目级：取条目里最好的那个关键词。一个键能被写出来，整条就会被拉进。
  function entryReachBadge(entry, m = null) {
    if (entry.constant || !entry.enabled || !entry.keys?.length) return '';
    const rank = { red: 0, yellow: 1, green: 2 };
    let best = 'red';
    entry.keys.forEach((key) => { const tone = keywordSignalView(key, m).tone; if (rank[tone] > rank[best]) best = tone; });
    const label = { green: '条目可触发', yellow: '条目待核', red: '条目触发不到' }[best];
    return `<span class="rph-entry-reach rph-reach-${best}" title="条目颜色取它最好的那个关键词：任一关键词被写出，整条就会被拉进。">${label}</span>`;
  }

  function renderKeywordChips(keys, secondary = false, entry = null, m = null) {
    const list = Array.isArray(keys) ? keys.filter(Boolean) : [];
    return list.map(key => {
      const signal = keywordSignalView(key, m);
      const inactive = (secondary && entry && !entry.selective) || entry?.constant;
      if (inactive) return `<span class="rph-keyword rph-keyword-neutral" title="${entry?.constant ? '常驻条目不依赖关键词召回' : '次要关键词尚未启用'}">${esc(key)}<small class="rph-keyword-origin">${entry?.constant ? '常驻无需触发' : '未启用'}</small></span>`;
      return `<button type="button" class="rph-keyword rph-keyword-source rph-signal-${signal.tone}" data-rph-key="${esc(key)}" aria-expanded="false" title="${esc(signal.detail)}">${esc(key)}<small class="rph-keyword-origin">${esc(signal.label)}</small></button>`;
    }).join('');
  }

  let activeKeywordButton = null;
  function closeKeywordSource(restoreFocus = false) {
    panel.querySelector('.rph-key-source')?.remove();
    if (activeKeywordButton?.isConnected) {
      activeKeywordButton.setAttribute('aria-expanded', 'false');
      if (restoreFocus) activeKeywordButton.focus();
    }
    activeKeywordButton = null;
  }

  function showKeywordSource(key, button) {
    const same = activeKeywordButton === button && panel.querySelector('.rph-key-source');
    closeKeywordSource();
    if (same) return;
    const signal = keywordSignalView(key), producer = signal.producer;
    const source = document.createElement('section');
    source.className = 'rph-key-source'; source.tabIndex = -1;
    source.setAttribute('aria-label', `关键词 ${key} 的来源`);
    const references = producer.references || [], sends = producer.sendEvidence || [];
    source.innerHTML = `<div class="rph-key-source-head"><strong class="rph-source-${signal.tone}">${esc(key)} · ${esc(signal.label)}</strong><button type="button" class="rph-source-close" data-rph-key-close aria-label="关闭关键词来源">×</button></div>
      <p>${esc(signal.detail)}</p>
      ${references.map(reference => `<article><div><b>${reference.constant ? '常驻世界书' : '非常驻世界书'} · ${esc(reference.title)}</b><button type="button" class="rph-audit-jump" data-rph-jump="${reference.index}">查看条目</button></div><blockquote>${esc(reference.excerpt)}</blockquote></article>`).join('')}
      ${sends.map(item => `<article><b>${esc(item.sourceName)} · ${esc(item.method)}</b><blockquote>${esc(item.text.slice(0,260))}${item.text.length > 260 ? '…' : ''}</blockquote></article>`).join('')}
      ${signal.tone === 'red' ? '<p>没有找到明确来源，不等于永远不会触发；请用玩家/模型实际用语或按钮发送记录补证。所属条目、关键词列表和相同正文副本均不作外部来源。</p>' : ''}`;
    const owner = button.closest('.rph-entry');
    if (owner) {
      const header = owner.querySelector('.rph-entry-header');
      if (header) header.after(source); else owner.append(source);
    } else (button.closest('.rph-rx-block, .rph-field') || button.parentElement).after(source);
    activeKeywordButton = button; button.setAttribute('aria-expanded', 'true');
    source.focus({preventScroll:true}); source.scrollIntoView({block:'nearest',behavior:'auto'});
  }

  function renderWorldInfoRegexLayout(pattern, compact = false) {
    const info = analyzeWorldInfoRegex(pattern);
    if (!info.valid) return compact ? '' : `<div class="rph-field-value" style="color:#b91c1c">无法解析：${esc(info.error)}</div>`;
    return renderRegexMeaning(pattern, '', true, compact);
  }

  function renderRegexMeaning(pattern, flags = '', worldInfo = false, compact = false) {
    const info = window.RPHubAuditCore.explainRegex(pattern, flags, worldInfo);
    const flagLabels = { i: '忽略大小写', g: '全局匹配', m: '按行识别首尾', s: '点号包含换行', u: 'Unicode 模式', v: 'Unicode 字符集合模式', y: '从指定位置连续匹配', d: '记录匹配索引' };
    const flagMeaning = Array.from(info.effectiveFlags || '').map(flag => flagLabels[flag] || flag).join('、');
    const plain = info.plain || { mode: 'pattern', headline: info.description, conditions: [], sample: '', notes: [] };
    if (compact) {
      const limit = 200;
      const description = info.description.length > limit ? info.description.slice(0, limit) + '…' : info.description;
      const shortSample = plain.sample && plain.sample.length <= 60 ? `<span class="rph-rx-sample-inline">例：${esc(plain.sample.replace(/\n+/g, ' ↵ '))}</span>` : '';
      return `<div class="rph-regex-flow"><span class="rph-regex-condition" style="white-space:normal;overflow-wrap:anywhere">${esc(description)}</span>${shortSample}</div>`;
    }
    const conds = Array.isArray(plain.conditions) ? plain.conditions : [];
    const showHeadline = conds.length > 1 || !conds.length;
    const condsHtml = conds.map(c => {
      const badgeCls = c.kind === 'latest' ? 'latest' : c.kind === 'must' ? 'must' : c.kind === 'mustNot' ? 'mustNot' : 'pattern';
      const fullChoices = Array.isArray(c.choices) && c.choices.length > 5
        ? `<div class="rph-rx-choices">${c.choices.map(ch => `<span class="rph-rx-choice">${esc(ch)}</span>`).join('')}</div>`
        : '';
      return `<div class="rph-rx-cond">
        <span class="rph-rx-badge rph-rx-badge-${badgeCls}">${esc(c.badge || '规则')}</span>
        <div class="rph-rx-cond-body"><div>${esc(c.text)}</div>${fullChoices}</div>
      </div>`;
    }).join('');
    const sampleHtml = plain.sample
      ? `<div class="rph-rx-sample"><span class="rph-rx-sample-label">正文大概长这样</span><span class="rph-rx-sample-code">${esc(plain.sample)}</span></div>`
      : '';
    const notesParts = (plain.notes || []).slice();
    if (!info.complete) notesParts.push('存在未展开语法，请展开下方原式核对');
    notesParts.push(`flags: ${info.effectiveFlags || '无'}${flagMeaning ? '（' + flagMeaning + '）' : ''}`);
    return `<div class="rph-rx-plain">
      ${showHeadline && plain.headline ? `<div class="rph-rx-headline">${esc(plain.headline)}</div>` : ''}
      ${condsHtml ? `<div class="rph-rx-conds">${condsHtml}</div>` : ''}
      ${sampleHtml}
      <div class="rph-rx-notes">${esc(notesParts.join(' · '))}</div>
    </div>`;
  }

  function renderWorldInfoRegexPreview(keys) {
    const list = Array.isArray(keys) ? keys.filter(Boolean) : [];
    for (const key of list) {
      const rendered = renderWorldInfoRegexLayout(key, true);
      if (rendered) return rendered;
    }
    return '';
  }

  function renderWorldInfoRegexKeys(keys) {
    const list = Array.isArray(keys) ? keys.filter(Boolean) : [];
    if (!list.length) return '<span class="rph-keyword rph-keyword-empty">无正则表达式</span>';
    return list.map(key => {
      const info = window.RPHubAuditCore.explainRegex(key, '', true);
      return `<div class="rph-regex-key${info.valid ? '' : ' rph-regex-key-invalid'}">
        ${info.valid ? renderRegexMeaning(key, '', true, false) : `<div class="rph-field-value" style="color:#b91c1c">无法解析：${esc(info.error)}</div>`}
        <details class="rph-regex-raw">
          <summary>查看原始表达式与技术展开</summary>
          <div class="rph-code-box" style="margin-top:6px">${esc(info.raw)}</div>
          ${info.technical ? `<div class="rph-rx-tech"><b>逐项展开：</b>${esc(info.technical)}</div>` : ''}
          <div class="rph-regex-meta">
            <span class="rph-regex-status">${info.valid ? '有效' : '无效'}</span>
            <span class="rph-regex-status">实际 flags: ${esc(info.effectiveFlags || '无')}</span>
            ${info.declaredFlags ? `<span class="rph-regex-status">原始 flags: ${esc(info.declaredFlags)}</span>` : '<span class="rph-regex-status">裸表达式</span>'}
          </div>
        </details>
        ${info.error ? `<div class="rph-field-value" style="margin-top:6px;color:#b91c1c">${esc(info.error)}</div>` : ''}
      </div>`;
    }).join('');
  }

  function buildEntryDetail(entry, index, m = null) {
    let h = '';
    regexSplitsOf(index, m).forEach((x) => {
      h += `<div class="rph-rx-split"><b>正则被逗号切断</b>存成了 ${x.parts.length} 个键：${x.parts.map((p) => `<code>${esc(p)}</code>`).join(' + ')}<br>原本应是：<code>${esc(x.joined)}</code>${x.valid ? '' : '（拼回去仍编译失败）'}<br><small>切开后各段仍能编译所以不报错，但组合条件全部失效。站点只保护 /…/ 里的逗号，应写成 <code>/${esc(x.joined)}/</code>。</small></div>`;
    });
    if (entry.useRegex && !entry.constant && entry.keys?.length) {
      const split = splitRegexKeys(entry);
      if (split.literal.length) h += `<div class="rph-field"><span class="rph-field-label">触发关键词</span><span class="rph-field-value"><span class="rph-keywords">${renderKeywordChips(split.literal, false, entry, m)}</span><small class="rph-rx-literal-note">开了正则，但这些键没有正则符号，站点按不分大小写的字面匹配处理，和普通关键词一样。</small></span></div>`;
      if (split.regex.length) h += `<div class="rph-rx-block"><div class="rph-rx-block-title">世界书正则表达式 · 静态匹配结果</div><span class="rph-keywords">${renderKeywordChips(split.regex, false, entry, m)}</span>${renderWorldInfoRegexKeys(split.regex)}</div>`;
    } else if (entry.useRegex) {
      h += `<div class="rph-rx-block"><div class="rph-rx-block-title">世界书正则表达式</div>${renderWorldInfoRegexKeys(entry.keys)}</div>`;
    } else if (!entry.constant && entry.keys?.length) {
      h += `<div class="rph-field"><span class="rph-field-label">触发关键词</span><span class="rph-field-value"><span class="rph-keywords">${renderKeywordChips(entry.keys, false, entry, m)}</span></span></div>`;
    }
    if (entry.secondaryKeys?.length) {
      h += `<div class="rph-field"><span class="rph-field-label">次要关键词</span><span class="rph-field-value"><span class="rph-keywords">${renderKeywordChips(entry.secondaryKeys, true, entry, m)}</span></span></div>`;
    }
    if (entry.comment) {
      h += `<div class="rph-field"><span class="rph-field-label">备注</span><span class="rph-field-value">${esc(entry.comment)}</span></div>`;
    }
    h += `<div class="rph-field"><span class="rph-field-label">常驻</span><span class="rph-field-value">${boolIcon(entry.constant)}</span></div>`;
    h += `<div class="rph-field"><span class="rph-field-label">触发方式</span><span class="rph-field-value">${entry.constant ? '常驻' : (hasRealRegexKey(entry) ? '正则匹配' : entry.useRegex ? '关键词匹配（开了正则，键是纯文字）' : '关键词匹配')}</span></div>`;
    if (entry.order != null) h += `<div class="rph-field"><span class="rph-field-label">顺序</span><span class="rph-field-value">${entry.order}</span></div>`;
    if (entry.position != null) h += `<div class="rph-field"><span class="rph-field-label">插入位置</span><span class="rph-field-value">${esc(worldPositionText(entry.position))}</span></div>`;
    if (entry.position === 'at_depth' && entry.depth != null) h += `<div class="rph-field"><span class="rph-field-label">插入深度</span><span class="rph-field-value">${entry.depth}</span></div>`;
    if (entry.scanDepth != null) h += `<div class="rph-field"><span class="rph-field-label">扫描深度</span><span class="rph-field-value">${entry.scanDepth}</span></div>`;
    h += `<div class="rph-field"><span class="rph-field-label">字数</span><span class="rph-field-value rph-field-num">${fmt(entry.charCount)}</span></div>`;
    if (entry.content) h += `<div class="rph-content-box">${esc(entry.content)}</div>`;
    return h;
  }

  // 世界书搜索：防抖 + data-search 属性匹配 + 清除按钮 + 搜索后滚回
  let _wbSearchTimer = 0;

  const WB_PAGE_SIZE = 120;
  let _wbRenderedCount = 0;

  function renderOneWbEntry(entry, i, m) {
    const keysStr = entry.keys ? entry.keys.join(', ') : '(无触发词)';
    const title = entry.comment || `世界书条目 #${i + 1}`;
    const splitBadge = regexSplitsOf(i, m).length ? '<span class="rph-entry-reach rph-reach-red" title="正则关键词被逗号切成了几段，组合条件失效">正则被切断</span>' : '';
    const reachBadge = splitBadge + entryReachBadge(entry, m);
    const triggerPreview = entry.constant || !entry.keys?.length ? '' : renderMixedTrigger(entry, m);
    return `<div id="rph-wb-${i}" class="rph-entry rph-expandable" data-search="${esc((keysStr + ' ' + (entry.comment || '')).toLowerCase())}" data-rph-lazy="${i}">
      <div class="rph-entry-header" data-rph-toggle>
        <span class="rph-arrow">&#9654;</span>
        <span class="rph-entry-summary">
          <span class="rph-entry-title">${reachBadge}${esc(title)}</span>
          ${triggerPreview}
        </span>
        <span class="rph-entry-chars">${fmt(entry.charCount)}字</span>
      </div>
      <div class="rph-entry-body"></div>
    </div>`;
  }

  function renderMoreWbEntries(m, targetCount) {
    const listEl = document.getElementById('rph-wb-list');
    if (!listEl || !m) return;
    const total = m.wbEntries.length;
    const end = Math.min(total, targetCount);
    if (end <= _wbRenderedCount) return;
    let html = '';
    for (let i = _wbRenderedCount; i < end; i++) {
      html += renderOneWbEntry(m.wbEntries[i], i, m);
    }
    listEl.insertAdjacentHTML('beforeend', html);
    _wbRenderedCount = end;
    const moreWrap = document.getElementById('rph-wb-more-wrap');
    if (moreWrap) {
      const rem = total - end;
      moreWrap.innerHTML = rem > 0
        ? `<button type="button" class="rph-html-toggle" data-rph-wb-more="${end}" style="width:100%;padding:8px;margin-top:8px;font-size:12px;">显示更多世界书条目（已显示 ${end}/${total} 条，剩余 ${rem} 条）</button>`
        : '';
    }
  }

  function doWbSearch(q) {
    const m = activeCardMetrics();
    const listEl = document.getElementById('rph-wb-list');
    const moreWrap = document.getElementById('rph-wb-more-wrap');
    if (!m || !listEl) return;
    if (!q) {
      const end = Math.min(m.wbEntries.length, WB_PAGE_SIZE);
      let html = '';
      for (let i = 0; i < end; i++) html += renderOneWbEntry(m.wbEntries[i], i, m);
      listEl.innerHTML = html;
      _wbRenderedCount = end;
      if (moreWrap) {
        const rem = m.wbEntries.length - end;
        moreWrap.innerHTML = rem > 0
          ? `<button type="button" class="rph-html-toggle" data-rph-wb-more="${end}" style="width:100%;padding:8px;margin-top:8px;font-size:12px;">显示更多世界书条目（已显示 ${end}/${m.wbEntries.length} 条，剩余 ${rem} 条）</button>`
          : '';
      }
      return;
    }
    // 搜索时全量扫描全部条目（最多渲染 150 条匹配结果）
    const hits = [];
    for (let i = 0; i < m.wbEntries.length; i++) {
      const e = m.wbEntries[i];
      const s = ((e.keys ? e.keys.join(' ') : '') + ' ' + (e.comment || '')).toLowerCase();
      if (s.includes(q)) hits.push({ e, i });
      if (hits.length >= 150) break;
    }
    listEl.innerHTML = hits.length
      ? hits.map(({ e, i }) => renderOneWbEntry(e, i, m)).join('')
      : '<div style="text-align:center;color:#64748b;padding:18px 0;font-size:12px;">没有匹配的世界书条目</div>';
    _wbRenderedCount = 0;
    if (moreWrap) moreWrap.innerHTML = hits.length >= 150 ? '<div style="text-align:center;color:#64748b;font-size:11px;padding:6px;">匹配较多，仅展示前 150 条，请补充更精确关键词</div>' : '';
  }

  panel.addEventListener('input', (e) => {
    if (e.target.id !== 'rph-wb-search') return;
    clearTimeout(_wbSearchTimer);
    const input = e.target;
    const clearBtn = panel.querySelector('#rph-wb-search-clear');
    if (clearBtn) clearBtn.style.display = input.value ? '' : 'none';
    _wbSearchTimer = setTimeout(() => {
      doWbSearch(input.value.trim().toLowerCase());
    }, 150);
  });

  // 清除按钮
  panel.addEventListener('click', (e) => {
    if (e.target.id === 'rph-wb-search-clear') {
      const input = panel.querySelector('#rph-wb-search');
      if (input) { input.value = ''; input.focus(); }
      e.target.style.display = 'none';
      doWbSearch('');
    }
  });

  // ═══════════════════════════════════════════════════════
  // 6. 渲染函数
  // ═══════════════════════════════════════════════════════

  const bodyEl = document.getElementById('rph-body');
  const nameEl = document.getElementById('rph-card-name');

  /** 渲染加载中占位 */
  function renderLoading(msg) {
    return `<div class="rph-loading">${esc(msg || '正在下载并解析角色卡数据...')}</div>`;
  }

  /** 从 API 缓存数据渲染快速预览（不需要PNG） */
  function renderQuick() {
    return '<div class="rph-loading">正在加载 RP-Hub 审核数据...</div>';
  }

  /** 渲染完整指标 */
// Injected into the RPH review-helper userscript by build_review_helper_audit_integration.js.
// This module intentionally audits card/worldbook structure only. It does not judge cover art,
// topic, adult content, or UI visual design. Embedded media and opening regex routing are checked.

const RPH_REVIEW_PLAYER_PROBES = [
  '继续',
  '我看了看四周',
  '现在是什么情况？',
  '我查看当前状态和随身物品',
  '我去找主要角色谈谈',
  '我前往主要地点',
  '外面有什么消息',
  '我回房休息',
  '详细一点',
  '怎么推进剧情',
  '我想知道最后的结局',
];

const REGEX_TIMEOUT_MS = 800;
const AUDIT_TIMEOUT_MS = 25000;
let _auditWorkerBlobUrl = null;

function getAuditWorkerUrl() {
  if (_auditWorkerBlobUrl) return _auditWorkerBlobUrl;
  const source = `const core = ${window.RPHubAuditCore.workerSource};
    self.onmessage = ({data}) => {
      try {
        const result = core.runAuditJob(data, (rule, sample) => self.postMessage({
          type: 'progress', rule: rule ? {
            id: rule.id, group: rule.group, name: rule.name, pattern: rule.pattern,
            entryIndex: rule.entryIndex, sample
          } : null
        }));
        self.postMessage({type: 'result', result});
      } catch (error) {
        self.postMessage({type: 'error', message: error.message});
      }
    };`;
  _auditWorkerBlobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  return _auditWorkerBlobUrl;
}

function runInAuditWorker(job, signal) {
  if (signal?.aborted) return Promise.reject(signal.reason);
  let url;
  try { url = getAuditWorkerUrl(); }
  catch (error) { return Promise.reject(error); }
  return new Promise((resolve, reject) => {
    let worker;
    try { worker = new Worker(url); }
    catch (error) { reject(error); return; }
    let active = null;
    let activeSince = 0;
    const ruleTimer = setInterval(() => {
      if (active && activeSince && performance.now() - activeSince >= REGEX_TIMEOUT_MS) {
        finish({ timeout: active });
      }
    }, 150);
    const jobTimer = setTimeout(() => {
      finish(null, new Error('本次卡片分析超过 25 秒总限时'));
    }, AUDIT_TIMEOUT_MS);
    function abort() { finish(null, signal.reason); }
    function finish(value, error) {
      clearInterval(ruleTimer);
      clearTimeout(jobTimer);
      signal?.removeEventListener('abort', abort);
      worker.terminate();
      if (error) reject(error);
      else resolve(value);
    }
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        active = data.rule;
        activeSince = active ? performance.now() : 0;
      } else if (data.type === 'result') finish({ result: data.result });
      else finish(null, new Error(data.message));
    };
    worker.onerror = (event) => finish(null, new Error(event.message || '浏览器未能启动审核 Worker'));
    worker.onmessageerror = () => finish(null, new Error('审核 Worker 的结果无法读取'));
    try { worker.postMessage(job); }
    catch (error) { finish(null, error); }
  });
}

async function runAuditJob(input, options, signal) {
  const timeouts = [...(options.timeouts || [])];
  let skipAll = !!options.skipAll;
  for (let attempt = 0; ; attempt++) {
    const run = await runInAuditWorker({ input, ...options, timeouts, skipAll }, signal);
    if (!run.timeout) return run.result;
    timeouts.push(run.timeout);
    if (attempt >= 4) skipAll = true;
  }
}

async function getCardAudit(rawCard, signal) {
  try {
    return await runAuditJob(rawCard, { probes: RPH_REVIEW_PLAYER_PROBES }, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    console.error('[RPH审核助手] 审核内核执行失败:', error);
    return { audit: { error: error?.message || '审核内核运行失败。' }, templates: [] };
  }
}

function renderRegexPerformance(stats) {
  const report = stats.regexPerformance;
  if (!report) return '<p>正则耗时未测得。</p>';
  const ms = value => value < 0.1 ? '＜0.1' : value.toFixed(1);
  const slow = report.timeouts.concat(report.slow).slice(0, 12);
  const alert = slow.length || report.rows.some(row => Math.max(row.worldMs, row.displayMs, row.promptMs, row.userMs, row.userPromptMs) >= report.passWarnMs);
  const count = report.timeouts.length;
  return `<div class="rph-rule-heading"><h4>正则性能</h4><strong class="${alert ? 'rph-rule-alert' : ''}"><small>${count ? count + ' 项超时' : alert ? '需复核' : '样本内正常'}</small></strong></div>
    <p>世界书 ${fmt(stats.regexExpressions || 0)} 个表达式 · 启用的卡内替换规则 ${fmt(stats.displayScripts || 0)} 条。</p>
    <div class="rph-perf-scroll"><table class="rph-perf"><thead><tr><th>样本（ms）</th><th>世界书</th><th>AI 显示</th><th>AI 上下文</th><th>玩家显示</th><th>玩家上下文</th></tr></thead>
      <tbody>${report.rows.map(row => `<tr><th>${esc(row.label)}<small>${fmt(row.chars)} 字符</small></th><td>${ms(row.worldMs)}</td><td>${ms(row.displayMs)}</td><td>${ms(row.promptMs)}</td><td>${ms(row.userMs)}</td><td>${ms(row.userPromptMs)}</td></tr>`).join('')}</tbody></table></div>
    ${slow.map(rule => `<p class="rph-perf-rule"><b>${esc(rule.name)}</b> · ${rule.ms == null ? '超时' : ms(rule.ms) + ' ms'} · ${esc(rule.sample)}
      <br><code>${esc(rule.pattern.slice(0, 240))}</code>${rule.entryIndex == null ? '' : ' ' + auditFindingButton({ entry: { index: rule.entryIndex } })}</p>`).join('')}
    <p>单条 ≥ ${report.ruleWarnMs} ms 或同路径合计 ≥ ${report.passWarnMs} ms 提醒复核，单条超过 ${REGEX_TIMEOUT_MS} ms 终止并跳过。耗时取本机抽样，${count ? '表中合计已排除超时规则。' : '实际耗时随消息和设备变化。'}${report.skipAll ? '多条超时，剩余正则执行已暂停。' : ''}</p>`;
}

function auditVerdictView(verdict) {
  const map = {
    '结构倾向通过': { label: '未发现静态硬伤', tone: 'pass', lead: '静态卡牌结构没有发现阻塞性问题；导入 RP-Hub 后仍需实测触发与变量可见性。' },
    '结构修改后复核': { label: '结构修改后复核', tone: 'fix', lead: '发现可以明确定位的结构问题。修完这些项目后再复查。' },
    '结构不建议提交': { label: '结构不建议提交', tone: 'reject', lead: '检测到下方列出的明确阻塞项，请按具体证据判断。' },
    '结构待人工复核': { label: '仍有项目待人工核验', tone: 'review', lead: '静态检测只提供线索；请结合用途、上下文和真实运行确认，不能视为自动过审。' },
    '结构暂无法判定': { label: '结构暂无法判定', tone: 'review', lead: '没有拿到可以完整解析的角色卡数据，暂时不能作结构结论。' },
  };
  return map[verdict] || { label: verdict || '结构暂无法判定', tone: 'review', lead: '请结合下方证据人工判断。' };
}

function auditFindingMeta(code) {
  const info = {
    WB_UNDERSIZED_DEFAULT_REJECT: ['有效设定正文不足 15,000 字', '普通角色卡缺少可支撑长期游玩的角色、世界和事件资料，按当前投稿线默认不建议提交。', '补充真实人物、地点、制度、关系、日常事件或独立剧情素材；不要用文风范例、格式协议和变量说明凑字数。'],
    WB_SUPPORT_TEXT_DOMINATES: ['辅助说明占比过高', '世界书看起来很长，但真正可供剧情使用的角色与世界设定不足。', '把文风、输出格式、变量托管、UI 说明等移出有效设定统计，并补充实体设定。'],
    WB_KEYWORD_SOURCE_CONTEXT: ['关键词来源需逐项核对', '无来源长词不能默认正常；非常驻引用需要核对召回链路。', '按顶部三色图例点击关键词查看原句，结合真实输入补证。'],
    CARD_SINGLE_REGEX_REVIEW: ['单正则卡需人工核验', '复杂玩法可能封装在HTML中，0条世界书不直接代表内容不足。', '检查规则承载、初始化、交互、推进与实际宿主运行；其他安全和结构检查继续。'],
    UI_VARIABLE_SIZE_LIMIT: ['变量 UI 超过 500 KB', '卡内变量 UI 代码偏大，可能增加初始化开销；不包含正则 UI。', '结合实际使用判断是否需要瘦身，不直接判恶意。'],
    WB_GENERIC_TRIGGER_CONTEXT: ['泛用触发词需验证语境', '正文提及不证明入口准确；普通语境也可能命中。', '核对应命中/不应命中句，再决定是否使用对象限定或窄正则。'],
    WB_EMPTY_CONTENT: ['启用条目没有正文', '条目即使被触发也无法给模型提供信息。', '填写有效正文，或停用并清空该条。'],
    WB_BLANK_KEY: ['关键词列表里有空项', '空关键词可能造成不可预期的触发或导入兼容问题。', '删除空关键词，保留真正需要的自然语言入口。'],
    WB_UNREACHABLE_NO_KEY: ['非常驻条目没有关键词', '该条不会随正常对话被带出，等于休眠。', '为它补玩家会自然说出的关键词，或确实需要每轮生效时改成短常驻。'],
    WB_SCAN_DEPTH_ZERO: ['非常驻条目扫描深度为 0', '系统不会回看对话关键词，该条无法正常触发。', '把扫描深度改为有效值，并用真实玩家话术复测。'],
    WB_CORE_INSTRUCTION_CONDITIONAL: ['必须持续生效的规则没有常驻', '普通剧情没说到作者术语时，模型看不到这条核心规则。', '压缩成短常驻或放进基础提示；范例、纠错素材另设自然触发入口。'],
    WB_META_ONLY_TRIGGER_ROUTE: ['触发词是制卡术语', '玩家在正常剧情中基本不会说这些词，条目近似无法触发。', '改用人物名、地点名、行动、事件或阶段事实等自然话术；核心规则改为短常驻。'],
    WB_UNKNOWN_POSITION: ['插入位置无法识别', '工具无法证明该条会被插入到预期上下文位置。', '导入 RP-Hub 后核对位置字段与实际注入顺序。'],
    WB_AT_DEPTH_MISSING: ['按对话深度插入但没有深度值', '条目可能无法按预期进入上下文。', '填写有效插入深度，或改为有明确语义的位置。'],
    WB_PROBABILISTIC: ['关键条目仍使用随机触发', '同一句话可能有时加载、有时不加载，剧情会不稳定。', '关键规则设为 100%；只把真正可随机出现的风味素材保留随机。'],
    WB_REGEX_SPLIT: ['正则被逗号切断', '组合条件全部失效，条目基本触发不到；切开后不报错，容易漏看。', '把正则写成 /…/ 形式，站点只保护斜杠里的逗号。'],
    WB_REGEX_NOT_ENABLED: ['写了正则却没开正则', '会被逐字匹配，聊天里不会出现这些符号。', '打开正则或改成普通文字关键词。'],
    WB_REGEX_INVALID: ['正则关键词写错', '系统无法编译这个正则，条目不会正常触发。', '修正表达式后，用玩家式短句和相邻反例复测。'],
    WB_DUPLICATE_ID: ['多个条目共用同一编号', '不同导入器可能覆盖其中一条，导致正文或触发丢失。', '为每条世界书分配唯一 id/uid。'],
    WB_TEMPLATE_TOKEN_ONLY_KEYS: ['{{user}} 不是可用的玩家名关键词', '玩家不会输入字面量 {{user}}，该条没有可用入口。', '删掉 {{user}} 作为关键词，补真实称谓、身份或行动说法。'],
    WB_TEMPLATE_TOKEN_IN_KEY_WITH_FALLBACK: ['关键词里混入 {{user}}', '该关键词不会自动替换成玩家名，容易造成误判和漏触发。', '删除无效占位符关键词，保留或补充可自然输入的同义入口。'],
    WB_HIGH_FALSE_TRIGGER_KEYS: ['日常高频词会误触发', '普通聊天会无意带出无关的大段设定，造成跑题和上下文污染。', '把宽词改成稳定搭配、完整人名或场景动作，并用邻近反例测试。'],
    WB_SINGLE_CHAR_KEY: ['单字关键词容易误触发', '只要句子含该字就会载入条目，误触风险极高。', '换成至少两个字的稳定搭配或完整专名。'],
    WB_BROAD_KEY: ['关键词过于宽泛', '普通聊天也可能拉起无关条目。', '缩小为玩家自然会说但语义更明确的组合词。'],
    WB_SHARED_KEY: ['同一关键词会带出多个条目', '若不是刻意联动，会一次加载互不相干的内容。', '确认是否应联动；否则拆分关键词或加限定词。'],
    WB_SUBSTRING_COLLISION: ['短关键词吞并长关键词', '输入长词时两个条目会一起触发，精确入口失效。', '删除冗余短词，或改成不会互相包含的自然搭配。'],
    WB_CONSTANT_SPOILER: ['常驻可能提前泄露真相或结局', '模型从第一轮就读到后期内容，容易提前剧透。', '把结局、真相、阶段台词改为条件触发，并确保解锁条件实际可达。'],
    WB_CONSTANT_OVERLOAD: ['常驻正文超过 80,000 字', '超过常驻字数硬上限。', '减至 80,000 字以内；20,000～80,000 字仅显示占比供人工判断。'],
    MEDIA_EMBEDDED_PAYLOAD: ['内嵌媒体需结合用途核验', '检出资源不等于恶意或炸弹；需确认展示位置、重复加载和体积。', '结合用途和站点要求决定是否外链，不凭此项直接判恶意。'],
    REGEX_PERFORMANCE: ['正则执行耗时需复核', '本机样本检测到较慢或超时的规则。', '检查最慢样本及规则。'],
    OPENING_COMPLEX_HTML_RAW: ['复杂 HTML 进入模型上下文', '开场 HTML 会随首轮聊天记录发送。', '使用专属开场标记，由显示正则生成 HTML。'],
    OPENING_DISPLAY_BROKEN: ['开场显示失败', '首条消息为空或标记未转换。', '检查启用状态、应用位置、深度、显示范围和表达式。'],
    OPENING_PROMPT_DEPTH: ['开场清理存在深度限制', '开场在对话中的深度会增长。', '在多轮对话里检查开场清理是否继续生效。'],
    OPENING_REGEX_UNCONFIRMED: ['复杂开场的替换链待验证', '找到候选正则，但无法静态证明会命中开场。', '在宿主测试该正则命中、显示和上下文处理。'],
    WB_OPENING_WORLD_STATE_CONFLICT: ['开场与常驻设定互相冲突', '模型每轮同时读到两套当前事实，容易出现状态倒退或自相矛盾。', '统一唯一开局，逐处改写或删除常驻中的旧地点、知情状态、关系阶段和初始数值。'],
    WB_STAGE_ROUTE_NOT_PRIMED: ['剧情阶段没有真正的触发入口', '阶段只认后台名，玩家说自然话时无法推进或提前泄露。', '让开场/状态桥接写入阶段事实，并为关键阶段补自然话术与实测。'],
    WB_UI_STATE_RUNTIME_DEPENDENCY: ['正文 AI 是否读到界面变量需要实测', 'UI 能显示变量，不代表负责正文的模型能读到当前值。', '在 RP-Hub 实机检查模型请求或连续对话，确认当前变量每轮进入正文上下文。'],
    SEC_CREDENTIAL_EXFILTRATION: ['凭据外传链成立', '卡内代码同时读取登录凭据并具备外部发送出口，账号 Token 或 Cookie 可能被窃取。', '删除凭据读取和外传代码；游戏存档必须使用与登录无关的独立键。'],
    SEC_REMOTE_DYNAMIC_EXECUTION: ['远程响应进入动态执行', '可能是瘦身加载；远程代码的内容与版本需要人工核对。', '检查来源、固定版本、执行范围和失败降级。'],
    SEC_REMOTE_HTML_SRCDOC: ['远程 HTML 与 srcdoc 写入待确认', '检测到两者同时出现，尚不能证明运行权限或同一数据流。', '核对远程版本、实际写入内容和 iframe sandbox。'],
    SEC_DECODE_EXECUTE: ['解码结果进入执行参数', '可能是打包实现，不能仅凭此项认定恶意。', '展开源码，核对参数来源与访问范围。'],
    SEC_SENSITIVE_STORAGE_ACCESS: ['读取站点登录凭据', '尚未证明外传，但纯前端游戏通常不需要读取 Token、Cookie 或密码。', '人工确认用途，并改用独立游戏存档键。'],
    SEC_UNKNOWN_NETWORK: ['访问未知外部接口', '未发现凭据外传，但第三方接口可以记录请求并改变返回内容。', '确认域名、用途和发送字段；普通图床与音乐链接不属于此项。'],
    SEC_EXTERNAL_ACTIVE_CONTENT: ['加载外部主动内容', 'iframe/object/embed 与普通图片音乐不同，可能展示仿冒页面或交换消息。', '设置严格 sandbox；静态媒体改用 img/audio/video/source。'],
    SEC_DYNAMIC_EXECUTION: ['动态执行输入来源待确认', '发现执行调用，尚不能静态确定谁能控制参数。', '核对输入来源、变量作用域和可控范围。'],
  };
  const fallback = ['需要人工复核的结构项', '该项可能影响触发、顺序或上下文稳定性。', '打开对应世界书条目，结合证据修正后重新导入检查。'];
  const values = info[code] || fallback;
  return { title: values[0], impact: values[1], fix: values[2] };
}

function auditConfidenceLabel(value) {
  return ({ proven: '文件已证实', heuristic: '需要人工判断', live_test: '必须实机验证', context_required: '需结合用途判断' })[value] || '需要人工判断';
}

function auditFindingButton(finding) {
  if (!finding?.entry || !Number.isInteger(finding.entry.index)) return '';
  return `<button type="button" class="rph-audit-jump" data-rph-jump="${finding.entry.index}">定位到条目</button>`;
}

function renderAuditFinding(finding, compact = false) {
  const meta = auditFindingMeta(finding.code);
  const title = meta.title;
  const evidence = finding.evidence || '检测到该项结构风险。';
  const impact = finding.impact || meta.impact;
  const fix = finding.suggestion || meta.fix;
  const level = finding.level === 'must_fix' ? 'must' : 'review';
  if (compact) {
    return `<article class="rph-audit-compact rph-audit-${level}">
      <div class="rph-audit-compact-head"><strong>${esc(title)}</strong><span>${esc(auditConfidenceLabel(finding.confidence))}</span></div>
      <p>${esc(evidence)}</p>${auditFindingButton(finding)}
    </article>`;
  }
  return `<article class="rph-audit-finding rph-audit-${level}">
    <div class="rph-audit-finding-head"><strong>${esc(title)}</strong><span>${esc(auditConfidenceLabel(finding.confidence))}</span></div>
    <dl>
      <dt>发现了什么</dt><dd>${esc(evidence)}</dd>
      <dt>会造成什么</dt><dd>${esc(impact)}</dd>
      <dt>怎么修改</dt><dd>${esc(fix)}</dd>
    </dl>
    ${auditFindingButton(finding)}
  </article>`;
}

function groupAuditFindings(findings) {
  const groups = new Map();
  (findings || []).forEach((finding) => {
    const key = finding.code || auditFindingMeta(finding.code).title;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(finding);
  });
  return Array.from(groups.values());
}

function renderAuditFindingGroup(group) {
  const first = group[0];
  const meta = auditFindingMeta(first.code);
  const level = group.some((finding) => finding.level === 'must_fix') ? 'must' : 'review';
  const confidenceLabels = Array.from(new Set(
    group.map((finding) => auditConfidenceLabel(finding.confidence))
  )).join(' / ');
  const impact = first.impact || meta.impact;
  const fix = first.suggestion || meta.fix;
  const items = group.map((finding, index) => {
    const evidence = finding.evidence || '检测到该项结构风险。';
    return `<article class="rph-audit-group-item">
      <div class="rph-audit-group-item-head"><strong>#${fmt(index + 1)}</strong>${auditFindingButton(finding)}</div>
      <p>${esc(evidence)}</p>
    </article>`;
  }).join('');

  return `<details class="rph-audit-finding-group rph-audit-${level}">
    <summary>
      <span class="rph-audit-group-title">${esc(meta.title)}</span>
      <span class="rph-audit-group-count">× ${fmt(group.length)}</span>
      <span class="rph-audit-group-confidence">${esc(confidenceLabels)}</span>
    </summary>
    <div class="rph-audit-group-body">
      <dl>
        <dt>会造成什么</dt><dd>${esc(impact)}</dd>
        <dt>怎么修改</dt><dd>${esc(fix)}</dd>
      </dl>
      <div class="rph-audit-group-items">${items}</div>
    </div>
  </details>`;
}

function renderAuditFindingGroups(findings) {
  return groupAuditFindings(findings).map(renderAuditFindingGroup).join('');
}

function renderAuditSimulations(audit) {
  const rows = Array.isArray(audit.probeResults) ? audit.probeResults : [];
  if (!rows.length) return '<div class="rph-audit-muted">没有可展示的玩家话术模拟。</div>';
  return rows.map((row) => {
    const tone = row.hits >= 8 || row.hitTokens >= 9000 ? 'must'
      : (row.hits >= 4 || row.hitTokens >= 3000 ? 'review' : 'pass');
    const titles = Array.isArray(row.titles) && row.titles.length ? row.titles.join('、') : '无';
    return `<article class="rph-audit-probe rph-audit-${tone}">
      <div class="rph-audit-probe-head"><strong>“${esc(row.input || row.sample || '')}”</strong><span>动态命中 ${fmt(row.hits || 0)} 条</span></div>
      <p>本次触发约 ${fmt(row.hitTokens || 0)} 内容量单位；每轮固定加载约 ${fmt(row.constantTokens || 0)} 内容量单位。</p>
      <p class="rph-audit-probe-titles">带出：${esc(titles)}</p>
    </article>`;
  }).join('');
}

function auditPassedChecks(audit) {
  const codes = new Set((audit.findings || []).map((finding) => finding.code));
  const list = [
    ['WB_DUPLICATE_ID', '未发现重复世界书编号'],
    ['WB_EMPTY_CONTENT', '未发现启用空正文'],
    ['WB_BLANK_KEY', '未发现空关键词'],
    ['WB_UNREACHABLE_NO_KEY', '未发现无关键词的非常驻条目'],
    ['WB_REGEX_INVALID', '未发现无法编译的正则关键词'],
    ['WB_SCAN_DEPTH_ZERO', '未发现扫描深度为 0 的非常驻条目'],
  ].filter(([code]) => !codes.has(code));
  return list.length
    ? list.map(([, label]) => `<li>${esc(label)}</li>`).join('')
    : '<li>暂无可确认的基础通过项。</li>';
}

function ensureAuditReportStyles() {
  if (document.getElementById('rph-audit-report-styles')) return;
  const style = document.createElement('style');
  style.id = 'rph-audit-report-styles';
  style.textContent = `
    .rph-audit-reference { margin:0 0 12px;padding:9px 11px;border-left:3px solid #64748b;background:#f1f5f9;color:#475569;font-size:11px;line-height:1.65; }
    .rph-audit-reference strong { display:block;color:#334155;font-size:12px;margin-bottom:2px; }
    .rph-rulebook { margin-top:14px; }
    .rph-rulebook > summary { gap:8px; }
    .rph-rule-summary { color:#64748b;font-size:10px;font-weight:500;margin-left:auto; }
    .rph-rule-list { border:1px solid #e2e8f0;border-radius:9px;overflow:hidden; }
    .rph-rule-row { padding:12px;background:#fff;border-top:1px solid #e2e8f0; }
    .rph-rule-row:first-child { border-top:0; }
    .rph-rule-heading { display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:7px; }
    .rph-rule-heading h4 { margin:0;color:#334155;font-size:12px;font-weight:750;flex-shrink:0; }
    .rph-rule-heading strong { text-align:right;color:#0f172a;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums;overflow-wrap:anywhere; }
    .rph-rule-heading small { color:#64748b;font-size:10px;font-weight:500; }
    .rph-rule-heading .rph-rule-alert { color:#a16207; }
    .rph-rule-row p { margin:0;color:#64748b;font-size:11px;line-height:1.7;overflow-wrap:anywhere; }
    .rph-rule-row p b { color:#475569;font-weight:650; }
    .rph-rule-bands { display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:0 0 8px; }
    .rph-rule-bands > div { border-left:2px solid #cbd5e1;padding-left:7px; }
    .rph-rule-bands dt { font-size:11px;color:#334155;font-weight:700; }
    .rph-rule-bands dd { margin:3px 0 0;color:#64748b;font-size:10px; }
    .rph-rule-legend { display:flex;gap:5px;flex-wrap:wrap;margin-bottom:7px; }
    .rph-rule-legend span { font-size:10px;color:#475569;background:#f1f5f9;padding:2px 5px;border-radius:3px; }
    .rph-opening-row + .rph-opening-row { margin-top:7px; }
    .rph-opening-row span { display:block;font-size:10px;margin:3px 0 7px; }
    .rph-rule-footnote { margin:9px 0 12px;color:#64748b;font-size:10px;line-height:1.7; }
    .rph-size-reading { padding:11px 0;margin-bottom:8px;border-bottom:1px solid #e2e8f0; }
    .rph-size-reading > div { display:flex;align-items:baseline;justify-content:space-between;gap:10px; }
    .rph-size-reading span { color:#475569;font-size:11px; }
    .rph-size-reading strong { color:#0f172a;font-size:15px;font-variant-numeric:tabular-nums; }
    .rph-size-reading meter { display:block;width:100%;height:8px;margin:9px 0 5px; }
    .rph-size-reading small { color:#64748b;font-size:10px; }
    .rph-size-reading.is-warning strong,.rph-size-reading.is-warning small { color:#a16207; }
    .rph-rulebook summary:focus-visible { outline:2px solid #2563eb;outline-offset:3px;border-radius:4px; }
    @media (max-width:360px) { .rph-rule-row { padding:10px; } .rph-rule-heading { flex-wrap:wrap;gap:3px 8px; } .rph-rule-heading strong { margin-left:auto; } .rph-rule-bands { gap:3px; } }

    .rph-audit-section { padding: 14px 16px; background: #fff; border-bottom: 1px solid #e2e8f0; }
    .rph-audit-verdict { border: 1px solid #dbe4ee; border-left: 4px solid #64748b; border-radius: 12px; padding: 13px; background: linear-gradient(135deg,#f8fafc,#fff); }
    .rph-audit-verdict.pass { border-left-color:#16a34a; background:linear-gradient(135deg,#f0fdf4,#fff); }
    .rph-audit-verdict.fix { border-left-color:#d97706; background:linear-gradient(135deg,#fffbeb,#fff); }
    .rph-audit-verdict.reject { border-left-color:#dc2626; background:linear-gradient(135deg,#fef2f2,#fff); }
    .rph-audit-verdict.review { border-left-color:#2563eb; background:linear-gradient(135deg,#eff6ff,#fff); }
    .rph-audit-eyebrow { font-size:10px;font-weight:800;letter-spacing:.08em;color:#64748b;margin-bottom:4px; }
    .rph-audit-verdict-title { color:#0f172a;font-size:18px;font-weight:850;line-height:1.2;margin-bottom:6px; }
    .rph-audit-verdict p { margin:0;color:#475569;font-size:12px;line-height:1.65; }
    .rph-audit-scope { margin-top:8px;padding:7px 8px;border-radius:7px;background:rgba(255,255,255,.7);color:#64748b;font-size:11px;line-height:1.55; }
    .rph-audit-metrics { display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:10px; }
    .rph-audit-metric { border:1px solid #e2e8f0;background:#fff;border-radius:8px;padding:8px;min-width:0; }
    .rph-audit-metric strong { color:#0f172a;display:block;font-size:14px;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
    .rph-audit-metric span { color:#64748b;display:block;font-size:10px;line-height:1.35;margin-top:2px; }
    .rph-audit-details { border-top:1px solid #e2e8f0; }
    .rph-audit-details > summary { list-style:none;cursor:pointer;padding:11px 0;color:#334155;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:space-between;gap:10px; }
    .rph-audit-details > summary::-webkit-details-marker { display:none; }
    .rph-audit-details > summary::after { content:'›';font-size:17px;color:#94a3b8;transition:transform .15s ease; }
    .rph-audit-details[open] > summary::after { transform:rotate(90deg); }
    .rph-audit-details-body { padding:0 0 10px; }
    .rph-audit-finding,.rph-audit-compact,.rph-audit-probe,.rph-audit-finding-group { border:1px solid #e2e8f0;border-left:3px solid #94a3b8;border-radius:9px;margin-bottom:8px;background:#fff; }
    .rph-audit-finding,.rph-audit-compact,.rph-audit-probe { padding:10px; }
    .rph-audit-must { border-left-color:#dc2626; }
    .rph-audit-review { border-left-color:#d97706; }
    .rph-audit-pass { border-left-color:#16a34a; }
    .rph-audit-finding-head,.rph-audit-compact-head,.rph-audit-probe-head { display:flex;align-items:flex-start;justify-content:space-between;gap:8px; }
    .rph-audit-finding-head strong,.rph-audit-compact-head strong,.rph-audit-probe-head strong { color:#172033;font-size:12px;line-height:1.4; }
    .rph-audit-finding-head span,.rph-audit-compact-head span,.rph-audit-probe-head span { flex-shrink:0;border:1px solid #dbe4ee;border-radius:999px;color:#64748b;background:#f8fafc;padding:2px 6px;font-size:10px; }
    .rph-audit-finding dl { margin:8px 0 7px;display:grid;grid-template-columns:70px minmax(0,1fr);gap:5px 7px;font-size:11px;line-height:1.55; }
    .rph-audit-finding dt { color:#64748b;font-weight:700; }
    .rph-audit-finding dd { margin:0;color:#475569;white-space:pre-wrap;word-break:break-word; }
    .rph-audit-compact p,.rph-audit-probe p { margin:6px 0 0;color:#475569;font-size:11px;line-height:1.55;white-space:pre-wrap;word-break:break-word; }
    .rph-audit-finding-group > summary { list-style:none;cursor:pointer;display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:7px;padding:10px; }
    .rph-audit-finding-group > summary::-webkit-details-marker { display:none; }
    .rph-audit-finding-group > summary::before { content:'›';color:#94a3b8;font-size:17px;line-height:1;transition:transform .15s ease;grid-column:1;grid-row:1;justify-self:start; }
    .rph-audit-finding-group[open] > summary::before { transform:rotate(90deg); }
    .rph-audit-group-title { color:#172033;font-size:12px;font-weight:800;line-height:1.4;padding-left:16px;grid-column:1;grid-row:1; }
    .rph-audit-group-count { color:#b91c1c;background:#fef2f2;border-radius:999px;padding:2px 7px;font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap; }
    .rph-audit-review .rph-audit-group-count { color:#a16207;background:#fffbeb; }
    .rph-audit-group-confidence { border:1px solid #dbe4ee;border-radius:999px;color:#64748b;background:#f8fafc;padding:2px 6px;font-size:10px;white-space:nowrap; }
    .rph-audit-group-body { border-top:1px solid #e2e8f0;padding:10px;background:#f8fafc; }
    .rph-audit-group-body > dl { margin:0 0 9px;display:grid;grid-template-columns:70px minmax(0,1fr);gap:5px 7px;font-size:11px;line-height:1.55; }
    .rph-audit-group-body > dl dt { color:#64748b;font-weight:700; }
    .rph-audit-group-body > dl dd { margin:0;color:#475569;white-space:pre-wrap;word-break:break-word; }
    .rph-audit-group-items { display:grid;gap:6px; }
    .rph-audit-group-item { border:1px solid #e2e8f0;border-radius:7px;padding:8px;background:#fff; }
    .rph-audit-group-item-head { display:flex;align-items:center;justify-content:space-between;gap:8px; }
    .rph-audit-group-item-head strong { color:#94a3b8;font-size:10px;font-variant-numeric:tabular-nums; }
    .rph-audit-group-item-head .rph-audit-jump { margin-top:0; }
    .rph-audit-group-item p { margin:5px 0 0;color:#475569;font-size:11px;line-height:1.55;white-space:pre-wrap;word-break:break-word; }
    .rph-audit-probe-titles { color:#64748b!important; }
    .rph-audit-jump { margin-top:7px;border:1px solid #bfdbfe;background:#eff6ff;color:#1d4ed8;padding:4px 7px;border-radius:6px;font-size:11px;font-weight:700;cursor:pointer; }
    .rph-audit-jump:hover { background:#dbeafe; }
    .rph-audit-muted { color:#64748b;font-size:11px;padding:6px 0; }
    .rph-audit-volume { display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 10px;padding:9px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;color:#475569;font-size:11px; }
    .rph-audit-volume b { color:#0f172a;font-variant-numeric:tabular-nums; }
    .rph-audit-pass-list { margin:0;padding-left:18px;color:#166534;font-size:11px;line-height:1.75; }
    @media (max-width: 480px) {
      .rph-audit-finding dl,.rph-audit-group-body > dl { grid-template-columns:1fr;gap:1px; }
      .rph-audit-finding dd,.rph-audit-group-body > dl dd { margin-bottom:5px; }
      .rph-audit-finding-group > summary { grid-template-columns:minmax(0,1fr) auto; }
      .rph-audit-group-confidence { display:none; }
    }
    @media (prefers-reduced-motion:reduce) { .rph-audit-details > summary::after,.rph-audit-finding-group > summary::before { transition:none; } }
  `;
  document.head.appendChild(style);
}

function formatUiBytes(bytes) {
  return bytes < 1024 ? fmt(bytes) + ' B' : fmtKB(bytes) + '（' + fmt(bytes) + ' B）';
}

function renderCodeAndSizeAudit(audit) {
  const size = audit.uiSize || {rows:[]};
  const security = audit.security || {};
  const assets = new Map();
  (security.assets || []).forEach(asset => {
    const key = asset.kind + '|' + asset.url;
    if (!assets.has(key)) assets.set(key, {...asset, sources:[]});
    if (!assets.get(key).sources.includes(asset.sourcePath)) assets.get(key).sources.push(asset.sourcePath);
  });
  const calls = security.dynamicCalls || [];
  const originLabels = {fixed_string:'固定字符串源码',decoded:'解码结果',remote:'远程响应/引用',unknown:'来源未确认'};
  const assetRows = Array.from(assets.values());
  const jsCount = assetRows.filter(asset => asset.kind === 'JS').length;
  const cssCount = assetRows.filter(asset => asset.kind === 'CSS').length;
  return `<details class="rph-audit-details" open>
    <summary>变量 UI 大小 · 外部依赖 · 动态代码</summary>
    <div class="rph-audit-details-body">
      <div class="rph-size-reading${size.overLimit ? ' is-warning' : ''}">
        <div><span>变量 UI 体积提醒线</span><strong>500 KB</strong></div>
        <meter min="0" max="${size.limitBytes || 512000}" value="${Math.min(size.cardBytes || 0, size.limitBytes || 512000)}" aria-label="卡内变量 UI 体积与500KB提醒线"></meter>
        <small>${size.overLimit ? '超过提醒线，请结合实际用途考虑瘦身。' : '未超过提醒线；体积不代表功能或安全已经验证。'}</small>
      </div>
      <div class="rph-audit-volume">
        <div>卡内变量 UI（镜像去重）</div><b>${formatUiBytes(size.cardBytes || 0)}</b>
        <div>其中 CSS / JS</div><b>${formatUiBytes(size.cssBytes || 0)} / ${formatUiBytes(size.jsBytes || 0)}</b>
        <div>外部 JS / 外部 CSS</div><b>${jsCount} / ${cssCount}</b>
      </div>
      <p class="rph-audit-muted">按 UTF-8 字节统计变量 UI 模板，镜像字段只计一份；同一模板列表内的重复代码仍计入。CSS/JS 已包含在卡内大小中。正则 UI、开场和远程 JS/CSS 的文件内容不计入。超过 500 KB（512,000 B）提醒人工复核，不自动判恶意或拒绝。</p>
      <details class="rph-audit-details"><summary>逐份变量 UI 代码（按体积排序） · ${(size.rows || []).length} 项</summary><div class="rph-audit-details-body">
        ${(size.rows || []).slice(0,100).map(row => `<p><strong>${esc(row.kind)} · ${formatUiBytes(row.bytes)}</strong>${row.duplicate ? ' · 完全相同源码副本' : ''}<br><span class="rph-audit-muted" style="overflow-wrap:anywhere">${esc(row.sourcePath)}<br>${fmt(row.chars)} 字符；CSS ${formatUiBytes(row.cssBytes)}；JS ${formatUiBytes(row.jsBytes)}</span></p>`).join('') || '<p>没有变量 UI 模板，大小记为 0；正则 UI 不受此提醒线限制。</p>'}
        ${(size.rows || []).length > 100 ? '<p>明细仅展示前 100 项，合计包含全部项目。</p>' : ''}
      </div></details>
      <details class="rph-audit-details"><summary>远程 / 外部 JS、CSS 来源 · ${assetRows.length} 项</summary><div class="rph-audit-details-body">
        <p class="rph-audit-muted">普通 script src、模块 import、link 与 CSS @import 可能用于 CDN 瘦身，本身不算恶意，也不计入必须修改或复查数量。请人工核对来源、版本和断网降级。没有下载、执行外链文件，也无法统计其真实大小。</p>
        ${assetRows.slice(0,100).map(asset => `<p><strong>${esc(asset.kind)} · ${esc(asset.method)}</strong><br><code style="overflow-wrap:anywhere">${esc(asset.url)}</code><br><span class="rph-audit-muted" style="overflow-wrap:anywhere">${esc(asset.sources.join('；'))}</span></p>`).join('') || '<p>未发现可静态识别的外部 JS/CSS 加载。</p>'}
        ${assetRows.length > 100 ? '<p>明细仅展示前 100 项，合计包含全部项目。</p>' : ''}
      </div></details>
      <details class="rph-audit-details"><summary>动态代码来源 · ${calls.length} 处</summary><div class="rph-audit-details-body">
        <p class="rph-audit-muted">忽略注释、普通字符串和正则字面量中的示例。固定字符串源码仅展示；解码、远程或未知输入进入执行函数时提示复核，不直接等同恶意代码，也不按此类提醒数量自动拒绝。有限静态追踪无法完整解析作用域、混淆、拼接和全部 JavaScript 写法。</p>
        ${calls.slice(0,100).map(call => `<p><strong>${esc(call.sink)} · ${esc(originLabels[call.origin] || call.origin)}${call.insideFixedSource ? '（固定源码内部）' : ''}</strong><br><span class="rph-audit-muted">${esc(call.sourcePath)} · 偏移 ${call.index}</span><br><code style="overflow-wrap:anywhere">${esc(call.argument)}</code></p>`).join('') || '<p>未识别到相关动态执行调用。</p>'}
        ${calls.length > 100 ? '<p>明细仅展示前 100 项，合计包含全部项目。</p>' : ''}
      </div></details>
    </div>
  </details>`;
}

function renderRetrievalInfo(audit) {
  const info = audit.retrievalInfo || {};
  const aliasNames = Array.from(new Set((info.characterAliases || []).map(row => row.key + ' → ' + row.name)));
  const shared = info.sharedKeys || [], substrings = info.substringKeys || [];
  return `<details class="rph-audit-details">
    <summary>正常索引与联动信息 · 不计结构错误</summary>
    <div class="rph-audit-details-body">
      <p>人物简称 ${aliasNames.length} 组 / ${(info.characterAliases || []).length} 处；共享召回词 ${shared.length} 组；跨条目的包含关系 ${substrings.length} 组；随机素材 ${(info.randomEntries || []).length} 条。</p>
      <p class="rph-audit-muted">人物、能力、羁绊、地点和事件共享关键词可以是有意联动。关键词重复或互相包含，本身不能证明串条目；它也不证明入口准确，仍需结合语境核验。人物单字简称须有唯一人物资料和完整姓名作证据；普通高频单字仍检查。</p>
      ${aliasNames.length ? `<p>${esc(aliasNames.join('；'))}</p>` : ''}
      <details class="rph-audit-details"><summary>共享关键词示例</summary><div class="rph-audit-details-body">${shared.slice(0,20).map(row => `<p><strong>${esc(row.key)}</strong> · ${row.entryCount} 条<br><span class="rph-audit-muted">${esc(row.entries.slice(0,4).join('；'))}</span></p>`).join('') || '<p>未发现共享关键词。</p>'}${shared.length > 20 ? '<p>仅列前20组；完整条目可在世界书中搜索关键词。</p>' : ''}</div></details>
      ${(info.randomEntries || []).length ? `<p>随机素材：${esc(info.randomEntries.map(row => row.title + '（' + row.probability + '%）').join('；'))}。随机日常和风味素材不要求100%加载；关键规则另行复核。</p>` : ''}
      ${(info.spoilerMentions || []).length ? `<p class="rph-audit-muted">${(info.spoilerMentions || []).length} 条常驻提及“真相/结局”等词，但没有由这些词直接证明泄露剧情；叙事节奏、阶段管理与防剧透说明不按泄密处理。</p>` : ''}
      <p>小型纯矢量 SVG 图标 ${fmt(audit.media?.iconCount || 0)} 处；完全相同的模板镜像合并统计。图标经有限文本解码检查，没有被渲染或执行。</p>
      <p class="rph-audit-muted">人工复核提示不再按数量累计为拒绝；只有具体阻塞项影响结构结论。</p>
    </div>
  </details>`;
}

function renderAuditRules(audit) {
  const stats = audit.stats || {}, size = audit.uiSize || {}, media = audit.media || {};
  const constantWarn = (stats.constantChars || 0) > 80000;
  const hits = (media.resources || []).reduce((sum, row) => sum + row.count, 0);
  const openingRows = audit.openings || [];
  return `<details class="rph-audit-details rph-rulebook" open>
    <summary><span>本次检查口径</span><span class="rph-rule-summary">6 类检查</span></summary>
    <div class="rph-rule-list">
      <section class="rph-rule-row">
        <div class="rph-rule-heading"><h4>常驻正文</h4><strong class="${constantWarn ? 'rph-rule-alert' : ''}">${fmt(stats.constantChars || 0)} 字 <small>· ${((stats.constantShare || 0) * 100).toFixed(1)}%</small></strong></div>
        <dl class="rph-rule-bands"><div><dt>＜2万字</dt><dd>字数合格</dd></div><div><dt>2万～8万字</dt><dd>人工看占比</dd></div><div><dt>＞8万字</dt><dd>规则超限</dd></div></dl>
        <p>占比以已启用世界书正文为分母，不按条目数量或 Token 判超限。</p>
      </section>
      <section class="rph-rule-row">
        ${renderRegexPerformance(stats)}
        ${audit.structure?.singleRegex ? `<p><b>单正则结构 · 提醒人工审核。</b>${audit.structure.volumeException ? '0世界书且正则承载复杂HTML，世界书字数不作默认拒绝依据。' : '请核对该正则是否承载玩法；普通局部美化不豁免体量检查。'}</p>` : ''}
      </section>
      <section class="rph-rule-row">
        <div class="rph-rule-heading"><h4>变量 UI 体积</h4><strong class="${size.overLimit ? 'rph-rule-alert' : ''}">${formatUiBytes(size.cardBytes || 0)}</strong></div>
        <p><b>${size.overLimit ? '超过 500 KB，提示人工复核。' : '500 KB 为体积提醒线。'}</b>只计卡内变量 UI 模板，镜像去重；正则 UI、开场和远端文件内容不参与此项大小检查。</p>
      </section>
      <section class="rph-rule-row">
        <div class="rph-rule-heading"><h4>关键词证据</h4><strong><small>来源与准确性分开检查</small></strong></div>
        <div class="rph-rule-legend"><span>UI发送 / 输出契约</span><span>常驻提及 · 绿</span><span>非常驻提及 · 黄</span><span>无来源 · 红</span></div>
        <p>二字键标黄，点词可查证据和判断误触发。较长的关键词按来源分色。所属条目和相同正文副本不计，宿主不递归扫描世界书。</p>
      </section>
      <section class="rph-rule-row">
        <div class="rph-rule-heading"><h4>内嵌资源</h4><strong>${fmt(hits)} <small>处待看用途</small></strong></div>
        <p>开场专属资源 ${fmt(media.openingExemptCount || 0)} 处；小型纯 SVG 图标 ${fmt(media.iconCount || 0)} 处。${(media.resources || []).some(row => row.estimatedDecodedBytes) ? `可估算的解码量 ${formatUiBytes((media.resources || []).reduce((sum, row) => sum + (row.estimatedDecodedBytes || 0), 0))}，不等于传输量。` : ''}检出图片或音视频不等于恶意或“炸弹”；结合位置、体积和重复加载判断，镜像合并。</p>
      </section>
      <section class="rph-rule-row">
        <div class="rph-rule-heading"><h4>开场呈现</h4><strong><small>复杂 HTML 检查替换链</small></strong></div>
        ${openingRows.map(row => `<p class="rph-opening-row"><b>${esc(row.status)}</b><span>${esc(row.sourcePath)}${row.regexNames.length ? ' · ' + esc(row.regexNames.join('、')) : ''}</span></p>`).join('') || '<p>未找到开场字段，需核对卡片格式。</p>'}
        <p>开场可能在重开、切换或重绘时再次处理，资源豁免不代表只渲染一次。</p>
      </section>
    </div>
    <p class="rph-rule-footnote">审核台仅供参考。以上为静态检查口径，不是最终审核结论；拼接、加密、外链内容和实际触发效果仍需人工或宿主验证。</p>
  </details>`;
}

function renderAuditReport(m) {
  ensureAuditReportStyles();
  const audit = m.audit;
  if (!audit || audit.error) {
    return `<div class="rph-audit-section"><div class="rph-audit-verdict review"><div class="rph-audit-eyebrow">结构审核</div><div class="rph-audit-verdict-title">暂时无法运行结构审核</div><p>${esc(audit?.error || '没有拿到可审计的角色卡数据。')}</p></div></div>`;
  }
  const verdict = auditVerdictView(audit.verdict);
  const gate = audit.volumeGate || {};
  const stats = audit.stats || {};
  const findings = Array.isArray(audit.findings) ? audit.findings : [];
  const mustFix = findings.filter((finding) => finding.level === 'must_fix');
  const reviews = findings.filter((finding) => finding.level === 'review');
  const blocking = gate.defaultReject
    ? mustFix.filter((finding) => finding.code === 'WB_UNDERSIZED_DEFAULT_REJECT' || finding.code.startsWith('OPENING_'))
    : mustFix;
  const deferred = gate.defaultReject
    ? mustFix.filter((finding) => !blocking.includes(finding)).concat(reviews)
    : reviews;
  const volumeOk = !gate.defaultReject;
  const volumeText = gate.specialStructure === 'single-regex-html'
    ? '检测到0世界书＋单正则HTML结构，不按字数线默认拒绝；玩法规则和运行效果需人工核验。'
    : volumeOk
    ? `有效设定 ${fmt(gate.substantiveWorldbookChars || 0)} 字，达到全站统一 ${fmt(gate.minimumWorldbookChars || 40000)} 字线。`
    : `有效设定仅 ${fmt(gate.substantiveWorldbookChars || 0)} 字，低于全站统一 ${fmt(gate.minimumWorldbookChars || 40000)} 字线。`;
  const issueLead = blocking.length
    ? `当前检出 ${blocking.length} 项结构规则阻塞线索，请按具体证据核验。`
    : (deferred.length ? `未发现结构硬伤；另有 ${deferred.length} 项人工或实机核验提示。` : '没有发现可从卡片文件直接证实的结构硬伤。');

  return `${renderReviewCard(m)}${renderImportPreview(m)}<section class="rph-audit-section" aria-label="角色卡结构审核结果">
    <aside class="rph-audit-reference"><strong>审核台仅供参考</strong>检测结果是静态线索，不代替人工审核，也不能单凭一条提醒认定恶意或“炸弹”。</aside>
    <div class="rph-audit-verdict ${esc(verdict.tone)}">
      <div class="rph-audit-eyebrow">静态检查 · 仅供参考 · 规则 ${esc(audit.coreVersion || '未知')}</div>
      <div class="rph-audit-verdict-title">${esc(verdict.label)}</div>
      <p>${esc(issueLead)} ${esc(verdict.lead)}</p>
      <div class="rph-audit-scope">检查：世界书结构、关键词来源、常驻字数、正则性能、危险代码、内嵌媒体、开场白、UI 体积与外部 JS/CSS。<br>题材内容和 UI 美术质量仍由人工审核；外链媒体不按内嵌资源报错。</div>
    </div>
    <div class="rph-audit-metrics">
      <div class="rph-audit-metric"><strong>${fmt(blocking.length)}</strong><span>必须修改</span></div>
      <div class="rph-audit-metric"><strong>${fmt(deferred.length)}</strong><span>人工 / 实机核验</span></div>
      <div class="rph-audit-metric"><strong>${fmt(stats.constantChars || 0)} 字 · ${((stats.constantShare || 0) * 100).toFixed(1)}%</strong><span>常驻 / 已启用世界书 · ${esc(stats.constantStatus || '')}</span></div>
      <div class="rph-audit-metric"><strong>${gate.specialStructure ? '单正则 HTML' : fmt(gate.substantiveWorldbookChars || 0)}</strong><span>${gate.specialStructure ? '特殊结构 · 提醒人工审核' : '有效设定正文（字）'}</span></div>
    </div>
    ${renderAuditRules(audit)}
    ${renderRetrievalInfo(audit)}
    ${renderCodeAndSizeAudit(audit)}
    <details class="rph-audit-details" open>
      <summary>为什么会不过审或需要修 · ${fmt(blocking.length)} 项</summary>
      <div class="rph-audit-details-body">${blocking.length ? renderAuditFindingGroups(blocking) : '<div class="rph-audit-muted">没有可直接证实的阻塞项。</div>'}</div>
    </details>
    <details class="rph-audit-details" ${deferred.length ? 'open' : ''}>
      <summary>人工 / 实机核验提示 · ${fmt(deferred.length)} 项</summary>
      <div class="rph-audit-details-body">${deferred.length ? renderAuditFindingGroups(deferred) : '<div class="rph-audit-muted">暂无额外复查项。</div>'}</div>
    </details>
    <details class="rph-audit-details">
      <summary>世界书字数为什么这样算</summary>
      <div class="rph-audit-details-body">
        <div class="rph-audit-volume">
          <div>启用世界书原始正文</div><b>${fmt(gate.measuredEnabledWorldbookChars || 0)} 字</b>
          <div>不计入设定的辅助说明</div><b>${fmt(gate.supportInstructionChars || 0)} 字</b>
          <div>有效角色/世界/事件设定</div><b>${fmt(gate.substantiveWorldbookChars || 0)} 字</b>
          <div>当前全站字数线</div><b>${fmt(gate.minimumWorldbookChars || 40000)} 字</b>
          <div>结论</div><b>${esc(volumeText)}</b>
        </div>
      </div>
    </details>
    <details class="rph-audit-details">
      <summary>玩家这样说会触发什么 · ${fmt((audit.probeResults || []).length)} 组</summary>
      <div class="rph-audit-details-body">
        <div class="rph-audit-muted">这是基于关键词和正则的本地预估；实际扫描窗口和变量传递仍需宿主实测；当前检索不会递归扫描世界书正文。</div>
        ${renderAuditSimulations(audit)}
      </div>
    </details>
    <details class="rph-audit-details">
      <summary>已确认通过的基础项</summary>
      <div class="rph-audit-details-body"><ul class="rph-audit-pass-list">${auditPassedChecks(audit)}</ul></div>
    </details>
  </section>`;
}


// ── v5.2.1 审核卡：纯看卡视图 + 底部唯一 3 模式编辑器（永不空框/追加不覆盖手改/我的常用语） ──
const CUSTOM_PHRASES_KEY = 'rph-custom-phrases-v1';
const AUTO_PREFILL_KEY = 'rph-auto-prefill-dialog-v1';
const reviewState = { kind: new Map(), ai: new Map(), trigger: new Map(), triggerStop: new Set(), aiBusy: new Set(), aiError: new Map(), reasons: new Map(), chips: new Map(), groupOpt: new Map(), mode: new Map(), preset: new Map(), dirty: new Set(), tier: new Map(), drafts: new Map(), current: null };

function loadCustomPhrases() {
  try {
    const arr = JSON.parse(_origGetItem(CUSTOM_PHRASES_KEY) || '[]');
    return Array.isArray(arr) ? arr.filter(x => x && x.id && x.text) : [];
  } catch (_) { return []; }
}
function saveCustomPhrases(arr) {
  try { _origSetItem(CUSTOM_PHRASES_KEY, JSON.stringify(arr.slice(0, 40))); } catch (_) {}
}
function deleteCustomPhrase(id) {
  const next = loadCustomPhrases().filter(x => x.id !== id);
  saveCustomPhrases(next);
  showPanelToast('已删除该条常用语');
}
function saveCurrentCustomPhrase() {
  const ta = document.querySelector('#rph-dock-pop textarea[data-rph-draft]');
  const sel = ta && ta.selectionStart !== ta.selectionEnd ? ta.value.slice(ta.selectionStart, ta.selectionEnd).trim() : '';
  const text = (prompt('输入要保存为常用语的短句（建议【标签】短实话）：', sel || '') || '').trim();
  if (!text) return;
  const defShort = (text.match(/^【([^】]+)】/)?.[1] || text).slice(0, 10);
  const short = (prompt('给它起个按钮短名字：', defShort) || defShort).trim();
  const list = loadCustomPhrases();
  list.push({ id: 'u_' + Date.now().toString(36), short: short || defShort, text: (window.RPHubAuditCore.v5SanitizePublicText ? window.RPHubAuditCore.v5SanitizePublicText(text) : text) });
  saveCustomPhrases(list);
  renderDockPopover();
  showPanelToast('已存到「我的常用语」');
}
function modeToTier(mode) {
  return mode === 'ban' ? 'C' : mode === 'pass' ? 'D' : 'A';
}
function currentMode(m, ev) {
  const key = reviewCardKey(m);
  if (reviewState.mode.has(key)) return reviewState.mode.get(key);
  if (ev && (ev.recommendedTier === 'B' || ev.recommendedTier === 'C')) return 'ban';
  if (ev && ev.decision === 'pass') return 'pass';
  return 'reject';
}
function currentTier(m, ev) {
  return modeToTier(currentMode(m, ev));
}
function switchComposerMode(mode) {
  const m = reviewState.current;
  if (!m || !/^(?:reject|ban|pass)$/.test(mode)) return;
  const key = reviewCardKey(m);
  reviewState.mode.set(key, mode);
  reviewState.tier.set(key, modeToTier(mode));
  if (mode === 'ban' && !reviewState.preset.has(key)) {
    const ev = reviewEvaluation(m);
    const presets = window.RPHubAuditCore.buildBanPresetsV5 ? window.RPHubAuditCore.buildBanPresetsV5(ev, m.audit) : [];
    const pick = ev.recommendedTier === 'B' ? 'ban_r18_warn'
      : (ev.items || []).some(i => i.id === '9-封号' && i.status === 'hit') ? 'ban_redline'
      : (ev.items || []).some(i => (i.id === '安全' || i.id === '7') && i.status === 'hit') ? 'ban_severe'
      : (presets[0]?.id || 'ban_r18_warn');
    reviewState.preset.set(key, pick);
  }
  renderDockPopover();
  updateDockBar();
}
function applyBanPreset(presetId) {
  const m = reviewState.current;
  if (!m) return;
  const key = reviewCardKey(m);
  const ev = reviewEvaluation(m);
  const presets = window.RPHubAuditCore.buildBanPresetsV5 ? window.RPHubAuditCore.buildBanPresetsV5(ev, m.audit) : [];
  const p = presets.find(x => x.id === presetId) || presets[0];
  if (!p) return;
  reviewState.mode.set(key, 'ban');
  reviewState.preset.set(key, p.id);
  reviewState.groupOpt.set(key + '|ban', !!p.defaultAppendGroup);
  reviewState.dirty.delete(key + '|ban');
  reviewState.drafts.set(key + '|ban', p.build(!!p.defaultAppendGroup));
  renderDockPopover();
  updateDockBar();
}
function reasonChoice(key) {
  if (!reviewState.reasons.has(key)) reviewState.reasons.set(key, { on: new Set(), off: new Set() });
  return reviewState.reasons.get(key);
}
function chipChoice(key) {
  if (!reviewState.chips.has(key)) reviewState.chips.set(key, { on: new Set(), off: new Set() });
  return reviewState.chips.get(key);
}
function getChipPack(m, ev) {
  const key = reviewCardKey(m);
  const core = window.RPHubAuditCore;
  if (!core.buildRejectChipsV5) return { auto: [], manual: [], pass: [] };
  const meta = getMatrixMetaForCard(m);
  return core.buildRejectChipsV5(ev, m.audit, reviewState.ai.get(key) || null, {
    matrixHits: evaluateCardMatrixHits(m, meta),
    similar: similarCards(m),
    tropeHits: core.matchThemes ? core.matchThemes(m.rawJson, core.parseThemes(loadThemesText())) : []
  });
}
function isChipSelected(chip, state) {
  return state.on.has(chip.id) || (chip.defaultOn && !state.off.has(chip.id));
}
function getSelectedChips(m, ev, mode) {
  const key = reviewCardKey(m);
  const state = chipChoice(key);
  const pack = getChipPack(m, ev);
  const list = mode === 'pass' ? pack.pass : pack.auto.concat(pack.manual);
  return { pack, selected: list.filter(c => isChipSelected(c, state)), state };
}
function currentAppendGroup(m, modeOrTier) {
  const mode = /^(?:reject|ban|pass)$/.test(modeOrTier) ? modeOrTier : (modeOrTier === 'D' ? 'pass' : modeOrTier === 'C' ? 'ban' : 'reject');
  const key = reviewCardKey(m);
  if (reviewState.groupOpt.has(key + '|' + mode)) return !!reviewState.groupOpt.get(key + '|' + mode);
  if (mode === 'ban') {
    const pid = reviewState.preset.get(key) || '';
    return pid === 'ban_r18_warn';
  }
  return mode === 'reject';
}
function buildDraftForMode(m, ev, mode, maxLen = 350) {
  const key = reviewCardKey(m);
  const core = window.RPHubAuditCore;
  const appGrp = currentAppendGroup(m, mode);
  if (mode === 'ban') {
    const presets = core.buildBanPresetsV5 ? core.buildBanPresetsV5(ev, m.audit) : [];
    const pid = reviewState.preset.get(key) || (ev.recommendedTier === 'B' ? 'ban_r18_warn' : 'ban_redline');
    const p = presets.find(x => x.id === pid) || presets[0];
    return p ? p.build(appGrp) : '本卡违反平台底线规定，不予通过并按规定直接封号处理。';
  }
  const { selected } = getSelectedChips(m, ev, mode);
  const builder = core.buildTieredRejectionDraftV5 || core.buildRejectionDraft;
  return builder(ev, m.audit, reviewState.ai.get(key) || null, null, {
    tier: mode === 'pass' ? 'D' : 'A',
    maxLen: mode === 'pass' ? Math.min(maxLen, 260) : maxLen,
    chips: selected,
    appendGroup: appGrp
  });
}
function currentDraft(m, ev, maxLen = 350, forceMode = '') {
  const key = reviewCardKey(m);
  const mode = forceMode || currentMode(m, ev);
  const saved = reviewState.drafts.get(key + '|' + mode);
  if (saved !== undefined && maxLen === 350) return saved;
  return buildDraftForMode(m, ev, mode, maxLen);
}
function renderChipGroupsHtml(m, ev, mode) {
  const key = reviewCardKey(m);
  if (mode === 'ban') {
    const presets = window.RPHubAuditCore.buildBanPresetsV5 ? window.RPHubAuditCore.buildBanPresetsV5(ev, m.audit) : [];
    const pid = reviewState.preset.get(key) || (ev.recommendedTier === 'B' ? 'ban_r18_warn' : 'ban_redline');
    return `<div class="rph-chip-wrap"><div class="rph-chip-row"><span class="rph-chip-label">开箱即用警告 / 封号模板（点一下整句填入，绝不空框）</span>${presets.map(p => `<button type="button" class="rph-preset-btn${p.id === pid ? ' is-on' : ''}" data-rph-preset="${esc(p.id)}">${esc(p.short)}</button>`).join('')}</div></div>`;
  }
  const { pack, selected } = getSelectedChips(m, ev, mode);
  const selIds = new Set(selected.map(c => c.id));
  if (mode === 'pass') {
    const passRow = pack.pass.map(c => `<button type="button" class="rph-chip is-pass${selIds.has(c.id) ? ' is-on' : ''}" data-rph-chip="${esc(c.id)}" title="${esc(c.text)}">${selIds.has(c.id) ? '✓ ' : '+ '}${esc(c.short)}</button>`).join('');
    return `<div class="rph-chip-wrap"><div class="rph-chip-row"><span class="rph-chip-label">通过留言附言（柔和提示，绝不混入退修词）</span>${passRow}</div></div>`;
  }
  const autoHtml = pack.auto.length
    ? pack.auto.map(c => `<button type="button" class="rph-chip is-auto${c.severity === 'warn' ? ' is-warn' : ''}${selIds.has(c.id) ? ' is-on' : ''}" data-rph-chip="${esc(c.id)}" title="${esc(c.text)}">${selIds.has(c.id) ? '✓ ' : '+ '}${esc(c.short)}</button>`).join('')
    : '<span style="font-size:11px;color:#64748b;">未检出自动扣分项，可直接点选下方短句或手写</span>';
  const manHtml = pack.manual.map(c => `<button type="button" class="rph-chip${selIds.has(c.id) ? ' is-on' : ''}" data-rph-chip="${esc(c.id)}" title="${esc(c.text)}">${selIds.has(c.id) ? '✓ ' : '+ '}${esc(c.short)}</button>`).join('');
  const customs = loadCustomPhrases();
  const customHtml = customs.map(c => `<button type="button" class="rph-chip" style="border-color:#93c5fd;background:#eff6ff;color:#1e40af;" data-rph-chip="${esc(c.id)}" title="${esc(c.text)}">+ ${esc(c.short)}<span class="rph-chip-del" data-rph-del-phrase="${esc(c.id)}" title="删除">×</span></button>`).join('');
  return `<div class="rph-chip-wrap">
    <div class="rph-chip-row"><span class="rph-chip-label">自动检出问题（点一下增删 · 手改后再点只追加不覆盖）</span>${autoHtml}</div>
    <div class="rph-chip-row"><span class="rph-chip-label">常用短实话（点一下拼进文案）</span>${manHtml}</div>
    ${customs.length ? `<div class="rph-chip-row"><span class="rph-chip-label">我的常用语</span>${customHtml}</div>` : ''}
  </div>`;
}
function meterColor(len, mode) {
  const max = mode === 'pass' || mode === 'D' ? 2000 : 369;
  const warn = mode === 'pass' || mode === 'D' ? 260 : 350;
  return len > max ? '#b91c1c' : len > warn ? '#c2410c' : '#15803d';
}
function updateDockBar() {
  const dock = document.getElementById('rph-dock');
  const meta = document.getElementById('rph-dock-meta');
  if (!dock || !meta) return;
  const m = reviewState.current;
  if (!m) { dock.hidden = true; return; }
  dock.hidden = false;
  const ev = reviewEvaluation(m);
  const mode = currentMode(m, ev);
  const { selected } = getSelectedChips(m, ev, mode);
  const draft = document.querySelector('#rph-dock-pop textarea[data-rph-draft]')?.value ?? currentDraft(m, ev);
  const max = mode === 'pass' ? 260 : 350;
  const modeName = { reject: '退回修改', ban: '警告/封号', pass: '留言通过' }[mode] || mode;
  meta.innerHTML = `<b>${modeName}</b>${mode === 'reject' ? ' · ' + selected.length + '项' : ''} · <b style="color:${meterColor(draft.length, mode)}">${draft.length}/${max}字</b>`;
}
function renderDockPopover() {
  const pop = document.getElementById('rph-dock-pop');
  const m = reviewState.current;
  if (!pop || !m) return;
  const ev = reviewEvaluation(m);
  const mode = currentMode(m, ev);
  const appGrp = currentAppendGroup(m, mode);
  const draft = currentDraft(m, ev);
  const max = mode === 'pass' ? 260 : 350;
  const mBtn = (v, lbl) => `<button type="button" data-rph-mode="${v}" class="${mode === v ? 'is-on' : ''}">${lbl}</button>`;
  pop.innerHTML = `<div class="rph-tier-tabs" style="margin:0 0 6px;">
      ${mBtn('reject', '退回修改')}${mBtn('ban', '警告 / 封号')}${mBtn('pass', '留言通过')}
      <label class="rph-group-toggle"><input type="checkbox" data-rph-group-opt ${appGrp ? 'checked' : ''}>附科技群 1025803111</label>
    </div>
    ${renderChipGroupsHtml(m, ev, mode)}
    <textarea data-rph-draft rows="4" placeholder="随时直接改字；改后再点芯片只追加、不覆盖手改内容。">${esc(draft)}</textarea>
    <div class="rph-draft-bar">
      <b data-rph-draft-count style="font-size:11px;color:${meterColor(draft.length, mode)}">${draft.length} / ${max} 字</b>
      <button type="button" data-rph-dock="compress" style="width:auto!important;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer;">智能压缩</button>
      <button type="button" data-rph-dock="save-phrase" style="width:auto!important;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer;">+ 存为常用</button>
      <button type="button" data-rph-dock="reset" style="width:auto!important;border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer;">重置默认</button>
    </div>
    <small style="display:block;margin-top:4px;font-size:10.5px;color:#64748b;">点广场「拒绝/通过」弹窗后，弹窗顶部会自动提供「一键填入审核台文案」与自动预填开关。</small>`;
}
function syncDraftWidgets(m, ev) {
  const mode = currentMode(m, ev);
  const draft = currentDraft(m, ev);
  const { selected } = getSelectedChips(m, ev, mode);
  const selIds = new Set(selected.map(c => c.id));
  const area = document.querySelector('#rph-dock-pop textarea[data-rph-draft]');
  if (area) area.value = draft;
  const cnt = document.querySelector('#rph-dock-pop [data-rph-draft-count]');
  if (cnt) {
    const max = mode === 'pass' ? 260 : 350;
    cnt.textContent = draft.length + ' / ' + max + ' 字';
    cnt.style.color = meterColor(draft.length, mode);
  }
  const appGrp = currentAppendGroup(m, mode);
  panel.querySelectorAll('[data-rph-group-opt]').forEach(cb => { cb.checked = appGrp; });
  panel.querySelectorAll('[data-rph-chip]').forEach(btn => {
    const id = btn.getAttribute('data-rph-chip');
    if (id.startsWith('u_')) return;
    const on = selIds.has(id);
    btn.classList.toggle('is-on', on);
    const label = btn.textContent.replace(/^[✓+]\s+/, '');
    btn.textContent = (on ? '✓ ' : '+ ') + label;
  });
  const pack = getChipPack(m, ev);
  panel.querySelectorAll('[data-rph-reason]').forEach(cb => {
    const stdId = cb.dataset.rphReason;
    const related = pack.auto.filter(c => (c.stdIds || []).includes(stdId));
    if (related.length) cb.checked = related.some(c => selIds.has(c.id));
  });
  updateDockBar();
}
function toggleChipAndSync(chipId) {
  const m = reviewState.current;
  if (!m || !chipId) return;
  const key = reviewCardKey(m);
  const ev = reviewEvaluation(m);
  const mode = currentMode(m, ev);
  const pack = getChipPack(m, ev);
  const customs = loadCustomPhrases();
  const customHit = customs.find(c => c.id === chipId);
  if (customHit) {
    const cur = currentDraft(m, ev);
    const next = window.RPHubAuditCore.insertPhraseIntoDraftV5
      ? window.RPHubAuditCore.insertPhraseIntoDraftV5(cur, customHit.text, mode, '', currentAppendGroup(m, mode))
      : cur + '；' + customHit.text;
    reviewState.drafts.set(key + '|' + mode, next);
    reviewState.dirty.add(key + '|' + mode);
    syncDraftWidgets(m, ev);
    showPanelToast('已追加常用语');
    return;
  }
  const all = pack.auto.concat(pack.manual, pack.pass);
  const chip = all.find(c => c.id === chipId);
  if (!chip) return;
  // 若用户已手动编辑过文案，则追加插入、绝不覆盖手改内容！
  if (reviewState.dirty.has(key + '|' + mode)) {
    const cur = currentDraft(m, ev);
    const next = window.RPHubAuditCore.insertPhraseIntoDraftV5
      ? window.RPHubAuditCore.insertPhraseIntoDraftV5(cur, chip.text, mode, '', currentAppendGroup(m, mode))
      : cur + '；' + chip.text;
    reviewState.drafts.set(key + '|' + mode, next);
    const st = chipChoice(key);
    st.on.add(chipId); st.off.delete(chipId);
    syncDraftWidgets(m, ev);
    showPanelToast('已追加到文案中（保留手改内容）');
    return;
  }
  const state = chipChoice(key);
  const wasOn = isChipSelected(chip, state);
  if (wasOn) { state.off.add(chipId); state.on.delete(chipId); }
  else { state.on.add(chipId); state.off.delete(chipId); }
  reviewState.drafts.delete(key + '|' + mode);
  syncDraftWidgets(m, ev);
}
const AI_CONFIG_KEY = 'rph-review-ai-config';

const THEMES_KEY = 'rph-review-themes';
const FP_LIB_KEY = 'rph-review-fp-lib';
function loadThemesText() { return _origGetItem(THEMES_KEY) || window.RPHubAuditCore.DEFAULT_THEMES; }
function loadFpLib() { try { const v = JSON.parse(_origGetItem(FP_LIB_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } }
function saveFpLib(lib) { _origSetItem(FP_LIB_KEY, JSON.stringify(lib.slice(-800))); }
// 每打开一张卡就把它的目录指纹（只有标题两字片段）记进本地库，供以后的卡比对。
function rememberFingerprint(m) {
  const name = m.audit?.review?.cardName, fp = m.audit?.review?.fingerprint;
  if (!name || !fp) return;
  const lib = loadFpLib().filter((x) => x.name !== name);
  lib.push({ name, fp, at: new Date().toISOString().slice(0, 10) });
  saveFpLib(lib);
}
function similarCards(m) {
  const core = window.RPHubAuditCore, r = m.audit.review;
  const lib = core.SEED_FINGERPRINTS.concat(loadFpLib());
  const seen = new Set(), uniq = lib.filter((x) => (seen.has(x.name) ? false : seen.add(x.name)));
  return core.compareFingerprint(r.fingerprint, uniq, r.cardName).map((x) => Object.assign(x, { fp: uniq.find((y) => y.name === x.name)?.fp || '' }));
}

function reviewCardKey(m) {
  return (m?.cardId ? String(m.cardId) + '|' : '') + (m?.audit?.cardName || '') + '|' + (m?.rawKB || 0);
}

let _sessionAiApiKey = '';
function loadAiConfig() {
  try {
    const raw = JSON.parse(_origGetItem(AI_CONFIG_KEY) || '{}') || {};
    if (raw.apiKey && !_sessionAiApiKey) {
      _sessionAiApiKey = String(raw.apiKey).trim();
      _origSetItem(AI_CONFIG_KEY, JSON.stringify({ baseUrl: raw.baseUrl || '', model: raw.model || '' }));
    }
    return { baseUrl: raw.baseUrl || '', apiKey: _sessionAiApiKey, model: raw.model || '' };
  } catch (_) { return { baseUrl: '', apiKey: _sessionAiApiKey, model: '' }; }
}

function saveAiConfig(cfg) {
  _sessionAiApiKey = String(cfg.apiKey || '').trim();
  _origSetItem(AI_CONFIG_KEY, JSON.stringify({ baseUrl: String(cfg.baseUrl || '').trim(), model: String(cfg.model || '').trim() }));
}

function aiEndpoint(baseUrl) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/.test(base)) return base;
  return /\/v\d+$/.test(base) ? base + '/chat/completions' : base + '/v1/chat/completions';
}

async function callAi(messages) {
  const cfg = loadAiConfig();
  if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) throw new Error('先在「AI 设置」里填好接口地址、Key 和模型。');
  // 直接用页面原始 fetch：脚本自己的 fetch 钩子会剥掉发往非白名单域名的 Authorization。
  const res = await _rawFetch(aiEndpoint(cfg.baseUrl), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
    body: JSON.stringify({ model: cfg.model, messages, temperature: 0.2 }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error('接口返回 ' + res.status + '：' + text.slice(0, 200));
  let content = '';
  try { content = JSON.parse(text).choices[0].message.content; } catch (_) { throw new Error('接口返回格式不是 OpenAI 兼容：' + text.slice(0, 200)); }
  return content;
}

async function runAiReview(m) {
  const content = await callAi(window.RPHubAuditCore.buildAiReviewMessages(m.rawJson, Object.assign({}, m.audit, { review: Object.assign({}, m.audit.review, { similar: similarCards(m) }) }), loadThemesText()));
  reviewState.ai.set(reviewCardKey(m), window.RPHubAuditCore.parseAiReview(content));
}

// 红色条目分批送 AI，一批一次调用，依次跑；失败或停止时保留已完成的批次，可续跑。
async function runAiTrigger(m) {
  const key = reviewCardKey(m);
  const core = window.RPHubAuditCore;
  const total = core.triggerBatchCount(m.audit);
  let state = reviewState.trigger.get(key);
  if (!state || state.done >= total) {
    state = { byIndex: {}, reviewed: [], summaries: [], done: 0, total };
    reviewState.trigger.set(key, state);
  }
  reviewState.triggerStop.delete(key);
  while (state.done < total) {
    if (reviewState.triggerStop.has(key)) break;
    const batch = core.buildAiTriggerMessages(m.rawJson, m.audit, state.done * core.AI_TRIGGER_BATCH);
    const result = core.parseAiTrigger(await callAi(batch.messages), batch);
    Object.assign(state.byIndex, result.byIndex);
    state.reviewed = state.reviewed.concat(result.reviewed);
    if (result.summary) state.summaries.push(result.summary);
    state.done++;
    if (reviewState.current === m) rerenderReviewCard();
  }
}

function reviewEvaluation(m) {
  const key = reviewCardKey(m);
  const core = window.RPHubAuditCore;
  const meta = getMatrixMetaForCard(m);
  const matrixHits = evaluateCardMatrixHits(m, meta);
  const priorWarnings = getPriorWarningCount(meta, m.cardId);
  return core.evaluateReviewStandards(m.audit.review, {
    kind: reviewState.kind.get(key) || '',
    ai: reviewState.ai.get(key) || null,
    trigger: reviewState.trigger.get(key) || null,
    themes: core.parseThemes(loadThemesText()),
    similar: similarCards(m),
    matrixHits,
    priorWarnings,
  });
}

function reviewStatusView(status) {
  return ({ hit: ['rph-rv-hit', '命中拒绝'], suspect: ['rph-rv-suspect', '需复核'], manual: ['rph-rv-manual', '待判断'], clear: ['rph-rv-clear', '通过'] })[status] || ['rph-rv-manual', status];
}

function renderReviewCard(m) {
  const audit = m.audit;
  if (!audit?.review || !window.RPHubAuditCore?.evaluateReviewStandards) return '';
  ensureReviewCardStyles();
  if (reviewState.current !== m) rememberFingerprint(m);
  reviewState.current = m;
  const key = reviewCardKey(m);
  const ev = reviewEvaluation(m);
  const ai = reviewState.ai.get(key);
  const k = audit.review.kind;
  const inj = audit.review.injection;
  const picked = reviewState.kind.get(key) || '';
  const tone = (ev.decision === 'reject' || ev.decision === 'ban') ? 'rph-rv-hit' : ev.decision === 'manual' ? 'rph-rv-suspect' : 'rph-rv-clear';
  const cardMeta = getMatrixMetaForCard(m);
  const matrixHits = evaluateCardMatrixHits(m, cardMeta);
  const aKey = getAuthorKey(cardMeta);
  const warnLedger = loadWarnLedger();
  const warnCount = aKey ? (warnLedger[aKey]?.count || 0) : 0;
  const warnedThisCard = !!(aKey && warnLedger[aKey]?.history?.some(h => h.cardId === String(m.cardId || '')));
  const std10 = audit.review.compliance?.standard10 || {};
  const extraBadges = [
    std10.triggered ? '<span class="rph-sec-pill bad">标准 10 · 精品严审</span>' : '',
    std10.ntlExemptOnly ? '<span class="rph-sec-pill safe">NTL 主动绿人 · 放行</span>' : '',
    matrixHits.length ? '<span class="rph-sec-pill bad">疑似小号矩阵</span>' : '',
    ev.isRepeatTagOffender ? '<span class="rph-sec-pill bad">重复违规 · 按标准 9 直接封号</span>' : '',
  ].filter(Boolean).join('');
  const net = audit.review.netVolume || {};
  const skel = audit.review.skeleton;
  const skelColors = [['char','人物','#1d4ed8'],['loc','地点','#15803d'],['event','事件','#a16207'],['mech','机制','#c2410c'],['support','辅助','#475569'],['adult','R18','#9f1239']];
  const skelHtml = '<div class="rph-skel-wrap">' +
    '<div class="rph-skel-nums">' +
      '<div>启用总字数<b>' + fmt(audit.stats?.enabledChars ?? m.wCh) + '</b></div>' +
      '<div>常规有效设定<b>' + fmt(audit.review.substantiveChars) + '</b></div>' +
      '<div>去水去死净有效<b>' + fmt(net.netEffectiveChars ?? audit.review.substantiveChars) + '</b></div>' +
    '</div>' +
    (skel ? '<div class="rph-skel-bar">' + skelColors.map(([k2, , col]) => '<span style="width:' + ((skel.shares[k2] || 0) * 100).toFixed(2) + '%;background:' + col + '"></span>').join('') + '</div>' +
      '<div class="rph-skel-legend"><strong>世界书骨架</strong>' + skelColors.map(([k2, lbl, col]) => '<span style="color:' + col + '">' + lbl + ' ' + Math.round((skel.shares[k2] || 0) * 100) + '%</span>').join('') + '</div>' : '') +
  '</div>';
  const ledgerHtml = '<div class="rph-ledger-bar">' +
    '<b>作者警告次数 ' + warnCount + '</b>' +
    '<button type="button" data-rph-review="warn-add"' + (!aKey || warnedThisCard ? ' disabled' : '') + '>记一次隐藏R18/标签警告</button>' +
    '<button type="button" data-rph-review="warn-undo"' + (!warnedThisCard ? ' disabled' : '') + '>撤销本卡警告</button>' +
    '<button type="button" data-rph-review="ledger-export">导出台账</button>' +
    '<button type="button" data-rph-review="ledger-import">导入台账</button>' +
  '</div>';
  const tier = currentTier(m, ev);
  const appGrp = currentAppendGroup(m, tier);
  const tierTab = (v, lbl) => '<button type="button" data-rph-review="tier:' + v + '" class="' + (tier === v ? 'is-on' : '') + '">' + lbl + '</button>';
  const evidenceText = window.RPHubAuditCore.buildInternalEvidenceReportV5
    ? window.RPHubAuditCore.buildInternalEvidenceReportV5(audit, { ...cardMeta, matrixHits, priorWarnings: getPriorWarningCount(cardMeta, m.cardId), isRepeatTagOffender: ev.isRepeatTagOffender })
    : '';
  const evidenceHtml = evidenceText ? '<div class="rph-evidence-box"><div style="display:flex;justify-content:space-between;align-items:center"><strong style="color:#b91c1c">对内管理群风险证据单</strong><button type="button" data-rph-review="copy-evidence">复制证据单</button></div><textarea readonly rows="5">' + esc(evidenceText) + '</textarea></div>' : '';
  const score = (v) => v == null ? '—' : v + '/5';
  const grpTag = (k && (k.adultShare || 0) >= 0.05) ? [`R18 ${Math.round(k.adultShare * 100)}%`] : [];
  const tags = grpTag.concat(audit.review.featureTags, ai ? ai.tags : []);
  const { pack: chipPack, selected: selChips } = getSelectedChips(m, ev, currentMode(m, ev));
  const selChipIds = new Set(selChips.map(c => c.id));
  const picked_ = new Set(window.RPHubAuditCore.rejectionReasonIds(ev, reasonChoice(key)));
  function highlightEvWord(excerpt, word) {
    const safeText = esc(String(excerpt || ''));
    if (!word) return safeText;
    const safeWord = esc(String(word));
    if (!safeWord) return safeText;
    return safeText.split(safeWord).join(`<mark class="rph-ev-mark">${safeWord}</mark>`);
  }
  function renderStdEvidences(item) {
    const evs = Array.isArray(item.evidences) ? item.evidences : [];
    if (!evs.length) return '';
    const rows = evs.map((ev) => {
      const btn = (typeof ev.entryIndex === 'number' && ev.entryIndex >= 0)
        ? `<button type="button" class="rph-jump-btn" data-rph-jump="${ev.entryIndex}">定位</button>`
        : ev.anchor
        ? `<button type="button" class="rph-jump-btn" data-rph-nav="${esc(ev.anchor)}">定位</button>`
        : '';
      const ex = ev.excerpt ? `<div class="rph-std-ev-ex">${highlightEvWord(ev.excerpt, ev.word)}</div>` : '';
      return `<div class="rph-std-ev-row">${btn}<span class="rph-std-ev-body"><em class="rph-std-ev-tag">${esc(ev.tag || '线索')}</em><b>${esc(ev.title || '')}</b>${ex}</span></div>`;
    }).join('');
    const openAttr = item.status === 'hit' ? ' open' : '';
    return `<details class="rph-std-ev"${openAttr}><summary>查看具体位置与摘录（${evs.length} 处）</summary><div class="rph-std-ev-list">${rows}</div></details>`;
  }
  const items = ev.items.map((i) => {
    const [cls, label] = reviewStatusView(i.status);
    const id = String(i.id);
    const related = chipPack.auto.filter(c => (c.stdIds || []).includes(id));
    const isChecked = related.length ? related.some(c => selChipIds.has(c.id)) : picked_.has(id);
    const pick = i.status === 'clear' ? '' : `<label class="rph-rv-pick"><input type="checkbox" data-rph-reason="${esc(id)}" ${isChecked ? 'checked' : ''}>写入拒审</label>`;
    return `<li class="${cls}"><b>${esc(id)}</b><span><strong>${esc(i.label)} · ${esc(label)}</strong>${esc(i.detail)}</span>${pick}${renderStdEvidences(i)}</li>`;
  }).join('');
  const cfg = loadAiConfig();
  const busy = reviewState.aiBusy.has(key);
  const aiErr = reviewState.aiError.get(key);
  const aiBlock = ai ? `
      <div class="rph-rv-ai">
        ${ai.highlights.length ? `<div><em>卖点</em><ul>${ai.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>` : ''}
        <div><em>肉卡判断</em>${ai.isMeat == null ? '—' : ai.isMeat ? '是' : '否'}　${esc(ai.meatReason)}</div>
        <div><em>新颖度 ${score(ai.novelty)}</em>${esc(ai.noveltyReason)}</div>
        <div><em>完善度 ${score(ai.completeness)}</em>${esc(ai.completenessReason)}</div>
        <div><em>去 R18 后</em>${esc(ai.strippedSummary)}</div>
        ${ai.flaws.length ? `<div><em>瑕疵</em><ul>${ai.flaws.map((h) => `<li>${esc(h)}</li>`).join('')}</ul></div>` : ''}
        ${ai.suggestedRule ? `<div><em>AI 建议标准</em>${esc(ai.suggestedRule)}</div>` : ''}
      </div>` : '';
  return `<section class="rph-rv" aria-label="审核标准对照">
    <div class="rph-rv-head ${tone}">
      <div><small>审核标准对照 · v${esc(audit.coreVersion)} · 构建 ${esc(window.RPHubAuditCore.BUILD || '')}</small><strong>${esc(ev.decisionLabel)}</strong></div>
      <div class="rph-rv-scores">
        <span><b>${fmt(ev.scores.structure)}</b>必须修改</span>
        <span><b>${ev.scores.volume >= 100 ? '达标' : ev.scores.volume + '%'}</b>字数线</span>
        ${ev.meatPath && !ev.score.hidden ? `<span><b>${ev.score.total == null ? '待AI' : ev.score.total}</b>肉卡总分</span>` : ev.meatPath ? '' : `<span><b>${score(ev.scores.novelty)}</b>新颖度</span><span><b>${score(ev.scores.completeness)}</b>完善度</span>`}
      </div>
    </div>
    ${extraBadges ? `<div class="rph-rv-tags">${extraBadges}</div>` : ''}
    <div class="rph-rv-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
    ${skelHtml}
    ${evidenceHtml}
    ${aiErr ? `<div class="rph-rv-err">${esc(aiErr)}</div>` : ''}
    ${aiBlock}
    <ul class="rph-rv-items" id="rph-std-anchor">${items}</ul>
    ${renderDeepLogicPanel(m)}
    ${renderMeatPanel(m, ev, ai)}
    ${renderUnreachableList(m)}
    <div class="rph-rv-inj"><small>单轮注入：常驻 ${fmt(inj.constantChars)} · 开场白触发 ${fmt(inj.openingEntries)} 条 → 首轮 ${fmt(inj.openingChars)} · 最坏一句「${esc(inj.worstProbe.text || '开场')}」${fmt(inj.worstProbe.chars)} · 最坏一词「${esc(inj.worstKey.key || '—')}」再拉进 ${fmt(inj.worstKey.ownEntries || 0)} 条 → ${fmt(inj.worstKey.chars)} 字${inj.worstKey.titles.length ? '（' + esc(inj.worstKey.titles.join('、')) + '…）' : ''}${inj.regexEntriesSkipped ? ' · 正则键条目 ' + inj.regexEntriesSkipped + ' 条未计入最坏一词' : ''}</small></div>
    <details class="rph-rv-tools">
      <summary>⚙️ 辅助工具 · AI 复核 / 警告台账（本作者 ${warnCount} 次）/ 题材结构库</summary>
      <div class="rph-rv-actions">
        <button type="button" data-rph-review="ai-run" ${busy ? 'disabled' : ''}>${busy ? 'AI 提取中…' : ai ? '重新 AI 提取' : 'AI 提取特点并评分'}</button>
        <button type="button" data-rph-review="copy-prompt">复制提示词</button>
        <details class="rph-rv-cfg"><summary>题材清单 · 结构库（${fmt(loadFpLib().length)} 张 + 种子 ${fmt(window.RPHubAuditCore.SEED_FINGERPRINTS.length)} 张）</summary>
          <label>常见题材清单（一行一组：组名：词|词）<textarea data-rph-themes rows="7">${esc(loadThemesText())}</textarea></label>
          <button type="button" data-rph-review="themes-save">保存题材</button><button type="button" data-rph-review="themes-reset">恢复默认</button>
          <div class="rph-rv-libbar"><button type="button" data-rph-review="lib-export">导出结构库</button><button type="button" data-rph-review="lib-import">导入结构库</button><button type="button" data-rph-review="lib-clear">清空本地结构库</button></div>
          <small>结构库只存每张卡目录标题的两字片段，不存正文。每打开一张卡自动记一次。</small>
        </details>
        <details class="rph-rv-cfg"><summary>AI 设置</summary>
          <label>接口地址<input data-rph-ai="baseUrl" value="${esc(cfg.baseUrl)}" placeholder="https://api.deepseek.com"></label>
          <label>API Key<input data-rph-ai="apiKey" type="password" value="${esc(cfg.apiKey)}" placeholder="sk-..."></label>
          <label>模型<input data-rph-ai="model" value="${esc(cfg.model)}" placeholder="deepseek-chat"></label>
          <button type="button" data-rph-review="ai-save">保存</button><small>OpenAI 兼容接口；Key 只存在当前标签页内存。</small>
        </details>
      </div>
      ${ledgerHtml}
    </details>
  </section>`;
}

const TRIGGER_VERDICT = { dead: ['rph-tv-dead', '真触发不到'], narrative: ['rph-tv-ok', 'AI 叙述会写出'], player: ['rph-tv-ok', '玩家会打出'], fine: ['rph-tv-ok', '其实能触发'] };

function renderUnreachableList(m) {
  const reach = m.audit.review.reach;
  if (!reach || !reach.redEntries.length) return '';
  const key = reviewCardKey(m);
  const trig = reviewState.trigger.get(key);
  const busy = reviewState.aiBusy.has(key + '#trigger');
  const total = window.RPHubAuditCore.triggerBatchCount(m.audit);
  const size = window.RPHubAuditCore.AI_TRIGGER_BATCH;
  const done = trig ? trig.done : 0;
  const left = reach.red - Math.min(reach.red, done * size);
  const rows = reach.redEntries.slice(0, 300).map((e) => {
    const v = trig?.byIndex[e.index];
    const [cls, label] = v ? TRIGGER_VERDICT[v.verdict] : ['', ''];
    const ai = v ? `<em class="${cls}">${label}</em><i>${esc(v.reason)}${v.suggestKeys.length ? '　建议补：' + v.suggestKeys.map((k) => '「' + esc(k) + '」').join('') : ''}</i>` : '';
    return `<li><button type="button" class="rph-audit-jump" data-rph-jump="${e.index}">定位</button><b>${esc(e.title)}</b><small>${fmt(e.chars)} 字</small><span>${e.keys.map((k) => esc(k)).join(' / ')}</span>${ai}</li>`;
  }).join('');
  const counts = trig ? Object.values(trig.byIndex).reduce((o, e) => { o[e.verdict] = (o[e.verdict] || 0) + 1; return o; }, {}) : null;
  let mainBtn;
  if (busy) mainBtn = `<button type="button" disabled>AI 复核中 · 第 ${Math.min(done + 1, total)}/${total} 批…</button><button type="button" data-rph-review="ai-trigger-stop">停止</button>`;
  else if (trig && done < total) mainBtn = `<button type="button" data-rph-review="ai-trigger">继续复核剩余 ${fmt(left)} 条（${total - done} 批）</button>`;
  else if (trig) mainBtn = `<button type="button" data-rph-review="ai-trigger">重新复核全部（${total} 批）</button>`;
  else mainBtn = `<button type="button" data-rph-review="ai-trigger">AI 复核全部 ${fmt(reach.red)} 条（分 ${total} 批，调用 AI ${total} 次）</button>`;
  return `<details class="rph-rv-dead" ${trig ? 'open' : ''}><summary>触发不到的条目 · ${fmt(reach.red)} 条${reach.red > 300 ? '（列前 300 条）' : ''}</summary>
    <p>每个关键词都没在开场、卡面、其他条目、状态栏模板、UI 里出现过。叙事短语类关键词（如「压低嗓音」）可能靠 AI 自己写出来，名字、规则类基本触发不到。每批 ${size} 条。</p>
    <div class="rph-rv-actions">${mainBtn}<button type="button" data-rph-review="copy-trigger-prompt">复制第 1 批提示词</button></div>
    ${trig ? `<div class="rph-rv-tsum">已复核 ${done}/${total} 批 · 真触发不到 ${counts.dead || 0} · AI 叙述会写出 ${counts.narrative || 0} · 玩家会打出 ${counts.player || 0} · 其实能触发 ${counts.fine || 0}${trig.summaries.length ? '<br>' + trig.summaries.map(esc).join('<br>') : ''}</div>` : ''}
    <ul>${rows}</ul></details>`;
}

function renderDeepLogicPanel(m) {
  const dl = m?.audit?.deepLogic || m?.audit?.review?.deepLogic;
  if (!dl) return '';
  const bfs = dl.bfs || {};
  const tc = dl.twoCharFlood || {};
  const asm = dl.assembly || {};
  const rx = dl.regexPipeline || {};
  const nested = rx.nestedTags || {};
  const totalIslands = (bfs.closedIslands?.length || 0) + (bfs.collapsedIslands?.length || 0);
  const warns = [];
  if (bfs.closedIslands?.length) warns.push(`闭环孤岛 ${bfs.closedIslands.length} 条(${fmt(bfs.closedIslandChars || 0)}字)：${bfs.closedIslands.slice(0, 4).map(x => `《${x.title}》`).join('、')}`);
  if (bfs.collapsedIslands?.length) warns.push(`假入口坍塌孤岛 ${bfs.collapsedIslands.length} 条(${fmt(bfs.collapsedIslandChars || 0)}字)：${bfs.collapsedIslands.slice(0, 4).map(x => `《${x.title}》`).join('、')}`);
  if (tc.level && tc.level !== 'ok') warns.push(`二字键 ${tc.twoCharKeys}/${tc.totalKeys} (${(tc.twoCharKeyShare * 100).toFixed(1)}%) · 纯二字条目 ${tc.pureTwoCharEntries}/${tc.keyedEntries}`);
  if (asm.plusPseudoKeys?.length) warns.push(`伪+拼接键 ${asm.plusPseudoKeys.length} 条`);
  if (asm.templateVarKeys?.length) warns.push(`模板变量键 ${asm.templateVarKeys.length} 条`);
  if (asm.metaTermDeadKeys?.length) warns.push(`元术语死键 ${asm.metaTermDeadKeys.length} 条`);
  if (asm.duplicateGroups?.length) warns.push(`多批次重复条目 ${asm.duplicateGroups.length} 组`);
  if (nested.count > 0) warns.push(`正则破坏嵌套 HTML 标签 ${nested.count} 处`);
  if (!rx.finalStyleOk || !rx.finalScriptOk) warns.push(`正则实跑终态：样式=${rx.finalStyleOk ? '完整' : '损毁'} / 脚本=${rx.finalScriptOk ? '完整' : '损毁'}`);
  return `<div class="rph-rv-inj"><small><b>8. 深层逻辑与正则实跑</b>：L1=${fmt(bfs.L1 || 0)} · L2=${fmt(bfs.L2 || 0)} · L3+=${fmt(bfs.L3p || 0)} · 零来源=${fmt(bfs.zeroInDead?.length || 0)} · 孤岛=${fmt(totalIslands)} · 咽喉=${fmt(dl.bridges?.length || 0)} · 串台=${fmt(dl.crossTalk?.length || 0)} · 二字键=${(tc.twoCharKeyShare * 100 || 0).toFixed(1)}% · 伪+键=${fmt(asm.plusPseudoKeys?.length || 0)} · 重复=${fmt(asm.duplicateGroups?.length || 0)} · 嵌套HTML破=${fmt(nested.count || 0)} · 样式=${rx.finalStyleOk ? '完整' : '损毁'} · 脚本=${rx.finalScriptOk ? '完整' : '损毁'}${warns.length ? `<br><span style="color:#b91c1c">告警：${esc(warns.join('；'))}</span>` : ''}</small></div>`;
}

// 肉卡面板：结构相近的卡、AI 的单人判定依据、打分明细。
function renderMeatPanel(m, ev, ai) {
  const sim = similarCards(m);
  const simHtml = sim.length ? `<div class="rph-rv-sim"><strong>目录结构相近</strong>${sim.map((x) => {
    const shared = window.RPHubAuditCore.sharedTitles(m.rawJson, x.fp);
    return `<div>《${esc(x.name)}》<b>${Math.round(x.sim * 100)}%</b>${shared.length ? `<small>相同结构的条目：${shared.slice(0, 8).map(esc).join('、')}</small>` : ''}</div>`;
  }).join('')}<small>流水线卡之间一般 13%～23%，其他卡 ≤7%；≥12% 标出。</small></div>` : '';
  const structHtml = ai && ai.heroineCount !== null ? `<div class="rph-rv-meat"><strong>AI 单人肉卡判定</strong>
    <div><em>女主</em>${ai.heroineCount} 人：${esc(ai.heroines.join('、') || '—')}</div>
    <div><em>核心玩法</em>${esc({ relationship: '围绕亲密关系', story: '独立主线', game: '独立游戏系统', other: '其他' }[ai.coreLoop] || '—')}　${esc(ai.coreLoopReason)}</div>
    <div><em>撞题材</em>${esc(ai.themesHit.join('、') || '无')}</div>
    <div><em>机制</em>${ai.mechanics.length ? ai.mechanics.map((x) => `<span class="${x.independent ? 'rph-mech-yes' : 'rph-mech-no'}">${esc(x.name)}${x.independent ? '·独立' : ''}</span>`).join('') : '无'}</div></div>` : '';
  const sc = ev.score;
  const scoreHtml = sc ? `<div class="rph-rv-score"><strong>肉卡打分${sc.hidden ? '明细（已按标准 4 拒绝，不给总分）' : sc.total == null ? '（新颖度、完善度待 AI）' : ' · ' + sc.total + '/100'}</strong>
    <span>非 R18 支撑 <b>${sc.support}</b>/30</span><span>完善度 <b>${sc.completeness ?? '—'}</b>/25</span><span>新颖度 <b>${sc.novelty ?? '—'}</b>/25</span><span>结构 <b>${sc.structure}</b>/20</span>
    <small>分数只用来说明差在哪，结论以上面各项为准。撞常见题材又没有独立机制时，新颖度最多 10 分。</small></div>` : '';
  return simHtml + structHtml + scoreHtml;
}

function rerenderReviewCard() {
  const el = document.querySelector('.rph-rv');
  if (el && reviewState.current) {
    el.outerHTML = renderReviewCard(reviewState.current);
    updateDockBar();
    const pop = document.getElementById('rph-dock-pop');
    if (pop && !pop.hidden) renderDockPopover();
  }
}

async function copyText(text, button) {
  try { await navigator.clipboard.writeText(text); }
  catch (_) { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  if (button) { const old = button.textContent; button.textContent = '已复制'; setTimeout(() => { button.textContent = old; }, 1200); }
}

async function handleReviewAction(action, button) {
  const m = reviewState.current;
  if (!m) return;
  const key = reviewCardKey(m);
  if (action.startsWith('kind:')) {
    const v = action.slice(5);
    if (v) reviewState.kind.set(key, v); else reviewState.kind.delete(key);
    rerenderReviewCard();
  } else if (action.startsWith('tier:')) {
    const t = action.slice(5);
    if (/^[ABCD]$/.test(t)) reviewState.tier.set(key, t);
    rerenderReviewCard();
  } else if (action === 'compress-draft') {
    const ev = reviewEvaluation(m);
    const mode = currentMode(m, ev);
    const compressed = buildDraftForMode(m, ev, mode, mode === 'pass' ? 260 : 350);
    reviewState.drafts.set(key + '|' + mode, compressed);
    reviewState.dirty.delete(key + '|' + mode);
    syncDraftWidgets(m, ev);
    showPanelToast('已智能压缩并保留末尾群号');
  } else if (action === 'reset-draft') {
    const ev = reviewEvaluation(m);
    const mode = currentMode(m, ev);
    reviewState.chips.delete(key);
    reviewState.reasons.delete(key);
    reviewState.drafts.delete(key + '|' + mode);
    reviewState.dirty.delete(key + '|' + mode);
    reviewState.groupOpt.delete(key + '|' + mode);
    syncDraftWidgets(m, ev);
    showPanelToast('已重置为默认文案');
  } else if (action === 'fill-reason') {
    await fillReviewDialog(m, button);
  } else if (action === 'copy-evidence') {
    copyText(document.querySelector('.rph-evidence-box textarea')?.value || '', button);
  } else if (action === 'warn-add' || action === 'warn-undo') {
    toggleCardWarning(m, action === 'warn-undo');
    rerenderReviewCard();
  } else if (action === 'ledger-export') {
    exportWarnLedger();
  } else if (action === 'ledger-import') {
    importWarnLedger();
  } else if (action === 'ai-save') {
    const cfg = {};
    document.querySelectorAll('.rph-rv [data-rph-ai]').forEach((input) => { cfg[input.dataset.rphAi] = input.value.trim(); });
    saveAiConfig(cfg);
    button.textContent = '已保存';
  } else if (action === 'copy-prompt') {
    const msgs = window.RPHubAuditCore.buildAiReviewMessages(m.rawJson, Object.assign({}, m.audit, { review: Object.assign({}, m.audit.review, { similar: similarCards(m) }) }), loadThemesText());
    copyText(msgs.map((x) => x.content).join('\n\n'), button);
  } else if (action === 'copy-draft') {
    copyText(document.querySelector('.rph-rv-draft textarea')?.value || '', button);
  } else if (action === 'themes-save') {
    const v = document.querySelector('.rph-rv [data-rph-themes]')?.value || '';
    if (!window.RPHubAuditCore.parseThemes(v).length) { button.textContent = '格式不对，没保存'; return; }
    _origSetItem(THEMES_KEY, v.trim());
    rerenderReviewCard();
  } else if (action === 'themes-reset') {
    _origRemoveItem(THEMES_KEY);
    rerenderReviewCard();
  } else if (action === 'lib-export') {
    copyText(JSON.stringify(loadFpLib()), button);
  } else if (action === 'lib-import') {
    const text = prompt('粘贴导出的结构库 JSON：');
    if (!text) return;
    try {
      const add = JSON.parse(text);
      if (!Array.isArray(add)) throw new Error('不是数组');
      const lib = loadFpLib(), names = new Set(lib.map((x) => x.name));
      add.filter((x) => x && x.name && typeof x.fp === 'string' && !names.has(x.name)).forEach((x) => lib.push({ name: x.name, fp: x.fp, at: x.at || '' }));
      saveFpLib(lib);
      rerenderReviewCard();
    } catch (error) { alert('导入失败：' + error.message); }
  } else if (action === 'lib-clear') {
    if (!confirm('清空本地结构库？种子指纹不受影响。')) return;
    saveFpLib([]);
    rerenderReviewCard();
  } else if (action === 'copy-trigger-prompt') {
    copyText(window.RPHubAuditCore.buildAiTriggerMessages(m.rawJson, m.audit).messages.map((x) => x.content).join('\n\n'), button);
  } else if (action === 'ai-trigger-stop') {
    reviewState.triggerStop.add(key);
    button.textContent = '本批完成后停止';
  } else if (action === 'ai-trigger') {
    const busyKey = key + '#trigger';
    reviewState.aiBusy.add(busyKey); reviewState.aiError.delete(key); rerenderReviewCard();
    try { await runAiTrigger(m); }
    catch (error) { reviewState.aiError.set(key, 'AI 复核触发失败：' + (error?.message || error) + (error instanceof TypeError ? '（多半是接口不允许浏览器跨域访问，可用「复制复核提示词」手动问）' : '')); }
    reviewState.aiBusy.delete(busyKey);
    if (reviewState.current === m) rerenderReviewCard();
  } else if (action === 'ai-run') {
    reviewState.aiBusy.add(key); reviewState.aiError.delete(key); rerenderReviewCard();
    try { await runAiReview(m); }
    catch (error) { reviewState.aiError.set(key, 'AI 提取失败：' + (error?.message || error) + (error instanceof TypeError ? '（多半是接口不允许浏览器跨域访问，换一个支持 CORS 的接口，或用「复制提示词」手动问）' : '')); }
    reviewState.aiBusy.delete(key);
    if (reviewState.current === m) rerenderReviewCard();
  }
}

function ensureReviewCardStyles() {
  if (document.getElementById('rph-review-card-styles')) return;
  const style = document.createElement('style');
  style.id = 'rph-review-card-styles';
  style.textContent = `
    .rph-rv { padding:16px;background:#fff;border-bottom:1px solid #e2e8f0;font-size:12px;color:#334155; }
    .rph-rv-head { display:flex;justify-content:space-between;gap:10px;align-items:center;padding:11px 12px;border-radius:10px;border-left:4px solid #64748b;background:#f8fafc; }
    .rph-rv-head small { display:block;color:#64748b;font-size:10px; }
    .rph-rv-head > div > strong { font-size:16px; }
    .rph-rv-head.rph-rv-hit { border-left-color:#dc2626;background:#fef2f2; } .rph-rv-head.rph-rv-hit > div > strong { color:#b91c1c; }
    .rph-rv-head.rph-rv-suspect { border-left-color:#d97706;background:#fffbeb; } .rph-rv-head.rph-rv-suspect > div > strong { color:#a16207; }
    .rph-rv-head.rph-rv-clear { border-left-color:#16a34a;background:#f0fdf4; } .rph-rv-head.rph-rv-clear > div > strong { color:#15803d; }
    .rph-rv-scores { display:flex;gap:10px; }
    .rph-rv-scores span { display:flex;flex-direction:column;align-items:center;color:#64748b;font-size:10px; }
    .rph-rv-scores b { color:#0f172a;font-size:14px;font-variant-numeric:tabular-nums; }
    .rph-rv-tags { display:flex;flex-wrap:wrap;gap:4px;margin:9px 0; }
    .rph-rv-tags span { background:#eef2ff;color:#3730a3;padding:2px 7px;border-radius:999px;font-size:10px; }
    .rph-rv-kind { display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-bottom:8px; }
    .rph-rv-kind small { flex-basis:100%;color:#64748b;font-size:10px; }
    .rph-rv button { border:1px solid #cbd5e1;background:#fff;color:#334155;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer; }
    .rph-rv button.is-on { background:#1e293b;color:#fff;border-color:#1e293b; }
    .rph-rv button:disabled { opacity:.6;cursor:wait; }
    .rph-rv-items { list-style:none;margin:0;padding:0;border:1px solid #e2e8f0;border-radius:9px;overflow:hidden; }
    .rph-rv-items li { display:flex;flex-wrap:wrap;gap:6px 9px;padding:8px 10px;border-top:1px solid #e2e8f0;line-height:1.6; }
    .rph-std-ev { flex:0 0 calc(100% - 47px);max-width:calc(100% - 47px);min-width:0;margin:2px 0 0 47px;font-size:11px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:7px;padding:5px 8px;box-sizing:border-box; }
    .rph-std-ev > summary { cursor:pointer;color:#1e40af;font-weight:700;user-select:none; }
    .rph-std-ev-list { margin-top:5px;display:flex;flex-direction:column;gap:5px;max-height:240px;overflow-y:auto; }
    .rph-std-ev-row { display:flex;align-items:flex-start;gap:6px;padding:4px 6px;background:#fff;border:1px solid #e2e8f0;border-radius:6px;min-width:0; }
    .rph-std-ev-row .rph-jump-btn { flex:0 0 auto;margin-top:1px; }
    .rph-std-ev-body { flex:1;min-width:0;overflow-wrap:anywhere;word-break:break-word;line-height:1.5; }
    .rph-std-ev-tag { font-style:normal;display:inline-block;padding:0 5px;margin-right:5px;border-radius:4px;background:#fee2e2;color:#991b1b;font-size:10px;font-weight:700; }
    .rph-rv-suspect .rph-std-ev-tag { background:#fef3c7;color:#92400e; }
    .rph-std-ev-body b { color:#0f172a;font-size:11px;overflow-wrap:anywhere;word-break:break-all; }
    .rph-std-ev-ex { color:#475569;font-size:11px;margin-top:2px;overflow-wrap:anywhere;word-break:break-word; }
    .rph-ev-mark { background:#fef08a;color:#991b1b;padding:0 2px;border-radius:2px;font-weight:700; }
    .rph-rv-items li:first-child { border-top:0; }
    .rph-rv-items li > b { flex:0 0 38px;text-align:center;border-radius:5px;padding:1px 0;height:fit-content;font-size:10px; }
    .rph-rv-items li strong { display:block;font-size:12px; }
    .rph-rv-items li.rph-rv-hit > b { background:#fee2e2;color:#b91c1c; }
    .rph-rv-items li.rph-rv-suspect > b { background:#fef3c7;color:#a16207; }
    .rph-rv-items li.rph-rv-manual > b { background:#e0e7ff;color:#3730a3; }
    .rph-rv-items li.rph-rv-clear > b { background:#dcfce7;color:#15803d; }
    .rph-rv-inj { margin:7px 0;color:#64748b;line-height:1.6; }
    .rph-rv-actions { display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start; }
    .rph-rv-cfg { flex-basis:100%; }
    .rph-rv-cfg summary { cursor:pointer;color:#475569; }
    .rph-rv-cfg label { display:block;margin:5px 0;color:#475569; }
    .rph-rv-cfg input { display:block;width:100%;box-sizing:border-box;margin-top:2px;padding:4px 6px;border:1px solid #cbd5e1;border-radius:5px;font-size:11px; }
    .rph-rv-cfg small { margin-left:6px;color:#64748b; }
    .rph-rv-err { margin-top:8px;padding:7px 9px;background:#fef2f2;color:#b91c1c;border-radius:6px; }
    .rph-rv-ai { margin-top:9px;padding:9px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:9px;line-height:1.65; }
    .rph-rv-ai > div + div { margin-top:4px; }
    .rph-rv-ai em { font-style:normal;font-weight:700;color:#0f172a;margin-right:6px; }
    .rph-rv-ai ul { margin:2px 0 0;padding-left:18px; }
    .rph-rv-draft { margin-top:10px; }
    .rph-rv-draft > div { display:flex;justify-content:space-between;align-items:center;margin-bottom:4px; }
    .rph-rv-draft textarea { width:100%;box-sizing:border-box;font-size:11px;line-height:1.6;padding:7px;border:1px solid #cbd5e1;border-radius:6px;resize:vertical; }
    .rph-rv-draft small { color:#64748b; }
    .rph-rv-items li > span { flex:1; }
    .rph-rv-sim,.rph-rv-meat,.rph-rv-score { margin-top:8px;padding:8px 10px;border:1px solid #e2e8f0;border-radius:9px;background:#f8fafc;line-height:1.65; }
    .rph-rv-sim > strong,.rph-rv-meat > strong,.rph-rv-score > strong { display:block;color:#0f172a;margin-bottom:3px; }
    .rph-rv-sim > div b { color:#b45309;margin-left:4px; }
    .rph-rv-sim small,.rph-rv-score small { display:block;color:#64748b; }
    .rph-rv-meat em { font-style:normal;font-weight:700;margin-right:6px; }
    .rph-mech-yes,.rph-mech-no { display:inline-block;margin:0 4px 2px 0;padding:0 6px;border-radius:4px;font-size:10px; }
    .rph-mech-yes { background:#dcfce7;color:#166534; } .rph-mech-no { background:#f1f5f9;color:#475569; }
    .rph-rv-score span { display:inline-block;margin-right:10px; }
    .rph-rv-score span b { color:#0f172a; }
    .rph-rv-cfg textarea { display:block;width:100%;box-sizing:border-box;margin-top:2px;font-size:11px;line-height:1.5;padding:5px;border:1px solid #cbd5e1;border-radius:5px; }
    .rph-rv-libbar { margin:6px 0 2px;display:flex;gap:5px;flex-wrap:wrap; }
    .rph-rv-dead { margin-top:8px;border:1px solid #fecaca;border-radius:9px;padding:7px 10px;background:#fff; }
    .rph-rv-dead summary { cursor:pointer;color:#b91c1c;font-weight:700; }
    .rph-rv-dead p { margin:6px 0;color:#64748b;line-height:1.6; }
    .rph-rv-dead ul { list-style:none;margin:0;padding:0;max-height:280px;overflow:auto; }
    .rph-rv-dead li { display:flex;flex-wrap:wrap;gap:3px 6px;align-items:baseline;padding:5px 0;border-top:1px solid #f1f5f9; }
    .rph-rv-dead li b { flex:1;color:#334155; }
    .rph-rv-dead li span { flex-basis:100%;padding-left:44px;color:#991b1b;overflow-wrap:anywhere; }
    .rph-rv-dead li small { color:#94a3b8;white-space:nowrap; }
    .rph-rv-dead li em { font-style:normal;font-size:10px;font-weight:700;padding:0 5px;border-radius:4px;margin-left:44px; }
    .rph-rv-dead li i { flex:1;font-style:normal;color:#475569; }
    .rph-tv-dead { background:#fee2e2;color:#991b1b; }
    .rph-tv-ok { background:#dcfce7;color:#166534; }
    .rph-rv-dead .rph-rv-actions { margin:6px 0; }
    .rph-rv-tsum { margin:4px 0 6px;padding:6px 8px;background:#f8fafc;border-radius:6px;color:#334155;line-height:1.6; }
    .rph-entry-reach { display:inline-block;margin-right:5px;padding:0 5px;border-radius:4px;font-size:10px;font-weight:700;vertical-align:1px; }
    .rph-entry-reach.rph-reach-green { background:#dcfce7;color:#166534; }
    .rph-entry-reach.rph-reach-yellow { background:#fef3c7;color:#92400e; }
    .rph-entry-reach.rph-reach-red { background:#fee2e2;color:#991b1b; }
    .rph-rx-split { margin:0 0 8px;padding:8px 10px;border:1px solid #fecaca;border-left:3px solid #dc2626;border-radius:6px;background:#fef2f2;color:#7f1d1d;font-size:11px;line-height:1.7;overflow-wrap:anywhere; }
    .rph-rx-split b { display:block;color:#b91c1c; }
    .rph-rx-split code { background:#fff;border:1px solid #fecaca;border-radius:3px;padding:0 3px;font-size:10px; }
    .rph-rx-split small { color:#991b1b; }
    .rph-rx-literal-tag { display:inline-block;margin-left:4px;padding:0 5px;border-radius:4px;background:#f1f5f9;color:#475569;font-size:10px; }
    .rph-rx-literal-note { display:block;margin-top:4px;color:#64748b;font-size:10px;line-height:1.5; }
    .rph-rv-pick { flex:0 0 auto;align-self:flex-start;display:flex;gap:3px;align-items:center;color:#475569;font-size:10px;white-space:nowrap;cursor:pointer; }
  `;
  document.head.appendChild(style);
}

  // Read-only display in a separate document. Card CSS, HTML and Markdown never
  // enter the review page's DOM as executable markup.
  const previewMarkdown = (() => {
    const module = { exports: {} }, exports = module.exports;
    /*
Copyright (c) 2018+, MarkedJS (https://github.com/markedjs/)
Copyright (c) 2011-2018, Christopher Jeffrey (https://github.com/chjj/)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
/**
 * marked v15.0.12 - a markdown parser
 * Copyright (c) 2011-2025, Christopher Jeffrey. (MIT Licensed)
 * https://github.com/markedjs/marked
 */

/**
 * DO NOT EDIT THIS FILE
 * The code in this file is generated from files in ./src/
 */
(function(g,f){if(typeof exports=="object"&&typeof module<"u"){module.exports=f()}else if("function"==typeof define && define.amd){define("marked",f)}else {g["marked"]=f()}}(typeof globalThis < "u" ? globalThis : typeof self < "u" ? self : this,function(){var exports={};var __exports=exports;var module={exports};
"use strict";var H=Object.defineProperty;var be=Object.getOwnPropertyDescriptor;var Te=Object.getOwnPropertyNames;var we=Object.prototype.hasOwnProperty;var ye=(l,e)=>{for(var t in e)H(l,t,{get:e[t],enumerable:!0})},Re=(l,e,t,n)=>{if(e&&typeof e=="object"||typeof e=="function")for(let s of Te(e))!we.call(l,s)&&s!==t&&H(l,s,{get:()=>e[s],enumerable:!(n=be(e,s))||n.enumerable});return l};var Se=l=>Re(H({},"__esModule",{value:!0}),l);var kt={};ye(kt,{Hooks:()=>L,Lexer:()=>x,Marked:()=>E,Parser:()=>b,Renderer:()=>$,TextRenderer:()=>_,Tokenizer:()=>S,defaults:()=>w,getDefaults:()=>z,lexer:()=>ht,marked:()=>k,options:()=>it,parse:()=>pt,parseInline:()=>ct,parser:()=>ut,setOptions:()=>ot,use:()=>lt,walkTokens:()=>at});module.exports=Se(kt);function z(){return{async:!1,breaks:!1,extensions:null,gfm:!0,hooks:null,pedantic:!1,renderer:null,silent:!1,tokenizer:null,walkTokens:null}}var w=z();function N(l){w=l}var I={exec:()=>null};function h(l,e=""){let t=typeof l=="string"?l:l.source,n={replace:(s,i)=>{let r=typeof i=="string"?i:i.source;return r=r.replace(m.caret,"$1"),t=t.replace(s,r),n},getRegex:()=>new RegExp(t,e)};return n}var m={codeRemoveIndent:/^(?: {1,4}| {0,3}\t)/gm,outputLinkReplace:/\\([\[\]])/g,indentCodeCompensation:/^(\s+)(?:```)/,beginningSpace:/^\s+/,endingHash:/#$/,startingSpaceChar:/^ /,endingSpaceChar:/ $/,nonSpaceChar:/[^ ]/,newLineCharGlobal:/\n/g,tabCharGlobal:/\t/g,multipleSpaceGlobal:/\s+/g,blankLine:/^[ \t]*$/,doubleBlankLine:/\n[ \t]*\n[ \t]*$/,blockquoteStart:/^ {0,3}>/,blockquoteSetextReplace:/\n {0,3}((?:=+|-+) *)(?=\n|$)/g,blockquoteSetextReplace2:/^ {0,3}>[ \t]?/gm,listReplaceTabs:/^\t+/,listReplaceNesting:/^ {1,4}(?=( {4})*[^ ])/g,listIsTask:/^\[[ xX]\] /,listReplaceTask:/^\[[ xX]\] +/,anyLine:/\n.*\n/,hrefBrackets:/^<(.*)>$/,tableDelimiter:/[:|]/,tableAlignChars:/^\||\| *$/g,tableRowBlankLine:/\n[ \t]*$/,tableAlignRight:/^ *-+: *$/,tableAlignCenter:/^ *:-+: *$/,tableAlignLeft:/^ *:-+ *$/,startATag:/^<a /i,endATag:/^<\/a>/i,startPreScriptTag:/^<(pre|code|kbd|script)(\s|>)/i,endPreScriptTag:/^<\/(pre|code|kbd|script)(\s|>)/i,startAngleBracket:/^</,endAngleBracket:/>$/,pedanticHrefTitle:/^([^'"]*[^\s])\s+(['"])(.*)\2/,unicodeAlphaNumeric:/[\p{L}\p{N}]/u,escapeTest:/[&<>"']/,escapeReplace:/[&<>"']/g,escapeTestNoEncode:/[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/,escapeReplaceNoEncode:/[<>"']|&(?!(#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g,unescapeTest:/&(#(?:\d+)|(?:#x[0-9A-Fa-f]+)|(?:\w+));?/ig,caret:/(^|[^\[])\^/g,percentDecode:/%25/g,findPipe:/\|/g,splitPipe:/ \|/,slashPipe:/\\\|/g,carriageReturn:/\r\n|\r/g,spaceLine:/^ +$/gm,notSpaceStart:/^\S*/,endingNewline:/\n$/,listItemRegex:l=>new RegExp(`^( {0,3}${l})((?:[	 ][^\\n]*)?(?:\\n|$))`),nextBulletRegex:l=>new RegExp(`^ {0,${Math.min(3,l-1)}}(?:[*+-]|\\d{1,9}[.)])((?:[ 	][^\\n]*)?(?:\\n|$))`),hrRegex:l=>new RegExp(`^ {0,${Math.min(3,l-1)}}((?:- *){3,}|(?:_ *){3,}|(?:\\* *){3,})(?:\\n+|$)`),fencesBeginRegex:l=>new RegExp(`^ {0,${Math.min(3,l-1)}}(?:\`\`\`|~~~)`),headingBeginRegex:l=>new RegExp(`^ {0,${Math.min(3,l-1)}}#`),htmlBeginRegex:l=>new RegExp(`^ {0,${Math.min(3,l-1)}}<(?:[a-z].*>|!--)`,"i")},$e=/^(?:[ \t]*(?:\n|$))+/,_e=/^((?: {4}| {0,3}\t)[^\n]+(?:\n(?:[ \t]*(?:\n|$))*)?)+/,Le=/^ {0,3}(`{3,}(?=[^`\n]*(?:\n|$))|~{3,})([^\n]*)(?:\n|$)(?:|([\s\S]*?)(?:\n|$))(?: {0,3}\1[~`]* *(?=\n|$)|$)/,O=/^ {0,3}((?:-[\t ]*){3,}|(?:_[ \t]*){3,}|(?:\*[ \t]*){3,})(?:\n+|$)/,ze=/^ {0,3}(#{1,6})(?=\s|$)(.*)(?:\n+|$)/,F=/(?:[*+-]|\d{1,9}[.)])/,ie=/^(?!bull |blockCode|fences|blockquote|heading|html|table)((?:.|\n(?!\s*?\n|bull |blockCode|fences|blockquote|heading|html|table))+?)\n {0,3}(=+|-+) *(?:\n+|$)/,oe=h(ie).replace(/bull/g,F).replace(/blockCode/g,/(?: {4}| {0,3}\t)/).replace(/fences/g,/ {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g,/ {0,3}>/).replace(/heading/g,/ {0,3}#{1,6}/).replace(/html/g,/ {0,3}<[^\n>]+>\n/).replace(/\|table/g,"").getRegex(),Me=h(ie).replace(/bull/g,F).replace(/blockCode/g,/(?: {4}| {0,3}\t)/).replace(/fences/g,/ {0,3}(?:`{3,}|~{3,})/).replace(/blockquote/g,/ {0,3}>/).replace(/heading/g,/ {0,3}#{1,6}/).replace(/html/g,/ {0,3}<[^\n>]+>\n/).replace(/table/g,/ {0,3}\|?(?:[:\- ]*\|)+[\:\- ]*\n/).getRegex(),Q=/^([^\n]+(?:\n(?!hr|heading|lheading|blockquote|fences|list|html|table| +\n)[^\n]+)*)/,Pe=/^[^\n]+/,U=/(?!\s*\])(?:\\.|[^\[\]\\])+/,Ae=h(/^ {0,3}\[(label)\]: *(?:\n[ \t]*)?([^<\s][^\s]*|<.*?>)(?:(?: +(?:\n[ \t]*)?| *\n[ \t]*)(title))? *(?:\n+|$)/).replace("label",U).replace("title",/(?:"(?:\\"?|[^"\\])*"|'[^'\n]*(?:\n[^'\n]+)*\n?'|\([^()]*\))/).getRegex(),Ee=h(/^( {0,3}bull)([ \t][^\n]+?)?(?:\n|$)/).replace(/bull/g,F).getRegex(),v="address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|meta|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul",K=/<!--(?:-?>|[\s\S]*?(?:-->|$))/,Ce=h("^ {0,3}(?:<(script|pre|style|textarea)[\\s>][\\s\\S]*?(?:</\\1>[^\\n]*\\n+|$)|comment[^\\n]*(\\n+|$)|<\\?[\\s\\S]*?(?:\\?>\\n*|$)|<![A-Z][\\s\\S]*?(?:>\\n*|$)|<!\\[CDATA\\[[\\s\\S]*?(?:\\]\\]>\\n*|$)|</?(tag)(?: +|\\n|/?>)[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|<(?!script|pre|style|textarea)([a-z][\\w-]*)(?:attribute)*? */?>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$)|</(?!script|pre|style|textarea)[a-z][\\w-]*\\s*>(?=[ \\t]*(?:\\n|$))[\\s\\S]*?(?:(?:\\n[ 	]*)+\\n|$))","i").replace("comment",K).replace("tag",v).replace("attribute",/ +[a-zA-Z:_][\w.:-]*(?: *= *"[^"\n]*"| *= *'[^'\n]*'| *= *[^\s"'=<>`]+)?/).getRegex(),le=h(Q).replace("hr",O).replace("heading"," {0,3}#{1,6}(?:\\s|$)").replace("|lheading","").replace("|table","").replace("blockquote"," {0,3}>").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*\\n)|~{3,})[^\\n]*\\n").replace("list"," {0,3}(?:[*+-]|1[.)]) ").replace("html","</?(?:tag)(?: +|\\n|/?>)|<(?:script|pre|style|textarea|!--)").replace("tag",v).getRegex(),Ie=h(/^( {0,3}> ?(paragraph|[^\n]*)(?:\n|$))+/).replace("paragraph",le).getRegex(),X={blockquote:Ie,code:_e,def:Ae,fences:Le,heading:ze,hr:O,html:Ce,lheading:oe,list:Ee,newline:$e,paragraph:le,table:I,text:Pe},re=h("^ *([^\\n ].*)\\n {0,3}((?:\\| *)?:?-+:? *(?:\\| *:?-+:? *)*(?:\\| *)?)(?:\\n((?:(?! *\\n|hr|heading|blockquote|code|fences|list|html).*(?:\\n|$))*)\\n*|$)").replace("hr",O).replace("heading"," {0,3}#{1,6}(?:\\s|$)").replace("blockquote"," {0,3}>").replace("code","(?: {4}| {0,3}	)[^\\n]").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*\\n)|~{3,})[^\\n]*\\n").replace("list"," {0,3}(?:[*+-]|1[.)]) ").replace("html","</?(?:tag)(?: +|\\n|/?>)|<(?:script|pre|style|textarea|!--)").replace("tag",v).getRegex(),Oe={...X,lheading:Me,table:re,paragraph:h(Q).replace("hr",O).replace("heading"," {0,3}#{1,6}(?:\\s|$)").replace("|lheading","").replace("table",re).replace("blockquote"," {0,3}>").replace("fences"," {0,3}(?:`{3,}(?=[^`\\n]*\\n)|~{3,})[^\\n]*\\n").replace("list"," {0,3}(?:[*+-]|1[.)]) ").replace("html","</?(?:tag)(?: +|\\n|/?>)|<(?:script|pre|style|textarea|!--)").replace("tag",v).getRegex()},Be={...X,html:h(`^ *(?:comment *(?:\\n|\\s*$)|<(tag)[\\s\\S]+?</\\1> *(?:\\n{2,}|\\s*$)|<tag(?:"[^"]*"|'[^']*'|\\s[^'"/>\\s]*)*?/?> *(?:\\n{2,}|\\s*$))`).replace("comment",K).replace(/tag/g,"(?!(?:a|em|strong|small|s|cite|q|dfn|abbr|data|time|code|var|samp|kbd|sub|sup|i|b|u|mark|ruby|rt|rp|bdi|bdo|span|br|wbr|ins|del|img)\\b)\\w+(?!:|[^\\w\\s@]*@)\\b").getRegex(),def:/^ *\[([^\]]+)\]: *<?([^\s>]+)>?(?: +(["(][^\n]+[")]))? *(?:\n+|$)/,heading:/^(#{1,6})(.*)(?:\n+|$)/,fences:I,lheading:/^(.+?)\n {0,3}(=+|-+) *(?:\n+|$)/,paragraph:h(Q).replace("hr",O).replace("heading",` *#{1,6} *[^
]`).replace("lheading",oe).replace("|table","").replace("blockquote"," {0,3}>").replace("|fences","").replace("|list","").replace("|html","").replace("|tag","").getRegex()},qe=/^\\([!"#$%&'()*+,\-./:;<=>?@\[\]\\^_`{|}~])/,ve=/^(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/,ae=/^( {2,}|\\)\n(?!\s*$)/,De=/^(`+|[^`])(?:(?= {2,}\n)|[\s\S]*?(?:(?=[\\<!\[`*_]|\b_|$)|[^ ](?= {2,}\n)))/,D=/[\p{P}\p{S}]/u,W=/[\s\p{P}\p{S}]/u,ce=/[^\s\p{P}\p{S}]/u,Ze=h(/^((?![*_])punctSpace)/,"u").replace(/punctSpace/g,W).getRegex(),pe=/(?!~)[\p{P}\p{S}]/u,Ge=/(?!~)[\s\p{P}\p{S}]/u,He=/(?:[^\s\p{P}\p{S}]|~)/u,Ne=/\[[^[\]]*?\]\((?:\\.|[^\\\(\)]|\((?:\\.|[^\\\(\)])*\))*\)|`[^`]*?`|<[^<>]*?>/g,ue=/^(?:\*+(?:((?!\*)punct)|[^\s*]))|^_+(?:((?!_)punct)|([^\s_]))/,je=h(ue,"u").replace(/punct/g,D).getRegex(),Fe=h(ue,"u").replace(/punct/g,pe).getRegex(),he="^[^_*]*?__[^_*]*?\\*[^_*]*?(?=__)|[^*]+(?=[^*])|(?!\\*)punct(\\*+)(?=[\\s]|$)|notPunctSpace(\\*+)(?!\\*)(?=punctSpace|$)|(?!\\*)punctSpace(\\*+)(?=notPunctSpace)|[\\s](\\*+)(?!\\*)(?=punct)|(?!\\*)punct(\\*+)(?!\\*)(?=punct)|notPunctSpace(\\*+)(?=notPunctSpace)",Qe=h(he,"gu").replace(/notPunctSpace/g,ce).replace(/punctSpace/g,W).replace(/punct/g,D).getRegex(),Ue=h(he,"gu").replace(/notPunctSpace/g,He).replace(/punctSpace/g,Ge).replace(/punct/g,pe).getRegex(),Ke=h("^[^_*]*?\\*\\*[^_*]*?_[^_*]*?(?=\\*\\*)|[^_]+(?=[^_])|(?!_)punct(_+)(?=[\\s]|$)|notPunctSpace(_+)(?!_)(?=punctSpace|$)|(?!_)punctSpace(_+)(?=notPunctSpace)|[\\s](_+)(?!_)(?=punct)|(?!_)punct(_+)(?!_)(?=punct)","gu").replace(/notPunctSpace/g,ce).replace(/punctSpace/g,W).replace(/punct/g,D).getRegex(),Xe=h(/\\(punct)/,"gu").replace(/punct/g,D).getRegex(),We=h(/^<(scheme:[^\s\x00-\x1f<>]*|email)>/).replace("scheme",/[a-zA-Z][a-zA-Z0-9+.-]{1,31}/).replace("email",/[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+(@)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+(?![-_])/).getRegex(),Je=h(K).replace("(?:-->|$)","-->").getRegex(),Ve=h("^comment|^</[a-zA-Z][\\w:-]*\\s*>|^<[a-zA-Z][\\w-]*(?:attribute)*?\\s*/?>|^<\\?[\\s\\S]*?\\?>|^<![a-zA-Z]+\\s[\\s\\S]*?>|^<!\\[CDATA\\[[\\s\\S]*?\\]\\]>").replace("comment",Je).replace("attribute",/\s+[a-zA-Z:_][\w.:-]*(?:\s*=\s*"[^"]*"|\s*=\s*'[^']*'|\s*=\s*[^\s"'=<>`]+)?/).getRegex(),q=/(?:\[(?:\\.|[^\[\]\\])*\]|\\.|`[^`]*`|[^\[\]\\`])*?/,Ye=h(/^!?\[(label)\]\(\s*(href)(?:(?:[ \t]*(?:\n[ \t]*)?)(title))?\s*\)/).replace("label",q).replace("href",/<(?:\\.|[^\n<>\\])+>|[^ \t\n\x00-\x1f]*/).replace("title",/"(?:\\"?|[^"\\])*"|'(?:\\'?|[^'\\])*'|\((?:\\\)?|[^)\\])*\)/).getRegex(),ke=h(/^!?\[(label)\]\[(ref)\]/).replace("label",q).replace("ref",U).getRegex(),ge=h(/^!?\[(ref)\](?:\[\])?/).replace("ref",U).getRegex(),et=h("reflink|nolink(?!\\()","g").replace("reflink",ke).replace("nolink",ge).getRegex(),J={_backpedal:I,anyPunctuation:Xe,autolink:We,blockSkip:Ne,br:ae,code:ve,del:I,emStrongLDelim:je,emStrongRDelimAst:Qe,emStrongRDelimUnd:Ke,escape:qe,link:Ye,nolink:ge,punctuation:Ze,reflink:ke,reflinkSearch:et,tag:Ve,text:De,url:I},tt={...J,link:h(/^!?\[(label)\]\((.*?)\)/).replace("label",q).getRegex(),reflink:h(/^!?\[(label)\]\s*\[([^\]]*)\]/).replace("label",q).getRegex()},j={...J,emStrongRDelimAst:Ue,emStrongLDelim:Fe,url:h(/^((?:ftp|https?):\/\/|www\.)(?:[a-zA-Z0-9\-]+\.?)+[^\s<]*|^email/,"i").replace("email",/[A-Za-z0-9._+-]+(@)[a-zA-Z0-9-_]+(?:\.[a-zA-Z0-9-_]*[a-zA-Z0-9])+(?![-_])/).getRegex(),_backpedal:/(?:[^?!.,:;*_'"~()&]+|\([^)]*\)|&(?![a-zA-Z0-9]+;$)|[?!.,:;*_'"~)]+(?!$))+/,del:/^(~~?)(?=[^\s~])((?:\\.|[^\\])*?(?:\\.|[^\s~\\]))\1(?=[^~]|$)/,text:/^([`~]+|[^`~])(?:(?= {2,}\n)|(?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)|[\s\S]*?(?:(?=[\\<!\[`*~_]|\b_|https?:\/\/|ftp:\/\/|www\.|$)|[^ ](?= {2,}\n)|[^a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-](?=[a-zA-Z0-9.!#$%&'*+\/=?_`{\|}~-]+@)))/},nt={...j,br:h(ae).replace("{2,}","*").getRegex(),text:h(j.text).replace("\\b_","\\b_| {2,}\\n").replace(/\{2,\}/g,"*").getRegex()},B={normal:X,gfm:Oe,pedantic:Be},P={normal:J,gfm:j,breaks:nt,pedantic:tt};var st={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},fe=l=>st[l];function R(l,e){if(e){if(m.escapeTest.test(l))return l.replace(m.escapeReplace,fe)}else if(m.escapeTestNoEncode.test(l))return l.replace(m.escapeReplaceNoEncode,fe);return l}function V(l){try{l=encodeURI(l).replace(m.percentDecode,"%")}catch{return null}return l}function Y(l,e){let t=l.replace(m.findPipe,(i,r,o)=>{let a=!1,c=r;for(;--c>=0&&o[c]==="\\";)a=!a;return a?"|":" |"}),n=t.split(m.splitPipe),s=0;if(n[0].trim()||n.shift(),n.length>0&&!n.at(-1)?.trim()&&n.pop(),e)if(n.length>e)n.splice(e);else for(;n.length<e;)n.push("");for(;s<n.length;s++)n[s]=n[s].trim().replace(m.slashPipe,"|");return n}function A(l,e,t){let n=l.length;if(n===0)return"";let s=0;for(;s<n;){let i=l.charAt(n-s-1);if(i===e&&!t)s++;else if(i!==e&&t)s++;else break}return l.slice(0,n-s)}function de(l,e){if(l.indexOf(e[1])===-1)return-1;let t=0;for(let n=0;n<l.length;n++)if(l[n]==="\\")n++;else if(l[n]===e[0])t++;else if(l[n]===e[1]&&(t--,t<0))return n;return t>0?-2:-1}function me(l,e,t,n,s){let i=e.href,r=e.title||null,o=l[1].replace(s.other.outputLinkReplace,"$1");n.state.inLink=!0;let a={type:l[0].charAt(0)==="!"?"image":"link",raw:t,href:i,title:r,text:o,tokens:n.inlineTokens(o)};return n.state.inLink=!1,a}function rt(l,e,t){let n=l.match(t.other.indentCodeCompensation);if(n===null)return e;let s=n[1];return e.split(`
`).map(i=>{let r=i.match(t.other.beginningSpace);if(r===null)return i;let[o]=r;return o.length>=s.length?i.slice(s.length):i}).join(`
`)}var S=class{options;rules;lexer;constructor(e){this.options=e||w}space(e){let t=this.rules.block.newline.exec(e);if(t&&t[0].length>0)return{type:"space",raw:t[0]}}code(e){let t=this.rules.block.code.exec(e);if(t){let n=t[0].replace(this.rules.other.codeRemoveIndent,"");return{type:"code",raw:t[0],codeBlockStyle:"indented",text:this.options.pedantic?n:A(n,`
`)}}}fences(e){let t=this.rules.block.fences.exec(e);if(t){let n=t[0],s=rt(n,t[3]||"",this.rules);return{type:"code",raw:n,lang:t[2]?t[2].trim().replace(this.rules.inline.anyPunctuation,"$1"):t[2],text:s}}}heading(e){let t=this.rules.block.heading.exec(e);if(t){let n=t[2].trim();if(this.rules.other.endingHash.test(n)){let s=A(n,"#");(this.options.pedantic||!s||this.rules.other.endingSpaceChar.test(s))&&(n=s.trim())}return{type:"heading",raw:t[0],depth:t[1].length,text:n,tokens:this.lexer.inline(n)}}}hr(e){let t=this.rules.block.hr.exec(e);if(t)return{type:"hr",raw:A(t[0],`
`)}}blockquote(e){let t=this.rules.block.blockquote.exec(e);if(t){let n=A(t[0],`
`).split(`
`),s="",i="",r=[];for(;n.length>0;){let o=!1,a=[],c;for(c=0;c<n.length;c++)if(this.rules.other.blockquoteStart.test(n[c]))a.push(n[c]),o=!0;else if(!o)a.push(n[c]);else break;n=n.slice(c);let p=a.join(`
`),u=p.replace(this.rules.other.blockquoteSetextReplace,`
    $1`).replace(this.rules.other.blockquoteSetextReplace2,"");s=s?`${s}
${p}`:p,i=i?`${i}
${u}`:u;let d=this.lexer.state.top;if(this.lexer.state.top=!0,this.lexer.blockTokens(u,r,!0),this.lexer.state.top=d,n.length===0)break;let g=r.at(-1);if(g?.type==="code")break;if(g?.type==="blockquote"){let T=g,f=T.raw+`
`+n.join(`
`),y=this.blockquote(f);r[r.length-1]=y,s=s.substring(0,s.length-T.raw.length)+y.raw,i=i.substring(0,i.length-T.text.length)+y.text;break}else if(g?.type==="list"){let T=g,f=T.raw+`
`+n.join(`
`),y=this.list(f);r[r.length-1]=y,s=s.substring(0,s.length-g.raw.length)+y.raw,i=i.substring(0,i.length-T.raw.length)+y.raw,n=f.substring(r.at(-1).raw.length).split(`
`);continue}}return{type:"blockquote",raw:s,tokens:r,text:i}}}list(e){let t=this.rules.block.list.exec(e);if(t){let n=t[1].trim(),s=n.length>1,i={type:"list",raw:"",ordered:s,start:s?+n.slice(0,-1):"",loose:!1,items:[]};n=s?`\\d{1,9}\\${n.slice(-1)}`:`\\${n}`,this.options.pedantic&&(n=s?n:"[*+-]");let r=this.rules.other.listItemRegex(n),o=!1;for(;e;){let c=!1,p="",u="";if(!(t=r.exec(e))||this.rules.block.hr.test(e))break;p=t[0],e=e.substring(p.length);let d=t[2].split(`
`,1)[0].replace(this.rules.other.listReplaceTabs,Z=>" ".repeat(3*Z.length)),g=e.split(`
`,1)[0],T=!d.trim(),f=0;if(this.options.pedantic?(f=2,u=d.trimStart()):T?f=t[1].length+1:(f=t[2].search(this.rules.other.nonSpaceChar),f=f>4?1:f,u=d.slice(f),f+=t[1].length),T&&this.rules.other.blankLine.test(g)&&(p+=g+`
`,e=e.substring(g.length+1),c=!0),!c){let Z=this.rules.other.nextBulletRegex(f),te=this.rules.other.hrRegex(f),ne=this.rules.other.fencesBeginRegex(f),se=this.rules.other.headingBeginRegex(f),xe=this.rules.other.htmlBeginRegex(f);for(;e;){let G=e.split(`
`,1)[0],C;if(g=G,this.options.pedantic?(g=g.replace(this.rules.other.listReplaceNesting,"  "),C=g):C=g.replace(this.rules.other.tabCharGlobal,"    "),ne.test(g)||se.test(g)||xe.test(g)||Z.test(g)||te.test(g))break;if(C.search(this.rules.other.nonSpaceChar)>=f||!g.trim())u+=`
`+C.slice(f);else{if(T||d.replace(this.rules.other.tabCharGlobal,"    ").search(this.rules.other.nonSpaceChar)>=4||ne.test(d)||se.test(d)||te.test(d))break;u+=`
`+g}!T&&!g.trim()&&(T=!0),p+=G+`
`,e=e.substring(G.length+1),d=C.slice(f)}}i.loose||(o?i.loose=!0:this.rules.other.doubleBlankLine.test(p)&&(o=!0));let y=null,ee;this.options.gfm&&(y=this.rules.other.listIsTask.exec(u),y&&(ee=y[0]!=="[ ] ",u=u.replace(this.rules.other.listReplaceTask,""))),i.items.push({type:"list_item",raw:p,task:!!y,checked:ee,loose:!1,text:u,tokens:[]}),i.raw+=p}let a=i.items.at(-1);if(a)a.raw=a.raw.trimEnd(),a.text=a.text.trimEnd();else return;i.raw=i.raw.trimEnd();for(let c=0;c<i.items.length;c++)if(this.lexer.state.top=!1,i.items[c].tokens=this.lexer.blockTokens(i.items[c].text,[]),!i.loose){let p=i.items[c].tokens.filter(d=>d.type==="space"),u=p.length>0&&p.some(d=>this.rules.other.anyLine.test(d.raw));i.loose=u}if(i.loose)for(let c=0;c<i.items.length;c++)i.items[c].loose=!0;return i}}html(e){let t=this.rules.block.html.exec(e);if(t)return{type:"html",block:!0,raw:t[0],pre:t[1]==="pre"||t[1]==="script"||t[1]==="style",text:t[0]}}def(e){let t=this.rules.block.def.exec(e);if(t){let n=t[1].toLowerCase().replace(this.rules.other.multipleSpaceGlobal," "),s=t[2]?t[2].replace(this.rules.other.hrefBrackets,"$1").replace(this.rules.inline.anyPunctuation,"$1"):"",i=t[3]?t[3].substring(1,t[3].length-1).replace(this.rules.inline.anyPunctuation,"$1"):t[3];return{type:"def",tag:n,raw:t[0],href:s,title:i}}}table(e){let t=this.rules.block.table.exec(e);if(!t||!this.rules.other.tableDelimiter.test(t[2]))return;let n=Y(t[1]),s=t[2].replace(this.rules.other.tableAlignChars,"").split("|"),i=t[3]?.trim()?t[3].replace(this.rules.other.tableRowBlankLine,"").split(`
`):[],r={type:"table",raw:t[0],header:[],align:[],rows:[]};if(n.length===s.length){for(let o of s)this.rules.other.tableAlignRight.test(o)?r.align.push("right"):this.rules.other.tableAlignCenter.test(o)?r.align.push("center"):this.rules.other.tableAlignLeft.test(o)?r.align.push("left"):r.align.push(null);for(let o=0;o<n.length;o++)r.header.push({text:n[o],tokens:this.lexer.inline(n[o]),header:!0,align:r.align[o]});for(let o of i)r.rows.push(Y(o,r.header.length).map((a,c)=>({text:a,tokens:this.lexer.inline(a),header:!1,align:r.align[c]})));return r}}lheading(e){let t=this.rules.block.lheading.exec(e);if(t)return{type:"heading",raw:t[0],depth:t[2].charAt(0)==="="?1:2,text:t[1],tokens:this.lexer.inline(t[1])}}paragraph(e){let t=this.rules.block.paragraph.exec(e);if(t){let n=t[1].charAt(t[1].length-1)===`
`?t[1].slice(0,-1):t[1];return{type:"paragraph",raw:t[0],text:n,tokens:this.lexer.inline(n)}}}text(e){let t=this.rules.block.text.exec(e);if(t)return{type:"text",raw:t[0],text:t[0],tokens:this.lexer.inline(t[0])}}escape(e){let t=this.rules.inline.escape.exec(e);if(t)return{type:"escape",raw:t[0],text:t[1]}}tag(e){let t=this.rules.inline.tag.exec(e);if(t)return!this.lexer.state.inLink&&this.rules.other.startATag.test(t[0])?this.lexer.state.inLink=!0:this.lexer.state.inLink&&this.rules.other.endATag.test(t[0])&&(this.lexer.state.inLink=!1),!this.lexer.state.inRawBlock&&this.rules.other.startPreScriptTag.test(t[0])?this.lexer.state.inRawBlock=!0:this.lexer.state.inRawBlock&&this.rules.other.endPreScriptTag.test(t[0])&&(this.lexer.state.inRawBlock=!1),{type:"html",raw:t[0],inLink:this.lexer.state.inLink,inRawBlock:this.lexer.state.inRawBlock,block:!1,text:t[0]}}link(e){let t=this.rules.inline.link.exec(e);if(t){let n=t[2].trim();if(!this.options.pedantic&&this.rules.other.startAngleBracket.test(n)){if(!this.rules.other.endAngleBracket.test(n))return;let r=A(n.slice(0,-1),"\\");if((n.length-r.length)%2===0)return}else{let r=de(t[2],"()");if(r===-2)return;if(r>-1){let a=(t[0].indexOf("!")===0?5:4)+t[1].length+r;t[2]=t[2].substring(0,r),t[0]=t[0].substring(0,a).trim(),t[3]=""}}let s=t[2],i="";if(this.options.pedantic){let r=this.rules.other.pedanticHrefTitle.exec(s);r&&(s=r[1],i=r[3])}else i=t[3]?t[3].slice(1,-1):"";return s=s.trim(),this.rules.other.startAngleBracket.test(s)&&(this.options.pedantic&&!this.rules.other.endAngleBracket.test(n)?s=s.slice(1):s=s.slice(1,-1)),me(t,{href:s&&s.replace(this.rules.inline.anyPunctuation,"$1"),title:i&&i.replace(this.rules.inline.anyPunctuation,"$1")},t[0],this.lexer,this.rules)}}reflink(e,t){let n;if((n=this.rules.inline.reflink.exec(e))||(n=this.rules.inline.nolink.exec(e))){let s=(n[2]||n[1]).replace(this.rules.other.multipleSpaceGlobal," "),i=t[s.toLowerCase()];if(!i){let r=n[0].charAt(0);return{type:"text",raw:r,text:r}}return me(n,i,n[0],this.lexer,this.rules)}}emStrong(e,t,n=""){let s=this.rules.inline.emStrongLDelim.exec(e);if(!s||s[3]&&n.match(this.rules.other.unicodeAlphaNumeric))return;if(!(s[1]||s[2]||"")||!n||this.rules.inline.punctuation.exec(n)){let r=[...s[0]].length-1,o,a,c=r,p=0,u=s[0][0]==="*"?this.rules.inline.emStrongRDelimAst:this.rules.inline.emStrongRDelimUnd;for(u.lastIndex=0,t=t.slice(-1*e.length+r);(s=u.exec(t))!=null;){if(o=s[1]||s[2]||s[3]||s[4]||s[5]||s[6],!o)continue;if(a=[...o].length,s[3]||s[4]){c+=a;continue}else if((s[5]||s[6])&&r%3&&!((r+a)%3)){p+=a;continue}if(c-=a,c>0)continue;a=Math.min(a,a+c+p);let d=[...s[0]][0].length,g=e.slice(0,r+s.index+d+a);if(Math.min(r,a)%2){let f=g.slice(1,-1);return{type:"em",raw:g,text:f,tokens:this.lexer.inlineTokens(f)}}let T=g.slice(2,-2);return{type:"strong",raw:g,text:T,tokens:this.lexer.inlineTokens(T)}}}}codespan(e){let t=this.rules.inline.code.exec(e);if(t){let n=t[2].replace(this.rules.other.newLineCharGlobal," "),s=this.rules.other.nonSpaceChar.test(n),i=this.rules.other.startingSpaceChar.test(n)&&this.rules.other.endingSpaceChar.test(n);return s&&i&&(n=n.substring(1,n.length-1)),{type:"codespan",raw:t[0],text:n}}}br(e){let t=this.rules.inline.br.exec(e);if(t)return{type:"br",raw:t[0]}}del(e){let t=this.rules.inline.del.exec(e);if(t)return{type:"del",raw:t[0],text:t[2],tokens:this.lexer.inlineTokens(t[2])}}autolink(e){let t=this.rules.inline.autolink.exec(e);if(t){let n,s;return t[2]==="@"?(n=t[1],s="mailto:"+n):(n=t[1],s=n),{type:"link",raw:t[0],text:n,href:s,tokens:[{type:"text",raw:n,text:n}]}}}url(e){let t;if(t=this.rules.inline.url.exec(e)){let n,s;if(t[2]==="@")n=t[0],s="mailto:"+n;else{let i;do i=t[0],t[0]=this.rules.inline._backpedal.exec(t[0])?.[0]??"";while(i!==t[0]);n=t[0],t[1]==="www."?s="http://"+t[0]:s=t[0]}return{type:"link",raw:t[0],text:n,href:s,tokens:[{type:"text",raw:n,text:n}]}}}inlineText(e){let t=this.rules.inline.text.exec(e);if(t){let n=this.lexer.state.inRawBlock;return{type:"text",raw:t[0],text:t[0],escaped:n}}}};var x=class l{tokens;options;state;tokenizer;inlineQueue;constructor(e){this.tokens=[],this.tokens.links=Object.create(null),this.options=e||w,this.options.tokenizer=this.options.tokenizer||new S,this.tokenizer=this.options.tokenizer,this.tokenizer.options=this.options,this.tokenizer.lexer=this,this.inlineQueue=[],this.state={inLink:!1,inRawBlock:!1,top:!0};let t={other:m,block:B.normal,inline:P.normal};this.options.pedantic?(t.block=B.pedantic,t.inline=P.pedantic):this.options.gfm&&(t.block=B.gfm,this.options.breaks?t.inline=P.breaks:t.inline=P.gfm),this.tokenizer.rules=t}static get rules(){return{block:B,inline:P}}static lex(e,t){return new l(t).lex(e)}static lexInline(e,t){return new l(t).inlineTokens(e)}lex(e){e=e.replace(m.carriageReturn,`
`),this.blockTokens(e,this.tokens);for(let t=0;t<this.inlineQueue.length;t++){let n=this.inlineQueue[t];this.inlineTokens(n.src,n.tokens)}return this.inlineQueue=[],this.tokens}blockTokens(e,t=[],n=!1){for(this.options.pedantic&&(e=e.replace(m.tabCharGlobal,"    ").replace(m.spaceLine,""));e;){let s;if(this.options.extensions?.block?.some(r=>(s=r.call({lexer:this},e,t))?(e=e.substring(s.raw.length),t.push(s),!0):!1))continue;if(s=this.tokenizer.space(e)){e=e.substring(s.raw.length);let r=t.at(-1);s.raw.length===1&&r!==void 0?r.raw+=`
`:t.push(s);continue}if(s=this.tokenizer.code(e)){e=e.substring(s.raw.length);let r=t.at(-1);r?.type==="paragraph"||r?.type==="text"?(r.raw+=`
`+s.raw,r.text+=`
`+s.text,this.inlineQueue.at(-1).src=r.text):t.push(s);continue}if(s=this.tokenizer.fences(e)){e=e.substring(s.raw.length),t.push(s);continue}if(s=this.tokenizer.heading(e)){e=e.substring(s.raw.length),t.push(s);continue}if(s=this.tokenizer.hr(e)){e=e.substring(s.raw.length),t.push(s);continue}if(s=this.tokenizer.blockquote(e)){e=e.substring(s.raw.length),t.push(s);continue}if(s=this.tokenizer.list(e)){e=e.substring(s.raw.length),t.push(s);continue}if(s=this.tokenizer.html(e)){e=e.substring(s.raw.length),t.push(s);continue}if(s=this.tokenizer.def(e)){e=e.substring(s.raw.length);let r=t.at(-1);r?.type==="paragraph"||r?.type==="text"?(r.raw+=`
`+s.raw,r.text+=`
`+s.raw,this.inlineQueue.at(-1).src=r.text):this.tokens.links[s.tag]||(this.tokens.links[s.tag]={href:s.href,title:s.title});continue}if(s=this.tokenizer.table(e)){e=e.substring(s.raw.length),t.push(s);continue}if(s=this.tokenizer.lheading(e)){e=e.substring(s.raw.length),t.push(s);continue}let i=e;if(this.options.extensions?.startBlock){let r=1/0,o=e.slice(1),a;this.options.extensions.startBlock.forEach(c=>{a=c.call({lexer:this},o),typeof a=="number"&&a>=0&&(r=Math.min(r,a))}),r<1/0&&r>=0&&(i=e.substring(0,r+1))}if(this.state.top&&(s=this.tokenizer.paragraph(i))){let r=t.at(-1);n&&r?.type==="paragraph"?(r.raw+=`
`+s.raw,r.text+=`
`+s.text,this.inlineQueue.pop(),this.inlineQueue.at(-1).src=r.text):t.push(s),n=i.length!==e.length,e=e.substring(s.raw.length);continue}if(s=this.tokenizer.text(e)){e=e.substring(s.raw.length);let r=t.at(-1);r?.type==="text"?(r.raw+=`
`+s.raw,r.text+=`
`+s.text,this.inlineQueue.pop(),this.inlineQueue.at(-1).src=r.text):t.push(s);continue}if(e){let r="Infinite loop on byte: "+e.charCodeAt(0);if(this.options.silent){console.error(r);break}else throw new Error(r)}}return this.state.top=!0,t}inline(e,t=[]){return this.inlineQueue.push({src:e,tokens:t}),t}inlineTokens(e,t=[]){let n=e,s=null;if(this.tokens.links){let o=Object.keys(this.tokens.links);if(o.length>0)for(;(s=this.tokenizer.rules.inline.reflinkSearch.exec(n))!=null;)o.includes(s[0].slice(s[0].lastIndexOf("[")+1,-1))&&(n=n.slice(0,s.index)+"["+"a".repeat(s[0].length-2)+"]"+n.slice(this.tokenizer.rules.inline.reflinkSearch.lastIndex))}for(;(s=this.tokenizer.rules.inline.anyPunctuation.exec(n))!=null;)n=n.slice(0,s.index)+"++"+n.slice(this.tokenizer.rules.inline.anyPunctuation.lastIndex);for(;(s=this.tokenizer.rules.inline.blockSkip.exec(n))!=null;)n=n.slice(0,s.index)+"["+"a".repeat(s[0].length-2)+"]"+n.slice(this.tokenizer.rules.inline.blockSkip.lastIndex);let i=!1,r="";for(;e;){i||(r=""),i=!1;let o;if(this.options.extensions?.inline?.some(c=>(o=c.call({lexer:this},e,t))?(e=e.substring(o.raw.length),t.push(o),!0):!1))continue;if(o=this.tokenizer.escape(e)){e=e.substring(o.raw.length),t.push(o);continue}if(o=this.tokenizer.tag(e)){e=e.substring(o.raw.length),t.push(o);continue}if(o=this.tokenizer.link(e)){e=e.substring(o.raw.length),t.push(o);continue}if(o=this.tokenizer.reflink(e,this.tokens.links)){e=e.substring(o.raw.length);let c=t.at(-1);o.type==="text"&&c?.type==="text"?(c.raw+=o.raw,c.text+=o.text):t.push(o);continue}if(o=this.tokenizer.emStrong(e,n,r)){e=e.substring(o.raw.length),t.push(o);continue}if(o=this.tokenizer.codespan(e)){e=e.substring(o.raw.length),t.push(o);continue}if(o=this.tokenizer.br(e)){e=e.substring(o.raw.length),t.push(o);continue}if(o=this.tokenizer.del(e)){e=e.substring(o.raw.length),t.push(o);continue}if(o=this.tokenizer.autolink(e)){e=e.substring(o.raw.length),t.push(o);continue}if(!this.state.inLink&&(o=this.tokenizer.url(e))){e=e.substring(o.raw.length),t.push(o);continue}let a=e;if(this.options.extensions?.startInline){let c=1/0,p=e.slice(1),u;this.options.extensions.startInline.forEach(d=>{u=d.call({lexer:this},p),typeof u=="number"&&u>=0&&(c=Math.min(c,u))}),c<1/0&&c>=0&&(a=e.substring(0,c+1))}if(o=this.tokenizer.inlineText(a)){e=e.substring(o.raw.length),o.raw.slice(-1)!=="_"&&(r=o.raw.slice(-1)),i=!0;let c=t.at(-1);c?.type==="text"?(c.raw+=o.raw,c.text+=o.text):t.push(o);continue}if(e){let c="Infinite loop on byte: "+e.charCodeAt(0);if(this.options.silent){console.error(c);break}else throw new Error(c)}}return t}};var $=class{options;parser;constructor(e){this.options=e||w}space(e){return""}code({text:e,lang:t,escaped:n}){let s=(t||"").match(m.notSpaceStart)?.[0],i=e.replace(m.endingNewline,"")+`
`;return s?'<pre><code class="language-'+R(s)+'">'+(n?i:R(i,!0))+`</code></pre>
`:"<pre><code>"+(n?i:R(i,!0))+`</code></pre>
`}blockquote({tokens:e}){return`<blockquote>
${this.parser.parse(e)}</blockquote>
`}html({text:e}){return e}heading({tokens:e,depth:t}){return`<h${t}>${this.parser.parseInline(e)}</h${t}>
`}hr(e){return`<hr>
`}list(e){let t=e.ordered,n=e.start,s="";for(let o=0;o<e.items.length;o++){let a=e.items[o];s+=this.listitem(a)}let i=t?"ol":"ul",r=t&&n!==1?' start="'+n+'"':"";return"<"+i+r+`>
`+s+"</"+i+`>
`}listitem(e){let t="";if(e.task){let n=this.checkbox({checked:!!e.checked});e.loose?e.tokens[0]?.type==="paragraph"?(e.tokens[0].text=n+" "+e.tokens[0].text,e.tokens[0].tokens&&e.tokens[0].tokens.length>0&&e.tokens[0].tokens[0].type==="text"&&(e.tokens[0].tokens[0].text=n+" "+R(e.tokens[0].tokens[0].text),e.tokens[0].tokens[0].escaped=!0)):e.tokens.unshift({type:"text",raw:n+" ",text:n+" ",escaped:!0}):t+=n+" "}return t+=this.parser.parse(e.tokens,!!e.loose),`<li>${t}</li>
`}checkbox({checked:e}){return"<input "+(e?'checked="" ':"")+'disabled="" type="checkbox">'}paragraph({tokens:e}){return`<p>${this.parser.parseInline(e)}</p>
`}table(e){let t="",n="";for(let i=0;i<e.header.length;i++)n+=this.tablecell(e.header[i]);t+=this.tablerow({text:n});let s="";for(let i=0;i<e.rows.length;i++){let r=e.rows[i];n="";for(let o=0;o<r.length;o++)n+=this.tablecell(r[o]);s+=this.tablerow({text:n})}return s&&(s=`<tbody>${s}</tbody>`),`<table>
<thead>
`+t+`</thead>
`+s+`</table>
`}tablerow({text:e}){return`<tr>
${e}</tr>
`}tablecell(e){let t=this.parser.parseInline(e.tokens),n=e.header?"th":"td";return(e.align?`<${n} align="${e.align}">`:`<${n}>`)+t+`</${n}>
`}strong({tokens:e}){return`<strong>${this.parser.parseInline(e)}</strong>`}em({tokens:e}){return`<em>${this.parser.parseInline(e)}</em>`}codespan({text:e}){return`<code>${R(e,!0)}</code>`}br(e){return"<br>"}del({tokens:e}){return`<del>${this.parser.parseInline(e)}</del>`}link({href:e,title:t,tokens:n}){let s=this.parser.parseInline(n),i=V(e);if(i===null)return s;e=i;let r='<a href="'+e+'"';return t&&(r+=' title="'+R(t)+'"'),r+=">"+s+"</a>",r}image({href:e,title:t,text:n,tokens:s}){s&&(n=this.parser.parseInline(s,this.parser.textRenderer));let i=V(e);if(i===null)return R(n);e=i;let r=`<img src="${e}" alt="${n}"`;return t&&(r+=` title="${R(t)}"`),r+=">",r}text(e){return"tokens"in e&&e.tokens?this.parser.parseInline(e.tokens):"escaped"in e&&e.escaped?e.text:R(e.text)}};var _=class{strong({text:e}){return e}em({text:e}){return e}codespan({text:e}){return e}del({text:e}){return e}html({text:e}){return e}text({text:e}){return e}link({text:e}){return""+e}image({text:e}){return""+e}br(){return""}};var b=class l{options;renderer;textRenderer;constructor(e){this.options=e||w,this.options.renderer=this.options.renderer||new $,this.renderer=this.options.renderer,this.renderer.options=this.options,this.renderer.parser=this,this.textRenderer=new _}static parse(e,t){return new l(t).parse(e)}static parseInline(e,t){return new l(t).parseInline(e)}parse(e,t=!0){let n="";for(let s=0;s<e.length;s++){let i=e[s];if(this.options.extensions?.renderers?.[i.type]){let o=i,a=this.options.extensions.renderers[o.type].call({parser:this},o);if(a!==!1||!["space","hr","heading","code","table","blockquote","list","html","paragraph","text"].includes(o.type)){n+=a||"";continue}}let r=i;switch(r.type){case"space":{n+=this.renderer.space(r);continue}case"hr":{n+=this.renderer.hr(r);continue}case"heading":{n+=this.renderer.heading(r);continue}case"code":{n+=this.renderer.code(r);continue}case"table":{n+=this.renderer.table(r);continue}case"blockquote":{n+=this.renderer.blockquote(r);continue}case"list":{n+=this.renderer.list(r);continue}case"html":{n+=this.renderer.html(r);continue}case"paragraph":{n+=this.renderer.paragraph(r);continue}case"text":{let o=r,a=this.renderer.text(o);for(;s+1<e.length&&e[s+1].type==="text";)o=e[++s],a+=`
`+this.renderer.text(o);t?n+=this.renderer.paragraph({type:"paragraph",raw:a,text:a,tokens:[{type:"text",raw:a,text:a,escaped:!0}]}):n+=a;continue}default:{let o='Token with "'+r.type+'" type was not found.';if(this.options.silent)return console.error(o),"";throw new Error(o)}}}return n}parseInline(e,t=this.renderer){let n="";for(let s=0;s<e.length;s++){let i=e[s];if(this.options.extensions?.renderers?.[i.type]){let o=this.options.extensions.renderers[i.type].call({parser:this},i);if(o!==!1||!["escape","html","link","image","strong","em","codespan","br","del","text"].includes(i.type)){n+=o||"";continue}}let r=i;switch(r.type){case"escape":{n+=t.text(r);break}case"html":{n+=t.html(r);break}case"link":{n+=t.link(r);break}case"image":{n+=t.image(r);break}case"strong":{n+=t.strong(r);break}case"em":{n+=t.em(r);break}case"codespan":{n+=t.codespan(r);break}case"br":{n+=t.br(r);break}case"del":{n+=t.del(r);break}case"text":{n+=t.text(r);break}default:{let o='Token with "'+r.type+'" type was not found.';if(this.options.silent)return console.error(o),"";throw new Error(o)}}}return n}};var L=class{options;block;constructor(e){this.options=e||w}static passThroughHooks=new Set(["preprocess","postprocess","processAllTokens"]);preprocess(e){return e}postprocess(e){return e}processAllTokens(e){return e}provideLexer(){return this.block?x.lex:x.lexInline}provideParser(){return this.block?b.parse:b.parseInline}};var E=class{defaults=z();options=this.setOptions;parse=this.parseMarkdown(!0);parseInline=this.parseMarkdown(!1);Parser=b;Renderer=$;TextRenderer=_;Lexer=x;Tokenizer=S;Hooks=L;constructor(...e){this.use(...e)}walkTokens(e,t){let n=[];for(let s of e)switch(n=n.concat(t.call(this,s)),s.type){case"table":{let i=s;for(let r of i.header)n=n.concat(this.walkTokens(r.tokens,t));for(let r of i.rows)for(let o of r)n=n.concat(this.walkTokens(o.tokens,t));break}case"list":{let i=s;n=n.concat(this.walkTokens(i.items,t));break}default:{let i=s;this.defaults.extensions?.childTokens?.[i.type]?this.defaults.extensions.childTokens[i.type].forEach(r=>{let o=i[r].flat(1/0);n=n.concat(this.walkTokens(o,t))}):i.tokens&&(n=n.concat(this.walkTokens(i.tokens,t)))}}return n}use(...e){let t=this.defaults.extensions||{renderers:{},childTokens:{}};return e.forEach(n=>{let s={...n};if(s.async=this.defaults.async||s.async||!1,n.extensions&&(n.extensions.forEach(i=>{if(!i.name)throw new Error("extension name required");if("renderer"in i){let r=t.renderers[i.name];r?t.renderers[i.name]=function(...o){let a=i.renderer.apply(this,o);return a===!1&&(a=r.apply(this,o)),a}:t.renderers[i.name]=i.renderer}if("tokenizer"in i){if(!i.level||i.level!=="block"&&i.level!=="inline")throw new Error("extension level must be 'block' or 'inline'");let r=t[i.level];r?r.unshift(i.tokenizer):t[i.level]=[i.tokenizer],i.start&&(i.level==="block"?t.startBlock?t.startBlock.push(i.start):t.startBlock=[i.start]:i.level==="inline"&&(t.startInline?t.startInline.push(i.start):t.startInline=[i.start]))}"childTokens"in i&&i.childTokens&&(t.childTokens[i.name]=i.childTokens)}),s.extensions=t),n.renderer){let i=this.defaults.renderer||new $(this.defaults);for(let r in n.renderer){if(!(r in i))throw new Error(`renderer '${r}' does not exist`);if(["options","parser"].includes(r))continue;let o=r,a=n.renderer[o],c=i[o];i[o]=(...p)=>{let u=a.apply(i,p);return u===!1&&(u=c.apply(i,p)),u||""}}s.renderer=i}if(n.tokenizer){let i=this.defaults.tokenizer||new S(this.defaults);for(let r in n.tokenizer){if(!(r in i))throw new Error(`tokenizer '${r}' does not exist`);if(["options","rules","lexer"].includes(r))continue;let o=r,a=n.tokenizer[o],c=i[o];i[o]=(...p)=>{let u=a.apply(i,p);return u===!1&&(u=c.apply(i,p)),u}}s.tokenizer=i}if(n.hooks){let i=this.defaults.hooks||new L;for(let r in n.hooks){if(!(r in i))throw new Error(`hook '${r}' does not exist`);if(["options","block"].includes(r))continue;let o=r,a=n.hooks[o],c=i[o];L.passThroughHooks.has(r)?i[o]=p=>{if(this.defaults.async)return Promise.resolve(a.call(i,p)).then(d=>c.call(i,d));let u=a.call(i,p);return c.call(i,u)}:i[o]=(...p)=>{let u=a.apply(i,p);return u===!1&&(u=c.apply(i,p)),u}}s.hooks=i}if(n.walkTokens){let i=this.defaults.walkTokens,r=n.walkTokens;s.walkTokens=function(o){let a=[];return a.push(r.call(this,o)),i&&(a=a.concat(i.call(this,o))),a}}this.defaults={...this.defaults,...s}}),this}setOptions(e){return this.defaults={...this.defaults,...e},this}lexer(e,t){return x.lex(e,t??this.defaults)}parser(e,t){return b.parse(e,t??this.defaults)}parseMarkdown(e){return(n,s)=>{let i={...s},r={...this.defaults,...i},o=this.onError(!!r.silent,!!r.async);if(this.defaults.async===!0&&i.async===!1)return o(new Error("marked(): The async option was set to true by an extension. Remove async: false from the parse options object to return a Promise."));if(typeof n>"u"||n===null)return o(new Error("marked(): input parameter is undefined or null"));if(typeof n!="string")return o(new Error("marked(): input parameter is of type "+Object.prototype.toString.call(n)+", string expected"));r.hooks&&(r.hooks.options=r,r.hooks.block=e);let a=r.hooks?r.hooks.provideLexer():e?x.lex:x.lexInline,c=r.hooks?r.hooks.provideParser():e?b.parse:b.parseInline;if(r.async)return Promise.resolve(r.hooks?r.hooks.preprocess(n):n).then(p=>a(p,r)).then(p=>r.hooks?r.hooks.processAllTokens(p):p).then(p=>r.walkTokens?Promise.all(this.walkTokens(p,r.walkTokens)).then(()=>p):p).then(p=>c(p,r)).then(p=>r.hooks?r.hooks.postprocess(p):p).catch(o);try{r.hooks&&(n=r.hooks.preprocess(n));let p=a(n,r);r.hooks&&(p=r.hooks.processAllTokens(p)),r.walkTokens&&this.walkTokens(p,r.walkTokens);let u=c(p,r);return r.hooks&&(u=r.hooks.postprocess(u)),u}catch(p){return o(p)}}}onError(e,t){return n=>{if(n.message+=`
Please report this to https://github.com/markedjs/marked.`,e){let s="<p>An error occurred:</p><pre>"+R(n.message+"",!0)+"</pre>";return t?Promise.resolve(s):s}if(t)return Promise.reject(n);throw n}}};var M=new E;function k(l,e){return M.parse(l,e)}k.options=k.setOptions=function(l){return M.setOptions(l),k.defaults=M.defaults,N(k.defaults),k};k.getDefaults=z;k.defaults=w;k.use=function(...l){return M.use(...l),k.defaults=M.defaults,N(k.defaults),k};k.walkTokens=function(l,e){return M.walkTokens(l,e)};k.parseInline=M.parseInline;k.Parser=b;k.parser=b.parse;k.Renderer=$;k.TextRenderer=_;k.Lexer=x;k.lexer=x.lex;k.Tokenizer=S;k.Hooks=L;k.parse=k;var it=k.options,ot=k.setOptions,lt=k.use,at=k.walkTokens,ct=k.parseInline,pt=k,ut=b.parse,ht=x.lex;

if(__exports != exports)module.exports = exports;return module.exports}));
    module.exports.marked.use({ breaks: true, tokenizer: { code() {} } });
    return module.exports.marked;
  })();

  const PREVIEW_HOST_RESET = "<style>html,body{margin:0!important;padding:0!important;width:100%!important;height:auto!important;min-height:auto!important;word-wrap:break-word!important;box-sizing:border-box!important;overflow:hidden!important;}::-webkit-scrollbar{display:none;}*,*::before,*::after{box-sizing:inherit!important;}img,video,canvas,svg{max-width:100%!important;height:auto!important;}table{display:block!important;overflow-x:auto!important;max-width:100%!important;}pre{white-space:pre-wrap!important;word-wrap:break-word!important;max-width:100%!important;}.container,.reality-panel,.app-container{max-width:100%!important;width:100%!important;margin:0!important;border-radius:0!important;box-shadow:none!important;border:none!important;height:auto!important;min-height:0!important;}body>div:first-child{margin:0!important;max-width:100%!important;height:auto!important;min-height:0!important;}#app{height:auto!important;min-height:auto!important;}.bottom-safe{display:none!important;height:0!important;min-height:0!important;margin:0!important;padding:0!important;}</style>";
  const HTML_BLOCK_START = /^\s*<(!doctype|html|head|body|div|span|style|script|table|img)/i;
  const HTML_DOCUMENT_START = /<!doctype html>|<html\b[^>]*>/i;

  function previewParts(text) {
    const trimmed = text.trim(), full = HTML_DOCUMENT_START.exec(trimmed);
    if (full && !trimmed.includes('```')) {
      const close = trimmed.toLowerCase().lastIndexOf('</html>');
      const end = close > full.index ? close + 7 : trimmed.length;
      return [
        { text: previewMarkdown.parse(trimmed.slice(0, full.index)) },
        { text: trimmed.slice(full.index, end), frame: true },
        { text: previewMarkdown.parse(trimmed.slice(end)) }
      ].filter(part => part.text.trim());
    }
    if (/^\s*<(div|table|section|article|aside|header|footer|style|script)/i.test(trimmed) && !trimmed.includes('```')) {
      return [{ text: trimmed }];
    }
    const parsed = document.createElement('template');
    parsed.innerHTML = previewMarkdown.parse(text);
    const frames = [];
    for (const code of parsed.content.querySelectorAll('pre code')) {
      if (!code.matches('.language-html,.language-xml') && !HTML_BLOCK_START.test(code.textContent)) continue;
      const frameMarker = document.createElement('span');
      frames.push({ marker: frameMarker, text: code.textContent });
      code.parentElement.replaceWith(frameMarker);
    }
    if (!frames.length) return [{ text: parsed.innerHTML }];
    const parts = [];
    for (const { marker, text } of frames) {
      const range = document.createRange();
      range.setStart(parsed.content, 0);
      range.setEndBefore(marker);
      const fragment = document.createElement('template');
      fragment.content.append(range.extractContents());
      if (fragment.innerHTML.trim()) parts.push({ text: fragment.innerHTML });
      marker.remove();
      parts.push({ text, frame: true });
    }
    if (parsed.innerHTML.trim()) parts.push({ text: parsed.innerHTML });
    return parts;
  }

  const PREVIEW_MESSAGE_STYLE = '<style>html{color-scheme:light}body{font:15px/1.65 system-ui,sans-serif;color:#1e293b;margin:10px 12px;overflow-wrap:anywhere}p{margin:.5em 0}pre{white-space:pre-wrap}blockquote{border-inline-start:3px solid #cbd5e1;padding-inline-start:10px;margin-inline:0}img,video,canvas,svg{max-width:100%;height:auto}table{border-collapse:collapse}td,th{padding:3px 7px;border:1px solid #ddd}</style>';

  function cleanPreviewMarkup(text) {
    // Retain script/style source verbatim, while removing document-level redirects and bases.
    const tokens = /<!--[\s\S]*?(?:-->|$)|<(script|style|textarea|title|xmp)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>[\s\S]*?(?:<\/\1\s*>|$)|<(meta|base)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
    return text.replace(tokens, (token, rawTag, tag) => {
      if (!tag) return token;
      return tag.toLowerCase() === 'base' || /\bhttp-equiv\s*=/i.test(token) ? '' : token;
    }).replace(/^\s*<!doctype[^>]*>/i, '');
  }

  // These two functions run in the detached preview tab and its sandboxed frames.
  function previewFrameBridge() {
    const send = (kind, value) => parent.postMessage({ channel: 'rph-review-preview', kind, value }, '*');
    window.triggerSlash = value => {
      const command = String(value ?? '').trim();
      if (command) send('command', command.slice(0, 2000));
    };
    window.addEventListener('click', event => {
      const target = event.target.closest?.('[data-slash]');
      if (target) {
        event.preventDefault();
        window.triggerSlash(target.getAttribute('data-slash'));
      }
    });
    document.addEventListener('click', event => {
      const link = event.target.closest?.('a[href], area[href]');
      if (link && !link.getAttribute('href').startsWith('#')) event.preventDefault();
    }, true);
    window.addEventListener('error', event => {
      if (typeof event.message === 'string' && event.message) send('error', event.message.slice(0, 500));
    });
    window.addEventListener('unhandledrejection', event => {
      send('error', String(event.reason || 'Promise 未处理').slice(0, 500));
    });
    let lastHeight = 0, pending = false;
    const resize = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const body = document.body;
        if (!body) return;
        const height = Math.max(body.scrollHeight, body.getBoundingClientRect().bottom);
        // Keep a useful viewport for overlays and for layouts that size themselves to the frame.
        const next = Math.ceil(height > 0 ? height : 360);
        if (next === lastHeight) return;
        lastHeight = next;
        send('height', next);
      });
    };
    window.addEventListener('DOMContentLoaded', () => {
      const observer = new ResizeObserver(resize);
      observer.observe(document.body);
      resize();
    });
    window.addEventListener('load', resize);
    window.addEventListener('resize', resize);
  }

  function startIsolatedViewer(payload, bridgeSource) {
    const content = document.querySelector('#content');
    const log = document.querySelector('#log');
    const status = document.querySelector('#status');
    const runButton = document.querySelector('#rerun');
    const stopButton = document.querySelector('#stop');
    const frames = new Map();
    const report = (name, text, type) => {
      const line = document.createElement('li');
      line.dataset.kind = type;
      line.textContent = name + ' · ' + text;
      if (log.childElementCount >= 60) log.firstElementChild.remove();
      log.append(line);
      log.scrollTop = log.scrollHeight;
    };
    window.addEventListener('message', event => {
      if (event.origin !== 'null') return;
      const frame = frames.get(event.source), message = event.data;
      if (!frame || !message || message.channel !== 'rph-review-preview') return;
      const value = message.value;
      if (message.kind === 'height' && Number.isFinite(value) && value > 0) {
        frame.height = Math.min(16000, Math.max(44, Math.ceil(value))) + 'px';
        if (!frame.pendingResize) frame.pendingResize = requestAnimationFrame(() => {
          frame.pendingResize = 0;
          if (frame.iframe.isConnected && frame.iframe.style.height !== frame.height) frame.iframe.style.height = frame.height;
        });
      } else if (typeof value === 'string' && (message.kind === 'command' || message.kind === 'error')) {
        const now = performance.now();
        if (now - frame.logSince >= 1000) { frame.logSince = now; frame.logCount = 0; }
        if (frame.logCount++ < 30) report(frame.name, value.slice(0, 2000), message.kind);
      }
    });
    function stop() {
      frames.clear();
      content.replaceChildren();
      status.textContent = '已停止运行';
      stopButton.disabled = true;
    }
    function run() {
      stop();
      log.replaceChildren();
      status.textContent = '交互预览运行中';
      stopButton.disabled = false;
      for (const { name, html, frame, error } of payload.parts) {
        const group = document.createElement('section');
        const label = document.createElement('h2');
        label.textContent = name;
        group.append(label);
        content.append(group);
        if (error) {
          const note = document.createElement('p');
          note.textContent = error;
          group.append(note);
          continue;
        }
        const iframe = document.createElement('iframe');
        iframe.title = name;
        iframe.setAttribute('sandbox', 'allow-scripts');
        iframe.credentialless = true;
        iframe.referrerPolicy = 'no-referrer';
        // The tab inherits no live connection to the review page. In each frame, keep network,
        // nested documents and form submissions out of the regular preview.
        const framePolicy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'; frame-src 'none'";
        iframe.srcdoc = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<meta http-equiv="Content-Security-Policy" content="' + framePolicy + '">' +
          (frame ? payload.frameStyle : payload.messageStyle) +
          '<script>' + bridgeSource + '<\/script>' + html;
        let loaded = false;
        iframe.addEventListener('load', () => {
          if (!loaded) { loaded = true; return; }
          frames.delete(iframe.contentWindow);
          iframe.remove();
          report(name, '预览已停止，卡内页面尝试跳转。', 'error');
        });
        group.append(iframe);
        frames.set(iframe.contentWindow, { iframe, name, logSince: performance.now(), logCount: 0 });
      }
    }
    document.querySelector('#close').addEventListener('click', () => { stop(); window.close(); });
    if (window.opener !== null || !('credentialless' in HTMLIFrameElement.prototype)) {
      status.textContent = '无法建立无凭据隔离预览，请用支持 credentialless iframe 的浏览器。';
      runButton.disabled = true;
      stopButton.disabled = true;
      return;
    }
    document.title = payload.title + ' · 审核台交互预览';
    document.querySelector('#title').textContent = payload.title;
    document.querySelector('#note').textContent = payload.note;
    runButton.addEventListener('click', run);
    stopButton.addEventListener('click', stop);
    run();
  }

  function openIsolatedPreview(title, parts, note = '') {
    const ready = parts.map(part => {
      if (part.text?.length > 8 * 1024 * 1024) {
        return { name: part.name, error: '单个预览超过 8 MiB，请查看源码。' };
      }
      return { name: part.name, html: cleanPreviewMarkup(part.text || ''), frame: part.frame, error: part.error };
    });
    // Keep arbitrary card text inside a JSON value even at the HTML script boundary.
    const scriptJson = value => JSON.stringify(value).replace(/[<\u2028\u2029]/g, char =>
      '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
    const payload = scriptJson({
      title, parts: ready, note, frameStyle: PREVIEW_HOST_RESET, messageStyle: PREVIEW_MESSAGE_STYLE
    });
    // Inline code is allowed in this shell so srcdoc can inherit a compatible policy.
    // Card content is serialized only as data and enters the DOM of a child frame.
    const shellPolicy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src about:; img-src data: blob:; media-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'";
    const page = `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="${shellPolicy}">
      <meta name="referrer" content="no-referrer"><title>审核台交互预览</title>
      <style>
        *{box-sizing:border-box}body{margin:0;background:#f1f5f9;color:#172554;font:14px/1.55 system-ui,sans-serif}
        header{padding:12px 20px;background:#fff;border-bottom:1px solid #cbd5e1;position:sticky;top:0;z-index:1}
        header div{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
        h1{font-size:17px;margin:0 auto 0 0;overflow-wrap:anywhere}p{margin:5px 0;color:#475569}
        button{border:1px solid #94a3b8;border-radius:6px;padding:5px 9px;background:#fff;color:#172554;cursor:pointer}
        button:disabled{opacity:.45;cursor:default}#close{background:#1e3a8a;color:#fff}
        main{display:grid;grid-template-columns:minmax(0,1fr) minmax(230px,310px);gap:14px;max-width:1350px;margin:0 auto;padding:14px}
        section,aside{background:#fff;border:1px solid #cbd5e1;border-radius:8px;margin-bottom:10px;overflow:hidden}
        aside{position:sticky;top:145px;align-self:start;padding:0 10px}
        h2{margin:0;padding:6px 9px;background:#e8eef8;font-size:12px;overflow-wrap:anywhere}
        aside h2{margin:0 -10px}section p{padding:0 9px}iframe{display:block;width:100%;height:360px;border:0}
        #log{max-height:45vh;overflow:auto;padding-left:18px;overflow-wrap:anywhere}li{margin-bottom:5px;white-space:pre-wrap}
        li[data-kind=error]{color:#b91c1c}@media(max-width:690px){main{display:flex;flex-direction:column}aside{position:static;width:100%}}
      </style>
      <body><header><div><h1 id="title">隔离交互预览</h1><button id="rerun">重新运行</button><button id="stop">停止运行</button><button id="close">关闭预览</button></div>
        <p id="status" role="status"></p><p>可点击卡内控件。聊天指令只记录在此页，外链脚本和网络请求受限。</p><p id="note"></p>
      </header><main><div id="content"></div><aside><h2>按钮指令和脚本错误</h2><ol id="log" aria-live="polite"></ol></aside></main>
      <script>(${startIsolatedViewer.toString()})(${payload}, ${scriptJson('(' + previewFrameBridge.toString() + ')()')});<\/script>`;
    const url = URL.createObjectURL(new Blob([page], { type: 'text/html;charset=utf-8' }));
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // Preview the replacement template directly. The authored expression is never executed here.
  function regexReplacementExample(rx, body = "") {
    const explanation = window.RPHubAuditCore.explainRegex(rx.findRegex.replace(/\(\?[ims]\)/g, ''), rx.flags, false);
    let captures = 0;
    const named = new Set();
    function visit(node) {
      if (!node) return;
      if (node.kind === 'capture') {
        captures++;
        if (!/^\d+$/.test(node.label)) named.add(node.label);
      }
      if (node.child) visit(node.child);
      node.nodes?.forEach(visit);
    }
    visit(explanation.tree);
    const references = /\$\$|\$[&`']|\$[0-9]{1,2}|\$<[^>]+>/g;
    const visibleOffsets = new Set();
    if (body) {
      const markup = /(\$<[^>]+>)|<!--[\s\S]*?(?:-->|$)|<(script|style)\b[^>]*>[\s\S]*?(?:<\/\2\s*>|$)|<\/?[a-z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
      let cursor = 0;
      function addVisible(end) {
        for (const match of rx.replaceString.slice(cursor, end).matchAll(references)) visibleOffsets.add(cursor + match.index);
      }
      for (const match of rx.replaceString.matchAll(markup)) {
        addVisible(match.index);
        if (match[1]) visibleOffsets.add(match.index);
        cursor = match.index + match[0].length;
      }
      addVisible(rx.replaceString.length);
    }
    let samples = false, bodyToken;
    const text = rx.replaceString.replace(references, (token, offset) => {
      if (token === '$$') return '$';
      if (visibleOffsets.has(offset) && (!bodyToken || bodyToken === token)) {
        const group = Number(token.slice(1));
        if (token === '$&' || token[1] === '<' && named.has(token.slice(2, -1)) || group > 0 && group <= captures) {
          samples = true;
          bodyToken = token;
          return body;
        }
      }
      if (token === '$&' || token === "$`" || token === "$'") {
        samples = true;
        return token === '$&' ? '示例内容' : '';
      }
      if (token[1] === '<') {
        if (!named.has(token.slice(2, -1))) return token;
        samples = true;
        return '1';
      }
      const index = Number(token.slice(1));
      if (index > 0 && index <= captures) { samples = true; return String(index); }
      const first = Number(token[1]);
      if (token.length === 3 && first > 0 && first <= captures) { samples = true; return token[1] + token[2]; }
      return token;
    });
    return { text, samples, hasBody: !!bodyToken };
  }

  function mountRegexPreviews(m, signal) {
    panel.addEventListener('click', event => {
      const button = event.target.closest('[data-rph-regex-preview], [data-rph-regex-interactive]');
      if (!button) return;
      const interactive = button.hasAttribute('data-rph-regex-interactive');
      const index = Number(interactive ? button.dataset.rphRegexInteractive : button.dataset.rphRegexPreview);
      const rx = m.regexScripts[index];
      const owner = button.closest('.rph-rx-block');
      const region = owner?.querySelector('[data-rph-regex-view]');
      if (!rx?.replaceString || !region) return;
      const target = region.querySelector('[data-rph-regex-effect]');
      if (!interactive && !region.hidden) {
        clearPreviewFrames(target);
        region.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        button.textContent = '预览替换内容';
        return;
      }
      const { text, samples } = regexReplacementExample(rx);
      const note = samples ? '捕获组和匹配引用用示例值展示。' : '按此脚本的替换模板直接展示。';
      const title = rx.name || '正则 #' + (index + 1);
      if (interactive) {
        if (!event.isTrusted) return;
        openIsolatedPreview(title, previewParts(text).map(part => ({ ...part, name: title })), note);
        return;
      }
      region.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      button.textContent = '收起预览';
      region.querySelector('[data-rph-regex-note]').textContent = note;
      for (const part of previewParts(text)) mountPreviewFrame(target, part.text, { frame: part.frame });
      target.hidden = !target.childElementCount;
    }, { signal });
    signal.addEventListener('abort', () => {
      for (const region of panel.querySelectorAll('[data-rph-regex-effect]')) clearPreviewFrames(region);
    }, { once: true });
  }

  // A wheel or swipe inside a sandboxed document does not always reach the outer preview.
  // Preserve the card's own scrollable regions, then route any remaining gesture to the panel.
  function connectPreviewScroll(doc, viewport) {
    function canScroll(node, delta) {
      return delta < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1;
    }
    function forward(event, delta) {
      if (!delta || !event.cancelable || event.defaultPrevented) return;
      for (let node = event.target; node && node.nodeType === 1; node = node.parentElement) {
        if (canScroll(node, delta) && /^(auto|scroll|overlay)$/.test(doc.defaultView.getComputedStyle(node).overflowY)) return;
      }
      const before = viewport.scrollTop;
      viewport.scrollTop += delta;
      const consumed = viewport.scrollTop - before;
      const remaining = delta - consumed;
      if (!consumed && (!remaining || !canScroll(panel, remaining))) return;
      event.preventDefault();
      if (remaining) panel.scrollTop += remaining;
    }
    doc.addEventListener('wheel', event => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const scale = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? viewport.clientHeight : 1;
      forward(event, event.deltaY * scale);
    }, { passive: false });
    let touch;
    doc.addEventListener('touchstart', event => {
      touch = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    doc.addEventListener('touchmove', event => {
      const previous = touch;
      touch = event.touches.length === 1 ? event.touches[0] : null;
      if (!previous || !touch) return;
      const delta = previous.clientY - touch.clientY;
      if (Math.abs(delta) > Math.abs(previous.clientX - touch.clientX)) forward(event, delta);
    }, { passive: false });
  }

  function mountPreviewFrame(parent, text, { frame = false, remote = false } = {}) {
    if (!text.trim()) return;
    if (text.length > 8 * 1024 * 1024) {
      const note = document.createElement('p');
      note.textContent = '预览内容超过 8 MiB，请通过源码核对。';
      parent.append(note);
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.className = 'rph-html-preview';
    iframe.title = frame ? 'RP-Hub HTML 效果' : 'RP-Hub 消息效果';
    iframe.setAttribute('sandbox', 'allow-same-origin');
    iframe.referrerPolicy = 'no-referrer';
    const external = remote ? ' https:' : '';
    const csp = `default-src 'none'; style-src 'unsafe-inline'${external}; img-src data:${external}; media-src data:${external}; font-src data:${external}; form-action 'none'; base-uri 'none'`;
    const style = frame ? PREVIEW_HOST_RESET : PREVIEW_MESSAGE_STYLE;
    const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}">${style}`;
    const cleaned = cleanPreviewMarkup(text).replace(/<(iframe|object|embed)\b[^>]*>(?:[\s\S]*?<\/\1\s*>)?/gi, '');
    iframe.srcdoc = '<!doctype html>' + head + cleaned;
    iframe.addEventListener('load', () => {
      const doc = iframe.contentDocument;
      if (!doc?.body) return;
      doc.addEventListener('click', event => {
        if (event.target.closest?.('a, area, [data-slash]')) event.preventDefault();
      }, true);
      connectPreviewScroll(doc, parent);
      let height = 0;
      const measure = () => {
        if (!iframe.isConnected) { observer.disconnect(); return; }
        const next = Math.min(16000, Math.max(32, doc.body.scrollHeight + 4, Math.ceil(doc.body.getBoundingClientRect().bottom) + 4));
        if (next !== height) iframe.style.height = (height = next) + 'px';
      };
      const observer = new ResizeObserver(measure);
      observer.observe(doc.body);
      iframe.rphDisconnect = () => observer.disconnect();
      measure();
    }, { once: true });
    parent.append(iframe);
  }

  function clearPreviewFrames(container) {
    for (const iframe of container.querySelectorAll('iframe')) iframe.rphDisconnect?.();
    container.replaceChildren();
  }

  const BODY_PREVIEW_SAMPLE = [
    '窗外的雨刚停，青石路上还映着灯光。她把手里的信封放到桌上，示意你先坐下。',
    '“车站那边传来消息，今晚有一班临时列车。”她摊开地图，指着北门旁的一条小路。',
    '你走到窗边，远处的钟敲了三下。街角的灯亮了。'
  ].join('\n\n');

  function renderImportPreview(m) {
    const rows = m.audit?.openings || [], templates = m.previewTemplates || [];
    const rules = m.regexScripts.filter(rx => rx.replaceString && !rx.disabled && (!rx.promptOnly || rx.markdownOnly)
      && (!Array.isArray(rx.placement) || rx.placement.includes(2)));
    const sources = [rows.length ? rows.length + ' 个开场' : '', templates.length ? templates.length + ' 个初始 UI' : '', '正文美化'].filter(Boolean);
    return `<details class="rph-import-preview" id="rph-preview-anchor">
      <summary class="rph-preview-heading">
        <span><strong>导入效果预览</strong><small>${sources.join(' · ')}</small></span>
        <span class="rph-preview-revision"><small>RP-Hub ${esc(window.RPHubAuditCore.HOST_REVISION)}</small><span class="rph-preview-chevron" aria-hidden="true"></span></span>
      </summary>
      <div class="rph-preview-body">
        <div class="rph-preview-toolbar">
          <div class="rph-preview-modes" role="group" aria-label="预览内容">
            <button type="button" data-rph-preview-mode="opening" aria-pressed="true">开场与 UI</button>
            <button type="button" data-rph-preview-mode="body" aria-pressed="false">正文美化</button>
          </div>
          <div class="rph-preview-controls">
            <label><input type="checkbox" data-rph-preview-remote> 静态外链素材</label>
            <label><input type="checkbox" data-rph-preview-wide> 加宽面板</label>
          </div>
        </div>
        <div data-rph-preview-pane="opening">
          <div class="rph-preview-controls">
            <label>开场 <select data-rph-opening-select>${rows.length ? rows.map((row, i) => `<option value="${i}">${row.imported ? '主开场' : '兼容开场 · ' + esc(row.sourcePath)}</option>`).join('') : '<option>没有可预览的开场</option>'}</select></label>
            <label><input type="checkbox" data-rph-preview-ui ${templates.length ? 'checked' : 'disabled'}> 初始 UI${templates.length ? ' · ' + templates.length : ''}</label>
            <button type="button" class="rph-html-toggle" data-rph-opening-interactive${(m.audit?.security?.tier === 'HIGH' || m.audit?.security?.tier === 'CRITICAL' || m.audit?.security?.scanComplete === false) ? ' disabled title="高危卡片或扫描未完整，已禁用交互预览"' : ''}>打开隔离交互预览</button>
          </div>
          <div data-rph-opening-status class="rph-preview-note"></div>
          <div class="rph-preview-viewport" data-rph-opening-result tabindex="0" role="region" aria-label="开场与 UI 预览，可上下滚动"></div>
          ${rows.length ? `<details data-rph-opening-source><summary>查看原文、显示结果和模型上下文</summary><div data-rph-opening-text></div></details>` : ''}
        </div>
        <div data-rph-preview-pane="body" hidden>
          <div class="rph-preview-controls">
            <label>展示方式 <select data-rph-body-rule>
              <option value="">按整套显示规则处理示例正文</option>
              ${rules.map(rx => `<option value="${rx.index}">单条模板 · ${esc(rx.name || '正则 #' + (rx.index + 1))}</option>`).join('')}
            </select></label>
            <button type="button" class="rph-html-toggle" data-rph-body-interactive disabled>打开隔离交互预览</button>
          </div>
          <div class="rph-preview-note" data-rph-body-status aria-live="polite"></div>
          <div class="rph-preview-viewport" data-rph-body-result tabindex="0" role="region" aria-label="正文美化预览，可上下滚动" hidden></div>
        </div>
      </div>
    </details>`;
  }

  function mountImportPreview(m, signal) {
    mountRegexPreviews(m, signal);
    const box = panel.querySelector('.rph-import-preview');
    const jump = panel.querySelector('[data-rph-preview-jump]');
    if (!box) return;
    jump.hidden = false;
    const find = selector => box.querySelector(selector);
    const openingResult = find('[data-rph-opening-result]');
    const bodyResult = find('[data-rph-body-result]');
    const bodyStatus = find('[data-rph-body-status]');
    const bodyRule = find('[data-rph-body-rule]');
    const assets = find('[data-rph-preview-remote]');
    const select = find('[data-rph-opening-select]');
    const showUi = find('[data-rph-preview-ui]');
    const source = find('[data-rph-opening-source]');
    const sourceText = find('[data-rph-opening-text]');
    const openInteractive = find('[data-rph-opening-interactive]');
    const bodyInteractive = find('[data-rph-body-interactive]');
    let mode = 'opening', openingParts = [], bodyParts = [], bodyNote = '', sampleResult, samplePending;

    function drawSource() {
      const row = currentRow();
      if (!box.open || !source?.open || !row) return;
      sourceText.replaceChildren();
      for (const [name, value] of [['卡内原文', row.text], ['显示结果', row.display], ['首轮模型上下文', row.prompt]]) {
        const caption = document.createElement('b'), pre = document.createElement('pre');
        caption.textContent = name;
        pre.className = 'rph-code-box';
        pre.textContent = value || '（空）';
        sourceText.append(caption, pre);
      }
    }
    function currentRow() { return m.audit?.openings?.[Number(select.value)]; }

    function mountParts(target, parts) {
      for (const part of parts) {
        if (part.caption || part.error) {
          const label = document.createElement('div');
          label.className = part.error ? 'rph-preview-note' : 'rph-preview-caption';
          label.textContent = part.error || part.name;
          target.append(label);
        }
        if (!part.error) mountPreviewFrame(target, part.text, { frame: part.frame, remote: assets.checked });
      }
      target.hidden = !target.childElementCount;
    }

    function drawOpening() {
      clearPreviewFrames(openingResult);
      const row = currentRow();
      find('[data-rph-opening-status]').textContent = row
        ? [row.imported ? '' : '当前宿主导入时只读取 first_mes', row.status,
           row.regexNames.length ? '显示命中 ' + row.regexNames.join('、') : '',
           row.promptNames.length ? '上下文命中 ' + row.promptNames.join('、') : '',
           row.skipped.length ? '未执行 ' + row.skipped.join('、') : ''].filter(Boolean).join(' · ')
        : '卡片未提供原生主开场。';
      const templateParts = (placement, label) => showUi.checked
        ? m.previewTemplates.filter(item => item.placement === placement).map(item => ({
          name: item.name + ' · ' + label, caption: true, text: item.html, frame: true, error: item.error
        }))
        : [];
      openingParts = [
        ...templateParts('top', '顶部 UI'),
        ...(row?.display.trim() ? previewParts(row.display).map(part => ({
          ...part, name: row.imported ? '主开场' : '兼容开场'
        })) : []),
        ...templateParts('bottom', '底部 UI')
      ];
      mountParts(openingResult, openingParts);
      openInteractive.disabled = !openingParts.some(part => part.text);
      drawSource();
    }

    function showBody(text, title, note) {
      bodyNote = note;
      bodyStatus.textContent = note;
      bodyParts = text.trim() ? previewParts(text).map(part => ({ ...part, name: title })) : [];
      mountParts(bodyResult, bodyParts);
      bodyInteractive.disabled = !bodyParts.length;
    }

    function drawBody() {
      clearPreviewFrames(bodyResult);
      bodyResult.hidden = true;
      bodyParts = [];
      bodyInteractive.disabled = true;
      const rx = bodyRule.value === '' ? null : m.regexScripts[Number(bodyRule.value)];
      if (rx) {
        const result = regexReplacementExample(rx, BODY_PREVIEW_SAMPLE);
        showBody(result.text, rx.name || '正则替换模板', result.hasBody
          ? '单条模板示意 · 用示例正文填入可见的捕获内容。'
          : '单条模板示意 · 这个替换串没有可直接填入正文的位置。');
        return;
      }
      if (sampleResult) {
        if (sampleResult.error) {
          showBody(BODY_PREVIEW_SAMPLE, '示例正文', '显示规则试跑未完成 · ' + sampleResult.error);
          return;
        }
        const { text, matched, skipped, invalid } = sampleResult;
        const note = [
          matched.length ? '示例正文实际命中 ' + matched.join('、') : '示例正文未命中，可选择单条模板查看容器。',
          skipped.length ? '已跳过 ' + skipped.join('、') : '',
          invalid.length ? '表达式无效 ' + invalid.join('、') : '',
          !text.trim() ? '显示结果为空' : ''
        ].filter(Boolean).join(' · ');
        showBody(text, '正文美化', note);
        return;
      }
      bodyStatus.textContent = '正在用示例正文试跑显示规则…';
      if (samplePending) return;
      const perf = m.audit?.stats?.regexPerformance;
      samplePending = runAuditJob(m.rawJson, {
        sample: { text: BODY_PREVIEW_SAMPLE, role: 'assistant', sample: '正文美化示例' },
        timeouts: perf?.timeouts, skipAll: perf?.skipAll
      }, signal).then(result => { sampleResult = result; }, error => {
        sampleResult = { error: error.message || '无法完成检测' };
      }).finally(() => {
        samplePending = null;
        if (!signal.aborted && box.open && mode === 'body' && bodyRule.value === '') drawBody();
      });
    }

    function drawActive() {
      if (!box.open) return;
      if (mode === 'opening') drawOpening(); else drawBody();
    }
    for (const button of box.querySelectorAll('[data-rph-preview-mode]')) {
      button.addEventListener('click', () => {
        if (mode === button.dataset.rphPreviewMode) return;
        mode = button.dataset.rphPreviewMode;
        for (const control of box.querySelectorAll('[data-rph-preview-mode]')) {
          control.setAttribute('aria-pressed', String(control === button));
        }
        for (const pane of box.querySelectorAll('[data-rph-preview-pane]')) pane.hidden = pane.dataset.rphPreviewPane !== mode;
        clearPreviewFrames(mode === 'opening' ? bodyResult : openingResult);
        drawActive();
      });
    }
    openInteractive.addEventListener('click', event => {
      if (event.isTrusted) openIsolatedPreview(m.charName || '导入效果', openingParts);
    });
    bodyInteractive.addEventListener('click', event => {
      if (event.isTrusted) openIsolatedPreview(bodyParts[0]?.name || '正文美化', bodyParts, bodyNote);
    });
    for (const control of [select, showUi, assets, bodyRule]) control.addEventListener('change', drawActive);
    find('[data-rph-preview-wide]').addEventListener('change', event => {
      panel.classList.toggle('rph-preview-wide', event.target.checked);
    });
    source?.addEventListener('toggle', drawSource);
    function clear() {
      clearPreviewFrames(openingResult);
      clearPreviewFrames(bodyResult);
      sourceText?.replaceChildren();
    }
    box.addEventListener('toggle', () => { if (box.open) drawActive(); else clear(); });
    signal.addEventListener('abort', () => {
      jump.hidden = true;
      panel.classList.remove('rph-preview-wide');
      clear();
    }, { once: true });
  }

  function renderSecurityCard(sec) {
    if (!sec) return '';
    const lamps = { CRITICAL: 'CRITICAL 致命阻断', HIGH: 'HIGH 高危告警', MEDIUM: 'MEDIUM 需复核', SAFE: 'SAFE 安全' };
    const descs = {
      CRITICAL: '检出疑似 XSS 注入、后台越权、SSRF 内网探测或敏感凭据窃取外传，严禁直接通过！',
      HIGH: '检出高风险脚本执行、敏感存储读取或可疑外发请求，请展开证据链核查。',
      MEDIUM: '发现需人工留意的外部资源、自家本地存档或卡内 UI 框架，未发现外发窃密。',
      SAFE: '未发现可疑脚本、窃密链、SSRF 或异常外发行为。',
    };
    const tier = sec.tier || 'SAFE';
    const media = sec.safeMediaAssets || [];
    const findings = sec.findings || [];
    const sus = sec.suspiciousUrls || [];
    const assets = sec.assets || [];
    const evHtml = findings.map(f => {
      const pcls = (f.tier === 'CRITICAL' || f.tier === 'HIGH') ? 'bad' : 'warn';
      return '<div class="rph-sec-ev">' +
        '<div><span class="rph-sec-pill ' + pcls + '">' + esc(f.tier) + '</span> <b>' + esc(f.title || f.code) + '</b> <span style="color:#64748b;font-size:11px;">' + esc(f.sourcePath || '') + '</span></div>' +
        (f.impact ? '<div style="color:#475569;font-size:11px;margin-top:2px;">' + esc(f.impact) + '</div>' : '') +
        '<pre>' + esc(String(f.evidence || '').slice(0, 320)) + '</pre>' +
      '</div>';
    }).join('');
    const rows = [
      ...media.map(x => '<tr><td><span class="rph-sec-pill safe">SAFE_MEDIA</span></td><td>' + esc(x.kind || 'media') + '</td><td>' + esc(x.url) + '</td><td>' + esc(x.sourcePath || '') + '</td></tr>'),
      ...sus.map(x => '<tr><td><span class="rph-sec-pill ' + ((x.tier === 'CRITICAL' || x.tier === 'HIGH') ? 'bad' : 'warn') + '">' + esc(x.tier || 'WARN') + '</span></td><td>' + esc(x.reason || '') + '</td><td>' + esc(x.url) + '</td><td>' + esc(x.sourcePath || '') + '</td></tr>'),
      ...assets.map(x => '<tr><td><span class="rph-sec-pill warn">' + esc(x.kind || 'asset') + '</span></td><td>' + esc(x.method || '') + '</td><td>' + esc(x.url) + '</td><td>' + esc(x.sourcePath || '') + '</td></tr>'),
    ].join('');
    const tableHtml = rows ? '<table class="rph-sec-table"><thead><tr><th style="width:92px">分级</th><th style="width:100px">类型/原因</th><th>URL</th><th style="width:110px">来源字段</th></tr></thead><tbody>' + rows + '</tbody></table>' : '';
    const detailCount = findings.length + media.length + sus.length + assets.length;
    return '<section id="rph-sec-anchor" class="rph-sec-card is-' + esc(tier) + '" aria-label="四级代码安全体检">' +
      '<div class="rph-sec-head">' +
        '<strong>🛡️ ' + esc(lamps[tier] || tier) + '</strong>' +
        '<span class="rph-sec-pill safe">SAFE_MEDIA ' + media.length + '</span>' +
        (findings.length ? '<span class="rph-sec-pill ' + ((tier === 'CRITICAL' || tier === 'HIGH') ? 'bad' : 'warn') + '">线索 ' + findings.length + ' 项</span>' : '') +
      '</div>' +
      '<div class="rph-sec-desc">' + esc(descs[tier] || '') + '</div>' +
      (detailCount ? '<details class="rph-sec-details"' + ((tier === 'CRITICAL' || tier === 'HIGH') ? ' open' : '') + '><summary>展开证据链与外链分类表（' + detailCount + '）</summary>' + (evHtml || '<div style="margin-top:6px;color:#64748b">无风险线索</div>') + tableHtml + '</details>' : '') +
    '</section>';
  }

  function renderFull(m) {
    return renderSecurityCard(m.audit?.security) + renderAuditReport(m) + renderOverview(m) + renderWorldBooks(m) + renderRegexScripts(m) + renderUiTemplates(m) + renderOther(m);
  }

  function renderOverview(m) {
    return `<div class="rph-section">
      <div class="rph-section-title">卡片概览</div>
      <div class="rph-summary-grid">
        <div class="rph-summary-card"><div class="rph-summary-value">${fmt(m.firstFloorChars)}</div><div class="rph-summary-label">首楼字数</div></div>
        <div class="rph-summary-card"><div class="rph-summary-value">${fmt(m.weCnt)}</div><div class="rph-summary-label">世界书条目</div></div>
        <div class="rph-summary-card"><div class="rph-summary-value">${fmt(m.wCh)}</div><div class="rph-summary-label">世界书内容字数</div></div>
        <div class="rph-summary-card"><div class="rph-summary-value">${fmt(m.constantWbChars)}</div><div class="rph-summary-label">常驻世界书字符数</div></div>
        <div class="rph-summary-card"><div class="rph-summary-value">≈${fmt(m.wbTokens)}</div><div class="rph-summary-label">世界书 Token</div></div>
        <div class="rph-summary-card"><div class="rph-summary-value">≈${fmt(m.constantWbTokens)}</div><div class="rph-summary-label">常驻世界书 Token</div></div>
        <div class="rph-summary-card"><div class="rph-summary-value">${fmt(m.rxCnt)}</div><div class="rph-summary-label">正则脚本</div></div>
        <div class="rph-summary-card"><div class="rph-summary-value">${fmt(m.tplCnt)}</div><div class="rph-summary-label">UI 模板</div></div>
      </div>
      <div class="rph-field"><span class="rph-field-label">角色名称</span><span class="rph-field-value">${esc(m.charName || '未命名角色')}</span></div>
    </div>`;
  }

  /** 区块3：世界书（可展开） */
  function renderWorldBooks(m) {
    if (m.weCnt === 0) {
      return `<div class="rph-expand-header" style="cursor:default;opacity:.5">
        <span style="width:12px;text-align:center;color:#d1d5db">-</span>
        世界书 <span class="rph-expand-count">(无条目)</span>
      </div>`;
    }

    const indexedEntries = m.wbEntries.map((entry, i) => ({ entry, i }));
    const groups = [
      { label: '常驻条目', items: indexedEntries.filter(({ entry }) => entry.constant) },
      { label: '关键词匹配', items: indexedEntries.filter(({ entry }) => !entry.constant && !hasRealRegexKey(entry)) },
      { label: '正则匹配', items: indexedEntries.filter(({ entry }) => !entry.constant && hasRealRegexKey(entry)) },
    ];

    const initCount = Math.min(indexedEntries.length, WB_PAGE_SIZE);
    _wbRenderedCount = initCount;
    const entriesHtml = indexedEntries.slice(0, initCount).map(({ entry, i }) => renderOneWbEntry(entry, i, m)).join('');
    const remCnt = indexedEntries.length - initCount;
    const moreBtnHtml = remCnt > 0
      ? `<div id="rph-wb-more-wrap"><button type="button" class="rph-html-toggle" data-rph-wb-more="${initCount}" style="width:100%;padding:8px;margin-top:8px;font-size:12px;">显示更多世界书条目（已显示 ${initCount}/${indexedEntries.length} 条，剩余 ${remCnt} 条）</button></div>`
      : '<div id="rph-wb-more-wrap"></div>';

    function renderOverviewGroup(group) {
      const items = group.items.map(({ entry, i }) => {
        const title = entry.comment || entry.keys?.[0] || `世界书条目 #${i + 1}`;
        return `<div class="rph-overview-item">
          <span class="rph-overview-item-name" title="${esc(title)}">${esc(title)}</span>
          <span class="rph-overview-item-chars">${fmt(entry.charCount)}字</span>
          <button type="button" class="rph-jump-btn" data-rph-jump="${i}">定位</button>
        </div>`;
      }).join('');
      return `<div class="rph-expandable">
        <div class="rph-overview-row" data-rph-toggle>
          <span class="rph-overview-label"><span class="rph-arrow">&#9654;</span>${group.label}</span>
          <span class="rph-overview-value">${group.items.length}/${m.weCnt}</span>
        </div>
        <div class="rph-expand-body">
          <div class="rph-overview-list">${items || '<div class="rph-overview-item"><span class="rph-text-dim">无条目</span></div>'}</div>
        </div>
      </div>`;
    }

    const overviewHtml = `<div class="rph-overview">
      <div class="rph-section-title" style="margin-bottom:5px">世界书总览</div>
      ${groups.map(renderOverviewGroup).join('')}
    </div>`;

    // 搜索框
    // 搜索框（带清除按钮）
    const searchHtml = `<div style="position:relative;margin-bottom:8px">
      <input id="rph-wb-search" type="text" placeholder="搜索触发词 / 备注..."
        style="width:100%;box-sizing:border-box;border:1px solid #e5e7eb;border-radius:6px;padding:6px 28px 6px 10px;font-size:12px;outline:none;color:#374151;background:#fff"
        onfocus="this.style.borderColor='#93c5fd'" onblur="this.style.borderColor='#e5e7eb'">
      <span id="rph-wb-search-clear" style="display:none;position:absolute;right:6px;top:50%;transform:translateY(-50%);cursor:pointer;color:#9ca3af;font-size:14px;line-height:1;padding:2px">&times;</span>
    </div>`;

    const wbLegendHtml = `<aside class="rph-key-legend" aria-label="关键词三色来源图例" style="border:1px solid #e2e8f0;border-radius:8px;margin-bottom:8px;">
      <div class="rph-key-legend-head"><strong>关键词来源 · 点击词看证据</strong><span>二字键标黄</span></div>
      <div class="rph-legend-signals"><span class="rph-legend-red"><b>红</b> 未找到来源</span><span class="rph-legend-yellow"><b>黄</b> 二字 / 非常驻提及</span><span class="rph-legend-green"><b>绿</b> 开场 / 常驻 / 状态栏 / UI</span></div>
      <p>排除所属条目与相同正文副本。单个词红不等于条目进不来：条目标题前的标记取它最好的那个词。颜色只说明来源，不代表审核或安全结论。</p>
    </aside>`;
    return `<div class="rph-expandable rph-expanded" id="rph-wb-anchor">
      <div class="rph-expand-header" data-rph-toggle>
        <span class="rph-arrow">&#9654;</span>
        世界书条目 <span class="rph-expand-count">(${fmt(m.weCnt)}条 · ${fmt(m.wCh)}字)</span>
      </div>
      <div class="rph-expand-body">${wbLegendHtml}${overviewHtml}${searchHtml}<div id="rph-wb-list">${entriesHtml}</div>${moreBtnHtml}</div>
    </div>`;
  }

  /** 区块4：正则脚本（可展开） */
  function renderRegexScripts(m) {
    if (m.rxCnt === 0) {
      return `<div class="rph-expand-header" style="cursor:default;opacity:.5">
        <span style="width:12px;text-align:center;color:#d1d5db">-</span>
        正则脚本 <span class="rph-expand-count">(无)</span>
      </div>`;
    }

    let itemsHtml = '';
    m.regexScripts.forEach((rx, i) => {
      const title = rx.name || `未命名脚本 #${i + 1}`;
      const flags = rx.flags || 'g';
      const visibility = regexVisibilityText(rx);
      const visibilityConflict = rx.markdownOnly && rx.promptOnly;
      const pattern = rx.findRegex || '';
      const replacement = rx.replaceString || '';
      itemsHtml += `<div class="rph-rx-item rph-expandable">
        <div class="rph-entry-header" data-rph-toggle>
          <span class="rph-arrow">&#9654;</span>
          <span class="rph-entry-summary">
            <span class="rph-entry-title">${esc(title)}</span>
            <span class="rph-keywords">
              <span class="rph-keyword">/${esc(flags)}</span>
              <span class="rph-keyword${rx.disabled ? ' rph-keyword-empty' : ''}">${rx.disabled ? '已停用' : '已启用'}</span>
              <span class="rph-keyword rph-keyword-secondary">${esc(regexPlacementText(rx.placement))}</span>
            </span>
          </span>
        </div>
        <div class="rph-entry-body">
          <div class="rph-rx-block">
            <div class="rph-rx-block-title">匹配规则 · 中文解释</div>
            ${renderRegexMeaning(pattern, flags)}
            <div class="rph-code-box${pattern ? '' : ' rph-code-empty'}">${pattern ? esc(pattern) : '未填写正则表达式'}</div>
          </div>
          <div class="rph-rx-block">
            <div class="rph-html-result-head">
              <div class="rph-rx-block-title" style="margin-bottom:0">替换源码</div>
              ${replacement ? `<button type="button" class="rph-html-toggle" data-rph-regex-preview="${i}" aria-expanded="false" aria-controls="rph-regex-view-${i}">预览替换内容</button>` : ''}
            </div>
            ${replacement
              ? `<div data-rph-regex-view id="rph-regex-view-${i}" hidden>
                  <p class="rph-preview-note" data-rph-regex-note></p>
                  <button type="button" class="rph-html-toggle" data-rph-regex-interactive="${i}">打开隔离交互预览</button>
                  <div class="rph-preview-viewport rph-regex-effect" data-rph-regex-effect hidden></div>
                </div>
                <details><summary>展开源码</summary><div class="rph-code-box">${esc(replacement)}</div></details>`
              : '<div class="rph-code-box rph-code-empty">空替换：匹配内容将被删除</div>'}
          </div>
          <div class="rph-rx-block">
            <div class="rph-rx-block-title">应用设置</div>
            <div class="rph-app-grid">
              <div class="rph-app-item"><div class="rph-app-label">运行状态</div><div class="rph-app-value">${rx.disabled ? '停用' : '启用'}</div></div>
              <div class="rph-app-item"><div class="rph-app-label">正则标签</div><div class="rph-app-value rph-mono">${esc(flags)}</div></div>
              <div class="rph-app-item"><div class="rph-app-label">应用消息</div><div class="rph-app-value">${esc(regexPlacementText(rx.placement))}</div></div>
              <div class="rph-app-item"><div class="rph-app-label">生效深度</div><div class="rph-app-value">${esc(regexDepthText(rx))}</div></div>
              <div class="rph-app-item rph-app-wide${visibilityConflict ? ' rph-warning' : ''}"><div class="rph-app-label">可见范围</div><div class="rph-app-value">${esc(visibility)}</div></div>
              <div class="rph-app-item rph-app-wide"><div class="rph-app-label">编辑消息时运行</div><div class="rph-app-value">${rx.runOnEdit ? '是' : '否'}</div></div>
            </div>
          </div>
        </div>
      </div>`;
    });

    return `<div class="rph-expandable" id="rph-rx-anchor">
      <div class="rph-expand-header" data-rph-toggle>
        <span class="rph-arrow">&#9654;</span>
        正则脚本 <span class="rph-expand-count">(${m.rxCnt}个)</span>
      </div>
      <div class="rph-expand-body">${itemsHtml}</div>
    </div>`;
  }

  /** 区块5：UI模板（可展开） */
  function renderUiTemplates(m) {
    if (m.tplCnt === 0) {
      return `<div class="rph-expand-header" style="cursor:default;opacity:.5">
        <span style="width:12px;text-align:center;color:#d1d5db">-</span>
        UI模板 <span class="rph-expand-count">(无)</span>
      </div>`;
    }

    let itemsHtml = '';
    m.uiTemplates.forEach((t, i) => {
      let fields = '';
      fields += `<div class="rph-field"><span class="rph-field-label">启用</span><span class="rph-field-value">${boolIcon(t.enabled)}</span></div>`;
      fields += `<div class="rph-field"><span class="rph-field-label">插入位置</span><span class="rph-field-value">${placementText(t.placement)}</span></div>`;
      if (t.order != null) fields += `<div class="rph-field"><span class="rph-field-label">排序</span><span class="rph-field-value">${t.order}</span></div>`;
      fields += `<div class="rph-field"><span class="rph-field-label">更新模式</span><span class="rph-field-value">${t.updateMode === 'replace' ? '替换' : '合并'}</span></div>`;
      fields += `<div class="rph-field"><span class="rph-field-label">变量数</span><span class="rph-field-value rph-field-num">${t.varCount}</span></div>`;
      fields += `<div class="rph-field"><span class="rph-field-label">HTML长度</span><span class="rph-field-value rph-field-num">${fmt(t.htmlLength)} 字</span></div>`;
      if (t.variableState) {
        fields += `<div style="margin-top:4px"><div class="rph-field-label" style="margin-bottom:2px">变量JSON</div><div class="rph-content-box">${esc(t.variableState)}</div></div>`;
      }
      if (t.variableSchema) {
        fields += `<div style="margin-top:4px"><div class="rph-field-label" style="margin-bottom:2px">变量说明</div><div class="rph-content-box">${esc(t.variableSchema)}</div></div>`;
      }
      const title = t.name || ('模板 #' + (i + 1));
      itemsHtml += `<div class="rph-rx-item">
        <div class="rph-rx-title">${esc(title)}</div>
        ${fields}
      </div>`;
    });

    return `<div class="rph-expandable" id="rph-ui-anchor">
      <div class="rph-expand-header" data-rph-toggle>
        <span class="rph-arrow">&#9654;</span>
        UI 模板 <span class="rph-expand-count">(${m.tplCnt}个)</span>
      </div>
      <div class="rph-expand-body">${itemsHtml}</div>
    </div>`;
  }

  /** 区块6：其他 */
  function renderOther(m) {
    return `<div class="rph-section">
      <div class="rph-section-title">文件信息</div>
      <div class="rph-field"><span class="rph-field-label">角色 JSON</span><span class="rph-field-value rph-field-num">${fmtKB(m.rawKB)}</span></div>
      ${m.mesExample ? `<div class="rph-field"><span class="rph-field-label">示例对话</span><span class="rph-field-value rph-field-num">${fmt(m.mesExample.length)} 字</span></div>` : ''}
    </div>`;
  }

  function renderError(msg) {
    return `<div class="rph-error">${esc(msg)}</div>`;
  }

  // ═══════════════════════════════════════════════════════
  // 7. 卡片加载逻辑
  // ═══════════════════════════════════════════════════════

  let currentCardId = null;
  let currentCardLabel = '';
  let currentMetrics = null;
  let loadSeq = 0;
  let cardAuditController = new AbortController();

  function formatCardHeaderTitle(listName, charName, cardId) {
    const base = String(listName || '').trim();
    const inner = String(charName || '').trim();
    let title = inner && base && inner !== base && base !== cardId
      ? `${base} · 卡内：${inner}`
      : (base && base !== cardId ? base : (inner || cardId));
    return `${title} [#${cardId}]`;
  }

  async function loadCard(cardId, cardName, { force = false } = {}) {
    cardId = String(cardId || '').trim();
    if (!cardId) return;
    currentTemplateRef = null;
    currentCardId = cardId;
    currentCardLabel = String(cardName || '').trim() || cardId;
    currentMetrics = null;
    reviewState.current = null;
    updateDockBar();
    closeKeywordSource(false);
    clearPreviewFrames(bodyEl);
    bodyEl.dataset.rphCardId = cardId;
    const seq = ++loadSeq;
    cardAuditController.abort();
    cardAuditController = new AbortController();
    const { signal } = cardAuditController;

    nameEl.textContent = formatCardHeaderTitle(currentCardLabel, '', cardId);

    // 允许在公开广场或 Cookie 登录会话下直接读卡，不再因无 localStorage token 拦截

    if (force) pngCache.delete(cardId);

    if (pngCache.has(cardId)) {
      const metrics = pngCache.get(cardId);
      if (seq !== loadSeq || currentCardId !== cardId) return;
      metrics.cardId = cardId;
      currentMetrics = metrics;
      nameEl.textContent = formatCardHeaderTitle(currentCardLabel, metrics.charName, cardId);
      bodyEl.innerHTML = renderFull(metrics);
      mountImportPreview(metrics, signal);
      updateDockBar();
      showPanel();
      return;
    }

    // 先从 API 缓存显示快速预览（即时）
    const cached = apiDetailCache.get(cardId);
    if (cached) {
      const apiTitle = String(cached.name || cached.title || cached.card_name || '').trim();
      if (apiTitle) {
        currentCardLabel = apiTitle;
        nameEl.textContent = formatCardHeaderTitle(apiTitle, '', cardId);
      }
      bodyEl.innerHTML = renderQuick(cached);
    } else {
      bodyEl.innerHTML = renderLoading();
    }
    showPanel();

    // 后台下载 PNG 补全完整数据
    try {
      let buf;
      try {
        buf = await authFetchBin('/api/cards/' + encodeURIComponent(cardId) + '/download/file?format=review-json', signal);
      } catch (firstErr) {
        if (firstErr?.name === 'AbortError' || signal.aborted) throw firstErr;
        buf = await authFetchBin('/api/cards/' + encodeURIComponent(cardId) + '/download/file', signal);
      }
      if (seq !== loadSeq || currentCardId !== cardId || signal.aborted) return;
      bodyEl.innerHTML = renderLoading('正在解压角色卡（' + (buf.byteLength / 1048576).toFixed(1) + ' MB）...');
      const json = await parsePng(buf);
      if (seq !== loadSeq || currentCardId !== cardId || signal.aborted) return;
      const wbGuess = (json?.data?.character_book?.entries || json?.character_book?.entries || []).length;
      bodyEl.innerHTML = renderLoading('正在后台体检' + (wbGuess ? '（' + wbGuess + ' 条世界书）' : '') + '...');
      const metrics = await computeMetrics(json, signal);
      if (seq !== loadSeq || currentCardId !== cardId || signal.aborted) return;
      metrics.cardId = cardId;
      currentMetrics = metrics;
      if (!metrics.audit.error) setPngCache(cardId, metrics);
      try { recordCardToMatrix(cardId, metrics); } catch (_) {}
      if (metrics.audit?.security?.tier === 'CRITICAL') alertShield('CRITICAL 致命阻断');
      if (metrics.audit?.security?.tier) _precheckMap.set(cardId, { tier: metrics.audit.security.tier });
      syncListBadges();
      nameEl.textContent = formatCardHeaderTitle(currentCardLabel, metrics.charName, cardId);
      bodyEl.innerHTML = renderFull(metrics);
      mountImportPreview(metrics, signal);
      updateDockBar();
    } catch (e) {
      if (seq !== loadSeq || currentCardId !== cardId || signal.aborted || e?.name === 'AbortError') return;
      bodyEl.innerHTML = (cached ? renderQuick(cached) : '') + renderError('完整数据加载失败: ' + (e.message || '未知错误'));
    }
  }

  // 与页面真实拉取的卡片详情接口保持权威同步：按钮切卡/上下一张/误点容器时自动纠偏到真实卡片
  _onApiCardDetail = (apiCardId, apiCard) => {
    apiCardId = String(apiCardId || '').trim();
    if (!apiCardId) return;
    const apiName = String(apiCard?.name || apiCard?.title || apiCard?.card_name || '').trim();
    if (currentCardId === apiCardId) {
      if (apiName && currentCardLabel === apiCardId) {
        currentCardLabel = apiName;
        nameEl.textContent = formatCardHeaderTitle(apiName, currentMetrics?.charName, apiCardId);
      }
      return;
    }
    loadCard(apiCardId, apiName || apiCardId);
  };

  // ═══════════════════════════════════════════════════════
  // 8. 点击事件委托
  // ═══════════════════════════════════════════════════════

  function isNativeInteractiveTarget(target) {
    return !!target?.closest?.('button, a, input, textarea, select, option, label, [role="button"]');
  }

  function validWorkId(id) {
    id = String(id || '').trim();
    return !!id && !/^(?:\.{1,2}|null|undefined)$|[/?#\\]/i.test(id);
  }
  function findPlazaWorkTarget(target) {
    if (!target?.closest) return null;
    // 1. 广场新版首页卡片 / 榜单条目 / 收藏条目（逆向自 square.js / studio.html）
    const wxCard = target.closest('article.wx-work[data-id]');
    if (wxCard && validWorkId(wxCard.dataset.id)) {
      return { kind: 'card', id: wxCard.dataset.id, box: wxCard, title: wxCard.querySelector('h3,h2,.wx-title,.font-semibold')?.textContent?.trim() || wxCard.dataset.id };
    }
    const boardBtn = target.closest('button.board-entry[data-id]');
    if (boardBtn && validWorkId(boardBtn.dataset.id)) {
      return { kind: 'card', id: boardBtn.dataset.id, box: boardBtn, title: boardBtn.querySelector('strong,h3,.name')?.textContent?.trim() || boardBtn.dataset.id };
    }
    const favLink = target.closest('a.favorite-entry[data-favorite-id]');
    if (favLink && validWorkId(favLink.dataset.favoriteId)) {
      return { kind: 'card', id: favLink.dataset.favoriteId, box: favLink, title: favLink.textContent?.trim() || favLink.dataset.favoriteId };
    }
    // 2. 工作台 / 审核队列 UI 模板卡片
    const tplItem = target.closest('.content-card[class*="border-blue-100"], [class*="border-blue-100"][class*="cursor-pointer"]');
    if (tplItem) {
      const title = tplItem.querySelector('h3')?.textContent?.trim() || '';
      const hrefId = decodeSafe(tplItem.querySelector('a[href*="/ui-templates/"]')?.getAttribute('href')?.match(/\/ui-templates\/([^/?#]+)/)?.[1] || '');
      const tplId = tplItem.dataset.templateId || hrefId || '';
      if (title || validWorkId(tplId)) return { kind: 'template', id: tplId, box: tplItem, title: title || tplId };
    }
    // 3. 工作台 / 审核队列角色卡 (.content-card / img[data-card-id] / thumbnail)
    const directImg = target.closest('img[data-card-id], img[src*="/api/cards/"][src*="/thumbnail"], img[data-lazy-source*="/api/cards/"][data-lazy-source*="/thumbnail"]');
    if (directImg) {
      const rawId = directImg.dataset.cardId
        || decodeSafe(directImg.getAttribute('src')?.match(/\/api\/cards\/([^/?#]+)\/thumbnail/)?.[1] || '')
        || decodeSafe(directImg.dataset.lazySource?.match(/\/api\/cards\/([^/?#]+)\/thumbnail/)?.[1] || '');
      if (validWorkId(rawId)) {
        const box = directImg.closest('.content-card, [class*="cursor-pointer"]') || directImg.parentElement;
        return { kind: 'card', id: rawId, box, title: box?.querySelector('.font-semibold, h3, h2')?.textContent?.trim() || rawId };
      }
    }
    let box = target.closest('.content-card, [class*="cursor-pointer"]');
    while (box) {
      const imgs = box.querySelectorAll('img[data-card-id], img[src*="/api/cards/"][src*="/thumbnail"]');
      if (imgs.length === 1) {
        const img = imgs[0];
        const rawId = img.dataset.cardId || decodeSafe(img.getAttribute('src')?.match(/\/api\/cards\/([^/?#]+)\/thumbnail/)?.[1] || '');
        if (validWorkId(rawId)) return { kind: 'card', id: rawId, box, title: box.querySelector('.font-semibold, h3, h2')?.textContent?.trim() || rawId };
      }
      if (imgs.length > 1) return null;
      box = box.parentElement?.closest?.('.content-card, [class*="cursor-pointer"]') || null;
    }
    return null;
  }

  document.addEventListener('click', (e) => {
    if (panel.contains(e.target) || toggle.contains(e.target)) return;
    if (e.target.closest?.('dialog.rejection-dialog, dialog.rd-window, div.character-detail-overlay')) return;
    const hit = findPlazaWorkTarget(e.target);
    if (!hit) return;
    if (hit.kind === 'card' && isNativeInteractiveTarget(e.target) && !e.target.closest('button.board-entry[data-id], a.favorite-entry[data-favorite-id], article.wx-work[data-id]')) return;
    // 点前高危预检拦截确认
    const check = hit.kind === 'card'
      ? _precheckMap.get(hit.id)
      : (_precheckMap.get('tplId:' + hit.id) || _precheckMap.get('tpl:' + hit.title));
    if (check && (check.tier === 'CRITICAL' || check.tier === 'HIGH') &&
        !confirm('检测到该作品/模板含高危违规代码或内网探测风险，建议先查看审核台安全报告。是否仍要打开？')) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    if (hit.kind === 'card') loadCard(hit.id, hit.title);
    else loadTemplate(hit.title, hit.id);
  }, true);

  /** 加载独立UI模板的指标 */
  let currentTemplateRef = null;
  async function loadTemplate(title, tplId = '', force = false) {
    const seq = ++loadSeq;
    cardAuditController.abort();
    currentCardId = null;
    currentTemplateRef = { title: title || tplId, id: tplId || '' };
    currentCardLabel = '';
    currentMetrics = null;
    reviewState.current = null;
    updateDockBar();
    closeKeywordSource(false);
    clearPreviewFrames(bodyEl);
    bodyEl.dataset.rphCardId = '';
    nameEl.textContent = title;
    bodyEl.innerHTML = renderLoading();
    showPanel();

    // 等 fetch hook 截获的模板详情数据（页面 Vue 的 openTemplateDetail 会请求 /api/ui-templates/:id）
    // 轮询等待最多3秒
    let tplData = null;
    for (let i = 0; i < 15; i++) {
      await new Promise(r => setTimeout(r, 200));
      if (seq !== loadSeq) return;
      for (const [k, v] of apiDetailCache.entries()) {
        if (k.startsWith('tpl_') && v && (v.title === title || v.name === title)) {
          tplData = v;
          break;
        }
      }
      if (tplData) break;
    }

    if (!tplData) {
      bodyEl.innerHTML = renderError('未能获取模板数据');
      return;
    }

    bodyEl.innerHTML = renderStandaloneTemplate(tplData);
  }

  /** 渲染独立UI模板的指标面板 */
  function renderStandaloneTemplate(tpl) {
    const parsed = parseJson(tpl.content);
    const items = collectUiTemplates([parsed]);
    const tplAudit = window.RPHubAuditCore.auditStandaloneTemplate(tpl);
    if (tplAudit.security?.tier === 'CRITICAL') alertShield('CRITICAL 致命阻断');
    const tplEv = window.RPHubAuditCore.buildInternalEvidenceReportV5
      ? window.RPHubAuditCore.buildInternalEvidenceReportV5(tplAudit, { kind: 'template', name: tpl.title || tpl.name || '', cardId: tpl.id || '', ...extractAuthorFields(tpl) })
      : '';
    let html = renderSecurityCard(tplAudit.security) +
      (tplEv ? '<div class="rph-evidence-box"><div style="display:flex;justify-content:space-between;align-items:center"><strong style="color:#b91c1c">对内管理群风险证据单</strong><button type="button" data-rph-review="copy-evidence">复制证据单</button></div><textarea readonly rows="5">' + esc(tplEv) + '</textarea></div>' : '') +
      `<div class="rph-section">
      <div class="rph-section-title">模板信息</div>
      <div class="rph-field"><span class="rph-field-label">标题</span><span class="rph-field-value">${esc(tpl.title || tpl.name || '')}</span></div>
      <div class="rph-field"><span class="rph-field-label">文件大小</span><span class="rph-field-value rph-field-num">${fmtKB(tpl.file_size || (tpl.content || '').length)}</span></div>
      <div class="rph-field"><span class="rph-field-label">子模板数</span><span class="rph-field-value rph-field-num">${items.length}</span></div>
    </div>`;

    if (tpl.description) {
      html += `<div class="rph-section">
        <div class="rph-field-label" style="margin-bottom:4px">简介</div>
        <div class="rph-notes-box">${esc(tpl.description)}</div>
      </div>`;
    }

    if (items.length > 0) {
      let itemsHtml = '';
      items.forEach((t, i) => {
        const name = t.name || t.title || ('模板 #' + (i + 1));
        const vars = t.initialVariableState || t.initialVariables || t.variables || t.variableState || t.previewData || t.sampleData || {};
        const varCount = typeof vars === 'object' && vars !== null ? Object.keys(vars).length : 0;
        const varJson = typeof vars === 'object' && vars !== null ? JSON.stringify(vars, null, 2) : '';
        const htmlLen = asText(t.htmlTemplate ?? t.template ?? t.html ?? t.content ?? t.markup).length;
        const schema = t.variableSchemaText || t.variableSchema || t.variable_schema || t.schemaText || '';

        let fields = '';
        fields += `<div class="rph-field"><span class="rph-field-label">启用</span><span class="rph-field-value">${boolIcon(t.enabled !== false)}</span></div>`;
        fields += `<div class="rph-field"><span class="rph-field-label">插入位置</span><span class="rph-field-value">${placementText(t.placement)}</span></div>`;
        const order = t.order ?? t.sort ?? t.priority ?? null;
        if (order != null) fields += `<div class="rph-field"><span class="rph-field-label">排序</span><span class="rph-field-value">${order}</span></div>`;
        fields += `<div class="rph-field"><span class="rph-field-label">更新模式</span><span class="rph-field-value">${t.updateMode === 'replace' ? '替换' : '合并'}</span></div>`;
        fields += `<div class="rph-field"><span class="rph-field-label">变量数</span><span class="rph-field-value rph-field-num">${varCount}</span></div>`;
        fields += `<div class="rph-field"><span class="rph-field-label">HTML长度</span><span class="rph-field-value rph-field-num">${fmt(htmlLen)} 字</span></div>`;
        if (varJson) {
          fields += `<div style="margin-top:4px"><div class="rph-field-label" style="margin-bottom:2px">变量JSON</div><div class="rph-content-box">${esc(varJson)}</div></div>`;
        }
        if (schema) {
          fields += `<div style="margin-top:4px"><div class="rph-field-label" style="margin-bottom:2px">变量说明</div><div class="rph-content-box">${esc(schema)}</div></div>`;
        }
        itemsHtml += `<div class="rph-rx-item">
          <div class="rph-rx-title">${esc(name)}</div>
          ${fields}
        </div>`;
      });

      html += `<div class="rph-expandable rph-expanded">
        <div class="rph-expand-header" data-rph-toggle>
          <span class="rph-arrow">&#9654;</span>
          子模板 <span class="rph-expand-count">(${items.length}个)</span>
        </div>
        <div class="rph-expand-body">${itemsHtml}</div>
      </div>`;
    }

    return html;
  }

  // ═══════════════════════════════════════════════════════
  // 9. 初始化
  // ═══════════════════════════════════════════════════════




  // ═══════════════════════════════════════════════════════
  // 9. v5.2.2 增强：矩阵、警告台账、点前角标、弹窗预填桥接、URL自动同步
  // ═══════════════════════════════════════════════════════

  const MATRIX_KEY = 'rph-review-matrix-lib-v1';
  const LEDGER_KEY = 'rph-review-warn-ledger-v1';
  function getAuthorKey(meta) {
    return meta?.uploaderUid || (meta?.uploaderName ? 'name:' + meta.uploaderName : '');
  }
  function loadMatrixMap() {
    const m = new Map();
    try {
      const arr = JSON.parse(_origGetItem(MATRIX_KEY) || '[]');
      if (Array.isArray(arr)) arr.forEach(r => { if (r && r.cardId) m.set(String(r.cardId), r); });
    } catch (_) {}
    return m;
  }
  function saveMatrixMap(map) {
    try { _origSetItem(MATRIX_KEY, JSON.stringify([...map.values()].slice(-600))); } catch (_) {}
  }
  function getMatrixMetaForCard(m) {
    const cached = apiDetailCache.get(String(m?.cardId || '')) || {};
    const saved = loadMatrixMap().get(String(m?.cardId || '')) || {};
    return {
      cardId: String(m?.cardId || ''),
      name: m?.audit?.cardName || cached.name || cached.title || saved.name || '',
      ...extractAuthorFields(cached),
      uploaderUid: extractAuthorFields(cached).uploaderUid || saved.uploaderUid || '',
      uploaderName: extractAuthorFields(cached).uploaderName || saved.uploaderName || '',
      uploaderIpHash: saved.uploaderIpHash || '',
      titleFp: saved.titleFp || '',
      bodySimHash: saved.bodySimHash || '',
      promptFp: saved.promptFp || '',
    };
  }
  function evaluateCardMatrixHits(m, meta) {
    try {
      const lib = [...loadMatrixMap().values()].filter(r => r.cardId !== meta.cardId);
      return window.RPHubAuditCore.evaluateMatrixRiskV5 ? window.RPHubAuditCore.evaluateMatrixRiskV5(meta, lib) : [];
    } catch (_) { return []; }
  }
  function recordCardToMatrix(cardId, m) {
    const core = window.RPHubAuditCore;
    const card = core.normalizeCard(m.rawJson);
    const cached = apiDetailCache.get(String(cardId)) || {};
    const map = loadMatrixMap();
    const prev = map.get(String(cardId)) || {};
    const auth = extractAuthorFields(cached);
    map.set(String(cardId), {
      cardId: String(cardId),
      name: m.audit?.cardName || cached.name || cached.title || prev.name || '',
      uploaderUid: auth.uploaderUid || prev.uploaderUid || '',
      uploaderName: auth.uploaderName || prev.uploaderName || '',
      uploaderIpHash: prev.uploaderIpHash || '',
      titleFp: core.catalogFingerprint ? core.catalogFingerprint(card) : (prev.titleFp || ''),
      bodySimHash: core.computeBodySimHashV5 ? core.computeBodySimHashV5(card).replace(/^00000000$/, '') : (prev.bodySimHash || ''),
      promptFp: core.computePromptFingerprintV5 ? core.computePromptFingerprintV5(card) : (prev.promptFp || ''),
      at: Date.now(),
    });
    saveMatrixMap(map);
  }
  function loadWarnLedger() {
    try {
      const data = JSON.parse(_origGetItem(LEDGER_KEY) || '{}');
      return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
    } catch (_) { return {}; }
  }
  function getPriorWarningCount(meta, cardId) {
    const k = getAuthorKey(meta);
    if (!k) return 0;
    const row = loadWarnLedger()[k];
    return Array.isArray(row?.history) ? row.history.filter(h => h.cardId !== String(cardId || '')).length : 0;
  }
  function toggleCardWarning(m, undo) {
    const meta = getMatrixMetaForCard(m);
    const k = getAuthorKey(meta);
    if (!k) return;
    const ledger = loadWarnLedger();
    const history = [...(ledger[k]?.history || [])];
    if (undo) {
      const idx = history.map(h => h.cardId).lastIndexOf(String(m.cardId || ''));
      if (idx < 0) return;
      history.splice(idx, 1);
    } else {
      history.push({ cardId: String(m.cardId || ''), cardName: meta.name, reason: '隐藏R18/标签警告', at: new Date().toISOString() });
    }
    if (!history.length) delete ledger[k];
    else ledger[k] = { uid: meta.uploaderUid, username: meta.uploaderName, count: history.length, history };
    _origSetItem(LEDGER_KEY, JSON.stringify(ledger));
  }
  function exportWarnLedger() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(loadWarnLedger(), null, 2)], { type: 'application/json' }));
    a.download = LEDGER_KEY + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function importWarnLedger() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json';
    inp.onchange = async () => {
      if (!inp.files?.[0]) return;
      try {
        const incoming = JSON.parse(await inp.files[0].text());
        if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) throw new Error('格式错误');
        const merged = loadWarnLedger();
        for (const [k, row] of Object.entries(incoming)) {
          if (!Array.isArray(row?.history)) continue;
          const all = [...(merged[k]?.history || []), ...row.history];
          const uniq = [...new Map(all.map(h => [JSON.stringify(h), h])).values()];
          merged[k] = { uid: String(row.uid || ''), username: String(row.username || ''), count: uniq.length, history: uniq };
        }
        _origSetItem(LEDGER_KEY, JSON.stringify(merged));
        if (reviewState.current) rerenderReviewCard();
      } catch (e) { alert('导入台账失败：' + (e.message || '未知错误')); }
    };
    inp.click();
  }

  // 弹窗内填入文案（仅在广场弹窗自身触发，审核台内不再重复放置填入按钮）
  function getDialogDraftText(m, isPass) {
    const ev = reviewEvaluation(m);
    return String(currentDraft(m, ev, 350, isPass ? 'pass' : (currentMode(m, ev) === 'pass' ? 'reject' : '')) || '').trim();
  }
  function isAutoPrefillEnabled() {
    try { return _origGetItem(AUTO_PREFILL_KEY) === '1'; } catch (_) { return false; }
  }
  async function fillReviewDialog(m, btn) {
    const isPass = !!document.querySelector('dialog.rejection-dialog.approval-note-dialog[open]');
    const field = isPass
      ? document.querySelector('dialog.rejection-dialog.approval-note-dialog[open] textarea[name="note"]')
      : document.querySelector('dialog.rejection-dialog[open]:not(.approval-note-dialog) textarea[name="reason"]');
    const text = getDialogDraftText(m, isPass);
    if (!text) return;
    if (!field) {
      await copyText(text, btn);
      return;
    }
    field.value = text;
    for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
    if (btn) { const old = btn.textContent; btn.textContent = '已填入'; setTimeout(() => { btn.textContent = old; }, 1200); }
  }

  // 在广场退回弹窗和留言通过弹窗顶部自动注入「一键填入审核台文案」与「自动预填」开关
  const _dialogBars = new WeakMap();
  function syncRejectionDialogs() {
    for (const dlg of document.querySelectorAll('dialog.rejection-dialog[open]')) {
      const isPass = dlg.classList.contains('approval-note-dialog');
      const field = dlg.querySelector(isPass ? 'textarea[name="note"]' : 'textarea[name="reason"]');
      if (!field) continue;
      let ui = _dialogBars.get(dlg);
      if (!ui || !ui.bar.isConnected) {
        const bar = document.createElement('div');
        bar.className = 'rph-inline-bar';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = () => { if (reviewState.current) fillReviewDialog(reviewState.current, btn); };
        const autoLbl = document.createElement('label');
        const autoCb = document.createElement('input');
        autoCb.type = 'checkbox';
        autoCb.checked = isAutoPrefillEnabled();
        autoCb.onchange = () => {
          try { _origSetItem(AUTO_PREFILL_KEY, autoCb.checked ? '1' : '0'); } catch (_) {}
          if (autoCb.checked && reviewState.current && !field.value.trim()) {
            fillReviewDialog(reviewState.current, btn);
            dlg.dataset.rphPrefilled = '1';
          }
        };
        autoLbl.append(autoCb, document.createTextNode('打开弹窗自动预填'));
        const cnt = document.createElement('span');
        bar.append(btn, autoLbl, cnt);
        dlg.prepend(bar);
        field.addEventListener('input', syncRejectionDialogs);
        ui = { bar, btn, autoCb, cnt, field, isPass };
        _dialogBars.set(dlg, ui);
      }
      ui.autoCb.checked = isAutoPrefillEnabled();
      const previewText = reviewState.current ? getDialogDraftText(reviewState.current, ui.isPass) : '';
      ui.btn.textContent = (ui.isPass ? '一键填入留言文案' : '一键填入审核台文案') + (previewText ? '（' + previewText.length + '字）' : '');
      ui.btn.disabled = !reviewState.current || !previewText;
      if (isAutoPrefillEnabled() && reviewState.current && previewText && !field.value.trim() && dlg.dataset.rphPrefilled !== '1') {
        dlg.dataset.rphPrefilled = '1';
        field.value = previewText;
        for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
      }
      const maxLen = ui.isPass ? 2000 : 500;
      ui.cnt.textContent = '当前 ' + field.value.length + ' / ' + maxLen + ' 字';
      if (!ui.isPass) {
        const pause = dlg.querySelector('input[name="pause"]');
        if (pause && !ui.hint) {
          const hint = document.createElement('span');
          hint.className = 'rph-inline-hint';
          hint.textContent = '提示：警告/封号建议勾选冷静期或转封号';
          pause.after(hint);
          ui.hint = hint;
        }
        if (ui.hint) {
          const curMode = reviewState.current ? currentMode(reviewState.current, reviewEvaluation(reviewState.current)) : '';
          ui.hint.hidden = curMode !== 'ban';
        }
      }
    }
  }

  // 列表中为高危/同IP卡片挂载醒目小角标
  function syncListBadges() {
    const sel = '.mod-list .content-card, .character-card-list .content-card, article.wx-work[data-id]';
    for (const box of document.querySelectorAll(sel)) {
      const hit = findPlazaWorkTarget(box);
      const check = hit && (hit.kind === 'card' ? _precheckMap.get(hit.id) : (_precheckMap.get('tplId:' + hit.id) || _precheckMap.get('tpl:' + hit.title)));
      const danger = !!(check && (check.tier === 'CRITICAL' || check.tier === 'HIGH'));
      const old = box.querySelector(':scope > .rph-badges');
      if (!danger) { old?.remove(); continue; }
      if (old?.dataset.state === '1') continue;
      if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
      const b = document.createElement('span');
      b.className = 'rph-badges';
      b.dataset.state = '1';
      const tag = document.createElement('b');
      tag.textContent = '高危代码·勿直接点开';
      b.append(tag);
      old?.remove();
      box.append(b);
    }
  }

  // 监听审核台内手工编辑草稿文本，实时保存并标记 dirty（防止后续点芯片覆盖手改）
  panel.addEventListener('input', (e) => {
    const ta = e.target;
    if (!ta?.matches?.('#rph-dock-pop textarea[data-rph-draft]') || !reviewState.current) return;
    const m = reviewState.current;
    const ev = reviewEvaluation(m);
    const mode = currentMode(m, ev);
    const key = reviewCardKey(m);
    reviewState.drafts.set(key + '|' + mode, ta.value);
    reviewState.dirty.add(key + '|' + mode);
    const cnt = document.querySelector('#rph-dock-pop [data-rph-draft-count]');
    if (cnt) {
      const max = mode === 'pass' ? 260 : 350;
      cnt.textContent = ta.value.length + ' / ' + max + ' 字';
      cnt.style.color = meterColor(ta.value.length, mode);
    }
    updateDockBar();
  });

  // 支持 URL 参数 ?open=card&id=xxx 或 #card/xxx 自动加载并持续同步退回框与列表角标
  function syncFromUrlAndDom() {
    syncListBadges();
    syncRejectionDialogs();
    try {
      const params = new URLSearchParams(location.search);
      const urlId = (params.get('open') === 'card' && params.get('id')) || decodeSafe(location.hash.match(/^#card\/([^/?#]+)/)?.[1] || '');
      if (validWorkId(urlId) && currentCardId !== urlId) loadCard(urlId, urlId);
    } catch (_) {}
  }
  const _uiObserver = new MutationObserver(() => {
    clearTimeout(_uiObserver._t);
    _uiObserver._t = setTimeout(() => { syncListBadges(); syncRejectionDialogs(); }, 120);
  });
  _uiObserver.observe(document.body, { childList: true, subtree: true });
  for (const evType of ['popstate', 'hashchange']) window.addEventListener(evType, syncFromUrlAndDom);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panelOpen && !document.querySelector('dialog.rejection-dialog[open]')) hidePanel();
  });
  setTimeout(syncFromUrlAndDom, 400);

  }); // onReady end
})();

