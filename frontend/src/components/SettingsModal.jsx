import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, KeyRound, RefreshCw, X } from 'lucide-react';
import { api } from '../api/client';

const PROVIDERS = [
  {
    id: 'nvidia',
    name: 'NVIDIA Cloud AI (NIM)',
    badge: 'build.nvidia.com',
    accent: 'border-[#76b900]/40 bg-[#76b900]/10 text-[#9ce600]',
    keyField: 'NVIDIA_API_KEY',
    keyFlag: 'nvidia_api_key_set',
    modelField: 'NVIDIA_MODEL',
    defaultModel: 'meta/llama-3.3-70b-instruct',
    suggestedModels: [
      { id: 'meta/llama-3.3-70b-instruct', label: 'Meta Llama 3.3 70B Instruct' },
      { id: 'nvidia/llama-3.1-nemotron-70b-instruct', label: 'NVIDIA Llama 3.1 Nemotron 70B Instruct' },
      { id: 'nvidia/nemotron-3-nano-30b-a3b', label: 'NVIDIA Nemotron 3 Nano 30B A3B' },
      { id: 'deepseek-ai/deepseek-r1', label: 'DeepSeek R1' },
      { id: 'qwen/qwen2.5-72b-instruct', label: 'Qwen 2.5 72B Instruct' },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'Free tier',
    accent: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
    keyField: 'GEMINI_API_KEY',
    keyFlag: 'gemini_api_key_set',
    defaultModel: 'gemini-2.5-pro',
    suggestedModels: [
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro' },
      { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash' },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI / Custom Compatible',
    badge: 'API Key',
    accent: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    keyField: 'OPENAI_API_KEY',
    keyFlag: 'openai_api_key_set',
    modelField: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o',
    suggestedModels: [
      { id: 'gpt-4o', label: 'gpt-4o' },
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini' },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    badge: 'API Key',
    accent: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    keyField: 'ANTHROPIC_API_KEY',
    keyFlag: 'anthropic_api_key_set',
    defaultModel: 'claude-opus-4-5',
    suggestedModels: [
      { id: 'claude-opus-4-5', label: 'claude-opus-4-5' },
      { id: 'claude-sonnet-4-5', label: 'claude-sonnet-4-5' },
    ],
  },
  {
    id: 'ollama',
    name: 'Ollama (Local)',
    badge: 'Offline / Free',
    accent: 'border-slate-500/40 bg-slate-500/10 text-slate-300',
    keyField: null,
    keyFlag: null,
    defaultModel: 'llama3.1',
    suggestedModels: [
      { id: 'llama3.1', label: 'llama3.1' },
      { id: 'qwen2.5', label: 'qwen2.5' },
    ],
  },
];

export default function SettingsModal({ open, onClose, onProviderUpdated }) {
  const [settings, setSettings] = useState({});
  const [selected, setSelected] = useState('nvidia');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState('');
  const [nvidiaCatalog, setNvidiaCatalog] = useState([]);
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setStatusMsg('');
    setApiKeyInput('');
    api
      .getSettings()
      .then((cfg) => {
        setSettings(cfg || {});
        if (cfg?.ai_provider) setSelected(cfg.ai_provider);
      })
      .catch(() => {});
    api
      .nvidiaModels(false)
      .then((res) => {
        if (Array.isArray(res?.models)) setNvidiaCatalog(res.models);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const currentMeta = PROVIDERS.find((p) => p.id === selected) || PROVIDERS[0];
  const nvidiaSuggestions =
    selected === 'nvidia' && nvidiaCatalog.length > 0
      ? nvidiaCatalog.slice(0, 8)
      : currentMeta.suggestedModels;

  const refreshNvidiaModels = async () => {
    setRefreshingCatalog(true);
    try {
      const res = await api.nvidiaModels(true);
      if (Array.isArray(res?.models)) setNvidiaCatalog(res.models);
    } catch {
      // ignore if offline / unauthenticated
    } finally {
      setRefreshingCatalog(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      const payload = { AI_PROVIDER: selected };
      if (apiKeyInput.trim() && currentMeta.keyField) {
        payload[currentMeta.keyField] = apiKeyInput.trim();
      }
      const chosenModel =
        modelInput.trim() ||
        (selected === 'nvidia' && settings.nvidia_model) ||
        currentMeta.defaultModel;

      if (currentMeta.modelField && chosenModel) {
        payload[currentMeta.modelField] = chosenModel;
      } else if (chosenModel) {
        payload.AI_MODEL = chosenModel;
      }

      const saved = await api.saveSettings(payload);
      const switched = await api.switchProvider(selected, chosenModel);
      const finalModel =
        switched?.model || saved?.resolved?.[currentMeta.modelField] || chosenModel;
      const updatedCfg = await api.getSettings();
      setSettings(updatedCfg || {});
      setModelInput(finalModel || '');
      setApiKeyInput('');
      setStatusMsg(
        `Saved & switched to ${currentMeta.name}${finalModel ? ` (${finalModel})` : ''}.`
      );
      onProviderUpdated?.(selected, finalModel);
    } catch (err) {
      setStatusMsg(`Failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#0c1017] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-4 h-4 text-[#76b900]" />
            <h2 className="text-sm font-semibold text-white">AI Provider & Cloud API Keys</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5">
          {/* Provider Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PROVIDERS.map((p) => {
              const isSelected = selected === p.id;
              const hasKey = p.keyFlag ? Boolean(settings[p.keyFlag]) : true;
              return (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    setSelected(p.id);
                    setModelInput('');
                    setApiKeyInput('');
                  }}
                  className={`text-left rounded-xl border p-3 transition ${
                    isSelected
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{p.name}</span>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${p.accent}`}>
                      {p.badge}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1.5 flex items-center gap-1.5">
                    {hasKey ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                        <span>{p.keyFlag ? 'API key stored in keychain' : 'Local endpoint'}</span>
                      </>
                    ) : (
                      <span>No key saved yet</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Key + Model Inputs */}
          <div className="rounded-xl border border-white/[0.07] bg-[#080b10] p-4 space-y-3">
            {currentMeta.keyField && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                    {currentMeta.keyField}
                    {settings[currentMeta.keyFlag] && (
                      <span className="text-[11px] text-emerald-400 font-normal">
                        (configured — leave blank to keep existing)
                      </span>
                    )}
                  </span>
                </label>
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    selected === 'nvidia'
                      ? 'nvapi-...'
                      : settings[currentMeta.keyFlag]
                      ? '••••••••••••••••••••'
                      : 'Paste your API key...'
                  }
                  className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Model Name
                </label>
                {selected === 'nvidia' && (
                  <button
                    type="button"
                    onClick={refreshNvidiaModels}
                    disabled={refreshingCatalog}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9ce600] hover:underline"
                  >
                    <RefreshCw className={`w-3 h-3 ${refreshingCatalog ? 'animate-spin' : ''}`} />
                    Sync NVIDIA Catalog
                  </button>
                )}
              </div>
              <input
                value={modelInput}
                onChange={(e) => setModelInput(e.target.value)}
                list={selected === 'nvidia' ? 'nvidia-model-options' : undefined}
                placeholder={
                  (selected === 'nvidia' &&
                    (settings.nvidia_model ||
                      'nvidia/llama-3.1-nemotron-70b-instruct or NVIDIA Llama 3.1 Nemotron 70B Instruct')) ||
                  currentMeta.defaultModel
                }
                className="w-full px-3 py-2 rounded-lg bg-white/[0.04] border border-white/10 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
              />
              {selected === 'nvidia' && (
                <>
                  <datalist id="nvidia-model-options">
                    {nvidiaCatalog.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </datalist>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Accepts both NIM IDs (<code className="text-slate-300">nvidia/llama-3.1-nemotron-70b-instruct</code>)
                    and NVIDIA site titles (<code className="text-slate-300">NVIDIA Llama 3.1 Nemotron 70B Instruct</code>).
                  </p>
                </>
              )}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {nvidiaSuggestions.map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => setModelInput(m.id)}
                    title={m.id}
                    className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300"
                  >
                    {m.label && m.label !== m.id ? `${m.label} (${m.id})` : m.id}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {statusMsg && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                statusMsg.startsWith('Failed')
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              {statusMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-slate-300"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition disabled:opacity-50"
            >
              {saving ? 'Saving...' : `Activate ${currentMeta.name}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
