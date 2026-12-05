(function (root, factory) {
  const core = factory();

  if (typeof module !== "undefined" && module.exports) {
    module.exports = core;
  }
  if (root) {
    root.AssistantCore = core;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function createPlan(rawTask) {
    const task = typeof rawTask === "string" ? rawTask.trim() : "";
    if (!task) {
      return null;
    }

    return {
      summary: `A practical starting plan for: “${task}”`,
      steps: [
        "Define the goal, who it is for, and what a successful first version should do.",
        "Choose the smallest useful feature set and sketch the main screens or workflow.",
        "Build one end-to-end slice, then add the remaining features in small steps.",
        "Test the main user journey, fix the rough edges, and write down how to run it."
      ],
      firstStep: "Write down the one outcome your first version must deliver."
    };
  }

  return { createPlan };
});
