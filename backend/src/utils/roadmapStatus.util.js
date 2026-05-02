const deriveRoadmapStatus = (steps, progressDocs) => {
  for (const step of steps) {
    const allTopicsCompleted = step.topicIds.every((topicId) => {
      const progress = progressDocs.find(
        (p) =>
          p.stepId === step.stepId &&
          p.topicId === topicId
      );
      return progress?.status === "COMPLETED";
    });

    if (!allTopicsCompleted) {
      return "IN_PROGRESS";
    }
  }

  return "COMPLETED";
};

module.exports = {
  deriveRoadmapStatus,
};
