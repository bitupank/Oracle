/* PGX['providers-data']: the connection types and quick picks shown in "Connect AI". Facts were checked on 2 December 2026
   (see the verified provider notes); wording is for designers and researchers, not API experts. Used by PGX.providers.
   keyPlaceholder stays empty on purpose: no key format is documented, so none is promised.
   keyUrl points at each vendor's own page about API keys (HTML pages, not the raw .md versions). */
(function (root, factory) {
  var api = factory(root, function (name) {
    if (root.PGX && root.PGX[name]) return root.PGX[name];
    if (typeof module === 'object' && typeof require === 'function') return require('./pgx-' + name + '.js');
    throw new Error('PGX.' + name + ' must be loaded before this module');
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.PGX = root.PGX || {};
    root.PGX['providers-data'] = api;
  }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  var CHROME_LOCAL = 'Chrome may ask whether this site can connect to other apps on this computer or devices on your network. Choose Allow.';

  function deepFreeze(o) {
    Object.keys(o).forEach(function (k) {
      if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]);
    });
    return Object.freeze(o);
  }

  var TYPES = {
    openai: {
      id: 'openai',
      label: 'OpenAI',
      short: 'OpenAI',
      defaultBase: 'https://api.openai.com',
      basePlaceholder: '',
      keyLabel: 'OpenAI API key',
      keyUrl: 'https://developers.openai.com/api/reference/overview',
      keyPlaceholder: '',
      modelLabel: 'Model',
      needsKey: true,
      needsBase: false,
      needsDeployment: false,
      supportsList: true,
      local: false,
      defaultApi: 'chat',
      corsNote: 'OpenAI does not say that web pages may call it directly, and it advises keeping keys out of web pages. When we checked in December 2026 it accepted requests from this page. Use a key with a spending limit and delete it when you no longer need it.',
      notes: [
        'You need an API key from the OpenAI developer platform. A ChatGPT subscription does not include one.',
        'Oracle leaves the temperature setting out unless you choose one, because newer OpenAI models reject or ignore it.',
        'Oracle uses the Chat Completions API by default. OpenAI recommends the newer Responses API for new projects; you can choose it in the connection settings.'
      ]
    },
    anthropic: {
      id: 'anthropic',
      label: 'Anthropic Claude',
      short: 'Claude',
      defaultBase: 'https://api.anthropic.com',
      basePlaceholder: '',
      keyLabel: 'Anthropic API key',
      keyUrl: 'https://platform.claude.com/docs/en/manage-claude/api-keys',
      keyPlaceholder: '',
      modelLabel: 'Model',
      needsKey: true,
      needsBase: false,
      needsDeployment: false,
      supportsList: true,
      local: false,
      defaultApi: null,
      corsNote: 'Claude accepts requests from a web page when they are marked as coming from a browser, and this page marks them. Organizations with zero data retention or customer-managed encryption keys are refused; if that is yours, use a key stored on the Oracle server instead.',
      notes: [
        'You need an API key from the Anthropic Console. A Claude.ai plan (Free, Pro, Max) cannot be used here: Anthropic does not allow other apps to sign in with those plans.',
        'Oracle does not send a temperature setting. The current Claude API version refuses it.',
        'Claude needs a maximum answer length. Oracle uses 4096 tokens unless you set another.'
      ]
    },
    gemini: {
      id: 'gemini',
      label: 'Google Gemini',
      short: 'Gemini',
      defaultBase: 'https://generativelanguage.googleapis.com',
      basePlaceholder: '',
      keyLabel: 'Gemini API key',
      keyUrl: 'https://aistudio.google.com/docs/api-key',
      keyPlaceholder: '',
      modelLabel: 'Model',
      needsKey: true,
      needsBase: false,
      needsDeployment: false,
      supportsList: true,
      local: false,
      defaultApi: null,
      corsNote: 'Google does not say that web pages may call the Gemini API directly, and it advises keeping keys on a server. When we checked in December 2026 it accepted requests from this page. The key travels in a request header, never in the web address.',
      notes: [
        'You need an API key from Google AI Studio.',
        'Newer Gemini models ignore the temperature setting, so Oracle leaves it out unless you choose one.',
        'Oracle uses the generateContent API. Google now calls it legacy but says it remains supported.'
      ]
    },
    'azure-openai': {
      id: 'azure-openai',
      label: 'Azure OpenAI (Microsoft Foundry)',
      short: 'Azure OpenAI',
      defaultBase: '',
      basePlaceholder: 'https://your-resource.openai.azure.com',
      keyLabel: 'Azure key',
      keyUrl: 'https://learn.microsoft.com/en-us/azure/foundry/openai/latest',
      keyPlaceholder: '',
      modelLabel: 'Deployment name',
      needsKey: true,
      needsBase: true,
      needsDeployment: true,
      supportsList: true,
      local: false,
      defaultApi: 'chat',
      corsNote: 'Microsoft does not document browser access for Azure OpenAI and we found no setting for it. When we checked in December 2026 the service accepted requests from web pages. If your resource is behind a firewall or private network this page cannot reach it. Your Azure admin can put an API Management gateway with a CORS policy in front of it, or you can use the Oracle server instead.',
      notes: [
        'Enter your resource address, for example https://your-resource.openai.azure.com.',
        'In the model box type the deployment name you created in Azure, not the model family name. Azure may list models instead of your deployments, so if yours is missing from the list, type its name.',
        'Use a key from your Azure resource, or switch on the Bearer option and paste a Microsoft Entra token (the person needs the role "Cognitive Services OpenAI User"; Entra tokens expire).',
        'Leave the API version empty to use the current v1 API. Fill it in only if your resource needs an older dated version such as 2024-10-21.'
      ]
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter',
      short: 'OpenRouter',
      defaultBase: 'https://openrouter.ai/api',
      basePlaceholder: '',
      keyLabel: 'OpenRouter key',
      keyUrl: 'https://openrouter.ai/docs/api_reference/overview',
      keyPlaceholder: '',
      modelLabel: 'Model',
      needsKey: true,
      needsBase: false,
      needsDeployment: false,
      supportsList: true,
      local: false,
      defaultApi: 'chat',
      corsNote: 'OpenRouter does not document browser use. When we checked in December 2026 it accepted requests from web pages, and its own sign-in flow also runs in the browser.',
      notes: [
        'One OpenRouter key reaches models from many companies. Model names look like company/model.',
        'Some models do not accept every setting, so Oracle sends no temperature unless you choose one.',
        'Oracle sends the app name OpenRouter uses for its usage statistics.'
      ]
    },
    'openai-compatible': {
      id: 'openai-compatible',
      label: 'OpenAI-compatible server',
      short: 'Compatible server',
      defaultBase: '',
      basePlaceholder: 'https://api.example.com/v1',
      keyLabel: 'API key (if the server asks for one)',
      keyUrl: '',
      keyPlaceholder: '',
      modelLabel: 'Model',
      needsKey: false,
      needsBase: true,
      needsDeployment: false,
      supportsList: true,
      local: false,
      defaultApi: 'chat',
      corsNote: 'Whether a web page may call a server depends on that server. The quick-pick hosts accepted requests from web pages when we checked in December 2026, except DeepSeek, which we could not test. If you see a network error, use the Oracle server instead.',
      notes: [
        'Paste the base address including its version part, such as /v1. Oracle adds /chat/completions itself.',
        'Choose a quick pick to fill in the address for a well-known host.',
        'Most hosts can list their models. If the list stays empty, type the model name.'
      ]
    },
    ollama: {
      id: 'ollama',
      label: 'Ollama (local models)',
      short: 'Ollama',
      defaultBase: 'http://localhost:11434',
      basePlaceholder: '',
      keyLabel: 'Key (not needed)',
      keyUrl: '',
      keyPlaceholder: '',
      modelLabel: 'Model',
      needsKey: false,
      needsBase: false,
      needsDeployment: false,
      supportsList: true,
      local: true,
      defaultApi: 'chat',
      corsNote: 'Ollama accepts requests from pages on this computer (localhost, 127.0.0.1) by default. A page on another address, such as the hosted Oracle, is refused until you set OLLAMA_ORIGINS to that address (separate several with commas) and restart Ollama. For a page opened from a file use null. Safari does not let https pages reach http://localhost at all.',
      notes: [
        'Ollama must be running on this computer with a model installed. In a terminal, run ollama pull followed by a model name.',
        'No key is needed.',
        CHROME_LOCAL
      ]
    },
    lmstudio: {
      id: 'lmstudio',
      label: 'LM Studio (local models)',
      short: 'LM Studio',
      defaultBase: 'http://localhost:1234',
      basePlaceholder: '',
      keyLabel: 'Key (only if you turned on Require Authentication)',
      keyUrl: '',
      keyPlaceholder: '',
      modelLabel: 'Model',
      needsKey: false,
      needsBase: false,
      needsDeployment: false,
      supportsList: true,
      local: true,
      defaultApi: 'chat',
      corsNote: 'LM Studio refuses requests from web pages until you turn on "Enable CORS" in its server settings (or start the server with lms server start --cors). It only listens on this computer unless you change that. Safari does not let https pages reach http://localhost at all.',
      notes: [
        'Start the LM Studio server and load a model first.',
        'If you turned on Require Authentication in LM Studio, paste that key here.',
        CHROME_LOCAL
      ]
    }
  };

  var PRESETS = [
    { id: 'mistral', label: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', note: 'Accepted requests from web pages when we checked.' },
    { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', note: 'Accepted requests from web pages when we checked.' },
    { id: 'together', label: 'Together AI', baseUrl: 'https://api.together.ai/v1', note: 'Together lists its models in its own format. Oracle reads it.' },
    { id: 'fireworks', label: 'Fireworks AI', baseUrl: 'https://api.fireworks.ai/inference/v1', note: 'Fireworks lists models per account, so the list here may be empty. Type the model name from your Fireworks account.' },
    { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com', note: 'We could not test browser access to DeepSeek. If you see a network error, use the Oracle server instead.' },
    { id: 'xai', label: 'xAI (Grok)', baseUrl: 'https://api.x.ai/v1', api: 'responses', note: 'xAI has deprecated Chat Completions, so this quick pick uses the Responses API.' },
    { id: 'cerebras', label: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1', note: 'Accepted requests from web pages when we checked.' },
    { id: 'llamacpp', label: 'llama.cpp (this computer)', baseUrl: 'http://127.0.0.1:9931/v1', local: true, note: 'A llama.cpp server on this computer, default port 9931. It allows web pages by default; if you set --cors-origins, include this page\'s address. Start it with --api-key to require a key.' }
  ];

  // Own properties only, so a type such as "constructor" is not mistaken for a real one.
  function typeInfo(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(TYPES, id) ? TYPES[id] : null;
  }

  return { TYPES: deepFreeze(TYPES), PRESETS: deepFreeze(PRESETS), typeInfo: typeInfo };
});
