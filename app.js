(function () {
  const chatForm = document.querySelector("#chat-form");
  const promptInput = document.querySelector("#task-prompt");
  const messages = document.querySelector("#messages");
  const voiceButton = document.querySelector("#voice-button");
  const voiceButtonLabel = document.querySelector("#voice-button-label");
  const voiceStatus = document.querySelector("#voice-status");
  const assistantStatus = document.querySelector("#assistant-status");
  const assistantModeLabel = document.querySelector("#assistant-mode-label");
  const connectionMode = document.querySelector("#connection-mode");
  const aiConnection = document.querySelector("#ai-connection");
  const aiModelLabel = document.querySelector("#ai-model-label");
  const accessTokenInput = document.querySelector("#app-access-token");
  const sendButton = chatForm.querySelector(".send-button");
  const plannerDisclosure = document.querySelector("#planner-disclosure");
  const configuredApiUrl = (document.querySelector('meta[name="assistant-api-url"]')?.content || "")
    .trim()
    .replace(/\/+$/, "");
  const apiBaseUrl = configuredApiUrl;
  const navButtons = document.querySelectorAll("[data-view-target]");
  const views = document.querySelectorAll("[data-view]");
  const toast = document.querySelector("#toast");
  let toastTimer;
  let backendReady = false;

  function addMessage(role, text, plan, mode = "demo") {
    const article = document.createElement("article");
    article.className = `message message--${role}`;

    const avatar = document.createElement("span");
    avatar.className = "message__avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = role === "assistant" ? "A" : "Y";

    const content = document.createElement("div");
    content.className = "message__content";

    const author = document.createElement("span");
    author.className = "message__author";
    author.textContent = role === "assistant"
      ? `Assistant${mode === "ai" ? " · AI" : mode === "error" ? " · connection issue" : " · demo"}`
      : "You";
    content.appendChild(author);

    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    content.appendChild(paragraph);

    if (plan) {
      const list = document.createElement("ol");
      list.className = "plan-list";
      plan.steps.forEach((step) => {
        const item = document.createElement("li");
        item.textContent = step;
        list.appendChild(item);
      });
      const firstStep = document.createElement("p");
      firstStep.className = "first-step";
      firstStep.textContent = `Start here: ${plan.firstStep}`;
      content.append(list, firstStep);
    }

    article.append(avatar, content);
    messages.appendChild(article);
    messages.scrollTop = messages.scrollHeight;
  }

  function validateApiBaseUrl() {
    const url = new URL(apiBaseUrl);
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/" ||
      (url.protocol !== "https:" && !(isLoopback && url.protocol === "http:"))
    ) {
      throw new Error("The AI backend must use HTTPS. HTTP is allowed only on localhost.");
    }
    return url.origin;
  }

  function setBackendUnavailable(reason) {
    backendReady = false;
    assistantStatus.textContent = reason;
    assistantModeLabel.textContent = "LOCAL DEMO";
    connectionMode.textContent = "Demo mode";
  }

  async function checkBackend() {
    if (!apiBaseUrl) {
      return;
    }

    aiConnection.hidden = false;
    assistantModeLabel.textContent = "AI SETUP";
    plannerDisclosure.textContent =
      "AI plans are suggestions. Nothing is run or changed automatically.";
    assistantStatus.textContent = "Checking secure AI backend…";

    try {
      const validatedApiBaseUrl = validateApiBaseUrl();
      const response = await fetch(`${validatedApiBaseUrl}/health`, { cache: "no-store" });
      if (!response.ok) {
        throw new Error("The AI backend could not be reached.");
      }

      const health = await response.json();
      if (!health.accessConfigured) {
        setBackendUnavailable("Backend access protection is not configured");
      } else if (!health.modelReady) {
        setBackendUnavailable("AI model endpoint or server-side key is not configured");
      } else {
        backendReady = true;
        const label = health.modelLabel || "OpenAI-compatible model";
        aiModelLabel.textContent = label;
        assistantStatus.textContent = `${label} ready · secure backend`;
        assistantModeLabel.textContent = "AI CONNECTED";
        connectionMode.textContent = "AI connected";
      }
    } catch (error) {
      setBackendUnavailable(error.message || "AI backend unavailable");
    }
  }

  async function requestPlan(task) {
    if (!apiBaseUrl) {
      return window.AssistantCore.createPlan(task);
    }
    if (!backendReady) {
      throw new Error("The AI backend is not ready. Check its URL, access token, and model configuration.");
    }

    const accessToken = accessTokenInput.value.trim();
    if (!accessToken) {
      throw new Error("Enter your private app access token to use the AI backend.");
    }
    const validatedApiBaseUrl = validateApiBaseUrl();
    const response = await fetch(`${validatedApiBaseUrl}/api/plan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify({ task })
    });
    const result = await response.json();
    if (!response.ok) {
      if (response.status === 401) {
        accessTokenInput.value = "";
      }
      throw new Error(result.error || `AI request failed (${response.status}).`);
    }
    return result;
  }

  chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const task = promptInput.value.trim();
    if (!task) {
      promptInput.focus();
      return;
    }

    addMessage("user", task);
    promptInput.value = "";
    sendButton.disabled = true;
    sendButton.querySelector("span:first-child").textContent = apiBaseUrl
      ? "Thinking…"
      : "Planning…";

    try {
      await backendCheck;
      const plan = await requestPlan(task);
      addMessage("assistant", plan.summary, plan, apiBaseUrl ? "ai" : "demo");
    } catch (error) {
      addMessage("assistant", `I couldn’t create a plan: ${error.message}`, null, "error");
    } finally {
      sendButton.disabled = false;
      sendButton.querySelector("span:first-child").textContent = "Make a plan";
      promptInput.focus();
    }
  });

  const backendCheck = checkBackend();

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    voiceButton.disabled = true;
    voiceStatus.textContent = "Voice input is not supported here. You can type instead.";
  } else {
    const recognition = new SpeechRecognition();
    let voiceBaseText = "";
    let voiceError = false;
    let voiceCaptured = false;

    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.addEventListener("start", () => {
      voiceError = false;
      voiceCaptured = false;
      voiceBaseText = promptInput.value.trim();
      voiceButton.disabled = false;
      voiceButton.setAttribute("aria-pressed", "true");
      voiceButton.setAttribute("aria-label", "Stop voice input");
      voiceButtonLabel.textContent = "Stop";
      voiceStatus.textContent = "Listening… speak your task now.";
    });

    recognition.addEventListener("result", (event) => {
      let finalText = "";
      let interimText = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) {
          finalText += result[0].transcript;
        } else {
          interimText += result[0].transcript;
        }
      }

      voiceCaptured = Boolean(finalText.trim() || interimText.trim());
      promptInput.value = [voiceBaseText, finalText, interimText]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(" ")
        .slice(0, promptInput.maxLength);
      voiceStatus.textContent = interimText
        ? `Listening: ${interimText}`
        : "Speech captured. Review it, then choose Make a plan.";
    });

    recognition.addEventListener("error", (event) => {
      voiceError = true;
      voiceStatus.textContent = {
        "not-allowed": "Microphone permission was denied. You can type instead.",
        "service-not-allowed": "Speech recognition is blocked by the browser.",
        "audio-capture": "No microphone was found. You can type instead.",
        "no-speech": "No speech was detected. Try again or type your task.",
        network: "The browser speech service is unavailable. Try again or type."
      }[event.error] || "Voice input failed. You can type your task instead.";
    });

    recognition.addEventListener("end", () => {
      voiceButton.disabled = false;
      voiceButton.setAttribute("aria-pressed", "false");
      voiceButton.setAttribute("aria-label", "Start voice input");
      voiceButtonLabel.textContent = "Dictate";
      if (!voiceError && voiceCaptured) {
        voiceStatus.textContent = "Speech captured. Review it, then choose Make a plan.";
      } else if (!voiceError) {
        voiceStatus.textContent = "Voice input ended. Try again or type your task.";
      }
    });

    voiceButton.addEventListener("click", () => {
      if (voiceButton.getAttribute("aria-pressed") === "true") {
        voiceButton.disabled = true;
        voiceStatus.textContent = "Stopping voice input…";
        recognition.stop();
        return;
      }

      voiceButton.disabled = true;
      voiceStatus.textContent = "Requesting microphone permission…";
      try {
        recognition.start();
      } catch {
        voiceButton.disabled = false;
        voiceStatus.textContent = "Could not start voice input. Try again or type.";
      }
    });
  }

  document.querySelectorAll("[data-prompt]").forEach((button) => {
    button.addEventListener("click", () => {
      promptInput.value = button.dataset.prompt;
      promptInput.focus();
    });
  });

  navButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const target = button.dataset.viewTarget;
      navButtons.forEach((navButton) => {
        const selected = navButton === button;
        navButton.classList.toggle("is-active", selected);
        navButton.setAttribute("aria-current", selected ? "page" : "false");
      });
      views.forEach((view) => {
        const visible = view.dataset.view === target;
        view.hidden = !visible;
      });
      document.querySelector("#page-title").textContent =
        target === "home" ? "Home assistant" : "Your workspace";
    });
  });

  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 2400);
  }

  document.querySelectorAll("[data-device-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const enabled = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(enabled));
      button.querySelector(".toggle__state").textContent = enabled ? "On" : "Off";
      const device = button.dataset.deviceToggle;
      const activity = document.querySelector("#home-activity");
      activity.textContent = `${device} turned ${enabled ? "on" : "off"} · demo`;
      showToast(`${device} ${enabled ? "turned on" : "turned off"} in demo mode`);
    });
  });

  const thermostat = document.querySelector("#thermostat");
  thermostat.addEventListener("input", () => {
    document.querySelector("#thermostat-value").textContent = `${thermostat.value}°`;
    document.querySelector("#home-activity").textContent =
      `Thermostat set to ${thermostat.value}° · demo`;
  });

  document.querySelector("#door-lock").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const locked = button.getAttribute("aria-pressed") !== "true";
    button.setAttribute("aria-pressed", String(locked));
    button.querySelector(".door__state").textContent = locked ? "Locked" : "Unlocked";
    document.querySelector("#home-activity").textContent =
      `Front door ${locked ? "locked" : "unlocked"} · demo`;
    showToast(`Front door ${locked ? "locked" : "unlocked"} in demo mode`);
  });
})();
