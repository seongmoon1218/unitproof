// Registers UnitProof's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// The deterministic engine lives in the React bundle, so this static module does not
// import it. Instead it calls window.UnitProofBridge, which src/lib/agent-bridge.ts
// installs when the page hydrates. Both the page UI and these actions use the same
// engine (reviewWorkbook, rules U1–U8) and the same tab-local current review.
//
// Every argument is optional with a default: the runtime validates arguments against
// inputSchema before execute runs, and a call with no arguments (such as a scripted
// check) must still give a clean answer. Operations refuse bad input by returning
// {ok: false, reason} and change nothing.
//
// Effects:
//   read  — current_review, list_flags, get_flag_detail, explain_flag (change nothing)
//   write — load_sample, run_review (replace the current review shown in this tab;
//           the visitor can undo it by loading another sample or their own file)
// No action is irreversible: nothing leaves the browser and nothing is sent anywhere.

const SAMPLE_IDS = ["insulated-cup", "beam-check", "circuit-power"];
const SEVERITIES = ["all", "fail", "warn", "info"];

const NO_REVIEW_REASON =
  "No review is loaded in this tab yet. Call website_load_sample with a sample id first.";

/**
 * Return the page bridge, or throw (reported as an unknown outcome) when the page
 * has not installed it yet.
 */
function bridge() {
  const api = typeof window !== "undefined" ? window.UnitProofBridge : null;
  if (!api) {
    throw new Error("The UnitProof page bridge is not ready.");
  }
  return api;
}

