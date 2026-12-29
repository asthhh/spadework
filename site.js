// Mounts the assistant inside the existing page. Load it with:
//   <script type="module" src="site.js"></script>
// The page needs the mount markup from assistant-section.html.
// reviewDetails() below uses Page, the class the page script exports. This is the URL
// index.html loads it from, so both share the one page object.
import { Page } from "./js/page.js";
import { ChatFollow } from "./chat-follow.js";
import { sooner } from "./js/sooner.js";
import { stateNow } from "./site-actions.js";

/**
 * Boots the browser runtime in the page's assistant section.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from
 * the same place as the page. Before each irreversible action, it shows its own
 * confirmation dialog, written for the visitor.
 */
export class AssistantMount {
  /**
   * The confirmation dialog's words for each irreversible action. Name each button after
   * what it does, so that "Cancel" never has two meanings.
   */
  static DIALOGS = {
    "ask_owners": {
      title: "Ask all owners about this hole?",
      sentence: "Each owner gets the outline, depth, tool and days below. Not your name, and not what you wrote in the chat.",
      confirm: "Ask them",
      decline: "Not yet",
    },
    "start_digging": {
      title: "Start digging now?",
      sentence: "The page writes down that you started, and tells you to stop if an owner takes its yes back.",
      confirm: "I start digging",
      decline: "Not yet",
    },
  };

  /**
   * The model that model/worker.js runs for visitors without a key. model/wrangler.toml
   * picks it. The network file names another one, for visitors with their own key.
   */
  static LENT_MODEL = "GLM-4.7-Flash";

  /** Where it runs. The same address stands in agent-manifest.json as the router. */
  static LENT_FROM = "https://model.jamaltopimbakaif.workers.dev/";

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.hurry(booted.engine);
      AssistantMount.carryHole(booted.engine);
      AssistantMount.tellState(booted.engine);
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      // The chat grows with the page, so the page scrolls to show new messages.
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = AssistantMount.needsKey(booted.engine);
      // The page hands a sentence over here when its own reader does not understand it.
      window.spadeworkAssistant = { get ready() { return !AssistantMount.needsKey(booted.engine); }, say: AssistantMount.say };
      AssistantMount.status = needsKey ? "needKey" : booted.engine.publisherFundedLLM ? "lent" : "linked";
      AssistantMount.nameLentModel();
      AssistantMount.lastWord();
      AssistantMount.speak();
      document.addEventListener("spadework:words", AssistantMount.speak);
      booted.trace.addEventListener("event", AssistantMount.voices);
      // The runtime's list of website actions belongs with the other working parts, not above the talk.
      document.querySelector(".at-work").append(document.querySelector("#agent-app .ns-action-status"));
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      status.textContent = Page.tools.words.noAgents;
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Ask the lent model once more when it stays silent for a few seconds, and take the first
   * answer. A visitor with their own key keeps the plain request.
   *
   * :param engine: The runtime's engine, after boot.
   */
  static hurry(engine) {
    if (!engine.publisherFundedLLM) {
      return;
    }
    const plain = window.fetch.bind(window);
    window.fetch = (url, options) => {
      const lent = options?.method === "POST" && String(url).startsWith(AssistantMount.LENT_FROM);
      return lent ? sooner((signal) => plain(url, {...options, signal}), options) : plain(url, options);
    };
  }

  /**
   * Start every message with the exact hole that is drawn, as private data. A model may call
   * an owner's desk in the same step as read_yard, and that desk then needs the hole at once.
   *
   * :param engine: The runtime's engine. It copies slyData into each message.
   */
  static carryHole(engine) {
    let kept = engine.slyData;
    Object.defineProperty(engine, "slyData", {
      get() {
        kept.dig_ask = Page.question();
        return kept;
      },
      set(value) {
        kept = value;
      },
    });
  }

  /**
   * Put one line of the page's own ahead of every message: the job, who said yes or no, and
   * the lock, as they are at that moment. It leaves the chat's history when the turn is over,
   * so an old state never stands beside the new one.
   *
   * :param engine: The runtime's engine. It sends its history ahead of each message.
   */
  static tellState(engine) {
    const run = engine.runTurn.bind(engine);
    engine.runTurn = async (text, options) => {
      const note = {role: "user", content: stateNow(text)};
      engine.history.push(note);
      try {
        return await run(text, options);
      } finally {
        engine.history = engine.history.filter((entry) => entry !== note);
      }
    };
  }

  /**
   * Put the lock's own line under the chat's newest answer. js/page.js works it out from the
   * signed answers, so whatever a model wrote, it does not have the last word.
   */
  static lastWord() {
    const line = document.createElement("p");
    line.id = "lock-line";
    document.querySelector(".ns-inputbar").prepend(line);
    Page.tools.draw();
  }

  /**
   * The settings panel shows the network file's model even while the lent one answers. Say
   * which one it is, each time the runtime draws that line, and keep the button's language.
   */
  static nameLentModel() {
    const fix = () => {
      const line = document.querySelector("#ns-in-use");
      if (line && line.textContent.endsWith("paid for by this site, no key needed")) {
        line.textContent = `In use: ${AssistantMount.LENT_MODEL}, lent by this site, no key needed`;
      }
      // The runtime writes its own English on the button and in the field after every turn.
      const words = Page.tools.words;
      const send = document.querySelector("#ns-send");
      const field = document.querySelector("#ns-input");
      if (send.textContent === "Send" && words.send !== "Send") {
        send.textContent = words.send;
      }
      if (field.placeholder === "Type a request…") {
        field.placeholder = words.typeHere;
      }
      // Its status line names tools, such as "Website Check Shape". Say it in plain words.
      const doing = document.querySelector("#agent-app .ns-turn-status-text");
      const plain = words.steps[AssistantMount.step] || words.steps.other;
      if (doing && doing.textContent !== plain) {
        doing.textContent = plain;
      }
    };
    fix();
    new MutationObserver(fix).observe(document.querySelector("#agent-app"), {childList: true, subtree: true});
  }

