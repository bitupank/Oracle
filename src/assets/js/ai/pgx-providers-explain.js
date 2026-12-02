/* PGX['providers-explain']: the plain-language wording for every ProviderError code, written for designers and
   researchers rather than API experts. describe(conn, env) gathers the facts a message needs (provider name, address,
   model, local or relayed, browser); explainText(code, x) turns them into advice. Used by PGX['providers-errors']. */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['providers-explain'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function (root, dep) {
  'use strict';

  var data = dep('providers-data');
  var base = dep('providers-errors');

  function plural(n, word) {
    n = Math.max(1, Math.round(n));
    return n + ' ' + word + (n === 1 ? '' : 's');
  }

  function waitText(seconds) {
    if (!(seconds > 0)) return 'Wait a minute';
    if (seconds < 90) return 'Wait about ' + plural(seconds, 'second');
    if (seconds < 5400) return 'Wait about ' + plural(seconds / 60, 'minute');
    return 'Wait about ' + plural(seconds / 3600, 'hour');
  }

  function shortText(s) {
    s = String(s || '');
    return s.length > 160 ? s.slice(0, 157) + '...' : s;
  }

  function describe(conn, env) {
    conn = conn || {};
    var t = data.typeInfo(conn.type);
    var u = base.parseUrl(conn.baseUrl || (t && t.defaultBase) || '');
    var relay = Boolean(conn.relay && conn.relay.url);
    return {
      t: t,
      type: conn.type || '',
      model: conn.model ? String(conn.model) : '',
      host: u ? u.host : '',
      base: u ? u.origin + u.pathname.replace(/\/+$/, '') : '',
      relay: relay,
      local: !relay && (Boolean(t && t.local) || Boolean(u && base.isLoopback(u.hostname))),
      label: conn.type === 'openai-compatible' ? (u ? u.host : 'The server') : t ? t.short : 'The AI service',
      env: env || base.detectEnv()
    };
  }

  function localHelp(x, running) {
    var env = x.env;
    var where = x.base || x.host || 'that address';
    var origin = env.protocol === 'file:' || env.origin === 'null' ? 'null' : env.origin || '';
    var name = x.t && x.t.local ? x.label : 'the server';
    var out = running
      ? name.charAt(0).toUpperCase() + name.slice(1) + ' is running at ' + where + ' but is refusing requests from this page. '
      : 'Could not reach ' + name + ' at ' + where + '. Check that it is running. If it is, it may be refusing requests from this page. ';
    if (x.type === 'ollama') {
      out += 'Set OLLAMA_ORIGINS to ' + (origin === 'null' ? 'null (the value browsers use for pages opened from a file)' : origin || 'the address of this page') + ', then restart Ollama.';
    } else if (x.type === 'lmstudio') {
      out += 'In LM Studio, turn on "Enable CORS" in the server settings (or start the server with lms server start --cors), then try again.';
    } else {
      out += 'If this is llama.cpp, start it with --cors-origins including ' + (origin === 'null' ? 'null' : origin || 'the address of this page') + '.';
    }
    if (env.chromium) out += ' Chrome may also ask whether this site can connect to other apps on this computer. Choose Allow, or allow it in the site settings (the icon at the left of the address bar).';
    return out;
  }

  function authText(x) {
    var d = x.detail || {};
    if (d.badKey) return 'The key has a space, a line break or a character that real keys never contain. Copy it again from where you created it and paste it with nothing before or after.';
    if (x.relay) return 'The Oracle server was not let in. Either your sign-in has expired or the ' + x.label + ' key held by the server was refused. Sign in again, and if it still fails ask an admin to check the key in Admin settings.';
    if (x.type === 'azure-openai') return 'Azure OpenAI did not accept the key. An Azure key only works with the resource it belongs to, so check that the address is that resource\'s endpoint, including the right region. If you pasted a Microsoft Entra token instead, it may have expired: get a new one.';
    if (x.local) return 'The server at ' + (x.host || 'that address') + ' asked for a key and did not accept the one given. ' + (x.type === 'lmstudio' ? 'In LM Studio, turn off Require Authentication, or enter the key you set there.' : 'Enter the key the server expects, or clear the key box if it needs none.');
    return x.label + ' did not accept the key. Check that you pasted the whole key with no spaces, and that it is the key for ' + x.label + ': keys from other services do not work here. If the key was deleted or has expired, create a new one and enter it again.';
  }

  function forbiddenText(x) {
    var pm = x.pm || '';
    var m = x.model ? '"' + x.model + '"' : 'that model';
    if (/CORS requests are not allowed/i.test(pm)) return 'Your Anthropic organization does not allow requests from a web page. If this Oracle has a server connection for Claude, use that instead, or ask your organization admin about browser access.';
    if (x.relay) return 'The Oracle server is not allowed to do this with ' + x.label + ', or your account may not have permission. Ask an admin.';
    if (x.local) return localHelp(x, true);
    if (x.type === 'azure-openai') return 'Azure OpenAI refused this request. The key or the signed-in user needs the role "Cognitive Services OpenAI User" on the resource, and the resource\'s network rules must allow this computer.';
    if (/country|region|territory|location/i.test(pm)) return x.label + ' is not available in your country or region, so it refused this request. Try another service.';
    return x.label + ' understood the key but refused this request. The key may not be allowed to use ' + m + ', your account may not be set up for it yet, or ' + x.label + ' may not be offered where you are. Check the model name and your account settings, or try another model.';
  }

  function notFoundText(x) {
    var m = x.model ? '"' + x.model + '"' : 'that model';
    if (x.relay) return 'The Oracle server could not find that model or provider. Ask an admin to check the provider settings.';
    if (x.type === 'ollama') {
      return x.model
        ? 'Ollama does not have a model called ' + m + '. Install it first (in a terminal: ollama pull ' + x.model + ') or choose one from the model list.'
        : 'Ollama answered "not found" at ' + (x.base || 'that address') + '. Check the address: Ollama normally listens at http://localhost:11434.';
    }
    if (x.type === 'lmstudio') return 'LM Studio could not find ' + m + '. Load a model in LM Studio, or choose one from the model list.';
    if (x.type === 'azure-openai') return 'Azure OpenAI could not find the deployment ' + m + '. In the model box type the deployment name you created in Azure (not the model family name), and check that the address belongs to the same resource.';
    if (x.type === 'openai-compatible') return x.label + ' does not know ' + m + ', or the address is wrong. Check the model name, and that the address ends with the version part, for example /v1.';
    return x.label + ' does not know ' + m + '. Check the spelling or choose one from the model list. A model your plan cannot use can also show up as not found.';
  }

  function badRequestText(x) {
    var d = x.detail || {};
    var pm = x.pm || '';
    var m = x.model ? '"' + x.model + '"' : 'the model';
    var example = (x.t && (x.t.basePlaceholder || x.t.defaultBase)) || 'https://api.example.com/v1';
    if (d.needAddress) return 'Enter the server address first, for example ' + example + '.';
    if (d.badAddress) return 'The server address does not look right. Use the full address, for example ' + example + '.';
    if (d.addressCredentials) return 'The server address contains a user name or password. Remove it from the address and put the key in the key box instead.';
    if (d.addressQuery) return 'The server address should end before any "?" or "#". Remove everything from that character on, and put the key in the key box.';
    if (d.unknownType) return 'This connection has a type Oracle does not know. Remove it and add it again.';
    if (d.badVersion) return 'The API version setting contains characters that are not allowed. It should look like 2026-10-21.';
    if (d.nothingToSend) return 'There is nothing to send yet. Type a question first.';
    if (d.redirect) return 'The address of ' + x.label + ' answered with a redirect, and this page does not follow redirects. A common cause is http where https is needed. Use the final address.';
    if (d.filtered) return x.label + '\'s safety filter stopped this request or its answer. Rephrase the question and try again.';
    if (d.length) return 'The answer reached its length limit before any text was written. Raise the maximum answer length in the connection settings, or try again.';
    if (d.relayCode === 'path_not_allowed') return 'The Oracle server does not allow this kind of request for ' + x.label + '. Ask an admin, or switch the connection to the Chat Completions API.';
    if (base.CONTEXT_RE.test(pm)) return 'This conversation is longer than ' + m + ' can read. Start a new chat, use fewer sources, or choose a model with a longer context.';
    if (/temperature|top_p|top_k/i.test(pm)) return 'This model does not accept the temperature setting. Clear it in the connection settings and try again.';
    if (/max_tokens|max_completion_tokens|max_output_tokens/i.test(pm)) return x.label + ' does not accept the maximum answer length setting for this model. Clear it in the connection settings and try again.';
    if (/content[_ ]filter|content management policy|safety/i.test(pm)) return x.label + '\'s safety filter stopped this request or its answer. Rephrase the question and try again.';
    return x.label + ' could not process this request' + (pm ? ' (it said: "' + shortText(pm) + '")' : '') + '. If the conversation is very long, start a new chat. Otherwise check the model name and settings in Connect AI.';
  }

  function serverText(x) {
    var d = x.detail || {};
    if (x.local) return 'The server at ' + (x.host || 'that address') + ' reported an internal error' + (x.pm ? ' ("' + shortText(x.pm) + '")' : '') + '. The model may not have loaded, for example because the computer is short of memory. Check the ' + (x.t && x.t.local ? x.label : 'server') + ' window for details.';
    if (d.midStream) return x.label + ' stopped partway through its answer because of a problem on its side. Wait a minute and try again.';
    if (x.status === 529 || /overload/i.test(x.pm)) return x.label + ' is very busy right now. Wait a minute and try again.';
    return x.label + ' had a problem on its side' + (x.status ? ' (error ' + x.status + ')' : '') + '. This is usually temporary: wait a minute and try again.';
  }

  function networkText(x) {
    var d = x.detail || {};
    var who = x.env.browser ? 'This browser' : 'This computer';
    if (d.timedOut) return x.label + ' did not answer within ' + plural(d.seconds > 0 ? d.seconds : 1, 'second') + '. Check your connection and try again.';
    if (x.relay) return 'This page could not reach the Oracle server. Check your connection and that the server is running, then try again.';
    if (d.midStream) return 'The connection to ' + x.label + ' was cut off before the answer finished. Try again.';
    if (d.netCode === 'ECONNREFUSED') return 'Nothing is listening at ' + (x.base || x.host || 'that address') + '. ' + (x.local ? 'Start ' + (x.t && x.t.local ? x.label : 'the server') + ' and try again.' : 'Check the address and that the service is running.');
    if (d.netCode === 'ENOTFOUND' || d.netCode === 'EAI_AGAIN') return 'The address ' + (x.host || '') + ' could not be found. Check the spelling and your internet connection.';
    if (x.local) return localHelp(x, false);
    return who + ' could not reach ' + (x.host || x.label) + '. Check your internet connection. A VPN, firewall, ad blocker or privacy extension can also block requests to AI services, so try turning it off for this page. If it keeps failing, use a server connection if this Oracle offers one.';
  }

  function baseText(code, x) {
    var d = x.detail || {};
    if (d.relayCode && x.pm) return x.pm;
    switch (code) {
      case 'aborted': return 'Stopped before the answer finished.';
      case 'no_model': return 'Pick a model first. Open Connect AI, choose the connection and select or type a model name.';
      case 'auth': return authText(x);
      case 'forbidden': return forbiddenText(x);
      case 'not_found': return notFoundText(x);
      case 'rate_limit': return 'Too many requests to ' + x.label + ' right now. ' + waitText(x.retry) + ' and try again.' + (x.type === 'gemini' ? ' If it keeps happening you may have used up Gemini\'s free allowance for now.' : '');
      case 'quota': return x.relay
        ? 'The ' + x.label + ' account used by the Oracle server has run out of credit or reached its limit. Tell an admin.'
        : x.local
          ? 'The server at ' + (x.host || 'that address') + ' says it has reached a usage limit. Check the server\'s own settings or logs.'
          : 'Your ' + x.label + ' account has run out of credit or reached its spending limit. Add credit or raise the limit in your ' + x.label + ' billing settings, then try again.';
      case 'bad_request': return badRequestText(x);
      case 'server': return serverText(x);
      case 'network': return networkText(x);
      case 'cors': return x.local ? localHelp(x, true) : x.label + ' is reachable but does not allow requests from this web page (a browser safety rule called CORS). If this Oracle has a server connection for it, use that instead: the server calls ' + x.label + ' for you.';
      case 'mixed_content': return x.env.webkit && x.local
        ? 'Safari does not let a page on https reach http://localhost or other plain-http addresses, so ' + x.label + ' cannot be used from here. Open the Oracle in Chrome, Edge or Firefox, or open it from http://localhost.'
        : 'This page is on https, but ' + (x.host || 'the server') + ' is plain http, and browsers block that. Use an https address for the server, or open the Oracle from http://localhost.';
      case 'parse':
        if (d.damaged) return 'Part of the answer from ' + x.label + ' arrived damaged, so it may be missing words. Try asking again.';
        if (d.tooLong) return x.label + ' sent a reply far longer than any real answer, so reading was stopped. Try again, and check that the address is the right one.';
        if (d.empty) return x.label + ' sent back an empty answer. Try again, or rephrase the question.';
        return x.label + ' sent a reply this page could not read. Try again.' + (x.type === 'openai-compatible'
          ? ' If it keeps happening, check that the address is for an OpenAI-compatible server (the address usually ends with /v1).'
          : ' If it keeps happening, the service may be having trouble: try again in a few minutes.');
      default: return 'Something went wrong while talking to ' + x.label + '. Try again; if it keeps happening, check the connection settings in Connect AI.';
    }
  }

  function explainText(code, x) {
    var msg = baseText(code, x);
    if (x.partial && code !== 'aborted') msg += ' The part of the answer that already arrived is kept.';
    return msg;
  }

  return { describe: describe, explainText: explainText };
});