/**
 * Describes the UnitProof page's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.currentReviewAction());
    actions.register(SiteActions.loadSampleAction());
    actions.register(SiteActions.runReviewAction());
    actions.register(SiteActions.listFlagsAction());
    actions.register(SiteActions.getFlagDetailAction());
    actions.register(SiteActions.explainFlagAction());
  }

  /**
   * Read action: the review currently loaded in this tab (or the empty state).
   *
   * :return: The action definition.
   */
  static currentReviewAction() {
    return {
      name: "current_review",
      description:
        "Read the review that is loaded in this tab right now: whether a review is loaded, the file name, the score summary and every flag (id, rule, severity, sheet, cell, message, suggested fix), plus the ids of the public samples. Call it first to see the page state, and again in each turn that needs the current review: the visitor can also load a file on the page. It changes nothing. When loaded is false, no review is loaded yet: call website_load_sample.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.currentReview,
    };
  }

  /**
   * Return the current review as plain JSON data.
   *
   * :return: The review summary, or the empty state with sample ids.
   */
  static currentReview() {
    return bridge().currentReview();
  }

  /**
   * Write action: load a public sample and review it in this tab.
   *
   * :return: The action definition.
   */
  static loadSampleAction() {
    return {
      name: "load_sample",
      description:
        "Call it when the visitor asks to review or load one of the public sample workbooks. Loads the sample in the page, runs the deterministic unit review (rules U1–U8) in this browser tab, makes it the current review and returns the file name, score summary and flags. Replaces the review currently shown in this tab; nothing is uploaded. Returns ok false with a reason when the sample cannot be loaded.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          sample: {
            type: "string",
            enum: [...SAMPLE_IDS],
            default: "insulated-cup",
            description:
              "Public sample id: insulated-cup, beam-check or circuit-power. Defaults to insulated-cup when left out.",
          },
        },
      },
      execute: SiteActions.loadSample,
    };
  }

  /**
   * Load and review a public sample through the bridge.
   *
   * :param args: Validated arguments, with an optional sample id.
   * :return: The review summary, or {ok: false, reason}.
   */
  static loadSample(args) {
    const sample = args && typeof args.sample === "string" ? args.sample : "insulated-cup";
    return bridge().loadSample(sample);
  }

  /**
   * Write action: re-run the review on the sample already loaded.
   *
   * :return: The action definition.
   */
  static runReviewAction() {
    return {
      name: "run_review",
      description:
        "Call it when the visitor asks to run or re-run the review. With sample, it behaves like website_load_sample and reviews that public sample. Without sample, it re-runs the deterministic review on the sample already loaded in this tab and returns the new score summary and flags. It does not check an uploaded file that was not loaded through the assistant: the page's own upload control does that.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          sample: {
            type: "string",
            enum: [...SAMPLE_IDS],
            description:
              "Optional public sample id (insulated-cup, beam-check, circuit-power) to load and review. Leave it out to re-run the sample already loaded in this tab.",
          },
        },
      },
      execute: SiteActions.runReview,
    };
  }

  /**
   * Re-run the review through the bridge.
   *
   * :param args: Validated arguments, with an optional sample id.
   * :return: The review summary, or {ok: false, reason}.
   */
  static runReview(args) {
    const sample = args && typeof args.sample === "string" ? args.sample : undefined;
    return bridge().runReview(sample);
  }

  /**
   * Read action: list the flags of the current review.
   *
   * :return: The action definition.
   */
  static listFlagsAction() {
    return {
      name: "list_flags",
      description:
        "Read the flags of the current review, optionally filtered by severity. Call it when the visitor asks which or how many flags were found, and again in each turn that needs them. Returns the file name, severity filter, count and flags (id, rule, severity, sheet, cell, message, fix). Returns ok false with a reason when no review is loaded: call website_load_sample first.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          severity: {
            type: "string",
            enum: [...SEVERITIES],
            default: "all",
            description: "Severity filter: all, fail, warn or info. Defaults to all when left out.",
          },
        },
      },
      execute: SiteActions.listFlags,
    };
  }

  /**
   * List the current review's flags through the bridge.
   *
   * :param args: Validated arguments, with an optional severity filter.
   * :return: {ok: true, ...flags} or {ok: false, reason}.
   */
  static listFlags(args) {
    const severity = args && typeof args.severity === "string" ? args.severity : "all";
    return bridge().listFlags(severity);
  }

  /**
   * Read action: the full engine verdict for one flag.
   *
   * :return: The action definition.
   */
  static getFlagDetailAction() {
    return {
      name: "get_flag_detail",
      description:
        "Read one flag of the current review in full: rule and rule name, severity, sheet and cell, label, formula, evaluated value, declared and computed unit, message, detail, deterministic suggested fix and related cells. Call it before explaining a flag in detail. Pass an id from website_current_review or website_list_flags (for example U1-C13) or a rule id (for example U1); when left out, the most severe flag in the current review is used. Returns ok false with a reason when no review is loaded or the id is unknown.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          id: {
            type: "string",
            description:
              "Flag id from website_current_review or website_list_flags (for example U1-C13), or a rule id such as U1. Optional: when left out, the most severe flag of the current review is used.",
          },
        },
      },
      execute: SiteActions.getFlagDetail,
    };
  }

  /**
   * Return one flag's detail through the bridge.
   *
   * :param args: Validated arguments, with an optional flag id.
   * :return: {ok: true, flag} or {ok: false, reason}.
   */
  static getFlagDetail(args) {
    const id = args && typeof args.id === "string" ? args.id : undefined;
    return bridge().getFlagDetail(id);
  }

  /**
   * Read action: deterministic offline explanation for one flag.
   *
   * :return: The action definition.
   */
  static explainFlagAction() {
    return {
      name: "explain_flag",
      description:
        "Return the full verdict and a ready-made deterministic explanation of one flag of the current review, composed from the engine verdict (rule, cell, formula, declared and computed unit, message, fix, why the rule exists). It does not call a model: rephrase this text for the visitor in your own words and never add arithmetic of your own. Pass an id from website_current_review or website_list_flags, or a rule id such as U1; when left out, the most severe flag is used. Returns ok false with a reason when no review is loaded or the id is unknown.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          id: {
            type: "string",
            description:
              "Flag id from website_current_review or website_list_flags (for example U1-C13), or a rule id such as U1. Optional: when left out, the most severe flag of the current review is used.",
          },
        },
      },
      execute: SiteActions.explainFlag,
    };
  }

  /**
   * Return the offline explanation through the bridge.
   *
   * :param args: Validated arguments, with an optional flag id.
   * :return: {ok: true, verdict, explanation} or {ok: false, reason}.
   */
  static explainFlag(args) {
    const id = args && typeof args.id === "string" ? args.id : undefined;
    return bridge().explainFlag(id);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
export { SiteActions, NO_REVIEW_REASON };