  /**
   * Send a sentence from the page's own field to the chat, as if the visitor typed it there.
   *
   * :param text: The visitor's sentence.
   */
  static say(text) {
    const input = document.querySelector("#ns-input");
    input.value = text;
    input.dispatchEvent(new Event("input", {bubbles: true}));
    input.scrollIntoView({block: "nearest"});
    ChatFollow.begin();
    document.querySelector("#ns-send").click();
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same
   * test as the runtime's "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Say the runtime's own lines in the visitor's language: the first chat message, the field
   * and the line about the model. The page calls this again when its language changes.
   */
  static speak() {
    const words = Page.tools.words;
    document.querySelector("#assistant-status").textContent = AssistantMount.status === "lent" ? words.lent(AssistantMount.LENT_MODEL) : words[AssistantMount.status];
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first && AssistantMount.status !== "needKey") {
      first.textContent = words.greet;
    }
    document.querySelector("#ns-input").placeholder = words.typeHere;
    const send = document.querySelector("#ns-send");
    if (!send.classList.contains("ns-send-steering")) {
      send.textContent = words.send;
    }
  }

  /**
   * Show at each owner's padlock that its own agent was called, and then what it said. Keep
   * the newest step too, for the status line in the chat.
   *
   * :param event: One event of the runtime's trace. A partner call is a "remote_call" span.
   */
  static voices(event) {
    const step = event.detail;
    if (step.kind === "tool" && step.phase === "start") {
      const name = String(step.tool).replace(/^website_/, "");
      AssistantMount.step = name.endsWith("_desk") ? "desk" : name;
    } else if (step.kind === "run" && step.phase === "start") {
      AssistantMount.step = "other";
    }
    if (step.kind === "remote_call" && step.phase === "start") {
      Page.voice(step.network, "");
    } else if (step.kind === "remote_call" && step.phase === "end") {
      Page.voice(step.network, step.status === "error" ? "" : step.responsePreview);
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. One of this page's actions listed
   * in DIALOGS gets this page's dialog. Anything else, such as a partner site's action,
   * gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect
   *   and arguments.
   * :return: True when the visitor confirms.
   * :raises Error: The site's reason, when its own check refuses the action, or when a
   *   chat form bundles one of this page's DIALOGS actions with other actions.
   */
  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    // This page's dialog shows one action with its details and runs the site's own check.
    // A chat form that bundles such an action with others would skip both, so nothing
    // runs.
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`);
        }
      }
    }
    // A partner's action can have the same name as one of this page's. It gets the
    // runtime's dialog, which names the partner's origin, and this page's check never runs.
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        // A dialog would offer a button that cannot work. The runtime runs nothing
        // and gives the agent this reason as an "Error from tool" message.
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site.
   * Focus the card while it waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline". The runtime
   *   declines the call when this returns anything else.
   */
  static async consent(info) {
    // defaultConsent() adds the card at once. The card has no role, and the stylesheet
    // hides the status line while it waits, so name the card and focus its title.
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    // Answering the card removes its buttons, so focus may fall to the page body.
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers. Move focus to that
   * title when focus is in the chat or on the page body, not from the page's own form.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    // A visitor typing in the page's own form keeps focus, and their keystrokes.
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    // tabIndex -1 lets the title take focus. Enter cannot activate a title, so a stray
    // Enter answers nothing.
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Work out what the dialog says for one action: its words from DIALOGS, the readable
   * details and the exact call. This is plain data, so tests can check it.
   *
   * :param item: An action waiting for confirmation, with action, origin, effect and
   *   arguments.
   * :return: The title, sentence, button labels, details, exact call text and the
   *   site's refusal, if any.
   */
  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      // The dialog then opens the exact call, and the visitor decides.
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  /**
   * Give the readable details of one irreversible action from the page's own read-only
   * checks, so no rule is copied here. When the operation's own check refuses the call, return
   * {refusal: reason}, and review() opens no dialog.
   *
   * :param action: The action name.
   * :param args: The action's arguments.
   * :return: Details by label, {refusal: reason}, or {} when the action has none.
   */
  static reviewDetails(action, args) {
    const check = action === "ask_owners" ? Page.checkAsk(false) : action === "start_digging" ? Page.checkStart(args.expectedVersion, args.words) : null;
    if (!check) {
      return {};
    }
    if (!check.ok) {
      return {refusal: check.reason};
    }
    return check.details;
  }

  /**
   * Open the confirmation dialog: a question, a plain sentence, the readable details,
   * the exact call under "Technical details", and two buttons.
   *
   * :param content: What the dialog says, from dialogContent().
   * :param resolve: Receives true when the visitor confirms, and false otherwise.
   */
  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    // Start on the heading, which Enter cannot activate, so a stray Enter confirms nothing.
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      // Without readable details, open the exact call, so the visitor still sees it.
      exact.open = true;
    }
    // A browser holds the "close" event back while its tab is hidden, so a pressed button
    // reports at once. Escape has only the event.
    const press = (choice) => {
      dialog.close(choice);
      AssistantMount.finishDialog(dialog, resolve);
    };
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", press.bind(null, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", press.bind(null, "decline"));
    // Escape also closes the dialog, without "confirm".
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  /**
   * Remove the closed dialog and report the visitor's choice.
   *
   * :param dialog: The dialog that just closed.
   * :param resolve: Receives true when the visitor pressed the confirm button.
   */
  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the
   * page body. A chat form disables its controls when it is sent, so focus can fall to
   * the body, and the next Tab would start at the top of the page.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check the dialog's words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
