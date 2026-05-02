const deriveStepStatusFromTopics = (topics) => {
  if (!Array.isArray(topics) || topics.length === 0) {
    return "NOT_STARTED";
  }

  const statuses = topics.map(
    (t) => t.progress?.status || "NOT_STARTED"
  );

  if (statuses.every((s) => s === "COMPLETED")) {
    return "COMPLETED";
  }

  if (statuses.some((s) => s !== "NOT_STARTED")) {
    return "IN_PROGRESS";
  }

  return "NOT_STARTED";
};

module.exports = {
  deriveStepStatusFromTopics,
};


