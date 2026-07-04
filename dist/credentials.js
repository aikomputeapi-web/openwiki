import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { Box, Text, useInput } from "ink";
import { DEFAULT_PROVIDER, getDefaultModelId, getProviderApiKeyEnvKey, getProviderLabel, getProviderModelOptions, isValidModelId, normalizeModelId, OPENAI_COMPATIBLE_API_KEY_ENV_KEY, OPENAI_COMPATIBLE_BASE_URL_ENV_KEY, OPENWIKI_MODEL_ID_ENV_KEY, OPENWIKI_PROVIDER_ENV_KEY, resolveConfiguredProvider, SELECTABLE_OPENWIKI_PROVIDERS, } from "./constants.js";
import { openWikiEnvPath, saveOpenWikiEnv } from "./env.js";
export function needsCredentialSetup(modelIdOverride = null) {
    const provider = resolveConfiguredProvider();
    const apiKeyEnvKey = getProviderApiKeyEnvKey(provider);
    return (process.env[OPENWIKI_PROVIDER_ENV_KEY] === undefined ||
        !process.env[apiKeyEnvKey] ||
        (modelIdOverride === null &&
            process.env[OPENWIKI_MODEL_ID_ENV_KEY] === undefined) ||
        process.env.LANGSMITH_API_KEY === undefined);
}
export function InitSetup({ modelIdOverride = null, onComplete, onError, }) {
    const initialProvider = resolveConfiguredProvider();
    const [step, setStep] = useState(null);
    const [provider, setProvider] = useState(initialProvider);
    const [baseUrl, setBaseUrl] = useState(null);
    const [apiKey, setApiKey] = useState(null);
    const [modelId, setModelId] = useState(null);
    const [langSmithKey, setLangSmithKey] = useState(null);
    const [input, setInput] = useState("");
    const [fetchedModels, setFetchedModels] = useState(null);
    const [isFetchingModels, setIsFetchingModels] = useState(false);
    const [modelListSelectionIndex, setModelListSelectionIndex] = useState(0);
    const [modelNumberInput, setModelNumberInput] = useState("");
    const [providerSelectionIndex, setProviderSelectionIndex] = useState(() => getProviderSelectionIndex(initialProvider));
    const [modelSelectionIndex, setModelSelectionIndex] = useState(() => getModelSelectionIndex(initialProvider, modelIdOverride ??
        process.env[OPENWIKI_MODEL_ID_ENV_KEY] ??
        getDefaultModelId(initialProvider)));
    const [isCustomModelInput, setIsCustomModelInput] = useState(false);
    const [error, setError] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    useEffect(() => {
        const initialStep = getInitialStep(modelIdOverride, initialProvider);
        if (initialStep === null) {
            onComplete({
                modelId: modelIdOverride ?? process.env[OPENWIKI_MODEL_ID_ENV_KEY] ?? null,
                provider: initialProvider,
                savedApiKey: false,
                savedLangSmithKey: false,
                savedModelId: false,
                savedProvider: false,
            });
            return;
        }
        setProvider(initialProvider);
        setBaseUrl(null);
        setProviderSelectionIndex(getProviderSelectionIndex(initialProvider));
        setModelSelectionIndex(getModelSelectionIndex(initialProvider, modelIdOverride ??
            process.env[OPENWIKI_MODEL_ID_ENV_KEY] ??
            getDefaultModelId(initialProvider)));
        setIsCustomModelInput(false);
        setFetchedModels(null);
        setIsFetchingModels(false);
        setModelListSelectionIndex(0);
        setModelNumberInput("");
        setStep(initialStep);
    }, [initialProvider, modelIdOverride, onComplete]);
    useInput((inputValue, key) => {
        if (isSaving || step === null) {
            return;
        }
        if (step === "provider") {
            if (key.upArrow || key.downArrow) {
                setError(null);
                setProviderSelectionIndex((index) => moveSelectionIndex(index, key.upArrow ? -1 : 1, SELECTABLE_OPENWIKI_PROVIDERS.length));
                return;
            }
            if (key.return) {
                void submit();
            }
            return;
        }
        if (step === "model" && provider === "openai-compatible") {
            if (fetchedModels !== null) {
                if (key.upArrow) {
                    setError(null);
                    setModelListSelectionIndex((i) => Math.max(0, i - 1));
                    return;
                }
                if (key.downArrow) {
                    setError(null);
                    setModelListSelectionIndex((i) => Math.min(fetchedModels.length - 1, i + 1));
                    return;
                }
                if (key.return) {
                    void submit();
                    return;
                }
                if (key.backspace || key.delete) {
                    setModelNumberInput((v) => v.slice(0, -1));
                    return;
                }
                if (/^[0-9]$/u.test(inputValue)) {
                    setModelNumberInput((v) => v + inputValue);
                    return;
                }
                if (inputValue === "f" || inputValue === "F") {
                    void fetchModels();
                    return;
                }
                return;
            }
            if (isFetchingModels) {
                return;
            }
            if (key.return) {
                void submit();
                return;
            }
            if (key.backspace || key.delete) {
                setInput((value) => value.slice(0, -1));
                return;
            }
            if (inputValue === "f" || inputValue === "F") {
                void fetchModels();
                return;
            }
            const sanitizedInput = sanitizeInputChunk(inputValue);
            if (sanitizedInput && !key.ctrl && !key.meta) {
                setInput((value) => value + sanitizedInput);
            }
            return;
        }
        if (step === "model" && !isCustomModelInput) {
            if (key.upArrow || key.downArrow) {
                setError(null);
                setModelSelectionIndex((index) => moveSelectionIndex(index, key.upArrow ? -1 : 1, getModelSelectionOptions(provider).length));
                return;
            }
            if (key.return) {
                void submit();
            }
            return;
        }
        if (key.return) {
            void submit();
            return;
        }
        if (key.backspace || key.delete) {
            setInput((value) => value.slice(0, -1));
            return;
        }
        const sanitizedInput = sanitizeInputChunk(inputValue);
        if (sanitizedInput && !key.ctrl && !key.meta) {
            setInput((value) => value + sanitizedInput);
        }
    });
    async function fetchModels() {
        const url = baseUrl ?? process.env[OPENAI_COMPATIBLE_BASE_URL_ENV_KEY] ?? "";
        const key = apiKey ?? process.env[OPENAI_COMPATIBLE_API_KEY_ENV_KEY] ?? "";
        if (!url) {
            setError("Base URL is required before fetching models.");
            return;
        }
        setIsFetchingModels(true);
        setError(null);
        try {
            const apiUrl = url.replace(/\/+$/u, "") + "/models";
            const headers = {};
            if (key) {
                headers.Authorization = `Bearer ${key}`;
            }
            const response = await fetch(apiUrl, { headers });
            if (!response.ok) {
                throw new Error(`Failed to fetch models: ${response.status} ${response.statusText}`);
            }
            const data = (await response.json());
            if (!data.data || !Array.isArray(data.data)) {
                throw new Error("Unexpected response format from /models endpoint.");
            }
            const modelIds = data.data
                .map((m) => m.id)
                .filter((id) => typeof id === "string" && id.length > 0);
            if (modelIds.length === 0) {
                throw new Error("No models returned from /models endpoint.");
            }
            setFetchedModels(modelIds);
            setModelListSelectionIndex(0);
            setModelNumberInput("");
        }
        catch (fetchError) {
            setError(fetchError instanceof Error
                ? fetchError.message
                : "Failed to fetch models.");
            setFetchedModels(null);
        }
        finally {
            setIsFetchingModels(false);
        }
    }
    async function submit() {
        setError(null);
        if (step === "provider") {
            const selectedProvider = SELECTABLE_OPENWIKI_PROVIDERS[providerSelectionIndex] ??
                DEFAULT_PROVIDER;
            setProvider(selectedProvider);
            setProviderSelectionIndex(getProviderSelectionIndex(selectedProvider));
            setModelSelectionIndex(getModelSelectionIndex(selectedProvider, getDefaultModelId(selectedProvider)));
            setIsCustomModelInput(false);
            setFetchedModels(null);
            setIsFetchingModels(false);
            setModelListSelectionIndex(0);
            setModelNumberInput("");
            setInput("");
            const nextStep = getNextStepAfterProvider(selectedProvider, modelIdOverride);
            if (nextStep) {
                setStep(nextStep);
                return;
            }
            await completeSetup({
                nextApiKey: apiKey,
                nextLangSmithKey: langSmithKey,
                nextModelId: modelId,
                nextProvider: selectedProvider,
            });
            return;
        }
        if (step === "base-url") {
            const trimmedInput = input.trim();
            if (trimmedInput.length === 0) {
                setError("Base URL is required.");
                return;
            }
            setBaseUrl(trimmedInput);
            setInput("");
            if (!process.env[getProviderApiKeyEnvKey(provider)]) {
                setStep("api-key");
                return;
            }
            const nextStep = getNextStepAfterApiKey(provider, modelIdOverride);
            if (nextStep) {
                setStep(nextStep);
                return;
            }
            await completeSetup({
                nextApiKey: apiKey,
                nextBaseUrl: trimmedInput,
                nextLangSmithKey: langSmithKey,
                nextModelId: modelId,
                nextProvider: provider,
            });
            return;
        }
        if (step === "api-key") {
            const trimmedInput = input.trim();
            if (trimmedInput.length === 0) {
                setError(`${getProviderApiKeyEnvKey(provider)} is required.`);
                return;
            }
            setApiKey(trimmedInput);
            setInput("");
            const nextStep = getNextStepAfterApiKey(provider, modelIdOverride);
            if (nextStep) {
                setStep(nextStep);
                return;
            }
            await completeSetup({
                nextApiKey: trimmedInput,
                nextLangSmithKey: langSmithKey,
                nextModelId: modelId,
                nextProvider: provider,
            });
            return;
        }
        if (step === "model" && provider === "openai-compatible") {
            if (fetchedModels !== null) {
                const selectedIndex = modelNumberInput
                    ? parseInt(modelNumberInput, 10) - 1
                    : modelListSelectionIndex;
                if (selectedIndex < 0 ||
                    selectedIndex >= fetchedModels.length ||
                    !Number.isInteger(selectedIndex)) {
                    setError(`Enter a number between 1 and ${fetchedModels.length}.`);
                    return;
                }
                const selectedModel = fetchedModels[selectedIndex];
                setModelId(selectedModel);
                setInput("");
                setFetchedModels(null);
                setIsFetchingModels(false);
                if (process.env.LANGSMITH_API_KEY === undefined) {
                    setStep("langsmith");
                    return;
                }
                await completeSetup({
                    nextApiKey: apiKey,
                    nextBaseUrl: baseUrl,
                    nextLangSmithKey: langSmithKey,
                    nextModelId: selectedModel,
                    nextProvider: provider,
                });
                return;
            }
            const trimmedInput = input.trim();
            if (trimmedInput.length === 0) {
                setError("Enter a model ID or press F to fetch from /models endpoint.");
                return;
            }
            const normalizedModelId = normalizeModelId(trimmedInput);
            if (!isValidModelId(normalizedModelId)) {
                setError("Enter a valid model ID.");
                return;
            }
            setModelId(normalizedModelId);
            setInput("");
            if (process.env.LANGSMITH_API_KEY === undefined) {
                setStep("langsmith");
                return;
            }
            await completeSetup({
                nextApiKey: apiKey,
                nextBaseUrl: baseUrl,
                nextLangSmithKey: langSmithKey,
                nextModelId: normalizedModelId,
                nextProvider: provider,
            });
            return;
        }
        if (step === "model") {
            const selectedModelId = getSelectedModelId(provider, modelSelectionIndex, input, isCustomModelInput);
            if (!selectedModelId) {
                setError("Paste a valid model ID.");
                return;
            }
            if (selectedModelId === "custom") {
                setIsCustomModelInput(true);
                setInput("");
                return;
            }
            setModelId(selectedModelId);
            setInput("");
            setIsCustomModelInput(false);
            if (process.env.LANGSMITH_API_KEY === undefined) {
                setStep("langsmith");
                return;
            }
            await completeSetup({
                nextApiKey: apiKey,
                nextLangSmithKey: langSmithKey,
                nextModelId: selectedModelId,
                nextProvider: provider,
            });
            return;
        }
        if (step === "langsmith") {
            const nextLangSmithKey = input.trim();
            setLangSmithKey(nextLangSmithKey);
            setInput("");
            await completeSetup({
                nextApiKey: apiKey,
                nextLangSmithKey,
                nextModelId: modelId,
                nextProvider: provider,
            });
        }
    }
    async function completeSetup({ nextApiKey, nextBaseUrl, nextLangSmithKey, nextModelId, nextProvider, }) {
        setIsSaving(true);
        try {
            const updates = {};
            const providerEnvChanged = process.env[OPENWIKI_PROVIDER_ENV_KEY] !== nextProvider;
            if (providerEnvChanged) {
                updates[OPENWIKI_PROVIDER_ENV_KEY] = nextProvider;
            }
            if (nextBaseUrl !== undefined && nextBaseUrl !== null) {
                updates[OPENAI_COMPATIBLE_BASE_URL_ENV_KEY] = nextBaseUrl;
            }
            if (nextApiKey !== null) {
                updates[getProviderApiKeyEnvKey(nextProvider)] = nextApiKey;
            }
            if (nextModelId !== null) {
                updates[OPENWIKI_MODEL_ID_ENV_KEY] = nextModelId;
            }
            if (nextLangSmithKey !== null) {
                updates.LANGSMITH_API_KEY = nextLangSmithKey;
                if (nextLangSmithKey.length > 0) {
                    updates.LANGCHAIN_PROJECT = "openwiki";
                    updates.LANGCHAIN_TRACING_V2 = "true";
                }
            }
            if (Object.keys(updates).length > 0) {
                await saveOpenWikiEnv(updates);
            }
            onComplete({
                modelId: nextModelId ??
                    modelIdOverride ??
                    process.env[OPENWIKI_MODEL_ID_ENV_KEY] ??
                    null,
                provider: nextProvider,
                savedApiKey: nextApiKey !== null,
                savedLangSmithKey: nextLangSmithKey !== null && nextLangSmithKey.length > 0,
                savedModelId: nextModelId !== null,
                savedProvider: providerEnvChanged,
            });
        }
        catch (saveError) {
            onError(saveError instanceof Error
                ? saveError.message
                : "Failed to complete OpenWiki credential setup.");
        }
    }
    const needsCredentialPrompt = needsCredentialSetup(modelIdOverride);
    return (_jsxs(Box, { flexDirection: "column", children: [_jsx(SetupHeader, {}), _jsxs(Box, { flexDirection: "column", marginBottom: 1, children: [_jsx(SetupStep, { label: "Provider", state: process.env[OPENWIKI_PROVIDER_ENV_KEY]
                            ? "done"
                            : step === "provider"
                                ? "current"
                                : "pending", detail: getProviderSetupDetail(provider) }), provider === "openai-compatible" ? (_jsx(SetupStep, { label: "Base URL", state: process.env[OPENAI_COMPATIBLE_BASE_URL_ENV_KEY]
                            ? "done"
                            : step === "base-url"
                                ? "current"
                                : "pending", detail: process.env[OPENAI_COMPATIBLE_BASE_URL_ENV_KEY]
                            ? "available from environment"
                            : `save ${OPENAI_COMPATIBLE_BASE_URL_ENV_KEY} to ${openWikiEnvPath}` })) : null, _jsx(SetupStep, { label: "Provider key", state: process.env[getProviderApiKeyEnvKey(provider)]
                            ? "done"
                            : step === "api-key"
                                ? "current"
                                : "pending", detail: process.env[getProviderApiKeyEnvKey(provider)]
                            ? "available from environment"
                            : `save ${getProviderApiKeyEnvKey(provider)} to ${openWikiEnvPath}` }), _jsx(SetupStep, { label: "Model", state: modelIdOverride || process.env[OPENWIKI_MODEL_ID_ENV_KEY]
                            ? "done"
                            : step === "model"
                                ? "current"
                                : "pending", detail: getModelSetupDetail(modelIdOverride, provider) }), _jsx(SetupStep, { label: "LangSmith", state: process.env.LANGSMITH_API_KEY !== undefined
                            ? "done"
                            : step === "langsmith"
                                ? "current"
                                : "optional", detail: process.env.LANGSMITH_API_KEY !== undefined
                            ? "available from environment"
                            : "optional tracing key" }), _jsx(SetupStep, { label: "OpenWiki", state: "done", detail: "agent setup" })] }), _jsx(SetupPanel, { title: "Prompt", children: step ? (_jsx(Prompt, { baseUrl: baseUrl, fetchedModels: fetchedModels, input: input, isCustomModelInput: isCustomModelInput, isFetchingModels: isFetchingModels, modelListSelectionIndex: modelListSelectionIndex, modelNumberInput: modelNumberInput, modelSelectionIndex: modelSelectionIndex, provider: provider, providerSelectionIndex: providerSelectionIndex, step: step })) : (_jsx(Text, { children: "Inspecting OpenWiki setup..." })) }), needsCredentialPrompt ? (_jsx(Text, { color: "gray", children: "Secrets are masked and saved only after setup." })) : null, error ? (_jsx(SetupPanel, { title: "Error", children: _jsx(Text, { color: "red", children: error }) })) : null, isSaving ? (_jsx(SetupPanel, { title: "Saving", children: _jsx(Text, { children: "Writing OpenWiki setup..." }) })) : null] }));
}
function SetupHeader() {
    return (_jsxs(Box, { borderStyle: "round", borderColor: "cyan", flexDirection: "column", marginBottom: 1, paddingX: 1, children: [_jsxs(Text, { children: [_jsx(Text, { bold: true, color: "cyan", children: "OpenWiki" }), " ", _jsx(Text, { color: "gray", children: "credential setup" })] }), _jsx(Text, { children: "Configure a model provider and local defaults." })] }));
}
function SetupStep({ label, state, detail }) {
    const color = state === "done"
        ? "green"
        : state === "current"
            ? "yellow"
            : state === "optional"
                ? "cyan"
                : "gray";
    return (_jsxs(Text, { children: [_jsxs(Text, { color: color, children: ["[", state.toUpperCase(), "]"] }), " ", _jsx(Text, { bold: true, children: label.padEnd(16) }), " ", _jsx(Text, { color: "gray", children: detail })] }));
}
function SetupPanel({ title, children }) {
    return (_jsxs(Box, { borderStyle: "single", borderColor: "gray", flexDirection: "column", marginTop: 1, paddingX: 1, children: [_jsx(Text, { bold: true, color: "cyan", children: title }), children] }));
}
function Prompt({ input, isCustomModelInput, modelSelectionIndex, provider, providerSelectionIndex, step, baseUrl: propBaseUrl, fetchedModels, isFetchingModels, modelListSelectionIndex, modelNumberInput, }) {
    if (step === "provider") {
        return (_jsxs(Box, { flexDirection: "column", children: [_jsx(Text, { children: "Choose a model provider." }), SELECTABLE_OPENWIKI_PROVIDERS.map((providerOption, index) => (_jsxs(Text, { children: [_jsx(SelectionMarker, { isSelected: index === providerSelectionIndex }), " ", getProviderLabel(providerOption), _jsxs(Text, { color: "gray", children: [" (", providerOption, ")"] }), providerOption === DEFAULT_PROVIDER ? (_jsx(Text, { color: "gray", children: " default" })) : null] }, providerOption))), _jsx(Text, { color: "gray", children: "Use up/down arrows, then press Enter." })] }));
    }
    if (step === "base-url") {
        return (_jsxs(Box, { flexDirection: "column", children: [_jsx(Text, { children: "Enter the base URL for your OpenAI compatible API." }), _jsxs(Text, { children: [_jsx(Text, { color: "gray", children: "$" }), " ", OPENAI_COMPATIBLE_BASE_URL_ENV_KEY, "=", _jsx(Text, { color: "yellow", children: input })] }), _jsx(Text, { color: "gray", children: "Press Enter to save it." })] }));
    }
    if (step === "api-key") {
        return (_jsxs(Box, { flexDirection: "column", children: [_jsxs(Text, { children: ["Paste your ", getProviderLabel(provider), " API key."] }), _jsxs(Text, { children: [_jsx(Text, { color: "gray", children: "$" }), " ", getProviderApiKeyEnvKey(provider), "=", " ", _jsx(Text, { color: "yellow", children: mask(input) })] }), _jsx(Text, { color: "gray", children: "Press Enter to save it." })] }));
    }
    if (step === "model" && provider === "openai-compatible") {
        if (isFetchingModels) {
            return (_jsx(Box, { flexDirection: "column", children: _jsx(Text, { children: "Fetching models from /models endpoint..." }) }));
        }
        if (fetchedModels && fetchedModels.length > 0) {
            const listIndex = modelListSelectionIndex ?? 0;
            const numInput = modelNumberInput ?? "";
            const visibleModels = getVisibleModels(fetchedModels, listIndex, 20);
            return (_jsxs(Box, { flexDirection: "column", children: [_jsx(Text, { children: "Select a model from the list:" }), visibleModels.map(({ modelId, index: modelIndex }) => (_jsxs(Text, { children: [_jsx(SelectionMarker, { isSelected: modelIndex === listIndex }), " ", modelIndex + 1, ". ", modelId] }, modelId))), fetchedModels.length > visibleModels.length ? (_jsxs(Text, { color: "gray", children: ["Showing ", visibleModels.length, " of ", fetchedModels.length, " models."] })) : null, numInput.length > 0 ? (_jsx(Text, { children: _jsxs(Text, { color: "yellow", children: ["Number: ", numInput] }) })) : null, _jsx(Text, { color: "gray", children: "Use arrows to navigate, type a number, then press Enter. Press F to refresh." })] }));
        }
        return (_jsxs(Box, { flexDirection: "column", children: [_jsxs(Text, { children: ["Enter ", getProviderArticle(provider), " ", getProviderLabel(provider), " ", "model ID or press F to fetch from /models endpoint."] }), _jsxs(Text, { children: [_jsx(Text, { color: "gray", children: "$" }), " Model ID =", " ", _jsx(Text, { color: "yellow", children: input })] }), _jsx(Text, { color: "gray", children: "Press Enter to save or F to fetch models." })] }));
    }
    if (step === "model") {
        if (isCustomModelInput) {
            return (_jsxs(Box, { flexDirection: "column", children: [_jsx(Text, { children: "Paste a custom model ID." }), _jsxs(Text, { children: [_jsx(Text, { color: "gray", children: "$" }), " ", OPENWIKI_MODEL_ID_ENV_KEY, "=", " ", _jsx(Text, { color: "yellow", children: input })] }), _jsx(Text, { color: "gray", children: "Press Enter to save it." })] }));
        }
        return (_jsxs(Box, { flexDirection: "column", children: [_jsxs(Text, { children: ["Choose ", getProviderArticle(provider), " ", getProviderLabel(provider), " ", "model."] }), getModelSelectionOptions(provider).map((option, index) => {
                    if (option.kind === "custom") {
                        return (_jsxs(Text, { children: [_jsx(SelectionMarker, { isSelected: index === modelSelectionIndex }), " ", "Custom model ID"] }, "custom"));
                    }
                    return (_jsxs(Text, { children: [_jsx(SelectionMarker, { isSelected: index === modelSelectionIndex }), " ", option.label, " ", _jsx(Text, { color: "gray", children: option.id }), option.id === getDefaultModelId(provider) ? (_jsx(Text, { color: "gray", children: " default" })) : null] }, option.id));
                }), _jsx(Text, { color: "gray", children: "Use up/down arrows, then press Enter." })] }));
    }
    if (step === "langsmith") {
        return (_jsxs(Text, { children: [_jsx(Text, { color: "gray", children: "$" }), " LANGSMITH_API_KEY optional=", " ", _jsx(Text, { color: "yellow", children: mask(input) })] }));
    }
    return null;
}
function getVisibleModels(models, selectedIndex, maxVisible) {
    const half = Math.floor(maxVisible / 2);
    let start = Math.max(0, selectedIndex - half);
    const end = Math.min(models.length, start + maxVisible);
    if (end - start < maxVisible) {
        start = Math.max(0, end - maxVisible);
    }
    const result = [];
    for (let i = start; i < end; i++) {
        result.push({ modelId: models[i], index: i });
    }
    return result;
}
function SelectionMarker({ isSelected }) {
    return (_jsx(Text, { color: isSelected ? "cyan" : "gray", children: isSelected ? ">" : " " }));
}
function getInitialStep(modelIdOverride, provider) {
    if (process.env[OPENWIKI_PROVIDER_ENV_KEY] === undefined) {
        return "provider";
    }
    if (provider === "openai-compatible" &&
        !process.env[OPENAI_COMPATIBLE_BASE_URL_ENV_KEY]) {
        return "base-url";
    }
    if (!process.env[getProviderApiKeyEnvKey(provider)]) {
        return "api-key";
    }
    if (modelIdOverride === null &&
        process.env[OPENWIKI_MODEL_ID_ENV_KEY] === undefined) {
        return "model";
    }
    if (process.env.LANGSMITH_API_KEY === undefined) {
        return "langsmith";
    }
    return null;
}
function getNextStepAfterProvider(provider, modelIdOverride) {
    if (provider === "openai-compatible" &&
        !process.env[OPENAI_COMPATIBLE_BASE_URL_ENV_KEY]) {
        return "base-url";
    }
    if (!process.env[getProviderApiKeyEnvKey(provider)]) {
        return "api-key";
    }
    return getNextStepAfterApiKey(provider, modelIdOverride);
}
function getNextStepAfterApiKey(provider, modelIdOverride) {
    if (modelIdOverride === null &&
        process.env[OPENWIKI_MODEL_ID_ENV_KEY] === undefined) {
        return "model";
    }
    if (process.env.LANGSMITH_API_KEY === undefined) {
        return "langsmith";
    }
    return null;
}
function getProviderSetupDetail(provider) {
    if (process.env[OPENWIKI_PROVIDER_ENV_KEY]) {
        return getProviderLabel(provider);
    }
    return `default ${getProviderLabel(DEFAULT_PROVIDER)}`;
}
function getModelSetupDetail(modelIdOverride, provider) {
    if (modelIdOverride) {
        return `using ${modelIdOverride} for this run`;
    }
    if (process.env[OPENWIKI_MODEL_ID_ENV_KEY]) {
        return process.env[OPENWIKI_MODEL_ID_ENV_KEY] ?? "";
    }
    return `default ${getDefaultModelId(provider)}`;
}
function getModelSelectionOptions(provider) {
    return [
        ...getProviderModelOptions(provider).map((model) => ({
            id: model.id,
            kind: "preset",
            label: model.label,
        })),
        { kind: "custom" },
    ];
}
function getSelectedModelId(provider, selectedIndex, input, isCustomInput) {
    if (!isCustomInput) {
        const selectedOption = getModelSelectionOptions(provider)[selectedIndex];
        if (!selectedOption) {
            return null;
        }
        return selectedOption.kind === "custom" ? "custom" : selectedOption.id;
    }
    const normalizedModelId = normalizeModelId(input);
    return isValidModelId(normalizedModelId) ? normalizedModelId : null;
}
function getProviderSelectionIndex(provider) {
    const selectedIndex = SELECTABLE_OPENWIKI_PROVIDERS.findIndex((providerOption) => providerOption === provider);
    return selectedIndex === -1 ? 0 : selectedIndex;
}
function getModelSelectionIndex(provider, selectedModelId) {
    const selectedIndex = getModelSelectionOptions(provider).findIndex((option) => option.kind === "preset" && option.id === selectedModelId);
    return selectedIndex === -1 ? 0 : selectedIndex;
}
function moveSelectionIndex(currentIndex, offset, itemCount) {
    if (itemCount <= 0) {
        return 0;
    }
    return (currentIndex + offset + itemCount) % itemCount;
}
function getProviderArticle(provider) {
    return provider === "baseten" || provider === "fireworks" ? "a" : "an";
}
function sanitizeInputChunk(value) {
    return value.replace(/[\r\n]/gu, "");
}
function mask(value) {
    if (value.length === 0) {
        return "";
    }
    return "*".repeat(value.length);
}
